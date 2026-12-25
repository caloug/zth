//! Client de l'API Brawl Stars : délai maximum, nouvelles tentatives, Retry-After.
use crate::util::*;
use serde_json::Value;
use std::time::Duration;
use tokio::sync::Semaphore;

/// Nombre de requêtes envoyées en même temps.
const PARALLEL: usize = 8;

#[derive(Debug, Clone)]
pub struct ApiError {
    pub msg: String,
    pub permanent: bool,
}
impl std::fmt::Display for ApiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.msg)
    }
}
fn fail(msg: String, permanent: bool) -> ApiError {
    ApiError { msg, permanent }
}

pub struct Api {
    pub http: reqwest::Client,
    base: String,
    key: String,
    mock: Option<String>,
    dump: Option<String>,
    timeout: u64,
    attempts: u32,
    backoff: u64,
    max_wait: u64,
    slots: Semaphore,
}

fn num(name: &str, default: u64) -> u64 {
    env(name).and_then(|v| v.parse().ok()).unwrap_or(default)
}
fn file_name(path: &str) -> String {
    format!("{}.json", path.replace(['/', '%'], "_"))
}
pub fn enc(tag: &str) -> String {
    format!("%23{}", norm_tag(tag))
}

impl Api {
    pub fn new() -> Self {
        let parallel = num("BS_PARALLEL", PARALLEL as u64).max(1) as usize;
        Api {
            http: reqwest::Client::builder().user_agent("zth-updater").build().expect("client HTTP"),
            base: env("BS_API_BASE").unwrap_or_else(|| "https://bsproxy.royaleapi.dev/v1".into()),
            key: env("BS_API_KEY").unwrap_or_default(),
            mock: env("BS_MOCK_DIR"),
            dump: env("BS_DUMP_DIR"),
            timeout: num("BS_TIMEOUT_MS", 15000),
            attempts: num("BS_MAX_ATTEMPTS", 4).max(1) as u32,
            backoff: num("BS_BACKOFF_MS", 1000),
            max_wait: num("BS_MAX_WAIT_MS", 30000),
            slots: Semaphore::new(parallel),
        }
    }

    async fn once(&self, path: &str, wait: &mut u64) -> Result<Value, ApiError> {
        let _slot = self.slots.acquire().await.expect("semaphore");
        let timeout_msg = || fail(format!("timeout after {} ms for {path}", self.timeout), false);
        let net = |e: reqwest::Error| if e.is_timeout() { timeout_msg() } else { fail(format!("fetch failed for {path}: {}", e.without_url()), false) };
        let res = self
            .http
            .get(format!("{}{path}", self.base))
            .header("Authorization", format!("Bearer {}", self.key))
            .header("Accept", "application/json")
            .timeout(Duration::from_millis(self.timeout))
            .send()
            .await
            .map_err(net)?;
        let status = res.status().as_u16();
        if res.status().is_success() {
            let text = res.text().await.map_err(net)?;
            let j: Value = serde_json::from_str(&text).map_err(|_| fail(format!("invalid JSON from {path}"), false))?;
            if !j.is_object() && !j.is_array() {
                return Err(fail(format!("unexpected answer for {path}"), false));
            }
            if let Some(dir) = &self.dump {
                let _ = tokio::fs::create_dir_all(dir).await;
                let _ = tokio::fs::write(format!("{dir}/{}", file_name(path)), j.to_string()).await;
            }
            return Ok(j);
        }
        let retry_after = res.headers().get("retry-after").and_then(|h| h.to_str().ok()).map(str::to_owned);
        let body = res.text().await.unwrap_or_default();
        let body: String = body.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(160).collect();
        match status {
            404 => return Err(fail(format!("Not found: {path}"), true)),
            403 => return Err(fail(format!("Access denied (check the API key and its IP 45.79.218.79): {body}"), true)),
            400 | 401 => return Err(fail(format!("API {status} for {path}: {body}"), true)),
            429 => {
                let ra = retry_after.and_then(|h| {
                    h.trim().parse::<f64>().ok().map(|s| (s * 1000.0) as u64).or_else(|| {
                        chrono::DateTime::parse_from_rfc2822(h.trim()).ok().map(|d| (d.timestamp_millis() - now_ms()).max(0) as u64)
                    })
                });
                if let Some(ra) = ra {
                    if ra > self.max_wait {
                        return Err(fail(format!("API 429 for {path}: Retry-After {}s is too long, giving up", (ra + 500) / 1000), true));
                    }
                    *wait = ra;
                }
            }
            _ => {}
        }
        Err(fail(format!("API {status} for {path}: {body}"), !(status == 429 || status == 408 || status >= 500)))
    }

    pub async fn get(&self, path: &str) -> Result<Value, ApiError> {
        if let Some(dir) = &self.mock {
            let file = format!("{dir}/{}", file_name(path));
            let text = tokio::fs::read_to_string(&file).await.map_err(|e| fail(format!("{file}: {e}"), false))?;
            return serde_json::from_str(&text).map_err(|e| fail(format!("{file}: {e}"), false));
        }
        let mut last = fail(String::new(), false);
        for attempt in 1..=self.attempts {
            let mut wait = self.max_wait.min(self.backoff.saturating_mul(1 << (attempt - 1).min(20)));
            match self.once(path, &mut wait).await {
                Ok(v) => return Ok(v),
                Err(e) if e.permanent => return Err(e),
                Err(e) => last = e,
            }
            if attempt < self.attempts {
                eprintln!("retry {attempt}/{} for {path} in {wait} ms: {last}", self.attempts - 1);
                tokio::time::sleep(Duration::from_millis(wait)).await;
            }
        }
        Err(fail(format!("{} (gave up after {} attempts)", last.msg, self.attempts), false))
    }

    pub async fn opt(&self, path: String) -> Option<Value> {
        match self.get(&path).await {
            Ok(v) => Some(v),
            Err(e) => {
                eprintln!("optional {path}: {e}");
                None
            }
        }
    }
}
