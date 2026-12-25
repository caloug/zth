//! Petites fonctions qui reproduisent le comportement JavaScript de l'ancien script.
use chrono::{DateTime, Datelike, NaiveDateTime, SecondsFormat, Timelike, Utc};
use chrono_tz::{Europe::Zurich, Tz};
use serde_json::{Map, Value};

pub type Obj = Map<String, Value>;

pub fn env(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|s| !s.is_empty())
}

/// "vrai" au sens JavaScript (null, false, 0 et "" sont faux).
pub fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}
/// `v || null`
pub fn or_null(v: &Value) -> Value {
    if truthy(v) { v.clone() } else { Value::Null }
}
pub fn arr(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}
pub fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
pub fn i(v: &Value) -> i64 {
    v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)).unwrap_or(0)
}
/// Copie `src[from]` vers `dst[to]` seulement si la clé existe (comme un champ `undefined`).
pub fn copy(dst: &mut Obj, to: &str, src: &Value, from: &str) {
    if let Some(v) = src.get(from) {
        dst.insert(to.into(), v.clone());
    }
}
/// Math.round(a / b * 100)
pub fn pct(a: i64, b: i64) -> Value {
    if b == 0 { Value::Null } else { Value::from((a as f64 / b as f64 * 100.0 + 0.5).floor() as i64) }
}
pub fn norm_tag(t: &str) -> String {
    t.strip_prefix('#').unwrap_or(t).to_uppercase()
}

/// Dates de l'API ("20261126T200837.000Z") ou ISO, en millisecondes.
pub fn parse_ms(t: &str) -> Option<i64> {
    if t.len() >= 15 && t.as_bytes()[8] == b'T' && t[..8].bytes().all(|c| c.is_ascii_digit()) {
        let naive = NaiveDateTime::parse_from_str(&t[..15], "%Y%m%dT%H%M%S").ok()?;
        let frac: String = t[15..].trim_start_matches('.').chars().take_while(char::is_ascii_digit).collect();
        let ms: i64 = format!("{:0<3}", frac).chars().take(3).collect::<String>().parse().unwrap_or(0);
        return Some(naive.and_utc().timestamp_millis() + ms);
    }
    DateTime::parse_from_rfc3339(t).ok().map(|d| d.timestamp_millis())
}
pub fn iso(ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(ms).unwrap_or_default().to_rfc3339_opts(SecondsFormat::Millis, true)
}
pub fn now_ms() -> i64 {
    Utc::now().timestamp_millis()
}
pub fn zurich(ms: i64) -> DateTime<Tz> {
    DateTime::<Utc>::from_timestamp_millis(ms).unwrap_or_default().with_timezone(&Zurich)
}
pub fn zur_hour(t: &str) -> Option<usize> {
    parse_ms(t).map(|m| zurich(m).hour() as usize)
}
pub fn day_key(t: &str) -> String {
    parse_ms(t).map(|m| zurich(m).format("%Y-%m-%d").to_string()).unwrap_or_default()
}
pub fn month_key(t: &str) -> String {
    parse_ms(t).map(|m| zurich(m).format("%Y-%m-01").to_string()).unwrap_or_default()
}
pub fn week_key(t: &str) -> String {
    parse_ms(t)
        .map(|m| {
            let d = zurich(m).date_naive();
            (d - chrono::Duration::days(d.weekday().num_days_from_monday() as i64)).format("%Y-%m-%d").to_string()
        })
        .unwrap_or_default()
}
