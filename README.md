# OVN PMO – Master Schedule Dashboard

Interactive, view-only dashboard for the Olympus Vietnam OpEx PMO (JA / VI / EN, desktop + mobile, PDF export of the open tab).

Tabs: **Main** (executive overview) · **Project Management** (01) · **Continuous Improvement** (02) · **Kaizen New Items** (03) · **OpEx Management** (04) · **PMO Management** (05) · **About**. Each tab has its own link, e.g. `#pm`, `#ci`, `#kaizen`, `#opex`, `#pmo`, `#about`.

## How it works

```
Google Sheets (01-01, 01-03, 01-04, 02-01, 02-02, 03-01, 04-02, 05-02)
   └─ "99_export" tab in each file → File ▸ Share ▸ Publish to web ▸ CSV
        └─ links stored ONLY in the encrypted repo secret SHEETS_CONFIG
             └─ GitHub Action (Sync) → scripts/sync.py → data.json → GitHub Pages
```

- The repository holds **code and sample data only**. Real project data is fetched at build time and goes only into the published page.
- Viewers see what the page displays. They cannot see the CSV links or the source sheets.
- Anyone with the page URL can view the page, so put on the sheets only what may be shown.

## Update cycle

1. Update the Google Sheets as usual.
2. Open the dashboard → **Sync** (opens the GitHub Action) → **Run workflow** (you must be signed in to GitHub).
3. After about 1–2 minutes, reload the dashboard.

## One-time setup

See the setup steps in the project notes. In short:
1. Settings ▸ Pages ▸ Source: **GitHub Actions**.
2. Publish each file's `99_export` tab as CSV.
3. Settings ▸ Secrets and variables ▸ Actions ▸ New repository secret `SHEETS_CONFIG`:

```json
{"plan":"<01-01>","raid":"<01-03>","wact":"<01-04>","imp":"<02-01>","eff":"<02-02>","new":"<03-01>","dlog":"<04-02>","fmt":"<05-02>"}
```

## Files

| Path | Purpose |
|---|---|
| `web/` | Dashboard (index.html, app.js, i18n.js, style.css, data.sample.json) |
| `scripts/sync.py` | Fetches the CSVs and writes `data.json` (falls back to sample data if the secret is missing) |
| `.github/workflows/deploy.yml` | Sync + deploy to GitHub Pages (manual, on push, optional schedule) |

Local preview: `python3 -m http.server -d web 8000` → http://localhost:8000 (uses the sample data).
