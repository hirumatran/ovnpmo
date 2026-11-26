/* OVN PMO dashboard – tabs: Main, 01 PM, 02 CI, 03 Kaizen, 04 OpEx, 05 PMO, About.
   Reads data.json (built by scripts/sync.py in GitHub Actions); falls back to data.sample.json. */
(function () {
  "use strict";
  const CONFIG = { syncUrl: "https://github.com/hirumatran/ovnpmo/actions/workflows/deploy.yml", weekPx: 22 };
  const TABS = [["main", "main"], ["pm", "pm"], ["ci", "ci"], ["kz", "kaizen"], ["ox", "opex"], ["pmo", "pmo"], ["about", "about"]];
  const DAY = 86400000;
  let D = null, lang = "ja", tab = "main", critOnly = false;

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = () => I18N[lang] || I18N.ja;
  const T = (k, v) => { let s = L()[k]; if (s == null) s = I18N.ja[k]; if (s == null) s = k; if (v && typeof s === "string") for (const x in v) s = s.replace("{" + x + "}", v[x]); return s; };
  const pd = (s) => { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return y ? new Date(y, m - 1, d) : null; };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const days = (a, b) => Math.round((b - a) / DAY);
  const vnd = (n) => (n == null || n === "" ? "—" : Math.round(n).toLocaleString(lang === "vi" ? "vi-VN" : "en-US"));
  const pct = (n) => (n == null || n === "" ? "—" : Math.round(n * 100) + "%");
  function fd(s, withYear) {
    const d = typeof s === "string" ? pd(s) : s; if (!d) return "—";
    const y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate(), w = d.getDay();
    if (lang === "ja") return (withYear ? y + "年" : "") + m + "月" + dd + "日（" + I18N.ja.wd[w] + "）";
    if (lang === "vi") return I18N.vi.wd[w] + " " + String(dd).padStart(2, "0") + "/" + String(m).padStart(2, "0") + (withYear ? "/" + y : "");
    return I18N.en.wd[w] + " " + dd + " " + d.toLocaleString("en", { month: "short" }) + (withYear ? " " + y : "");
  }
  const pick = (s) => { const l = String(s || "").split("\n"); return lang === "ja" ? l[0] : (l[1] || l[0]); };
  const pickSlash = (s) => { const l = String(s || "").split("/"); return lang === "ja" ? l[0] : (l[1] || l[0]); };
  const pickJV = (o) => (lang === "ja" ? o.ja || o.vi : o.vi || o.ja);
  const st = (c) => '<span class="badge ' + esc(c) + '">' + esc(T("st")[c] || c) + "</span>";
  const open = (x) => x.status !== "done";
  const hashOf = (k) => TABS.find((x) => x[0] === k)[1];
  const tbl = (heads, rows, noHead) => rows.length
    ? '<div class="tbl"><table>' + (noHead ? "" : "<thead><tr>" + heads.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr></thead>") + "<tbody>" + rows.join("") + "</tbody></table></div>"
    : '<p class="cap">' + esc(T("none")) + "</p>";
  const td = (v, cls) => "<td" + (cls ? ' class="' + cls + '"' : "") + ">" + v + "</td>";
  const sec = (title, inner, cap, extra) => '<section class="sec"><h2><span class="chev">›</span><span>' + esc(title) + "</span>" + (extra || "") + "</h2>" + (cap ? '<p class="cap">' + esc(cap) + "</p>" : "") + inner + "</section>";
  const two = (a, b) => '<div class="two"><div>' + a + "</div><div>" + b + "</div></div>";
  const go = (k) => '<a class="more no-print" href="#' + hashOf(k) + '">' + esc(T("more")) + " ›</a>";
  const bar = (v) => '<span class="pbar"><i style="width:' + Math.max(0, Math.min(100, Math.round((v || 0) * 100))) + '%"></i></span>';
  function tiles(arr) {
    return '<section class="tiles">' + arr.map(([k, v, s, hot, link]) =>
      (link ? '<a class="tile' + (hot ? " hot" : "") + '" href="#' + hashOf(link) + '">' : '<div class="tile' + (hot ? " hot" : "") + '">') +
      '<div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s || "") + "</div>" + (link ? "</a>" : "</div>")).join("") + "</section>";
  }

  // ---------- derived ----------
  function critical() {
    const byW = Object.fromEntries(D.tasks.map((t) => [t.wbs, t]));
    const cand = D.tasks.filter((t) => t.wbs !== "HO" && t.fe);
    if (!cand.length) return new Set();
    let end = cand.reduce((a, b) => (pd(b.fe) > pd(a.fe) ? b : a));
    const set = new Set(); let g = 0;
    while (end && !set.has(end.wbs) && g++ < 500) { set.add(end.wbs); end = byW[end.pred]; }
    return set;
  }
  function allActions() {
    return D.weekly_actions.map((a) => ({ ...a, lvl: "weekly", text: pickJV(a) }))
      .concat(D.board_actions.map((a) => ({ ...a, lvl: "board", text: pick(a.action) })), D.issues.map((a) => ({ ...a, lvl: "weekly", text: pick(a.desc) })));
  }
  function stats() {
    const tk = D.tasks.filter((t) => t.dur > 0), tot = tk.reduce((s, t) => s + t.dur, 0);
    const gates = D.tasks.filter((t) => t.gate && open(t) && t.fe).sort((a, b) => pd(a.fe) - pd(b.fe));
    const acts = allActions(), od = acts.filter((a) => open(a) && (a.overdue || 0) > 0);
    const ach = D.improvements.map((p) => p.ach).filter((x) => x != null);
    return {
      crit: critical(), acts, od: od.length, onTime: acts.length ? 1 - od.length / acts.length : null,
      prog: tot ? tk.reduce((s, t) => s + t.dur * (t.status === "done" ? 1 : t.pct || 0), 0) / tot : 0,
      slip: Math.max(0, ...D.tasks.map((t) => t.var || 0)),
      delayed: D.tasks.filter((t) => open(t) && ((t.var || 0) > 0 || t.status === "delayed")).length,
      ng: gates.find((g) => pd(g.fe) >= today()) || gates[0],
      hr: D.risks.filter((r) => open(r) && (r.score || 0) >= 15).length,
      impDelayed: D.improvements.filter((p) => p.status === "delayed").length,
      avgAch: ach.length ? ach.reduce((a, b) => a + b, 0) / ach.length : null,
      effect: D.effects.reduce((s, e) => s + (e.annual || 0), 0),
      quick: D.new_themes.filter((n) => (n.group || "").startsWith("即実行")).length,
      drafts: D.deliverables.filter((d) => (d.status || "").startsWith("ドラフト")).length,
    };
  }
  function alertsList(S) {
    const A = [];
    D.tasks.forEach((t) => {
      if (!open(t) || !(t.var > 0)) return;
      if (t.gate) A.push([t.var >= 10 ? 2 : 1, T("aGate", { g: t.gate, n: t.var }), t.wbs, "pm"]);
      else if (S.crit.has(t.wbs)) A.push([2, T("aTask", { w: t.wbs, t: pickJV(t), n: t.var }), t.wbs, "pm"]);
    });
    D.risks.filter((r) => open(r) && (r.score || 0) >= 15).forEach((r) => A.push([2, T("aRisk", { id: r.id, s: r.score }) + " — " + pick(r.desc), r.ws, "pm"]));
    S.acts.filter((a) => open(a) && (a.overdue || 0) > 0).forEach((a) => A.push([a.overdue >= 14 ? 2 : 1, T("aAct", { id: a.id, n: a.overdue }) + " — " + a.text, T(a.lvl), "ox"]));
    D.improvements.filter((p) => p.status === "delayed").forEach((p) => A.push([1, T("aImp", { id: p.id }) + " — " + pick(p.theme) + (p.cause ? " / " + pick(p.cause) : ""), p.area, "ci"]));
    const ce = pd(D.meta.contract_end), ho = D.tasks.find((t) => t.wbs === "HO");
    if (ce && ho && open(ho) && days(today(), ce) <= 30) A.push([2, T("aContract", { d: fd(ce, true) }), "HO", "pmo"]);
    return A.sort((a, b) => b[0] - a[0]);
  }
  const alertsHTML = (A) => A.length
    ? A.map(([lv, txt, ref]) => '<div class="alert' + (lv === 2 ? " high" : "") + '"><span class="lv">' + esc(lv === 2 ? T("high") : T("mid")) + "</span><span>" + esc(txt) + '</span><span class="ref">' + esc(ref || "") + "</span></div>").join("")
    : '<p class="cap">' + esc(T("noAlerts")) + "</p>";

  // ---------- timeline (Gantt / milestones) ----------
  function scale() {
    const g0 = pd(D.meta.gantt_start) || pd(D.meta.start) || today();
    const g1 = pd(D.meta.horizon) || new Date(g0.getTime() + 365 * DAY);
    const nW = Math.max(1, Math.ceil((days(g0, g1) + 1) / 7)), px = CONFIG.weekPx / 7;
    return { g0, g1, nW, px, X: (d) => days(g0, d) * px, width: nW * CONFIG.weekPx, labW: window.innerWidth < 700 ? 190 : 430 };
  }
  function header(S, label) {
    let months = "", weeks = "";
    for (let w = 0; w < S.nW; w++) {
      const d = new Date(S.g0.getTime() + w * 7 * DAY);
      if ((w === 0 && d.getDate() <= 21) || (w > 0 && d.getDate() <= 7))
        months += '<span style="left:' + w * CONFIG.weekPx + 'px">' + (lang === "ja" ? d.getFullYear() + "年" + (d.getMonth() + 1) + "月" : String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear()) + "</span>";
      weeks += '<span style="left:' + w * CONFIG.weekPx + "px;width:" + CONFIG.weekPx + 'px">' + d.getDate() + "</span>";
    }
    const cs = pd(D.meta.start), ce = pd(D.meta.contract_end);
    const band = cs && ce ? '<b style="left:' + S.X(cs) + "px;width:" + (S.X(ce) - S.X(cs) + S.px) + 'px" title="' + esc(T("lgContract")) + '"></b>' : "";
    return '<div class="g-head"><div class="g-row"><div class="g-lab" style="width:' + S.labW + 'px">' + esc(label) + '</div><div class="g-tl" style="width:' + S.width + 'px"><div class="g-month">' + months + '</div><div class="g-week">' + weeks + '</div><div class="g-contract">' + band + "</div></div></div></div>";
  }
  function background(S) {
    let h = ""; const seen = new Set();
    D.holidays.forEach((x) => {
      const d = pd(x.date); if (!d || d < S.g0 || d > S.g1) return;
      const w = Math.floor(days(S.g0, d) / 7); if (seen.has(w)) return; seen.add(w);
      h += '<div class="g-hol" style="left:' + w * CONFIG.weekPx + "px;width:" + CONFIG.weekPx + 'px" title="' + esc(pickJV(x)) + '"></div>';
    });
    const t = today(); if (t >= S.g0 && t <= S.g1) h += '<div class="g-today" style="left:' + S.X(t) + 'px"></div>';
    return '<div class="g-bg" style="left:' + S.labW + "px;width:" + S.width + 'px">' + h + "</div>";
  }
  const legend = () => '<div class="legend">' + [
    ['<i style="width:16px;height:10px;background:#001C71"></i>', T("lgFc")], ['<i style="width:16px;height:4px;background:#A8A8A8"></i>', T("lgBl")],
    ['<i style="width:9px;height:9px;background:#001C71;transform:rotate(45deg)"></i>', T("lgMs")], ['<i style="width:2px;height:12px;background:#EAA100"></i>', T("lgToday")],
    ['<i style="width:14px;height:12px;background:#F2F2F2;border:1px solid #D6D6D6"></i>', T("lgHol")], ['<i style="width:16px;height:6px;background:#001C71"></i>', T("lgContract")],
    ['<i style="width:3px;height:12px;background:#EAA100"></i>', T("lgCrit")]].map(([i, l]) => "<span>" + i + esc(l) + "</span>").join("") + "</div>";
  function gantt(tasks, crit) {
    const S = scale();
    const rows = tasks.map((t) => {
      const fs = pd(t.fs), fe = pd(t.fe), bs = pd(t.bs), be = pd(t.be); let tl = "";
      if (t.dur > 0 && fs && fe) {
        if (bs && be) tl += '<div class="bar-bl" style="left:' + S.X(bs) + "px;width:" + Math.max(2, S.X(be) - S.X(bs) + S.px) + 'px"></div>';
        const p = t.status === "done" ? 1 : t.pct || 0;
        tl += '<div class="bar-fc" style="left:' + S.X(fs) + "px;width:" + Math.max(3, S.X(fe) - S.X(fs) + S.px) + 'px" title="' + esc(fd(fs, true) + " – " + fd(fe, true)) + '"><div class="pg" style="width:' + Math.round(p * 100) + '%"></div></div>';
      } else if (fs) {
        if (bs && +bs !== +fs) tl += '<div class="ms bl" style="left:' + (S.X(bs) - 5) + 'px"></div>';
        tl += '<div class="ms" style="left:' + (S.X(fs) - 6) + 'px" title="' + esc(fd(fs, true)) + '"></div>';
      }
      const v = t.var > 0 ? "+" + t.var : t.var < 0 ? String(t.var) : "";
      return '<div class="g-row' + (t.gate || t.wbs === "HO" ? " gate" : "") + (crit.has(t.wbs) ? " crit" : "") + '"><div class="g-lab" style="width:' + S.labW + 'px"><span class="w">' + esc(t.wbs) + '</span><span class="n" title="' + esc(pickJV(t)) + '">' + esc(pickJV(t)) + "</span>" +
        (S.labW > 300 ? '<span class="d">' + esc(t.dur > 0 ? fd(t.fs) + " → " + fd(t.fe) : "◆ " + fd(t.fs)) + "</span>" : "") + '<span class="vv">' + esc(v) + '</span></div><div class="g-tl" style="width:' + S.width + 'px">' + tl + "</div></div>";
    }).join("");
    return '<div class="gantt-scroll"><div class="g">' + header(S, T("hTask")) + '<div class="g-body">' + background(S) + rows + "</div></div></div>";
  }
  function milestones() {
    const S = scale();
    const rows = D.tasks.filter((t) => (t.gate || t.wbs === "HO" || t.dur === 0) && t.fs).map((t) => {
      const f = pd(t.fs), b = pd(t.bs); let h = "";
      if (b && +b !== +f) h += '<div class="link" style="left:' + Math.min(S.X(b), S.X(f)) + "px;width:" + Math.abs(S.X(f) - S.X(b)) + 'px"></div><div class="ms bl" style="left:' + (S.X(b) - 5) + 'px" title="' + esc(T("baseline") + " " + fd(b, true)) + '"></div>';
      h += '<div class="ms" style="left:' + (S.X(f) - 6) + 'px"></div><div class="lbl" style="left:' + (S.X(f) + 12) + 'px">' + esc(fd(f, true)) + (t.var > 0 ? " (+" + t.var + ")" : "") + "</div>";
      return '<div class="g-row"><div class="g-lab" style="width:' + S.labW + 'px"><span class="w">' + esc(t.gate || t.wbs) + '</span><span class="n">' + esc(pickJV(t)) + "</span>" + st(t.status) + '</div><div class="g-tl" style="width:' + S.width + 'px">' + h + "</div></div>";
    }).join("");
    return '<div class="ms-scroll"><div class="g mst">' + header(S, "") + '<div class="g-body">' + background(S) + rows + "</div></div></div>";
  }

  // ---------- shared tables ----------
  function delivTable(folder) {
    const list = D.deliverables.filter((d) => !folder || d.folder === folder);
    return tbl([T("hFile"), T("hDoc"), T("hName"), T("hType"), T("hFreq"), T("hVer"), T("hStatus")],
      list.map((d) => "<tr>" + td("<b>" + esc(d.file) + "</b>", "nowrap") + td(esc(d.docno), "nowrap") + td(esc(pickJV(d))) + td(esc(d.type)) + td(esc(pickSlash(d.freq))) + td(esc(d.ver)) + td('<span class="badge">' + esc(pickSlash(d.status)) + "</span>") + "</tr>"));
  }
  const riskTable = (list) => tbl([T("hId"), T("hDesc"), T("hScore"), T("hResp"), T("hPic"), T("hDue"), T("hStatus")],
    list.map((x) => "<tr>" + td(esc(x.id), "nowrap") + td(esc(pick(x.desc))) + td("<b>" + esc(x.score) + "</b>", "num") + td(esc(pick(x.response))) + td(esc(x.pic)) + td(esc(fd(x.due)), "nowrap") + td(st(x.status)) + "</tr>"));
  const actTable = (list) => tbl([T("hId"), T("hSrc"), T("hDesc"), T("hPic"), T("hDue"), T("hStatus"), T("hOver")],
    list.map((x) => "<tr>" + td(esc(x.id), "nowrap") + td(esc(T(x.lvl)), "nowrap") + td(esc(x.text)) + td(esc(x.pic)) + td(esc(fd(x.due)), "nowrap") + td(st(x.status)) + td(esc(x.overdue > 0 ? x.overdue : ""), "num") + "</tr>"));
  function critTable(crit) {
    const byW = Object.fromEntries(D.tasks.map((t) => [t.wbs, t]));
    const chain = D.tasks.filter((t) => crit.has(t.wbs)).sort((a, b) => pd(a.fs) - pd(b.fs));
    const deps = D.tasks.filter((t) => t.pred && byW[t.pred]).map((t) => "<tr>" + td((crit.has(t.wbs) && crit.has(t.pred) ? "<span class=crit-mark></span>" : "") + esc(t.pred) + " → " + esc(t.wbs), "nowrap") +
      td(esc(pickJV(byW[t.pred])) + " → " + esc(pickJV(t))) + td(esc(fd(byW[t.pred].fe)) + " → " + esc(fd(t.fs)), "nowrap") + "</tr>");
    return tbl([T("hWbs"), T("hTask"), T("hStart"), T("hEnd"), T("hVar"), T("hStatus")],
      chain.map((t) => "<tr>" + td("<span class=crit-mark></span>" + esc(t.wbs), "nowrap") + td(esc(pickJV(t))) + td(esc(fd(t.fs, true)), "nowrap") + td(esc(fd(t.fe, true)), "nowrap") + td(esc(t.var > 0 ? "+" + t.var : t.var || 0), "num") + td(st(t.status)) + "</tr>")) +
      "<details><summary>" + esc(T("hPred") + " → " + T("hSucc")) + " (" + deps.length + ")</summary>" + tbl([T("hWbs"), T("hTask"), T("hEnd") + " → " + T("hStart")], deps) + "</details>";
  }
  const decTable = (list) => tbl([T("hDate"), T("hId"), T("hDecision"), T("hBy"), T("hMeeting")],
    list.map((x) => "<tr>" + td(esc(fd(x.date)), "nowrap") + td(esc(x.id), "nowrap") + td(esc(pick(x.decision))) + td(esc(pick(x.by))) + td(esc(pick(x.meeting))) + "</tr>"));

  // ---------- tab pages ----------
  function pageMain(S) {
    const compact = D.tasks.filter((t) => S.crit.has(t.wbs) || t.gate || t.wbs === "HO");
    const card = (k, lines) => '<a class="card" href="#' + hashOf(k) + '"><div class="k">' + esc(T("tabSub")[k]) + '</div><div class="t">' + esc(T("tabs")[k]) + "</div>" +
      lines.map(([a, b]) => '<div class="ln"><span>' + esc(a) + "</span><b>" + esc(b) + "</b></div>").join("") + '<div class="go">' + esc(T("more")) + " ›</div></a>";
    return tiles([
      [T("kOverall"), Math.round(S.prog * 100) + "%", T("kOverallSub"), false, "pm"],
      [T("kSlip"), (S.slip > 0 ? "+" : "") + S.slip, T("kSlipSub"), S.slip > 0, "pm"],
      [T("kNextGate"), S.ng ? S.ng.gate : "—", S.ng ? fd(S.ng.fe, true) + " · " + T("kDays", { n: Math.max(0, days(today(), pd(S.ng.fe))) }) : "", false, "pm"],
      [T("kRisk"), S.hr, T("kRiskSub"), S.hr > 0, "pm"],
      [T("kOverdue"), S.od, T("kOverdueSub"), S.od > 0, "ox"],
      [T("kAch"), pct(S.avgAch), T("kThemesSub", { n: S.impDelayed }), S.impDelayed > 0, "ci"],
      [T("kNew"), D.new_themes.length, T("kNewSub", { n: S.quick }), false, "kz"],
      [T("kDeliv"), D.deliverables.length, T("kDelivSub", { n: S.drafts }), false, "pmo"],
    ]) +
      sec(T("alerts"), alertsHTML(alertsList(S)), T("alertsCap")) +
      sec(T("ganttCompact"), legend() + gantt(compact, S.crit), "", go("pm")) +
      sec(T("milestones"), milestones()) +
      sec(T("folderCards"), '<div class="cards">' + [
        card("pm", [[T("kDelayed"), S.delayed], [T("kRisk"), S.hr]]),
        card("ci", [[T("kThemes"), D.improvements.length], [T("kEffect"), vnd(S.effect)]]),
        card("kz", [[T("kNew"), D.new_themes.length], [T("mxQuick"), S.quick]]),
        card("ox", [[T("kDec"), D.decisions.length], [T("kBoard"), D.board_actions.filter(open).length]]),
        card("pmo", [[T("kDeliv"), D.deliverables.length], [T("kOnTime"), pct(S.onTime)]]),
      ].join("") + "</div>");
  }
  function pagePM(S) {
    const list = D.tasks.filter((t) => !critOnly || S.crit.has(t.wbs));
    const gates = D.tasks.filter((t) => t.gate || t.wbs === "HO");
    return tiles([
      [T("kOverall"), Math.round(S.prog * 100) + "%", T("kOverallSub")], [T("kSlip"), (S.slip > 0 ? "+" : "") + S.slip, T("kSlipSub"), S.slip > 0],
      [T("kDelayed"), S.delayed, S.crit.size + " " + T("lgCrit"), S.delayed > 0],
      [T("kNextGate"), S.ng ? S.ng.gate : "—", S.ng ? fd(S.ng.fe, true) : ""],
      [T("kRisk"), S.hr, T("kRiskSub"), S.hr > 0],
      [T("kOverdue"), D.weekly_actions.filter((a) => open(a) && a.overdue > 0).length, T("weekly")],
    ]) +
      sec(T("gantt"), '<div class="ganttbar no-print"><label><input type="checkbox" id="critOnly"' + (critOnly ? " checked" : "") + "> " + esc(T("critOnly")) + "</label>" + legend() + "</div>" + gantt(list, S.crit)) +
      sec(T("gates"), tbl([T("hWbs"), T("hTask"), T("baseline"), T("forecast"), T("hVar"), T("hStatus")],
        gates.map((t) => "<tr>" + td("<b>" + esc(t.gate || t.wbs) + "</b>", "nowrap") + td(esc(pickJV(t))) + td(esc(fd(t.be, true)), "nowrap") + td(esc(fd(t.fe, true)), "nowrap") + td(esc(t.var > 0 ? "+" + t.var : t.var || 0), "num") + td(st(t.status)) + "</tr>"))) +
      sec(T("critPath"), critTable(S.crit)) +
      sec(T("risks"), riskTable(D.risks.slice().sort((a, b) => (b.score || 0) - (a.score || 0)))) +
      two(sec(T("issues"), tbl([T("hId"), T("hDesc"), T("hResp"), T("hDue"), T("hStatus"), T("hOver")],
        D.issues.map((x) => "<tr>" + td(esc(x.id), "nowrap") + td(esc(pick(x.desc))) + td(esc(pick(x.action))) + td(esc(fd(x.due)), "nowrap") + td(st(x.status)) + td(esc(x.overdue > 0 ? x.overdue : ""), "num") + "</tr>"))),
        sec(T("weeklyActions"), actTable(D.weekly_actions.map((a) => ({ ...a, lvl: "weekly", text: pickJV(a) }))))) +
      sec(T("deliverables"), delivTable("01"));
  }
  function pageCI(S) {
    const stages = ["Define", "Measure", "Analyze", "Improve", "Control"];
    const n = Math.max(1, D.improvements.length);
    const sb = stages.map((s) => { const c = D.improvements.filter((p) => p.stage === s).length; return '<div class="hb"><span class="hl">' + s + '</span><span class="hbar"><i style="width:' + (c / n) * 100 + '%"></i></span><b>' + c + "</b></div>"; }).join("");
    const impIds = new Set(D.improvements.map((p) => p.id));
    return tiles([
      [T("kThemes"), D.improvements.length, T("kThemesSub", { n: S.impDelayed }), S.impDelayed > 0], [T("kAch"), pct(S.avgAch), ""],
      [T("kEffect"), vnd(S.effect), T("kEffectSub")], [T("kDeliv"), D.deliverables.filter((d) => d.folder === "02").length, ""],
    ]) +
      two(sec(T("stages"), '<div class="hbars">' + sb + "</div>"),
        sec(T("alerts"), alertsHTML(alertsList(S).filter((a) => [...impIds].some((id) => a[1].includes(id)))))) +
      sec(T("improvement"), tbl([T("hId"), T("hTheme"), T("hArea"), T("hStage"), T("hKpi"), T("hBase"), T("hTgt"), T("hAct"), T("hAch"), T("hStatus")],
        D.improvements.map((p) => "<tr>" + td(esc(p.id), "nowrap") + td(esc(pick(p.theme)) + (p.cause ? '<div class="sub">' + esc(pick(p.cause)) + (p.cm ? " → " + esc(pick(p.cm)) : "") + "</div>" : "")) +
          td(esc(p.area)) + td(esc(p.stage)) + td(esc(pick(p.kpi))) + td(esc(p.base ?? "—"), "num") + td(esc(p.tgt ?? "—"), "num") + td(esc(p.act ?? "—"), "num") + td(bar(p.ach) + " " + esc(pct(p.ach)), "nowrap") + td(st(p.status)) + "</tr>"))) +
      sec(T("effects"), tbl([T("hId"), T("hKpi"), T("hBefore"), T("hAfter"), T("hRate"), T("hAnnual"), T("hOnetime"), T("hPayback")],
        D.effects.map((e) => "<tr>" + td(esc(e.id), "nowrap") + td(esc(pick(e.kpi)) + " (" + esc(pickSlash(e.unit)) + ")") + td(esc(e.before ?? "—"), "num") + td(esc(e.after ?? "—"), "num") +
          td(esc(pct(e.rate)), "num") + td(esc(vnd(e.annual)), "num") + td(esc(vnd(e.onetime)), "num") + td(esc(e.payback == null ? "—" : Math.round(e.payback * 10) / 10), "num") + "</tr>"))) +
      sec(T("deliverables"), delivTable("02"));
  }
  function matrix() {
    const W = 370, H = 300, P = 50, cw = (W - P) / 5, ch = (H - P) / 5;
    let g = '<svg viewBox="0 0 ' + W + " " + H + '" class="mx" role="img" aria-label="' + esc(T("matrix")) + '">';
    g += '<rect x="' + P + '" y="0" width="' + cw * 2 + '" height="' + ch * 2 + '" fill="#F2F2F2"/>';
    for (let i = 0; i <= 5; i++) g += '<line x1="' + (P + i * cw) + '" y1="0" x2="' + (P + i * cw) + '" y2="' + (H - P) + '" stroke="#D6D6D6"/><line x1="' + P + '" y1="' + i * ch + '" x2="' + W + '" y2="' + i * ch + '" stroke="#D6D6D6"/>';
    for (let i = 1; i <= 5; i++) g += '<text x="' + (P + (i - 0.5) * cw) + '" y="' + (H - P + 14) + '" text-anchor="middle" class="ax">' + i + '</text><text x="' + (P - 8) + '" y="' + ((5 - i + 0.5) * ch + 4) + '" text-anchor="end" class="ax">' + i + "</text>";
    g += '<text x="' + (P + (W - P) / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="axl">' + esc(T("mxEffort")) + " →</text>";
    g += '<text x="14" y="' + (H - P) / 2 + '" text-anchor="middle" class="axl" transform="rotate(-90 14 ' + (H - P) / 2 + ')">' + esc(T("mxImpact")) + " →</text>";
    g += '<text x="' + (P + 6) + '" y="14" class="ql">' + esc(T("mxQuick")) + '</text><text x="' + (W - 6) + '" y="14" text-anchor="end" class="ql">' + esc(T("mxBig")) + "</text>";
    g += '<text x="' + (P + 6) + '" y="' + (H - P - 6) + '" class="ql">' + esc(T("mxSmall")) + '</text><text x="' + (W - 6) + '" y="' + (H - P - 6) + '" text-anchor="end" class="ql">' + esc(T("mxHold")) + "</text>";
    const seen = {};
    D.new_themes.filter((n) => n.impact && n.effort).forEach((n) => {
      const k = n.impact + "-" + n.effort; seen[k] = (seen[k] || 0) + 1; const off = (seen[k] - 1) * 12;
      const x = P + (n.effort - 0.5) * cw, y = (5 - n.impact + 0.5) * ch + off - 6;
      g += '<circle cx="' + x + '" cy="' + y + '" r="6" fill="#001C71"><title>' + esc(n.id + " " + pick(n.idea)) + '</title></circle><text x="' + (x + 9) + '" y="' + (y + 4) + '" class="pt">' + esc(n.id.replace(/\s*例\/VD/, "")) + "</text>";
    });
    return '<div class="mxwrap">' + g + "</svg></div>";
  }
  function pageKZ() {
    const adopted = D.new_themes.filter((n) => (n.decision || "").startsWith("採用")).length;
    const sc = D.new_themes.map((n) => n.score).filter((x) => x != null);
    return tiles([
      [T("kNew"), D.new_themes.length, ""], [T("mxQuick"), D.new_themes.filter((n) => (n.group || "").startsWith("即実行")).length, ""],
      [T("mxBig"), D.new_themes.filter((n) => (n.group || "").startsWith("大型")).length, ""], [T("hDecide"), adopted, pickSlash("採用/Chấp nhận")],
      [T("hScore"), sc.length ? (sc.reduce((a, b) => a + b, 0) / sc.length).toFixed(1) : "—", ""],
    ]) +
      two(sec(T("matrix"), matrix()), sec(T("deliverables"), delivTable("03"))) +
      sec(T("newThemes"), tbl([T("hId"), T("hDate"), T("hArea"), T("hDesc"), T("hIdea"), T("hImpact"), T("hFeas"), T("hEffort"), T("hScore"), T("hGroup"), T("hDecide")],
        D.new_themes.slice().sort((a, b) => (b.score || 0) - (a.score || 0)).map((n) => "<tr>" + td(esc(n.id), "nowrap") + td(esc(fd(n.date)), "nowrap") + td(esc(pick(n.area))) + td(esc(pick(n.problem))) +
          td(esc(pick(n.idea)) + (n.effect ? '<div class="sub">' + esc(pick(n.effect)) + "</div>" : "")) + td(esc(n.impact ?? ""), "num") + td(esc(n.feas ?? ""), "num") + td(esc(n.effort ?? ""), "num") +
          td("<b>" + esc(n.score ?? "") + "</b>", "num") + td(n.group ? '<span class="badge">' + esc(pickSlash(n.group)) + "</span>" : "") + td(esc(pickSlash(n.decision))) + "</tr>")));
  }
  function pageOX(S) {
    const A = alertsList(S), bo = D.board_actions;
    return tiles([
      [T("kDec"), D.decisions.length, ""], [T("kBoard"), bo.length, T("kBoardSub", { n: bo.filter(open).length })],
      [T("kOverdue"), bo.filter((a) => open(a) && a.overdue > 0).length, T("board"), bo.some((a) => open(a) && a.overdue > 0)],
      ["BOD", A.filter((a) => a[0] === 2).length, T("high"), A.some((a) => a[0] === 2)],
    ]) +
      sec(T("alerts"), alertsHTML(A), T("alertsCap")) +
      sec(T("decisions"), decTable(D.decisions.slice().sort((a, b) => (pd(b.date) || 0) - (pd(a.date) || 0)))) +
      sec(T("boardActions"), actTable(bo.map((a) => ({ ...a, lvl: "board", text: pick(a.action) })))) +
      sec(T("actions"), actTable(S.acts.filter(open).sort((x, y) => (y.overdue || 0) - (x.overdue || 0)))) +
      sec(T("deliverables"), delivTable("04"));
  }
  function pagePMO(S) {
    const ce = pd(D.meta.contract_end), left = ce ? days(today(), ce) : null;
    return tiles([
      [T("kDeliv"), D.deliverables.length, T("kDelivSub", { n: S.drafts })], [T("kOnTime"), pct(S.onTime), T("kOnTimeSub")],
      [T("kContract"), left == null ? "—" : left + (lang === "ja" ? "日" : lang === "vi" ? " ngày" : " d"), ce ? T("kContractSub", { d: fd(ce, true) }) : "", left != null && left <= 30],
      [T("kOverdue"), S.od, T("kOverdueSub"), S.od > 0],
    ]) +
      sec(T("register"), delivTable(null)) +
      two(sec(T("governance"), tbl([T("hMeeting"), T("hFreqM"), T("hInput"), T("hOutput")], T("gov").map((r) => "<tr>" + r.map((c) => td(esc(c))).join("") + "</tr>"))),
        sec(T("kpiDef"), tbl([T("hKpi"), T("hFormula"), T("hTarget")], T("kpis").map((r) => "<tr>" + r.map((c) => td(esc(c))).join("") + "</tr>"))));
  }
  function pageAbout() {
    const a = T("about"), c = window.CONTACT;
    return '<section class="about">' +
      '<div class="prof"><div class="eyebrow">PROFILE</div><div class="nm">' + esc(a.name) + '</div><div class="rl">' + esc(a.role) + '</div><div class="mt">' + esc(a.motto) + "</div>" +
      '<div class="ct"><div class="k">' + esc(a.contactT) + '</div><a href="mailto:' + esc(c.email) + '">› ' + esc(c.email) + '</a><a href="' + esc(c.linkedin) + '" target="_blank" rel="noopener">› LinkedIn</a></div></div>' +
      '<div class="ab-body"><p class="lead">' + esc(a.summary) + "</p>" +
      two(sec(a.strengthsT, "<ul>" + a.strengths.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ul>"),
        sec(a.langT, "<ul>" + a.langs.map((s) => "<li>" + esc(s) + "</li>").join("") + "</ul>" + '<h3 class="h3">' + esc(a.eduT) + "</h3><p>" + esc(a.edu) + "</p>")) +
      sec(a.careerT, tbl([], a.career.map((r) => "<tr>" + td("<b>" + esc(r[0]) + "</b>", "nowrap") + td(esc(r[1])) + td(esc(r[2])) + "</tr>"), true)) +
      "</div></section>";
  }

  // ---------- render / routing ----------
  function render() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = T(el.dataset.i18n)));
    document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
    $("#tabs").innerHTML = TABS.map(([k, h]) => '<a role="tab" href="#' + h + '" class="' + (k === tab ? "on" : "") + '" aria-selected="' + (k === tab) + '">' + esc(T("tabs")[k]) + "</a>").join("");
    $("#asof").textContent = T("asof") + ": " + (D.generated_at ? fd(D.generated_at.slice(0, 10), true) + " " + D.generated_at.slice(11, 16) : "—");
    $("#sampleNote").hidden = !D.sample || tab === "about";
    const SRC = { plan: "01-01", raid: "01-03", wact: "01-04", imp: "02-01", eff: "02-02", new: "03-01", dlog: "04-02", fmt: "05-02" };
    $("#srcs").textContent = (D.sources || []).map((k) => SRC[k] || k).sort().join(" · ");
    const S = stats();
    const title = tab === "main" || tab === "about" ? "" : '<div class="ptitle"><div class="eyebrow">' + esc(T("tabSub")[tab]) + "</div><h2>" + esc(T("tabs")[tab]) + "</h2></div>";
    const pages = { main: pageMain, pm: pagePM, ci: pageCI, kz: pageKZ, ox: pageOX, pmo: pagePMO, about: pageAbout };
    $("#main").innerHTML = title + pages[tab](S);
    const co = $("#critOnly"); if (co) co.addEventListener("change", () => { critOnly = co.checked; render(); });
    const on = $("#tabs a.on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    document.title = "OVN PMO – " + T("tabs")[tab];
  }
  function route() {
    const h = (location.hash || "#main").slice(1);
    const f = TABS.find((x) => x[1] === h); tab = f ? f[0] : "main";
    if (D) { render(); window.scrollTo(0, 0); }
  }
  function setLang(l) { lang = I18N[l] ? l : "ja"; try { localStorage.setItem("ovnpmo-lang", lang); } catch (e) {} if (D) render(); }
  async function load() {
    for (const f of ["data.json", "data.sample.json"]) { try { const r = await fetch(f, { cache: "no-store" }); if (r.ok) return await r.json(); } catch (e) {} }
    throw new Error("no data");
  }
  function normalize(d) {
    ["tasks", "holidays", "risks", "issues", "decisions", "board_actions", "improvements", "weekly_actions", "effects", "new_themes", "deliverables"].forEach((k) => (d[k] = d[k] || []));
    d.meta = d.meta || {}; return d;
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const q = new URLSearchParams(location.search).get("lang");
    let saved = null; try { saved = localStorage.getItem("ovnpmo-lang"); } catch (e) {}
    lang = I18N[q] ? q : I18N[saved] ? saved : "ja";
    $("#syncBtn").href = CONFIG.syncUrl;
    $("#pdfBtn").addEventListener("click", () => window.print());
    document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
    window.addEventListener("hashchange", route);
    let rt, lastW = window.innerWidth;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (D && Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; render(); } }, 200); });
    try { D = normalize(await load()); route(); }
    catch (e) { $("#main").innerHTML = '<p class="cap">Data could not be loaded.</p>'; }
  });
})();
