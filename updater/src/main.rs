//! Version Rust de scripts/update.mjs : récupère les joueurs de players.json et écrit les JSON du site.
//! `zth-updater` met à jour, `zth-updater validate [dossier]` vérifie avant publication.
mod api;
mod notify;
mod stats;
mod util;
mod validate;

use api::{enc, Api};
use futures::future::join_all;
use serde_json::{json, Value};
use stats::*;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::Duration;
use util::*;

const BAT_DAYS: i64 = 60;

/// Télécharge un fichier publié au run précédent. Toute erreur sauf 404 arrête tout,
/// pour qu'un mauvais téléchargement n'efface jamais les données.
async fn load_store(api: &Api, url: &str, key: &str, file_env: &str) -> Result<Vec<Value>, String> {
    if env("BS_MOCK_DIR").is_some() || env(file_env).is_some() {
        let Some(file) = env(file_env) else { return Ok(vec![]) };
        return match tokio::fs::read_to_string(&file).await {
            Ok(t) => serde_json::from_str::<Value>(&t).map(|j| arr(&j[key]).to_vec()).map_err(|e| format!("{file}: {e}")),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(vec![]),
            Err(e) => Err(format!("{file}: {e}")),
        };
    }
    if let Some(dir) = env("STORE_CACHE_DIR") {
        let name = url.rsplit('/').next().unwrap_or("");
        if let Ok(t) = tokio::fs::read_to_string(Path::new(&dir).join(name)).await {
            if let Ok(Value::Object(mut j)) = serde_json::from_str::<Value>(&t) {
                if let Some(Value::Array(a)) = j.remove(key) {
                    return Ok(a);
                }
            }
        }
    }
    let backoff: u64 = env("STORE_BACKOFF_MS").and_then(|v| v.parse().ok()).unwrap_or(2000);
    let mut last = String::new();
    for attempt in 1..=5 {
        let res: Result<Option<Vec<Value>>, String> = async {
            let r = api.http.get(format!("{url}?t={}", now_ms())).header("Cache-Control", "no-store").timeout(Duration::from_secs(20)).send().await.map_err(|e| e.to_string())?;
            if r.status().as_u16() == 404 {
                return Ok(None);
            }
            if !r.status().is_success() {
                return Err(format!("HTTP {}", r.status().as_u16()));
            }
            let j: Value = serde_json::from_str(&r.text().await.map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
            j[key].as_array().cloned().map(Some).ok_or(format!("no {key} array"))
        }
        .await;
        match res {
            Ok(Some(a)) => return Ok(a),
            Ok(None) => {
                println!("No {key} yet at {url}, starting fresh.");
                return Ok(vec![]);
            }
            Err(e) => last = e,
        }
        tokio::time::sleep(Duration::from_millis(backoff * attempt)).await;
    }
    Err(format!("Could not download {url} ({last}); stopping so it is not wiped."))
}

struct Fetched {
    player: Value,
    battles: Vec<Value>,
}

/// Compte les combats par mode ou par brawler, du plus joué au moins joué.
fn count(list: &[Value], key: &str) -> Vec<Value> {
    let mut m: Vec<(String, i64)> = Vec::new();
    for x in list.iter().filter(|x| truthy(&x[key])) {
        let name = s(&x[key]);
        match m.iter_mut().find(|(k, _)| k == name) {
            Some(e) => e.1 += 1,
            None => m.push((name.to_string(), 1)),
        }
    }
    m.sort_by_key(|x| std::cmp::Reverse(x.1));
    m.into_iter().map(|(name, n)| json!({"name": name, "battles": n})).collect()
}

struct Ctx<'a> {
    api: &'a Api,
    alt_cfg: Value,
    catalog: Vec<Value>,
    prev_players: Vec<Value>,
    removed_alts: HashMap<String, Vec<Value>>,
}

async fn fetch_player(cx: &Ctx<'_>, tag: &str) -> Result<Fetched, String> {
    let api = cx.api;
    let profile_path = format!("/players/{}", enc(tag));
    let log_path = format!("{profile_path}/battlelog");
    // Profil et combats en même temps ; si le profil échoue, le joueur échoue.
    let (p0, log) = tokio::join!(api.get(&profile_path), api.get(&log_path));
    let p0 = p0.map_err(|e| e.msg)?;
    let (mut incomplete, mut main_log_failed) = (false, false);
    let log = log.unwrap_or_else(|e| {
        incomplete = true;
        main_log_failed = true;
        eprintln!("battlelog {tag}: {e}");
        json!({})
    });
    // (combat, compte sur lequel il a été joué)
    let mut items: Vec<(Value, String)> = arr(&log["items"]).iter().map(|it| (it.clone(), tag.to_string())).collect();
    let mut alts: Vec<(String, Value)> = Vec::new();
    let cfg = [&cx.alt_cfg[tag], &cx.alt_cfg[format!("#{tag}").as_str()]].into_iter().find(|v| truthy(v)).cloned().unwrap_or_default();
    for raw in arr(&cfg) {
        let at = norm_tag(s(raw));
        let ap = api.get(&format!("/players/{}", enc(&at))).await.map_err(|e| e.msg)?;
        match api.get(&format!("/players/{}/battlelog", enc(&at))).await {
            Ok(al) => items.extend(arr(&al["items"]).iter().map(|it| (it.clone(), at.clone()))),
            Err(e) => {
                incomplete = true;
                eprintln!("battlelog {at}: {e}");
            }
        }
        alts.push((at, ap));
    }
    items.sort_by_key(|(it, _)| std::cmp::Reverse(parse_ms(s(&it["battleTime"])).unwrap_or(0)));
    let p = if alts.is_empty() { p0 } else { merge_profiles(&p0, &alts.iter().map(|a| a.1.clone()).collect::<Vec<_>>()) };

    // ---- combats récents ----
    let battles: Vec<Value> = items
        .iter()
        .map(|(it, account)| {
            let me = find_me(it, account);
            let brawler = |k: &str| -> Value {
                let Some(me) = me else { return Value::Null };
                if truthy(&me["brawler"][k]) { me["brawler"][k].clone() } else { or_null(&me["brawlers"][0][k]) }
            };
            let mut o = Obj::new();
            copy(&mut o, "time", it, "battleTime");
            let mode = [&it["event"]["mode"], &it["battle"]["mode"]].into_iter().find(|v| truthy(v)).cloned().unwrap_or(json!("unknown"));
            o.insert("mode".into(), mode);
            o.insert("map".into(), or_null(&it["event"]["map"]));
            o.insert("type".into(), or_null(&it["battle"]["type"]));
            o.insert("mapId".into(), or_null(&it["event"]["id"]));
            let number = |v: &Value| if v.is_number() { v.clone() } else { Value::Null };
            o.insert("modeId".into(), number(&it["event"]["modeId"]));
            o.insert("rank".into(), number(&it["battle"]["rank"]));
            o.insert("brawlerId".into(), brawler("id"));
            o.insert("result".into(), json!(battle_result(it)));
            o.insert("trophyChange".into(), number(&it["battle"]["trophyChange"]));
            o.insert("brawler".into(), brawler("name"));
            Value::Object(o)
        })
        .collect();
    let saved: Vec<Value> = battles
        .iter()
        .zip(&items)
        .map(|(b, (it, account))| {
            let mut o = Obj::new();
            o.insert("g".into(), json!(tag));
            copy(&mut o, "t", b, "time");
            for (to, from) in [("m", "mode"), ("mi", "modeId"), ("mp", "map"), ("id", "mapId"), ("ty", "type"), ("r", "result"), ("k", "rank"), ("tc", "trophyChange"), ("b", "brawler"), ("bi", "brawlerId")] {
                copy(&mut o, to, b, from);
            }
            if let Some((ally, enemy)) = lineup(it, account) {
                o.insert("a".into(), json!(ally));
                o.insert("e".into(), json!(enemy));
            }
            Value::Object(o)
        })
        .collect();
    let decided: Vec<bool> = battles.iter().filter_map(|b| match s(&b["result"]) { "win" => Some(true), "loss" => Some(false), _ => None }).collect();
    // +N série de victoires, -N série de défaites
    let streak = decided.first().map_or(0, |&first| {
        let n = decided.iter().take_while(|&&w| w == first).count() as i64;
        if first { n } else { -n }
    });
    let wins = decided.iter().filter(|&&w| w).count() as i64;

    // ---- ce qui manque ----
    let my = arr(&p["brawlers"]);
    let (mut m_sp, mut m_g, mut m_b, mut m_ids) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for b in &cx.catalog {
        let Some(mine) = my.iter().rfind(|x| x["id"] == b["id"]) else {
            m_b.push(b["name"].clone());
            m_ids.push(b["id"].clone());
            continue;
        };
        for (key, list) in [("starPowers", &mut m_sp), ("gadgets", &mut m_g)] {
            let have: HashSet<String> = arr(&mine[key]).iter().map(|x| x["id"].to_string()).collect();
            for x in arr(&b[key]).iter().filter(|x| !have.contains(&x["id"].to_string())) {
                let mut o = Obj::new();
                copy(&mut o, "brawler", b, "name");
                copy(&mut o, "name", x, "name");
                copy(&mut o, "power", mine, "power");
                copy(&mut o, "id", x, "id");
                copy(&mut o, "bid", b, "id");
                list.push(Value::Object(o));
            }
        }
    }
    let by_desc = |key: &str| {
        let mut v: Vec<&Value> = my.iter().collect();
        v.sort_by_key(|b| std::cmp::Reverse(i(&b[key])));
        v.first().copied()
    };
    let ranked: Obj = p
        .as_object()
        .map(|o| o.iter().filter(|(k, v)| k.to_lowercase().contains("rank") && (v.is_number() || v.is_string())).map(|(k, v)| (k.clone(), v.clone())).collect())
        .unwrap_or_default();
    let prev = cx.prev_players.iter().find(|q| q["tag"] == json!(tag));
    let keep_old = prev.filter(|q| main_log_failed && truthy(&q["recent"]) && !cx.removed_alts.contains_key(tag));

    let mut brawlers: Vec<Value> = my
        .iter()
        .map(|b| {
            let mut o = Obj::new();
            for k in ["id", "name", "power"] {
                copy(&mut o, k, b, k);
            }
            o.insert("rank".into(), b["rank"].clone());
            copy(&mut o, "trophies", b, "trophies");
            copy(&mut o, "highestTrophies", b, "highestTrophies");
            for (to, from) in [("prestige", "prestigeLevel"), ("streak", "currentWinStreak"), ("maxStreak", "maxWinStreak")] {
                o.insert(to.into(), if b[from].is_null() { json!(0) } else { b[from].clone() });
            }
            for (to, from) in [("sp", "starPowers"), ("gadgets", "gadgets"), ("gears", "gears"), ("hc", "hyperCharges")] {
                o.insert(to.into(), json!(arr(&b[from]).len()));
            }
            Value::Object(o)
        })
        .collect();
    brawlers.sort_by_key(|b| std::cmp::Reverse(i(&b["trophies"])));
    let owned = |key: &str| my.iter().map(|b| arr(&b[key]).len()).sum::<usize>();
    let total = |key: &str| cx.catalog.iter().map(|b| arr(&b[key]).len()).sum::<usize>();
    let max_power = my.iter().filter(|b| i(&b["power"]) == 11).count();

    let mut o = Obj::new();
    o.insert("tag".into(), json!(tag));
    copy(&mut o, "name", &p, "name");
    o.insert("nameColor".into(), color(&p["nameColor"]));
    o.insert("icon".into(), or_null(&p["icon"]["id"]));
    o.insert("club".into(), or_null(&p["club"]["name"]));
    o.insert("clubTag".into(), or_null(&p["club"]["tag"]));
    o.insert("prestige".into(), p["totalPrestigeLevel"].clone());
    o.insert("fame".into(), p["fame"].clone());
    o.insert("fameTier".into(), or_null(&p["fameTierName"]));
    o.insert("expPoints".into(), p["expPoints"].clone());
    let best_streak = by_desc("maxWinStreak").filter(|b| truthy(&b["maxWinStreak"])).map(|b| {
        let mut x = Obj::new();
        x.insert("n".into(), b["maxWinStreak"].clone());
        copy(&mut x, "brawler", b, "name");
        copy(&mut x, "id", b, "id");
        Value::Object(x)
    });
    o.insert("bestStreak".into(), best_streak.unwrap_or(Value::Null));
    o.insert("brawlers".into(), Value::Array(brawlers));
    for k in ["trophies", "highestTrophies", "expLevel"] {
        copy(&mut o, k, &p, k);
    }
    o.insert("wins3v3".into(), p["3vs3Victories"].clone());
    o.insert("soloWins".into(), p["soloVictories"].clone());
    o.insert("duoWins".into(), p["duoVictories"].clone());
    o.insert("brawlersOwned".into(), json!(my.len()));
    o.insert("brawlersTotal".into(), json!(cx.catalog.len()));
    o.insert("maxPower".into(), json!(max_power));
    let top = by_desc("trophies").map(|b| {
        let mut x = Obj::new();
        for k in ["name", "trophies", "id"] {
            copy(&mut x, k, b, k);
        }
        Value::Object(x)
    });
    o.insert("topBrawler".into(), top.unwrap_or(Value::Null));
    match keep_old {
        Some(q) => {
            o.insert("lastBattle".into(), q["lastBattle"].clone());
            o.insert("currentStreak".into(), if q["currentStreak"].is_null() { json!(0) } else { q["currentStreak"].clone() });
        }
        None => {
            o.insert("lastBattle".into(), battles.first().map_or(Value::Null, |b| or_null(&b["time"])));
            o.insert("currentStreak".into(), json!(streak));
        }
    }
    o.insert("fetchedAt".into(), json!(iso(now_ms())));
    if let Some(q) = keep_old {
        let since = [&q["recentStale"], &q["fetchedAt"]].into_iter().find(|v| truthy(v)).cloned().unwrap_or(json!(true));
        o.insert("recentStale".into(), since);
        o.insert("recent".into(), q["recent"].clone());
    } else {
        let mut top_brawlers = count(&battles, "brawler");
        top_brawlers.truncate(10);
        let mut list: Vec<Value> = battles
            .iter()
            .take(25)
            .map(|b| {
                let mut x = Obj::new();
                for k in ["time", "mode", "modeId", "map", "mapId", "type", "result", "rank", "trophyChange", "brawler", "brawlerId"] {
                    copy(&mut x, k, b, k);
                }
                Value::Object(x)
            })
            .collect();
        list.reverse();
        o.insert("recent".into(), json!({
            "battles": battles.len(), "decided": decided.len(), "wins": wins, "winRate": pct(wins, decided.len() as i64),
            "trophyChange": battles.iter().map(|b| i(&b["trophyChange"])).sum::<i64>(),
            "modes": count(&battles, "mode"), "brawlers": top_brawlers, "list": list,
        }));
    }
    o.insert("brawlerTrophies".into(), json!(my.iter().map(|b| i(&b["trophies"])).collect::<Vec<_>>()));
    o.insert("powerLevels".into(), json!((1..=11).map(|n| my.iter().filter(|b| i(&b["power"]) == n).count()).collect::<Vec<_>>()));
    o.insert("progress".into(), json!({
        "starPowers": {"owned": owned("starPowers"), "total": total("starPowers")},
        "gadgets": {"owned": owned("gadgets"), "total": total("gadgets")},
        "maxPower": {"owned": max_power, "total": cx.catalog.len()},
        "brawlers": {"owned": my.len(), "total": cx.catalog.len()},
    }));
    o.insert("missing".into(), json!({"starPowers": m_sp, "gadgets": m_g, "brawlers": m_b, "brawlerIds": m_ids}));
    o.insert("ranked".into(), Value::Object(ranked));
    if incomplete {
        o.insert("incomplete".into(), json!(true));
    }
    if !alts.is_empty() {
        let list: Vec<Value> = alts
            .iter()
            .map(|(at, ap)| {
                let mut x = Obj::new();
                x.insert("tag".into(), json!(at));
                copy(&mut x, "name", ap, "name");
                x.insert("trophies".into(), json!(i(&ap["trophies"])));
                x.insert("highestTrophies".into(), json!(i(&ap["highestTrophies"])));
                Value::Object(x)
            })
            .collect();
        o.insert("alts".into(), Value::Array(list));
    }
    println!("OK {tag} {}: {} trophies", s(&p["name"]), p["trophies"]);
    Ok(Fetched { player: Value::Object(o), battles: saved })
}

fn pretty(v: &Value) -> Vec<u8> {
    use serde_json::ser::{PrettyFormatter, Serializer};
    let mut buf = Vec::new();
    let mut ser = Serializer::with_formatter(&mut buf, PrettyFormatter::with_indent(b" "));
    serde::Serialize::serialize(v, &mut ser).expect("json");
    buf
}

async fn write(path: &str, data: impl AsRef<[u8]>) -> Result<(), String> {
    tokio::fs::write(path, data).await.map_err(|e| format!("{path}: {e}"))
}

async fn run() -> Result<(), String> {
    if env("BS_API_KEY").is_none() && env("BS_MOCK_DIR").is_none() {
        return Err("Missing BS_API_KEY secret.".into());
    }
    let out_file = env("OUT_FILE").unwrap_or_else(|| "site/data.json".into());
    let sibling = |name: &str| Path::new(&out_file).with_file_name(name).to_string_lossy().into_owned();
    let hist_out = env("HISTORY_OUT").unwrap_or_else(|| sibling("history.json"));
    let (bat_out, wr_out) = (sibling("battles.json"), sibling("winrate.json"));
    let url = |name: &str, var: &str| env(var).unwrap_or_else(|| format!("https://caloug.github.io/zth/{name}"));
    let api = Api::new();

    let (hist_url, bat_url, data_url, wr_url) = (url("history.json", "HISTORY_URL"), url("battles.json", "BATTLES_URL"), url("data.json", "DATA_URL"), url("winrate.json", "WINRATE_URL"));
    let (history, old_battles, prev_players) = tokio::join!(
        load_store(&api, &hist_url, "points", "HISTORY_FILE"),
        load_store(&api, &bat_url, "battles", "BATTLES_FILE"),
        load_store(&api, &data_url, "players", "DATA_FILE"),
    );
    let (mut history, old_battles, prev_players) = (history?, old_battles?, prev_players?);

    let cfg: Value = serde_json::from_str(&tokio::fs::read_to_string("players.json").await.map_err(|e| format!("players.json: {e}"))?)
        .map_err(|e| format!("players.json: {e}"))?;
    let tags: Vec<String> = arr(&cfg["players"]).iter().map(|t| norm_tag(s(t))).collect();
    let alt_cfg = cfg["alts"].clone();
    // comptes secondaires fusionnés au dernier run mais retirés depuis de players.json
    let mut removed_alts = HashMap::new();
    for q in &prev_players {
        let tag = s(&q["tag"]);
        let kept = [&alt_cfg[tag], &alt_cfg[format!("#{tag}").as_str()]].into_iter().find(|v| truthy(v)).map(|v| arr(v).iter().map(|t| norm_tag(s(t))).collect::<Vec<_>>()).unwrap_or_default();
        let gone: Vec<Value> = arr(&q["alts"]).iter().filter(|a| !kept.iter().any(|k| k == s(&a["tag"]))).cloned().collect();
        if !gone.is_empty() {
            removed_alts.insert(tag.to_string(), gone);
        }
    }
    let catalog = api.get("/brawlers?limit=200").await.map_err(|e| e.msg)?;
    let cx = Ctx { api: &api, alt_cfg, catalog: arr(&catalog["items"]).to_vec(), prev_players, removed_alts };

    // ---- tous les joueurs en parallèle, résultats dans l'ordre de players.json ----
    let results = join_all(tags.iter().map(|t| fetch_player(&cx, t))).await;
    let (mut players, mut new_battles, mut failed, mut failures, mut no_fallback) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
    for (tag, res) in tags.iter().zip(results) {
        match res {
            Ok(f) => {
                players.push(f.player);
                new_battles.extend(f.battles);
            }
            Err(msg) => {
                eprintln!("FAILED {tag}: {msg}");
                let short: String = msg.chars().take(200).collect();
                failed.push(tag.clone());
                failures.push(json!({"tag": tag, "error": short}));
                match cx.prev_players.iter().find(|q| q["tag"] == json!(tag)) {
                    Some(prev) => {
                        let mut p = prev.clone();
                        let since = [&prev["staleSince"], &prev["fetchedAt"]].into_iter().find(|v| truthy(v)).cloned().unwrap_or(Value::Null);
                        p["stale"] = json!(true);
                        p["staleSince"] = since;
                        p["staleReason"] = json!(short);
                        players.push(p);
                    }
                    None => no_fallback.push(tag.clone()),
                }
            }
        }
    }
    if !no_fallback.is_empty() {
        return Err(format!("Unsafe to publish: no previous profile for {}. Stopping so the site keeps the last good data.", no_fallback.join(", ")));
    }
    if !players.iter().any(|p| !truthy(&p["stale"])) {
        return Err("No player could be refreshed, keeping the old data.".into());
    }

    // ---- extras (facultatifs, en parallèle : un échec ne casse jamais la mise à jour) ----
    let mut club_tags: Vec<String> = Vec::new();
    for p in &players {
        let t = s(&p["clubTag"]).to_string();
        if !t.is_empty() && !club_tags.contains(&t) {
            club_tags.push(t);
        }
    }
    let mut want: Vec<(i64, Value)> = Vec::new();
    for pl in &players {
        for b in arr(&pl["brawlers"]).iter().take(8).filter(|b| i(&b["trophies"]) >= 1000) {
            match want.iter_mut().find(|w| w.0 == i(&b["id"])) {
                Some(w) => w.1 = b["name"].clone(),
                None => want.push((i(&b["id"]), b["name"].clone())),
            }
        }
    }
    want.truncate(24);
    let locations = ["CH", "global"];
    let (club_res, rot, board_res, brawler_res) = tokio::join!(
        join_all(club_tags.iter().map(|t| api.opt(format!("/clubs/{}", t.replace('#', "%23"))))),
        api.opt("/events/rotation".into()),
        join_all(locations.iter().map(|l| api.opt(format!("/rankings/{l}/players?limit=200")))),
        join_all(want.iter().map(|(id, _)| api.opt(format!("/rankings/CH/brawlers/{id}?limit=200")))),
    );
    let mut clubs = Obj::new();
    for (t, c) in club_tags.iter().zip(club_res) {
        let Some(c) = c else { continue };
        let mut members = arr(&c["members"]).to_vec();
        members.sort_by_key(|m| std::cmp::Reverse(i(&m["trophies"])));
        let members: Vec<Value> = members
            .iter()
            .enumerate()
            .map(|(n, m)| {
                let mut x = Obj::new();
                x.insert("pos".into(), json!(n + 1));
                x.insert("tag".into(), json!(s(&m["tag"]).replacen('#', "", 1)));
                for k in ["name", "role", "trophies"] {
                    copy(&mut x, k, m, k);
                }
                x.insert("nameColor".into(), color(&m["nameColor"]));
                x.insert("icon".into(), or_null(&m["icon"]["id"]));
                Value::Object(x)
            })
            .collect();
        let mut x = Obj::new();
        x.insert("tag".into(), json!(t));
        copy(&mut x, "name", &c, "name");
        x.insert("badgeId".into(), or_null(&c["badgeId"]));
        for k in ["type", "trophies", "requiredTrophies"] {
            copy(&mut x, k, &c, k);
        }
        x.insert("description".into(), if truthy(&c["description"]) { c["description"].clone() } else { json!("") });
        x.insert("count".into(), json!(members.len()));
        x.insert("members".into(), Value::Array(members));
        clubs.insert(t.clone(), Value::Object(x));
    }
    let rotation: Vec<Value> = rot
        .as_ref()
        .map(arr)
        .unwrap_or(&[])
        .iter()
        .map(|r| {
            let mut x = Obj::new();
            copy(&mut x, "start", r, "startTime");
            copy(&mut x, "end", r, "endTime");
            copy(&mut x, "slot", r, "slotId");
            copy(&mut x, "mode", &r["event"], "mode");
            x.insert("modeId".into(), r["event"]["modeId"].clone());
            copy(&mut x, "map", &r["event"], "map");
            copy(&mut x, "mapId", &r["event"], "id");
            Value::Object(x)
        })
        .collect();
    let mut boards = Obj::new();
    for (loc, r) in locations.iter().zip(board_res) {
        let Some(r) = r else { continue };
        let items = arr(&r["items"]);
        let top = items.first().map(|t| {
            let mut x = Obj::new();
            copy(&mut x, "name", t, "name");
            copy(&mut x, "trophies", t, "trophies");
            Value::Object(x)
        });
        let mine: Obj = items
            .iter()
            .filter(|x| players.iter().any(|p| format!("#{}", s(&p["tag"])) == s(&x["tag"])))
            .map(|x| (s(&x["tag"]).replacen('#', "", 1), x["rank"].clone()))
            .collect();
        let min = items.last().map_or(Value::Null, |x| x["trophies"].clone());
        boards.insert((*loc).into(), json!({"min": min, "top": top.unwrap_or(Value::Null), "mine": mine}));
    }
    let mut brawler_boards = Obj::new();
    for ((id, name), r) in want.iter().zip(brawler_res) {
        let Some(r) = r else { continue };
        let items = arr(&r["items"]);
        let min = items.last().map_or(Value::Null, |x| x["trophies"].clone());
        brawler_boards.insert(id.to_string(), json!({"name": name, "min": min, "n": items.len()}));
        for x in items {
            let Some(pl) = players.iter_mut().find(|q| format!("#{}", s(&q["tag"])) == s(&x["tag"])) else { continue };
            if !pl["chBrawlers"].is_array() {
                pl["chBrawlers"] = json!([]);
            }
            let mut e = Obj::new();
            e.insert("id".into(), json!(id));
            e.insert("name".into(), name.clone());
            copy(&mut e, "rank", x, "rank");
            copy(&mut e, "trophies", x, "trophies");
            pl["chBrawlers"].as_array_mut().expect("array").push(Value::Object(e));
        }
    }
    for pl in &mut players {
        if let Some(list) = pl.get_mut("chBrawlers").and_then(Value::as_array_mut) {
            list.sort_by_key(|x| i(&x["rank"]));
        }
    }
    let all_brawlers: Vec<Value> = cx
        .catalog
        .iter()
        .map(|b| {
            let mut x = Obj::new();
            copy(&mut x, "id", b, "id");
            copy(&mut x, "name", b, "name");
            Value::Object(x)
        })
        .collect();

    // ---- défusion des comptes secondaires retirés (une seule fois) ----
    let mut not_theirs = HashSet::new();
    for pl in &players {
        let tag = s(&pl["tag"]);
        let Some(gone) = cx.removed_alts.get(tag).filter(|_| !truthy(&pl["stale"])) else { continue };
        for a in gone {
            match api.get(&format!("/players/{}/battlelog", enc(s(&a["tag"])))).await {
                Ok(log) => not_theirs.extend(arr(&log["items"]).iter().map(|it| format!("{tag}{}", s(&it["battleTime"])))),
                Err(e) if !e.permanent => return Err(e.msg),
                Err(e) => eprintln!("removed account {}: {e}", s(&a["tag"])),
            }
        }
        let extra: i64 = gone.iter().map(|a| i(&a["trophies"])).sum();
        for q in &mut history {
            let Some(e) = q.get_mut("p").and_then(|p| p.get_mut(tag)).and_then(Value::as_object_mut) else { continue };
            if e.get("m").is_some_and(truthy) && e.get("tr").is_some_and(Value::is_number) {
                let tr = i(&e["tr"]) - extra;
                e.insert("tr".into(), json!(tr));
                if !truthy(&pl["alts"]) {
                    e.remove("m");
                }
            }
        }
        println!("Un-merged {} from {tag} (-{extra} trophies in history)", gone.iter().map(|a| s(&a["tag"])).collect::<Vec<_>>().join(", "));
    }

    // ---- combats enregistrés : fusion, sans doublons, 60 jours ----
    let now = env("ZTH_NOW").and_then(|t| parse_ms(&t)).unwrap_or_else(now_ms);
    let in_run = new_battles.len();
    let mut seen = HashSet::new();
    let mut store: Vec<Value> = Vec::with_capacity(old_battles.len() + in_run);
    for b in new_battles.into_iter().chain(old_battles) {
        let t = s(&b["t"]);
        let k = format!("{}{t}", s(&b["g"]));
        if t.is_empty() || not_theirs.contains(&k) || seen.contains(&k) || parse_ms(t).is_some_and(|ms| now - ms > BAT_DAYS * 86_400_000) {
            continue;
        }
        seen.insert(k);
        store.push(b);
    }
    store.sort_by_cached_key(|b| parse_ms(s(&b["t"])).unwrap_or(0));
    let tracked = store.first().map_or(Value::Null, |b| b["t"].clone());
    let top40 = |list: &[&Value]| {
        let mut m = map_stats(list);
        m.truncate(40);
        Value::Array(m)
    };
    let team = json!({"maps": top40(&store.iter().collect::<Vec<_>>())});
    for pl in &mut players {
        let mine: Vec<&Value> = store.iter().filter(|b| b["g"] == pl["tag"]).collect();
        pl["maps"] = top40(&mine);
        pl["mapBattles"] = json!(mine.len());
        let mut hours = [0u32; 24];
        for h in mine.iter().filter_map(|b| zur_hour(s(&b["t"]))) {
            hours[h] += 1;
        }
        pl["playHours"] = json!(hours);
        let (mut cur, mut max) = (0, 0);
        for b in &mine {
            cur = if s(&b["r"]) == "loss" { cur + 1 } else { 0 };
            max = max.max(cur);
        }
        pl["worstStreak"] = json!(max);
        pl["mapBrawler"] = Value::Array(map_brawler(&mine));
        let ranked: Vec<&Value> = mine.iter().copied().filter(|b| is_ranked(b)).collect();
        let ladder: Vec<&Value> = mine.iter().copied().filter(|b| is_ladder(b)).collect();
        let rate = |list: &[&Value]| {
            let w = list.iter().filter(|b| s(&b["r"]) == "win").count() as i64;
            let l = list.iter().filter(|b| s(&b["r"]) == "loss").count() as i64;
            json!({"w": w, "l": l, "rate": pct(w, w + l)})
        };
        pl["wr"] = json!({"ranked": rate(&ranked), "ladder": rate(&ladder)});
        let last = |mut v: Vec<Value>, n: usize| v.split_off(v.len().saturating_sub(n));
        pl["wrLog"] = json!({"day": last(wr_buckets(&mine, day_key), 62), "week": last(wr_buckets(&mine, week_key), 12), "month": wr_buckets(&mine, month_key)});
        pl["mapsRanked"] = top40(&ranked);
        pl["mapsLadder"] = top40(&ladder);
    }
    // taux de victoire mensuels, conservés au-delà des 60 jours
    let wr_old = load_store(&api, &wr_url, "points", "WINRATE_FILE").await?;
    let mut wr_map = std::collections::BTreeMap::<String, Obj>::new();
    for x in &wr_old {
        wr_map.insert(s(&x["k"]).to_string(), x["p"].as_object().cloned().unwrap_or_default());
    }
    for pl in &players {
        for mb in arr(&pl["wrLog"]["month"]) {
            wr_map.entry(s(&mb["k"]).to_string()).or_default().insert(s(&pl["tag"]).to_string(), json!({"rw": mb["rw"], "rl": mb["rl"], "lw": mb["lw"], "ll": mb["ll"]}));
        }
    }
    let mut wr_points: Vec<Value> = wr_map.into_iter().map(|(k, p)| json!({"k": k, "p": p})).collect();
    let wr_points = wr_points.split_off(wr_points.len().saturating_sub(24));
    for pl in &mut players {
        let tag = s(&pl["tag"]).to_string();
        let month: Vec<Value> = wr_points
            .iter()
            .map(|x| {
                let mut o = Obj::new();
                o.insert("k".into(), x["k"].clone());
                match x["p"][tag.as_str()].as_object() {
                    Some(m) => o.extend(m.clone()),
                    None => o.extend(["rw", "rl", "lw", "ll"].map(|k| (k.to_string(), json!(0)))),
                }
                Value::Object(o)
            })
            .filter(|mb| ["rw", "rl", "lw", "ll"].iter().map(|k| i(&mb[*k])).sum::<i64>() > 0)
            .collect();
        pl["wrLog"]["month"] = Value::Array(month);
    }

    let updated = iso(now_ms());
    let mut out = Obj::new();
    out.insert("updatedAt".into(), json!(updated));
    out.insert("players".into(), Value::Array(players));
    out.insert("failed".into(), json!(failed));
    out.insert("failures".into(), Value::Array(failures));
    if !failed.is_empty() {
        out.insert("partial".into(), json!(true));
    }
    out.insert("clubs".into(), Value::Object(clubs));
    out.insert("rotation".into(), Value::Array(rotation));
    out.insert("boards".into(), Value::Object(boards));
    out.insert("brawlerBoards".into(), Value::Object(brawler_boards));
    out.insert("allBrawlers".into(), Value::Array(all_brawlers));
    out.insert("team".into(), team);
    out.insert("tracked".into(), tracked);
    let mut out = Value::Object(out);

    if let Some(dir) = Path::new(&out_file).parent() {
        tokio::fs::create_dir_all(dir).await.map_err(|e| e.to_string())?;
    }
    write(&out_file, pretty(&out)).await?;
    let mut p = Obj::new();
    for pl in arr(&out["players"]) {
        let mut x = Obj::new();
        copy(&mut x, "tr", pl, "trophies");
        let elo = &pl["ranked"]["rankedElo"];
        x.insert("elo".into(), if elo.is_number() { elo.clone() } else { Value::Null });
        if truthy(&pl["alts"]) {
            x.insert("m".into(), json!(1));
        }
        p.insert(s(&pl["tag"]).to_string(), Value::Object(x));
    }
    let pt = json!({"t": updated, "p": p});
    // joueur fraîchement fusionné : ajouter les trophées du compte secondaire aux anciens points
    for pl in arr(&out["players"]).iter().filter(|p| truthy(&p["alts"])) {
        let tag = s(&pl["tag"]);
        let add: i64 = arr(&pl["alts"]).iter().map(|a| i(&a["trophies"])).sum();
        for q in &mut history {
            let Some(e) = q.get_mut("p").and_then(|p| p.get_mut(tag)).and_then(Value::as_object_mut) else { continue };
            if !e.get("m").is_some_and(truthy) && e.get("tr").is_some_and(Value::is_number) {
                let tr = i(&e["tr"]) + add;
                e.insert("tr".into(), json!(tr));
                e.insert("m".into(), json!(1));
            }
        }
    }
    history.push(pt);
    let points = thin(history);
    for pl in out["players"].as_array_mut().expect("players") {
        let mine: Vec<&Value> = store.iter().filter(|b| b["g"] == pl["tag"]).collect();
        let week = week_summary(s(&pl["tag"]), &mine, &points, now);
        pl["week"] = week;
    }
    write(&out_file, pretty(&out)).await?;
    write(&bat_out, json!({"updatedAt": updated, "battles": store}).to_string()).await?;
    println!("Battles: {} saved ({in_run} in this run's logs)", store.len());
    let teams = store.iter().filter(|b| truthy(&b["e"])).count();
    let maps: HashSet<i64> = store.iter().filter_map(|b| b["id"].as_i64()).collect();
    let events = arr(&out["rotation"]);
    println!("Teams: {teams} battles with both teams | Events: {} active, {} on a map already played", events.len(), events.iter().filter(|e| e["mapId"].as_i64().is_some_and(|m| maps.contains(&m))).count());
    notify::notify(&api.http, &out, &points).await;
    let n_points = points.len();
    write(&hist_out, json!({"updatedAt": updated, "points": points}).to_string()).await?;
    write(&wr_out, json!({"updatedAt": updated, "points": wr_points}).to_string()).await?;
    let saved: Vec<String> = tags
        .iter()
        .map(|t| format!("{t}: {} points, {} battles", points.iter().filter(|q| truthy(&q["p"][t.as_str()])).count(), store.iter().filter(|b| b["g"] == json!(t)).count()))
        .collect();
    println!("History: {n_points} points ({})", saved.join(" | "));
    let tail = if failed.is_empty() { String::new() } else { format!(", failed: {}", failed.join(", ")) };
    println!("Wrote {out_file} with {} players{tail}", arr(&out["players"]).len());
    Ok(())
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("validate") {
        std::process::exit(validate::validate(args.get(1).map_or("site", String::as_str)));
    }
    if let Err(e) = run().await {
        eprintln!("{e}");
        std::process::exit(1);
    }
}
