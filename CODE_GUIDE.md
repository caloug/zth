# How the ZTH code works

Read this first, then open the files. Each one now has comments explaining its parts.

## The idea

```
Brawl Stars API ──> scripts/update.mjs ──> site/*.json ──> website (and Android app)
                    (run by GitHub)             │
                          │                     └──> Discord bot (bot/worker.js)
                          └──> Discord messages (scripts/notify.mjs)
```

There is no database and no server of your own for the stats. GitHub runs a script,
the script writes JSON files, and the website reads them.

## Reading order

| # | File | What it does |
|---|------|--------------|
| 1 | `players.json` | The accounts to follow (tags without `#`). `alts` adds a second account into a main one |
| 2 | `.github/workflows/update.yml` | When and how the update runs |
| 3 | `scripts/update.mjs` | Fetches and computes the stats |
| 4 | `scripts/validate.mjs` | Blocks publishing broken files |
| 5 | `site/index.html` | The page: empty boxes waiting for data |
| 6 | `site/assets/js/app.js` | Fills the boxes. Biggest file, split into 12 numbered sections |
| 7 | `site/assets/js/fx.js` | Visual effects only |
| 8 | `site/sw.js` | Offline support and updates |
| 9 | `scripts/notify.mjs` | Discord notifications |
| 10 | `bot/` | Discord slash commands (Cloudflare Worker) |
| 11 | `android/` | The app: the website in a full-screen window |
| 12 | `tests/` | Automatic checks |

`site/assets/css/` holds six style files loaded in order. Later ones override earlier
ones, so `noir.css` (the last) decides the current look.

## Data files (written into `site/`)

- `data.json`: everything about each player right now
- `history.json`: trophies and ranked points over time
- `battles.json`: the last 60 days of battles
- `winrate.json`: monthly win rates
- `notify-state.json`: what Discord was already told

## Changing things

- Add or swap an account: edit `players.json`, and the player list in `bot/register.js`.
  The photos on the home screen are matched by tag in `app.js` (`SQUAD_PHOTO`).
- After changing the site, raise `BUILD` in both `app.js` and `sw.js`.
- Run the tests: `node --test "tests/*.test.mjs"`
- Never write a key or password in the code. They are GitHub or Cloudflare secrets.
