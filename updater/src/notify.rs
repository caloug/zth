//! Notifications Discord (montée en classé, paliers de trophées, récaps).
use crate::util::*;
use chrono::{Datelike, Timelike};
use serde_json::{json, Value};
use std::time::Duration;

const TIER_NAMES: [&str; 8] = ["Bronze", "Argent", "Or", "Diamant", "Mythique", "Légendaire", "Maître", "Pro"];
const TIER_COLORS: [u32; 8] = [0xD07A34, 0x7E9FD6, 0xE0B320, 0x2FB8E8, 0xD23DBE, 0xD0261E, 0x3FAE2A, 0x8D929C];
const CDN: &str = "https://cdn.brawlify.com";

fn tier(n: i64) -> (String, u32, String) {
    let idx = ((n - 1).div_euclid(3)).clamp(0, 7) as usize;
    let div = if idx == 7 { "" } else { [" I", " II", " III"][(n - 1).rem_euclid(3) as usize] };
    let icon = format!("{CDN}/ranked/tiered/{}.png", 58_000_000 + n.clamp(1, 22) - 1);
    (format!("{}{div}", TIER_NAMES[idx]), TIER_COLORS[idx], icon)
}
fn milestone(t: i64) -> i64 {
    let step = if t >= 100_000 { 10_000 } else { 5_000 };
    t.div_euclid(step) * step
}
/// Nombre avec des espaces entre les milliers.
fn f(v: i64) -> String {
    let digits = v.unsigned_abs().to_string();
    let mut out = String::new();
    for (n, c) in digits.chars().enumerate() {
        if n > 0 && (digits.len() - n) % 3 == 0 {
            out.push(' ');
        }
        out.push(c);
    }
    if v < 0 { format!("-{out}") } else { out }
}
fn plus(v: i64) -> &'static str {
    if v >= 0 { "+" } else { "" }
}

fn weekly(out: &Value) -> Value {
    let sg = |v: &Value, suf: &str| match v.as_i64() {
        None => "—".to_string(),
        Some(v) => format!("{}{}{suf}", if v > 0 { "+" } else { "" }, f(v)),
    };
    let lines: Vec<String> = arr(&out["players"])
        .iter()
        .filter(|p| truthy(&p["week"]))
        .map(|p| {
            let w = &p["week"];
            let mut bits = vec![format!("🏆 {}", sg(&w["trophies"], ""))];
            if !w["elo"].is_null() {
                bits.push(format!("⚔️ {}", sg(&w["elo"], " pts")));
            }
            bits.push(format!("🎮 {} combats", f(i(&w["battles"]))));
            if !w["winRate"].is_null() {
                bits.push(format!("{} % V", i(&w["winRate"])));
            }
            let mut line = format!("**{}** — {}", s(&p["name"]), bits.join(" · "));
            if truthy(&w["brawler"]) {
                line += &format!("\n   Brawler de la semaine : {}", s(&w["brawler"]["name"]));
            }
            if truthy(&w["bestMap"]) {
                line += &format!(" · Meilleure map : {} ({} %)", s(&w["bestMap"]["map"]), i(&w["bestMap"]["wr"]));
            }
            line
        })
        .collect();
    let desc = if lines.is_empty() { "Pas de combats cette semaine.".to_string() } else { lines.join("\n\n") };
    json!({"embeds": [{"title": "📅 Résumé de la semaine", "description": desc, "color": 0x6C3BFF}]})
}

fn daily(out: &Value, history: &[Value], now: i64) -> Value {
    const DAYS: [&str; 7] = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
    const MONTHS: [&str; 12] = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    let z = zurich(now);
    let day = format!("{} {} {}", DAYS[z.weekday().num_days_from_monday() as usize], z.day(), MONTHS[z.month0() as usize]);
    let cutoff = now - 24 * 3_600_000;
    let gain = |tag: &str| -> Option<i64> {
        let pp: Vec<&Value> = history.iter().filter(|q| !q["p"][tag]["tr"].is_null()).collect();
        if pp.len() < 2 {
            return None;
        }
        let base = pp.iter().find(|q| parse_ms(s(&q["t"])).is_some_and(|t| t >= cutoff)).unwrap_or(&pp[0]);
        Some(i(&pp[pp.len() - 1]["p"][tag]["tr"]) - i(&base["p"][tag]["tr"]))
    };
    let mut total = 0;
    let lines: Vec<String> = arr(&out["players"])
        .iter()
        .map(|p| {
            let g = gain(s(&p["tag"]));
            total += g.unwrap_or(0);
            let nb = arr(&p["recent"]["list"]).iter().filter(|b| parse_ms(s(&b["time"])).is_some_and(|t| t >= cutoff)).count();
            let mut line = format!("**{}** — 🏆 {}", s(&p["name"]), g.map_or("—".into(), |g| format!("{}{}", plus(g), f(g))));
            if nb > 0 {
                line += &format!(" · 🎮 {nb} combats");
            }
            if truthy(&p["ranked"]["rankedRank"]) {
                line += &format!(" · ⚔️ {}", tier(i(&p["ranked"]["rankedRank"])).0);
            }
            line
        })
        .collect();
    let mut desc = lines.join("\n");
    if total != 0 {
        desc += &format!("\n\n*Ensemble aujourd'hui : {}{} 🏆*", plus(total), f(total));
    }
    json!({"embeds": [{"title": format!("📊 Récap du jour — {day}"), "description": desc, "color": 0x3DDC84}]})
}

fn compute(prev: &Value, out: &Value, now: i64, history: &[Value]) -> (Vec<Value>, Value, bool) {
    let mut msgs = Vec::new();
    let fresh = prev["players"].as_object().is_none_or(|p| p.is_empty());
    let mut players = Obj::new();
    for p in arr(&out["players"]) {
        let tag = s(&p["tag"]);
        let was = &prev["players"][tag];
        let (rank, elo) = (p["ranked"]["rankedRank"].clone(), p["ranked"]["rankedElo"].clone());
        let mile = milestone(i(&p["trophies"]));
        let merged = truthy(&p["alts"]);
        if !fresh {
            if !rank.is_null() && !was["rank"].is_null() && i(&rank) > i(&was["rank"]) {
                let (name, color, icon) = tier(i(&rank));
                let pts = elo.as_i64().map_or(String::new(), |e| format!(" · {} pts", f(e)));
                msgs.push(json!({"embeds": [{"title": "⚔️ Montée en classé !", "description": format!("**{}** atteint **{name}**{pts}", s(&p["name"])), "color": color, "thumbnail": {"url": icon}}]}));
            }
            if !was["mile"].is_null() && mile > i(&was["mile"]) && !(merged && !truthy(&was["merged"])) {
                msgs.push(json!({"embeds": [{"title": "🏆 Nouveau palier de trophées !", "description": format!("**{}** a dépassé les **{}** trophées (actuellement {}).", s(&p["name"]), f(mile), f(i(&p["trophies"]))), "color": 0xFFC93C}]}));
            }
        }
        players.insert(tag.into(), json!({"rank": rank, "elo": elo, "mile": mile, "merged": merged}));
    }
    let z = zurich(now);
    let today = z.format("%Y-%m-%d").to_string();
    let mut state = Obj::new();
    state.insert("updatedAt".into(), out["updatedAt"].clone());
    state.insert("players".into(), Value::Object(players));
    for k in ["weeklyDay", "dailyDay"] {
        copy(&mut state, k, prev, k);
    }
    if fresh {
        state.insert("weeklyDay".into(), json!(today));
        state.insert("dailyDay".into(), json!(today));
        msgs.insert(0, json!({"content": "✅ **Notifications ZTH activées.** Vous recevrez ici les montées en classé, les paliers de trophées et le résumé de la semaine (lundi matin)."}));
    } else {
        if z.weekday() == chrono::Weekday::Mon && z.hour() >= 8 && s(&prev["weeklyDay"]) != today {
            msgs.push(weekly(out));
            state.insert("weeklyDay".into(), json!(today));
        }
        if z.hour() >= 20 && s(&prev["dailyDay"]) != today {
            msgs.push(daily(out, history, now));
            state.insert("dailyDay".into(), json!(today));
        }
    }
    (msgs, Value::Object(state), fresh)
}

async fn get_json(http: &reqwest::Client, url: &str) -> Result<Option<Value>, String> {
    let r = http
        .get(format!("{url}?t={}", now_ms()))
        .header("Cache-Control", "no-store")
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if r.status().as_u16() == 404 {
        return Ok(None);
    }
    if !r.status().is_success() {
        return Err(format!("HTTP {}", r.status().as_u16()));
    }
    serde_json::from_str(&r.text().await.map_err(|e| e.to_string())?).map(Some).map_err(|e| e.to_string())
}

/// Ne fait jamais échouer la mise à jour : un problème de notification est seulement signalé.
pub async fn notify(http: &reqwest::Client, out: &Value, history: &[Value]) {
    let webhook = env("DISCORD_WEBHOOK");
    let dry = env("NOTIFY_DRYRUN").is_some();
    let state_file = env("NOTIFY_STATE_FILE");
    if webhook.is_none() && !dry && state_file.is_none() {
        println!("notify: no DISCORD_WEBHOOK, skipping");
        return;
    }
    let mut on = true;
    if let Some(url) = env("BOT_CONFIG_URL") {
        match get_json(http, &url).await {
            Ok(Some(c)) => on = c["notifs"] != json!(false),
            Ok(None) => {}
            Err(e) => eprintln!("notify: config fetch failed ({e}), assuming on"),
        }
    }
    let prev = if let Some(file) = state_file {
        match tokio::fs::read_to_string(&file).await {
            Ok(t) => match serde_json::from_str(&t) {
                Ok(v) => v,
                Err(e) => return eprintln!("notify error: {e}"),
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => json!({}),
            Err(e) => return eprintln!("notify error: {e}"),
        }
    } else if dry && webhook.is_none() {
        json!({})
    } else {
        let url = env("NOTIFY_STATE_URL").unwrap_or_else(|| "https://caloug.github.io/zth/notify-state.json".into());
        match get_json(http, &url).await {
            Ok(v) => v.unwrap_or_else(|| json!({})),
            Err(e) => {
                eprintln!("notify: could not load state ({e}), treating as first run");
                json!({})
            }
        }
    };
    let (msgs, state, fresh) = compute(&prev, out, now_ms(), history);
    if on {
        for m in &msgs {
            match &webhook {
                Some(url) if !dry => {
                    let sent = http.post(url).header("Content-Type", "application/json").body(m.to_string()).timeout(Duration::from_secs(20)).send().await;
                    match sent {
                        Ok(r) if r.status().is_success() => {}
                        Ok(r) => eprintln!("notify send failed: Discord HTTP {}", r.status().as_u16()),
                        Err(e) => eprintln!("notify send failed: {}", e.without_url()),
                    }
                }
                _ => println!("NOTIFY {}", m.to_string().chars().take(300).collect::<String>()),
            }
            tokio::time::sleep(Duration::from_millis(600)).await;
        }
    } else if !msgs.is_empty() {
        println!("notify: {} message(s) suppressed (notifications off via panel)", msgs.len());
    }
    let file = env("NOTIFY_STATE_OUT").unwrap_or_else(|| "site/notify-state.json".into());
    if let Err(e) = tokio::fs::write(file, state.to_string()).await {
        return eprintln!("notify error: {e}");
    }
    let what = if fresh { "first run (state initialized)".to_string() } else { format!("{} message(s){}", msgs.len(), if on { "" } else { " (suppressed, off)" }) };
    println!("notify: {what}");
}
