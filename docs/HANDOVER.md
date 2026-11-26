# OVN PMO Dashboard – Technical handover (2026-11-26)

Public repo: contains code and sample data only. Contract terms, Drive links and the CSV links are kept out of this repo on purpose (the private session note in the owner's Drive has them).

## 1. What runs where

```
Google Sheets (owner's Drive, private)
  01-01 Master Plan v0.2 · 01-03 RAID · 01-04 Weekly Actions · 02-01 Improvement Dashboard
  02-02 Effect Analysis · 03-01 New Themes · 04-02 Decision & Action Log · 05-02 Deliverable Register
     └─ each has a "99_export" tab (sheetId / gid = 990099): ISO dates, plain numbers, English keys
          └─ File ▸ Share ▸ Publish to web ▸ that tab only ▸ CSV
               └─ 8 links stored ONLY in repo secret SHEETS_CONFIG (JSON)
                    └─ .github/workflows/deploy.yml (manual "Run workflow" / every push to main)
                         └─ scripts/sync.py → _site/data.json (+ web/*) → GitHub Pages
```

- Site: https://hirumatran.github.io/ovnpmo/ – Pages source = **GitHub Actions** (not "deploy from branch": data.json is never committed).
- The page's **Sync** button opens the workflow; running it needs the owner's GitHub sign-in.
- If `SHEETS_CONFIG` is missing, the build ships `web/data.sample.json`.
- `data.sample` = true whenever any row still contains the marker `例/VD` → grey banner on the page.

## 2. SHEETS_CONFIG keys

| Key | Source file | Export prefix | Dashboard data |
|---|---|---|---|
| plan | 01-01 Master Plan | `t_` tasks · `m_` meta · `h_` holidays | tasks, meta, holidays |
| raid | 01-03 Issue & Risk Register | `r_` risks · `i_` issues | risks, issues |
| wact | 01-04 Weekly Action List | `w_` | weekly_actions |
| imp | 02-01 Improvement Dashboard | `p_` | improvements |
| eff | 02-02 Improvement Effect Analysis | `e_` | effects |
| new | 03-01 New Improvement Themes | `n_` | new_themes |
| dlog | 04-02 Decision & Action Log | `d_` decisions · `a_` actions | decisions, board_actions |
| fmt | 05-02 Standard Format / Deliverable Register | `f_` | deliverables |

Format: `{"plan":"<csv url>","raid":"...","wact":"...","imp":"...","eff":"...","new":"...","dlog":"...","fmt":"..."}`

## 3. 99_export tab rules (how to add or change a column)

- Row 1 = headers `<prefix>_<name>`; row 2 = one `ARRAYFORMULA` per column reading rows 6–300 (01-01 schedule: rows 8–67).
- Dates: `TEXT(x,"yyyy-mm-dd")`; numbers: `IFERROR(TO_PURE_NUMBER(x),"")`; text: `TO_TEXT(x)`; blank when the row's ID column is blank.
- Blocks in one tab are separated by a `_sepN` column; `sync.py` splits by prefix and keeps rows with an ID plus at least one more value (note rows are skipped).
- Spreadsheets are set to locale **ja_JP** (comma separators). When writing formulas through the API, set the locale in a **separate earlier call**, or they parse as #ERROR!.
- Status text is mapped by its first 2 characters: 未着→not_started, 進行→in_progress, 遅延→delayed, 完了→done, 保留→on_hold.

To add a new source: add the export tab → publish CSV → add a key to `KEYS` and a parser block in `scripts/sync.py` → add the key to `SHEETS_CONFIG` → render it in `web/app.js`.

## 4. 01-01 Master Plan v0.2 logic (source of the schedule)

- `00_設定`: B6 start date (input) · B7 contract months · B8 contract end `=EDATE(B6,B7)-1` · B9 horizon 2027-12-31 · B10 Gantt start (Monday).
- `01_スケジュール` (rows 8–67): predecessor (one only; use the latest-finishing one), lag and duration in working days → forecast `WORKDAY` from holidays tab; baseline L–M = forecast until locked at G1 (paste values); variance = (actual or forecast end) − baseline end.
- `03_祝日`: A6:A105 holiday dates (Mon–Fri working week; Sat/Sun excluded automatically). Prefilled 2027 VN dates are public-sector schedule – replace with the OVNC company calendar.
- Gates G0–G5 are placeholders until OVNC's own stage-gate process is known; `HO` = PMO handover milestone at contract end.

## 5. Dashboard (web/)

| File | Role |
|---|---|
| `index.html` | Shell: header, language switch (JA/VI/EN), Sync, PDF, tab bar |
| `i18n.js` | All UI text, governance/KPI tables, About content, contact (email + LinkedIn only) |
| `app.js` | Hash routing `#main #pm #ci #kaizen #opex #pmo #about`; KPIs, BOD alerts, weekly Gantt, milestones, critical path, tables, Kaizen matrix |
| `style.css` | Olympus-style tokens: blue #001C71, yellow #EAA100 (thin rules/markers only), greys, 2px radius; print = A3 landscape, open tab only |
| `data.sample.json` | Sample data (with a demo +14-day slip on 3.1 → chain) |

Rules used by the page:
- Critical path = predecessor chain back from the latest-finishing task (excluding HO).
- BOD alerts: gate slip (≥10 days = high), delayed critical task, risk score ≥15, overdue action (≥14 days = high), delayed improvement theme, contract end ≤30 days with HO open.
- EN view shows the Vietnamese sheet text where no English text exists.

Local preview: `python3 -m http.server -d web 8000` → http://localhost:8000

## 6. Open technical items

- [ ] Replace `例/VD` sample rows with OVNC data (banner disappears automatically).
- [ ] Set the real start date in 01-01 `00_設定`!B6 once the contract start is confirmed (currently a test value, 2027-01-01).
- [ ] Load the OVNC 2026–2027 company calendar into 01-01 `03_祝日`.
- [ ] Rename G0–G5 to OVNC's stage-gate names.
- [ ] Optional: enable the weekday auto-sync cron in `deploy.yml`.
- [ ] Optional: add English task-name columns if EN view is used by management.
- [ ] Keep an eye on GitHub Action major versions (checkout v4, setup-python v5, configure-pages v5, upload-pages-artifact v3, deploy-pages v4).
