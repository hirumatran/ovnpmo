#!/usr/bin/env python3
"""Fetch the published '99_export' CSV tabs and build data.json for the dashboard.

Sources (keys of the SHEETS_CONFIG secret, a JSON object of published-CSV URLs):
  plan  01-01 Project Master Plan      -> tasks, meta, holidays
  raid  01-03 Issue & Risk Register    -> risks, issues
  dlog  04-02 Decision & Action Log    -> decisions, board actions
  imp   02-01 Improvement Dashboard    -> improvement themes
  wact  01-04 Weekly Action List       -> weekly actions
  eff   02-02 Improvement Effect       -> effect analysis
  new   03-01 New Kaizen Themes        -> new themes
  fmt   05-02 Standard Format Register -> deliverable register

Usage:
  SHEETS_CONFIG='{"plan":"https://...output=csv", ...}' python scripts/sync.py --out _site/data.json
  python scripts/sync.py --local sample --out web/data.sample.json   # build from local CSV files
If SHEETS_CONFIG is empty and --local is not given, the bundled sample data is copied.
"""
import argparse, csv, io, json, os, shutil, sys, urllib.request
from datetime import datetime, timedelta, timezone

ICT = timezone(timedelta(hours=7))
KEYS = ["plan", "raid", "dlog", "imp", "wact", "eff", "new", "fmt"]
STATUS = {"未着": "not_started", "進行": "in_progress", "遅延": "delayed", "完了": "done", "保留": "on_hold"}


def status_code(s):
    s = (s or "").strip()
    return STATUS.get(s[:2], "not_started" if not s else "other")


def num(v):
    v = (v or "").strip().replace(",", "")
    if v == "":
        return None
    try:
        f = float(v)
        return int(f) if f.is_integer() else round(f, 4)
    except ValueError:
        return None


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "ovnpmo-sync"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8-sig")


def blocks(text):
    """Split a 99_export CSV into {prefix: [row dicts]} using the 'x_' column prefixes; rows need a non-empty id/key."""
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        return {}
    head = rows[0]
    out = {}
    for ci, h in enumerate(head):
        if "_" not in h or h.startswith("_sep"):
            continue
        p, name = h.split("_", 1)
        out.setdefault(p, []).append((ci, name))
    res = {}
    for p, cols in out.items():
        items = []
        for r in rows[1:]:
            d = {name: (r[ci].strip() if ci < len(r) else "") for ci, name in cols}
            if p == "m" or (d.get(cols[0][1]) and sum(1 for v in d.values() if v) >= 2):  # skip note-only rows
                items.append(d)
        res[p] = items
    return res


def build(src):
    """src: {key: csv_text}. Returns the dashboard data dict."""
    data = {"generated_at": datetime.now(ICT).isoformat(timespec="minutes"), "sample": False,
            "meta": {}, "tasks": [], "holidays": [], "risks": [], "issues": [], "decisions": [],
            "board_actions": [], "improvements": [], "weekly_actions": [], "effects": [], "new_themes": [],
            "deliverables": [], "sources": sorted(src)}
    if "plan" in src:
        b = blocks(src["plan"])
        m = (b.get("m") or [{}])[0]
        data["meta"] = {"start": m.get("start"), "contract_months": num(m.get("contract_months")),
                        "contract_end": m.get("contract_end"), "horizon": m.get("horizon"), "gantt_start": m.get("gantt_start")}
        for t in b.get("t", []):
            data["tasks"].append({
                "wbs": t["wbs"], "ws": t.get("ws", ""), "ja": t.get("task_ja", ""), "vi": t.get("task_vi", ""),
                "pic": t.get("pic", ""), "pred": t.get("pred", ""), "lag": num(t.get("lag")) or 0, "dur": num(t.get("dur")) or 0,
                "fs": t.get("fs") or None, "fe": t.get("fe") or None, "bs": t.get("bs") or None, "be": t.get("be") or None,
                "as": t.get("as") or None, "ae": t.get("ae") or None, "var": num(t.get("var")) or 0,
                "gate": t.get("gate", ""), "status": status_code(t.get("status")), "pct": num(t.get("pct")) or 0,
                "in_contract": t.get("in_contract") == "○", "sample": "例/VD" in (t.get("task_ja", "") + t.get("wbs", ""))})
        data["holidays"] = [{"date": h["date"], "ja": h.get("ja", ""), "vi": h.get("vi", "")} for h in b.get("h", []) if h.get("date")]
    if "raid" in src:
        b = blocks(src["raid"])
        for r in b.get("r", []):
            data["risks"].append({"id": r["id"], "date": r.get("date"), "ws": r.get("ws", ""), "desc": r.get("desc", ""),
                                  "impact": r.get("impact", ""), "p": num(r.get("p")), "i": num(r.get("i")), "score": num(r.get("score")),
                                  "response": r.get("response", ""), "pic": r.get("pic", ""), "due": r.get("due") or None,
                                  "status": status_code(r.get("status"))})
        for r in b.get("i", []):
            data["issues"].append({"id": r["id"], "date": r.get("date"), "ws": r.get("ws", ""), "desc": r.get("desc", ""),
                                   "action": r.get("action", ""), "pic": r.get("pic", ""), "due": r.get("due") or None,
                                   "status": status_code(r.get("status")), "overdue": num(r.get("overdue")) or 0})
    if "dlog" in src:
        b = blocks(src["dlog"])
        data["decisions"] = [{"id": r["id"], "date": r.get("date"), "meeting": r.get("meeting", ""), "topic": r.get("topic", ""),
                              "decision": r.get("decision", ""), "by": r.get("by", ""), "actions": r.get("actions", "")} for r in b.get("d", [])]
        data["board_actions"] = [{"id": r["id"], "did": r.get("did", ""), "action": r.get("action", ""), "pic": r.get("pic", ""),
                                  "due": r.get("due") or None, "status": status_code(r.get("status")), "overdue": num(r.get("overdue")) or 0,
                                  "closed": r.get("closed") or None} for r in b.get("a", [])]
    if "imp" in src:
        b = blocks(src["imp"])
        data["improvements"] = [{"id": r["id"], "theme": r.get("theme", ""), "area": r.get("area", ""), "owner": r.get("owner", ""),
                                 "target": r.get("target") or None, "stage": r.get("stage", ""), "kpi": r.get("kpi", ""),
                                 "base": num(r.get("base")), "tgt": num(r.get("tgt")), "act": num(r.get("act")), "ach": num(r.get("ach")),
                                 "status": status_code(r.get("status")), "cause": r.get("cause", ""), "cm": r.get("cm", ""),
                                 "effect": num(r.get("effect")) or 0} for r in b.get("p", [])]
    if "wact" in src:
        b = blocks(src["wact"])
        data["weekly_actions"] = [{"id": r["id"], "date": r.get("date"), "meeting": r.get("meeting", ""), "ws": r.get("ws", ""),
                                   "ja": r.get("ja", ""), "vi": r.get("vi", ""), "pic": r.get("pic", ""), "due": r.get("due") or None,
                                   "status": status_code(r.get("status")), "overdue": num(r.get("overdue")) or 0,
                                   "closed": r.get("closed") or None, "link": r.get("link", "")} for r in b.get("w", [])]
    if "eff" in src:
        b = blocks(src["eff"])
        data["effects"] = [{"id": r["id"], "kpi": r.get("kpi", ""), "unit": r.get("unit", ""), "before": num(r.get("before")),
                            "after": num(r.get("after")), "rate": num(r.get("rate")), "period": r.get("period", ""),
                            "volume": num(r.get("volume")), "unitcost": num(r.get("unitcost")), "annual": num(r.get("annual")),
                            "onetime": num(r.get("onetime")), "payback": num(r.get("payback")), "source": r.get("source", "")}
                           for r in b.get("e", [])]
    if "new" in src:
        b = blocks(src["new"])
        data["new_themes"] = [{"id": r["id"], "date": r.get("date") or None, "source": r.get("source", ""), "area": r.get("area", ""),
                               "problem": r.get("problem", ""), "idea": r.get("idea", ""), "effect": r.get("effect", ""),
                               "value": num(r.get("value")), "impact": num(r.get("impact")), "feas": num(r.get("feas")),
                               "effort": num(r.get("effort")), "score": num(r.get("score")), "group": r.get("group", ""),
                               "proposer": r.get("proposer", ""), "decision": r.get("decision", "")} for r in b.get("n", [])]
    if "fmt" in src:
        b = blocks(src["fmt"])
        data["deliverables"] = [{"docno": r["docno"], "ja": r.get("ja", ""), "vi": r.get("vi", ""), "purpose": r.get("purpose", ""),
                                 "type": r.get("type", ""), "freq": r.get("freq", ""), "owner": r.get("owner", ""),
                                 "folder": (r.get("folder", "") or "")[:2], "ver": r.get("ver", ""), "status": r.get("status", ""),
                                 "file": r.get("file", "")} for r in b.get("f", [])]
    data["sample"] = any(t.get("sample") for t in data["tasks"])
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--local", help="folder with plan.csv, raid.csv, ... (offline build)")
    ap.add_argument("--fallback", default=os.path.join(os.path.dirname(__file__), "..", "web", "data.sample.json"))
    a = ap.parse_args()
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    src = {}
    if a.local:
        for k in KEYS:
            p = os.path.join(a.local, k + ".csv")
            if os.path.exists(p):
                src[k] = open(p, encoding="utf-8-sig").read()
    else:
        cfg = os.environ.get("SHEETS_CONFIG", "").strip()
        if not cfg:
            print("SHEETS_CONFIG not set -> using sample data", file=sys.stderr)
            shutil.copy(a.fallback, a.out)
            return
        urls = json.loads(cfg)
        for k in KEYS:
            if urls.get(k):
                try:
                    src[k] = fetch(urls[k])
                    print(f"fetched {k}: {len(src[k])} bytes")  # never print the URL
                except Exception as e:  # keep going with the other sources
                    print(f"ERROR fetching {k}: {type(e).__name__}", file=sys.stderr)
    data = build(src)
    json.dump(data, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"wrote {a.out}: " + ", ".join(f"{k}={len(v)}" for k, v in data.items() if isinstance(v, list) and k != 'sources'))


if __name__ == "__main__":
    main()
