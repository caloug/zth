//! Calculs sur les combats, les profils et l'historique.
use crate::util::*;
use serde_json::{json, Value};

pub fn color(c: &Value) -> Value {
    match c.as_str() {
        Some(c) if c.len() == 10 && c[..2].eq_ignore_ascii_case("0x") && c[2..].bytes().all(|b| b.is_ascii_hexdigit()) => json!(format!("#{}", &c[4..])),
        _ => Value::Null,
    }
}

pub fn battle_result(item: &Value) -> &'static str {
    let b = &item["battle"];
    if truthy(&b["result"]) {
        return match s(&b["result"]) {
            "victory" => "win",
            "defeat" => "loss",
            _ => "draw",
        };
    }
    if let Some(rank) = b["rank"].as_f64() {
        let mode = [&b["mode"], &item["event"]["mode"]].iter().find(|v| truthy(v)).map(|v| s(v)).unwrap_or("").to_lowercase();
        let cut = if mode.contains("duo") || mode.contains("trio") { 2.0 } else { 4.0 };
        return if rank <= cut { "win" } else { "loss" };
    }
    "other"
}

pub fn find_me<'a>(item: &'a Value, tag: &str) -> Option<&'a Value> {
    let b = &item["battle"];
    let want = format!("#{tag}");
    arr(&b["teams"])
        .iter()
        .flat_map(|t| if t.is_array() { arr(t).iter().collect::<Vec<_>>() } else { vec![t] })
        .chain(arr(&b["players"]))
        .find(|p| s(&p["tag"]).to_uppercase() == want)
}

/// Les brawlers des deux camps, moi exclu : (alliés, adversaires). Seulement pour les matchs à deux équipes complètes.
/// Le site est public : on garde les brawlers, jamais les noms ni les tags des autres joueurs.
pub fn lineup(item: &Value, tag: &str) -> Option<(Vec<i64>, Vec<i64>)> {
    let teams = arr(&item["battle"]["teams"]);
    if teams.len() != 2 {
        return None;
    }
    let want = format!("#{tag}");
    let is_me = |p: &Value| s(&p["tag"]).to_uppercase() == want;
    let mine = teams.iter().position(|t| arr(t).iter().any(is_me))?;
    let ids = |t: &Value| arr(t).iter().filter(|p| !is_me(p)).map(|p| p["brawler"]["id"].as_i64()).collect::<Option<Vec<i64>>>();
    let (ally, enemy) = (ids(&teams[mine])?, ids(&teams[1 - mine])?);
    // une équipe incomplète ne doit pas passer pour une petite équipe
    (!enemy.is_empty() && ally.len() + 1 == enemy.len()).then_some((ally, enemy))
}

/// Garde tout sur 48 h, puis 1 point par heure (30 jours), puis 1 par jour (400 jours).
pub fn thin(points: Vec<Value>) -> Vec<Value> {
    const H: i64 = 3_600_000;
    const D: i64 = 24 * H;
    let now = now_ms();
    let time = |p: &Value| parse_ms(s(&p["t"])).unwrap_or(0);
    let mut sorted = points;
    sorted.sort_by_key(time);
    let mut keep: Vec<(String, Value)> = Vec::new();
    let mut at = std::collections::HashMap::new();
    for pt in sorted {
        let age = now - time(&pt);
        if age > 400 * D {
            continue;
        }
        let t = s(&pt["t"]);
        let key = if age <= 48 * H {
            format!("r{t}")
        } else if age <= 30 * D {
            format!("h{}", t.get(..13).unwrap_or(t))
        } else {
            format!("d{}", t.get(..10).unwrap_or(t))
        };
        match at.get(&key) {
            Some(&n) => keep[n] = (key, pt),
            None => {
                at.insert(key.clone(), keep.len());
                keep.push((key, pt));
            }
        }
    }
    let mut out: Vec<Value> = keep.into_iter().map(|(_, p)| p).collect();
    out.sort_by_key(time);
    out
}

// ---- fusion des comptes secondaires ----
fn uniq_by_id(a: &Value, b: &Value) -> Value {
    let mut out: Vec<Value> = Vec::new();
    for x in arr(a).iter().chain(arr(b)) {
        if truthy(x) && !out.iter().any(|y| y["id"] == x["id"]) {
            out.push(x.clone());
        }
    }
    Value::Array(out)
}
fn merge_brawlers(a: &[Value], b: &[Value]) -> Vec<Value> {
    let mut m: Vec<Value> = a.to_vec();
    for y in b {
        let Some(x) = m.iter_mut().find(|x| x["id"] == y["id"]) else {
            m.push(y.clone());
            continue;
        };
        for k in ["power", "rank", "currentWinStreak", "maxWinStreak"] {
            x[k] = json!(i(&x[k]).max(i(&y[k])));
        }
        for k in ["trophies", "highestTrophies", "prestigeLevel"] {
            x[k] = json!(i(&x[k]) + i(&y[k]));
        }
        for k in ["starPowers", "gadgets", "gears", "hyperCharges"] {
            x[k] = uniq_by_id(&x[k], &y[k]);
        }
    }
    m
}
pub fn merge_profiles(main: &Value, alts: &[Value]) -> Value {
    let all: Vec<&Value> = std::iter::once(main).chain(alts).collect();
    let mut out = main.clone();
    let brawlers = alts.iter().fold(arr(&main["brawlers"]).to_vec(), |acc, q| merge_brawlers(&acc, arr(&q["brawlers"])));
    out["brawlers"] = Value::Array(brawlers);
    for k in ["trophies", "highestTrophies", "3vs3Victories", "soloVictories", "duoVictories", "expPoints", "totalPrestigeLevel"] {
        if all.iter().any(|q| q[k].is_number()) {
            out[k] = json!(all.iter().map(|q| i(&q[k])).sum::<i64>());
        }
    }
    out["expLevel"] = json!(all.iter().map(|q| i(&q["expLevel"])).max().unwrap_or(0));
    out
}

// ---- taux de victoire ----
pub fn is_ranked(b: &Value) -> bool {
    matches!(s(&b["ty"]), "soloRanked" | "teamRanked")
}
pub fn is_ladder(b: &Value) -> bool {
    s(&b["ty"]) == "ranked"
}
fn decided(b: &Value) -> bool {
    matches!(s(&b["r"]), "win" | "loss")
}

pub fn wr_buckets(mine: &[&Value], key: fn(&str) -> String) -> Vec<Value> {
    let mut m = std::collections::BTreeMap::<String, [i64; 4]>::new();
    for b in mine.iter().filter(|b| decided(b) && (is_ranked(b) || is_ladder(b))) {
        let o = m.entry(key(s(&b["t"]))).or_default();
        let idx = if is_ranked(b) { 0 } else { 2 } + usize::from(s(&b["r"]) != "win");
        o[idx] += 1;
    }
    m.into_iter().map(|(k, [rw, rl, lw, ll])| json!({"k": k, "rw": rw, "rl": rl, "lw": lw, "ll": ll})).collect()
}

fn map_key(b: &Value) -> Option<String> {
    [&b["id"], &b["mp"]].iter().find(|v| truthy(v)).map(|v| v.to_string())
}

pub fn map_stats(bs: &[&Value]) -> Vec<Value> {
    struct M<'a> {
        first: &'a Value,
        n: i64,
        w: i64,
        l: i64,
    }
    let mut at = std::collections::HashMap::new();
    let mut list: Vec<M> = Vec::new();
    for b in bs {
        let Some(k) = map_key(b) else { continue };
        let n = *at.entry(k).or_insert_with(|| {
            list.push(M { first: b, n: 0, w: 0, l: 0 });
            list.len() - 1
        });
        let x = &mut list[n];
        x.n += 1;
        x.w += i64::from(s(&b["r"]) == "win");
        x.l += i64::from(s(&b["r"]) == "loss");
    }
    list.sort_by_key(|x| std::cmp::Reverse(x.n));
    list.into_iter()
        .map(|x| {
            let b = x.first;
            let mut o = Obj::new();
            o.insert("mapId".into(), or_null(&b["id"]));
            copy(&mut o, "map", b, "mp");
            copy(&mut o, "mode", b, "m");
            o.insert("modeId".into(), b["mi"].clone());
            o.insert("n".into(), json!(x.n));
            o.insert("w".into(), json!(x.w));
            o.insert("l".into(), json!(x.l));
            o.insert("wr".into(), pct(x.w, x.w + x.l));
            Value::Object(o)
        })
        .collect()
}

/// Meilleur brawler par map (au moins 3 parties décidées).
pub fn map_brawler(mine: &[&Value]) -> Vec<Value> {
    struct Br<'a> {
        first: &'a Value,
        w: i64,
        l: i64,
    }
    struct M<'a> {
        first: &'a Value,
        n: i64,
        br: Vec<(String, Br<'a>)>,
    }
    let mut at = std::collections::HashMap::new();
    let mut maps: Vec<M> = Vec::new();
    for b in mine {
        if !truthy(&b["b"]) {
            continue;
        }
        let Some(k) = map_key(b) else { continue };
        let n = *at.entry(k).or_insert_with(|| {
            maps.push(M { first: b, n: 0, br: Vec::new() });
            maps.len() - 1
        });
        let mm = &mut maps[n];
        mm.n += 1;
        let name = s(&b["b"]).to_string();
        let pos = mm.br.iter().position(|(k, _)| *k == name).unwrap_or_else(|| {
            mm.br.push((name, Br { first: b, w: 0, l: 0 }));
            mm.br.len() - 1
        });
        let br = &mut mm.br[pos].1;
        br.w += i64::from(s(&b["r"]) == "win");
        br.l += i64::from(s(&b["r"]) == "loss");
    }
    maps.sort_by_key(|m| std::cmp::Reverse(m.n));
    maps.into_iter()
        .filter_map(|mm| {
            let mut best: Vec<(i64, i64, &Br)> =
                mm.br.iter().map(|(_, v)| v).filter(|v| v.w + v.l >= 3).map(|v| (i(&pct(v.w, v.w + v.l)), v.w + v.l, v)).collect();
            best.sort_by_key(|x| (std::cmp::Reverse(x.0), std::cmp::Reverse(x.1)));
            let (wr, games, br) = best.into_iter().next()?;
            let m = mm.first;
            let mut o = Obj::new();
            copy(&mut o, "map", m, "mp");
            o.insert("mapId".into(), or_null(&m["id"]));
            copy(&mut o, "mode", m, "m");
            o.insert("modeId".into(), m["mi"].clone());
            o.insert("n".into(), json!(mm.n));
            o.insert("brawler".into(), br.first["b"].clone());
            copy(&mut o, "brawlerId", br.first, "bi");
            o.insert("wr".into(), json!(wr));
            o.insert("games".into(), json!(games));
            Some(Value::Object(o))
        })
        .take(12)
        .collect()
}

pub fn week_summary(tag: &str, bs: &[&Value], history: &[Value], now: i64) -> Value {
    let from = now - 7 * 86_400_000;
    let recent = |b: &&Value| parse_ms(s(&b["t"])).is_some_and(|t| t >= from);
    let wk: Vec<&Value> = bs.iter().copied().filter(recent).collect();
    let dec = wk.iter().filter(|b| decided(b)).count() as i64;
    let wins = wk.iter().filter(|b| s(&b["r"]) == "win").count() as i64;
    let time = |q: &Value| parse_ms(s(&q["t"]));
    let mut pts: Vec<&Value> = history.iter().filter(|q| truthy(&q["p"][tag]) && time(q).is_some_and(|t| t >= from)).collect();
    pts.sort_by_key(|q| time(q));
    let (first, last) = (pts.first(), pts.last());
    let delta = |k: &str| -> Value {
        match (first, last) {
            (Some(f), Some(l)) if !f["p"][tag][k].is_null() && !l["p"][tag][k].is_null() => json!(i(&l["p"][tag][k]) - i(&f["p"][tag][k])),
            _ => Value::Null,
        }
    };
    let mut br: Vec<(String, &Value, i64, i64)> = Vec::new();
    for b in wk.iter().filter(|b| truthy(&b["b"])) {
        let name = s(&b["b"]).to_string();
        let pos = br.iter().position(|x| x.0 == name).unwrap_or_else(|| {
            br.push((name, b, 0, 0));
            br.len() - 1
        });
        br[pos].2 += 1;
        br[pos].3 += i64::from(s(&b["r"]) == "win");
    }
    br.sort_by_key(|x| (std::cmp::Reverse(x.2), std::cmp::Reverse(x.3)));
    let top = br.first().map(|(_, b, n, w)| {
        let mut o = Obj::new();
        o.insert("name".into(), b["b"].clone());
        copy(&mut o, "id", b, "bi");
        o.insert("n".into(), json!(n));
        o.insert("w".into(), json!(w));
        Value::Object(o)
    });
    let mut maps: Vec<Value> = map_stats(&wk).into_iter().filter(|x| !x["wr"].is_null() && i(&x["w"]) + i(&x["l"]) >= 3).collect();
    maps.sort_by_key(|x| (std::cmp::Reverse(i(&x["wr"])), std::cmp::Reverse(i(&x["n"]))));
    let tc: i64 = wk.iter().map(|b| i(&b["tc"])).sum();
    let mut trophies = delta("tr");
    if trophies.is_null() && !wk.is_empty() {
        trophies = json!(tc);
    }
    let days: std::collections::HashSet<String> = wk.iter().map(|b| day_key(s(&b["t"]))).collect();
    let mut o = Obj::new();
    match first {
        Some(f) => copy(&mut o, "since", f, "t"),
        None => {
            o.insert("since".into(), Value::Null);
        }
    }
    o.insert("battles".into(), json!(wk.len()));
    o.insert("wins".into(), json!(wins));
    o.insert("decided".into(), json!(dec));
    o.insert("winRate".into(), pct(wins, dec));
    o.insert("ranked".into(), json!(wk.iter().filter(|b| is_ranked(b)).count()));
    o.insert("trophies".into(), trophies);
    o.insert("elo".into(), delta("elo"));
    o.insert("brawler".into(), top.unwrap_or(Value::Null));
    o.insert("bestMap".into(), maps.into_iter().next().unwrap_or(Value::Null));
    o.insert("days".into(), json!(days.len()));
    Value::Object(o)
}
