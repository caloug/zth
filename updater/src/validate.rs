//! Vérifie les JSON générés avant leur publication.
use crate::util::*;
use serde_json::Value;

pub fn validate(dir: &str) -> i32 {
    let mut errs: Vec<String> = Vec::new();
    let mut load = |f: &str| -> Option<Value> {
        match std::fs::read_to_string(format!("{dir}/{f}")) {
            Err(e) => {
                let why = if e.kind() == std::io::ErrorKind::NotFound { "missing".to_string() } else { e.to_string() };
                errs.push(format!("{f}: {why}"));
                None
            }
            Ok(t) => serde_json::from_str(&t).map_err(|e| errs.push(format!("{f}: invalid JSON ({e})"))).ok(),
        }
    };
    let (d, h, b, w) = (load("data.json"), load("history.json"), load("battles.json"), load("winrate.json"));
    let is_time = |t: &Value| t.as_str().is_some_and(|t| parse_ms(t).is_some());
    if let Some(d) = &d {
        if !is_time(&d["updatedAt"]) {
            errs.push("data.json: bad updatedAt".into());
        }
        if arr(&d["players"]).is_empty() {
            errs.push("data.json: no players".into());
        }
        for p in arr(&d["players"]) {
            let id = format!("data.json player {}", s(&p["tag"]));
            if !p["tag"].is_string() || !p["name"].is_string() {
                errs.push(format!("{id}: tag/name missing"));
                continue;
            }
            if !p["trophies"].is_number() {
                errs.push(format!("{id}: trophies is not a number"));
            }
            if !p["recent"]["list"].is_array() {
                errs.push(format!("{id}: recent.list missing"));
            }
            if !p["brawlers"].is_array() || !truthy(&p["progress"]) {
                errs.push(format!("{id}: brawlers/progress missing"));
            }
        }
        if truthy(&d["failed"]) && !d["failed"].is_array() {
            errs.push("data.json: failed must be an array".into());
        }
    }
    if let Some(h) = &h {
        if !is_time(&h["updatedAt"]) || arr(&h["points"]).is_empty() {
            errs.push("history.json: bad shape".into());
        }
        if arr(&h["points"]).iter().any(|q| !is_time(&q["t"]) || !(q["p"].is_object() || q["p"].is_array())) {
            errs.push("history.json: bad point".into());
        }
    }
    if let Some(b) = &b {
        if !b["battles"].is_array() || arr(&b["battles"]).iter().any(|x| !truthy(&x["g"]) || !truthy(&x["t"])) {
            errs.push("battles.json: bad shape".into());
        }
    }
    if let Some(w) = &w {
        if !w["points"].is_array() {
            errs.push("winrate.json: bad shape".into());
        }
    }
    if !errs.is_empty() {
        eprintln!("VALIDATION FAILED:\n - {}", errs.join("\n - "));
        return 1;
    }
    let (d, h, b) = (d.unwrap_or_default(), h.unwrap_or_default(), b.unwrap_or_default());
    let partial = if truthy(&d["partial"]) {
        format!(" — partial: {} stale", arr(&d["failed"]).iter().map(s).collect::<Vec<_>>().join(", "))
    } else {
        String::new()
    };
    println!("Validation OK ({} players, {} battles, {} history points){partial}", arr(&d["players"]).len(), arr(&b["battles"]).len(), arr(&h["points"]).len());
    0
}
