/* OVN PMO schedule dashboard. Reads data.json (built by scripts/sync.py in GitHub Actions); falls back to data.sample.json. */
(function () {
  "use strict";
  const CONFIG = { syncUrl: "https://github.com/hirumatran/ovnpmo/actions/workflows/deploy.yml", weekPx: 22 };
  const DAY = 86400000;
  let D = null, lang = "ja";

  // ---------- helpers ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = (k, v) => { let s = (I18N[lang] && I18N[lang][k]) || I18N.ja[k] || k; if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]); return s; };
  const pd = (s) => { if (!s) return null; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const days = (a, b) => Math.round((b - a) / DAY);
  function fd(s, withYear) {
    const d = typeof s === "string" ? pd(s) : s; if (!d) return "—";
    const y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate(), w = d.getDay();
    if (lang === "ja") return (withYear ? y + "年" : "") + m + "月" + dd + "日（" + I18N.ja.wd[w] + "）";
    if (lang === "vi") return I18N.vi.wd[w] + " " + String(dd).padStart(2, "0") + "/" + String(m).padStart(2, "0") + (withYear ? "/" + y : "");
    return I18N.en.wd[w] + " " + dd + " " + d.toLocaleString("en", { month: "short" }) + (withYear ? " " + y : "");
  }
  // cells from sheets hold "JA\nVI" text; tasks/actions have separate ja/vi fields
  const pick = (s) => { const l = String(s || "").split("\n"); return lang === "ja" ? l[0] : (l[1] || l[0]); };
  const pickJV = (o) => lang === "ja" ? (o.ja || o.vi) : (o.vi || o.ja);
  const st = (c) => '<span class="badge ' + esc(c) + '">' + esc(T("st")[c] || c) + "</span>";
  const tbl = (heads, rows) => rows.length
    ? '<div class="tbl"><table><thead><tr>' + heads.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>"
    : '<p class="cap">' + esc(T("none")) + "</p>";
  const open = (x) => x.status !== "done";

  // ---------- derived data ----------
  function critical() {
    const byW = Object.fromEntries(D.tasks.map((t) => [t.wbs, t]));
    const cand = D.tasks.filter((t) => t.wbs !== "HO" && t.fe);
    if (!cand.length) return new Set();
    let end = cand.reduce((a, b) => (pd(b.fe) > pd(a.fe) ? b : a));
    const set = new Set(); let guard = 0;
    while (end && !set.has(end.wbs) && guard++ < 500) { set.add(end.wbs); end = byW[end.pred]; }
    return set;
  }
  function allActions() {
    const w = D.weekly_actions.map((a) => ({ ...a, lvl: "weekly", text: pickJV(a) }));
    const b = D.board_actions.map((a) => ({ ...a, lvl: "board", text: pick(a.action) }));
    const i = D.issues.map((a) => ({ ...a, lvl: "weekly", text: pick(a.desc) }));
    return w.concat(b, i);
  }

  // ---------- sections ----------
  function renderKPI(crit) {
    const tk = D.tasks.filter((t) => t.dur > 0);
    const tot = tk.reduce((s, t) => s + t.dur, 0);
    const prog = tot ? tk.reduce((s, t) => s + t.dur * (t.status === "done" ? 1 : t.pct || 0), 0) / tot : 0;
    const slip = Math.max(0, ...D.tasks.map((t) => t.var || 0));
    const delayed = D.tasks.filter((t) => open(t) && ((t.var || 0) > 0 || t.status === "delayed")).length;
    const gates = D.tasks.filter((t) => t.gate && open(t) && t.fe).sort((a, b) => pd(a.fe) - pd(b.fe));
    const ng = gates.find((g) => pd(g.fe) >= today()) || gates[0];
    const hr = D.risks.filter((r) => open(r) && (r.score || 0) >= 15).length;
    const od = allActions().filter((a) => open(a) && (a.overdue || 0) > 0).length;
    const tiles = [
      [T("kOverall"), Math.round(prog * 100) + "%", T("kOverallSub"), false],
      [T("kSlip"), (slip > 0 ? "+" : "") + slip, T("kSlipSub"), slip > 0],
      [T("kDelayed"), delayed, crit.size + " " + T("lgCrit"), delayed > 0],
      [T("kNextGate"), ng ? ng.gate || ng.wbs : "—", ng ? fd(ng.fe, true) + " · " + T("kDays", { n: Math.max(0, days(today(), pd(ng.fe))) }) : "", false],
      [T("kRisk"), hr, T("kRiskSub"), hr > 0],
      [T("kOverdue"), od, T("kOverdueSub"), od > 0],
    ];
    $("#kpi").innerHTML = tiles.map(([k, v, s, hot]) => '<div class="tile' + (hot ? " hot" : "") + '"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + "</div></div>").join("");
  }

  function renderAlerts(crit) {
    const A = [];
    D.tasks.forEach((t) => {
      if (!open(t) || !(t.var > 0)) return;
      if (t.gate) A.push([t.var >= 10 ? 2 : 1, T("aGate", { g: t.gate, n: t.var }), t.wbs]);
      else if (crit.has(t.wbs)) A.push([2, T("aTask", { w: t.wbs, t: pickJV(t), n: t.var }), t.wbs]);
    });
    D.risks.filter((r) => open(r) && (r.score || 0) >= 15).forEach((r) => A.push([2, T("aRisk", { id: r.id, s: r.score }) + " — " + pick(r.desc), r.ws]));
    allActions().filter((a) => open(a) && (a.overdue || 0) > 0).forEach((a) => A.push([a.overdue >= 14 ? 2 : 1, T("aAct", { id: a.id, n: a.overdue }) + " — " + a.text, T(a.lvl)]));
    D.improvements.filter((p) => p.status === "delayed").forEach((p) => A.push([1, T("aImp", { id: p.id }) + " — " + pick(p.theme) + (p.cause ? " / " + pick(p.cause) : ""), p.area]));
    const ce = pd(D.meta.contract_end), ho = D.tasks.find((t) => t.wbs === "HO");
    if (ce && ho && open(ho) && days(today(), ce) <= 30) A.push([2, T("aContract", { d: fd(ce, true) }), "HO"]);
    A.sort((a, b) => b[0] - a[0]);
    $("#alerts").innerHTML = A.length
      ? A.map(([lv, txt, ref]) => '<div class="alert' + (lv === 2 ? " high" : "") + '"><span class="lv">' + esc(lv === 2 ? T("high") : T("mid")) + "</span><span>" + esc(txt) + '</span><span class="ref">' + esc(ref || "") + "</span></div>").join("")
      : '<p class="cap">' + esc(T("noAlerts")) + "</p>";
  }

  function scale() {
    const g0 = pd(D.meta.gantt_start) || pd(D.meta.start) || today();
    const g1 = pd(D.meta.horizon) || new Date(g0.getTime() + 365 * DAY);
    const nW = Math.max(1, Math.ceil((days(g0, g1) + 1) / 7));
    const px = CONFIG.weekPx / 7;
    const X = (d) => days(g0, d) * px;
    return { g0, g1, nW, px, X, width: nW * CONFIG.weekPx, labW: window.innerWidth < 700 ? 190 : 430 };
  }

  function header(S, extra) {
    let months = "", weeks = "";
    for (let w = 0; w < S.nW; w++) {
      const d = new Date(S.g0.getTime() + w * 7 * DAY);
      if ((w === 0 && d.getDate() <= 21) || (w > 0 && d.getDate() <= 7)) months += '<span style="left:' + w * CONFIG.weekPx + 'px">' + (lang === "ja" ? d.getFullYear() + "年" + (d.getMonth() + 1) + "月" : String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear()) + "</span>";
      weeks += '<span style="left:' + w * CONFIG.weekPx + "px;width:" + CONFIG.weekPx + 'px">' + d.getDate() + "</span>";
    }
    const cs = pd(D.meta.start), ce = pd(D.meta.contract_end);
    const band = cs && ce ? '<b style="left:' + S.X(cs) + "px;width:" + (S.X(ce) - S.X(cs) + S.px) + 'px" title="' + esc(T("lgContract")) + '"></b>' : "";
    return '<div class="g-head"><div class="g-row"><div class="g-lab" style="width:' + S.labW + 'px">' + extra + '</div><div class="g-tl" style="width:' + S.width + 'px"><div class="g-month">' + months + '</div><div class="g-week">' + weeks + '</div><div class="g-contract">' + band + "</div></div></div></div>";
  }

  function background(S) {
    let h = "";
    const seen = new Set();
    D.holidays.forEach((x) => {
      const d = pd(x.date); if (!d || d < S.g0 || d > S.g1) return;
      const w = Math.floor(days(S.g0, d) / 7); if (seen.has(w)) return; seen.add(w);
      h += '<div class="g-hol" style="left:' + w * CONFIG.weekPx + "px;width:" + CONFIG.weekPx + 'px" title="' + esc(pickJV(x)) + '"></div>';
    });
    const t = today();
    if (t >= S.g0 && t <= S.g1) h += '<div class="g-today" style="left:' + S.X(t) + 'px"></div>';
    return '<div class="g-bg" style="left:' + S.labW + "px;width:" + S.width + 'px">' + h + "</div>";
  }

  function renderGantt(crit) {
    const S = scale(), only = $("#critOnly").checked;
    const rows = D.tasks.filter((t) => !only || crit.has(t.wbs)).map((t) => {
      const fs = pd(t.fs), fe = pd(t.fe), bs = pd(t.bs), be = pd(t.be);
      let tl = "";
      if (t.dur > 0 && fs && fe) {
        if (bs && be) tl += '<div class="bar-bl" style="left:' + S.X(bs) + "px;width:" + Math.max(2, S.X(be) - S.X(bs) + S.px) + 'px"></div>';
        const pct = t.status === "done" ? 1 : t.pct || 0;
        tl += '<div class="bar-fc" style="left:' + S.X(fs) + "px;width:" + Math.max(3, S.X(fe) - S.X(fs) + S.px) + 'px" title="' + esc(fd(fs, true) + " – " + fd(fe, true)) + '"><div class="pg" style="width:' + Math.round(pct * 100) + '%"></div></div>';
      } else if (fs) {
        if (bs && +bs !== +fs) tl += '<div class="ms bl" style="left:' + (S.X(bs) - 5) + 'px"></div>';
        tl += '<div class="ms" style="left:' + (S.X(fs) - 6) + 'px" title="' + esc(fd(fs, true)) + '"></div>';
      }
      const cls = "g-row" + (t.gate || t.wbs === "HO" ? " gate" : "") + (crit.has(t.wbs) ? " crit" : "");
      const v = t.var > 0 ? "+" + t.var : t.var < 0 ? String(t.var) : "";
      return '<div class="' + cls + '"><div class="g-lab" style="width:' + S.labW + 'px"><span class="w">' + esc(t.wbs) + '</span><span class="n" title="' + esc(pickJV(t)) + '">' + esc(pickJV(t)) + "</span>" +
        (S.labW > 300 ? '<span class="d">' + esc(t.dur > 0 ? fd(t.fs) + " → " + fd(t.fe) : "◆ " + fd(t.fs)) + "</span>" : "") + '<span class="vv">' + esc(v) + '</span></div><div class="g-tl" style="width:' + S.width + 'px">' + tl + "</div></div>";
    }).join("");
    $("#gantt").innerHTML = '<div class="g">' + header(S, esc(T("hTask"))) + '<div class="g-body">' + background(S) + rows + "</div></div>";
    $("#legend").innerHTML = [
      ['<i style="width:16px;height:10px;background:#001C71"></i>', T("lgFc")], ['<i style="width:16px;height:4px;background:#A8A8A8"></i>', T("lgBl")],
      ['<i style="width:9px;height:9px;background:#001C71;transform:rotate(45deg)"></i>', T("lgMs")], ['<i style="width:2px;height:12px;background:#EAA100"></i>', T("lgToday")],
      ['<i style="width:14px;height:12px;background:#F2F2F2;border:1px solid #D6D6D6"></i>', T("lgHol")], ['<i style="width:16px;height:6px;background:#001C71"></i>', T("lgContract")],
      ['<i style="width:3px;height:12px;background:#EAA100"></i>', T("lgCrit")]].map(([i, l]) => "<span>" + i + esc(l) + "</span>").join("");
  }

  function renderMilestones() {
    const S = scale();
    const ms = D.tasks.filter((t) => (t.gate || t.wbs === "HO" || t.dur === 0) && t.fs);
    const rows = ms.map((t) => {
      const f = pd(t.fs), b = pd(t.bs);
      let h = "";
      if (b && +b !== +f) h += '<div class="link" style="left:' + Math.min(S.X(b), S.X(f)) + "px;width:" + Math.abs(S.X(f) - S.X(b)) + 'px"></div><div class="ms bl" style="left:' + (S.X(b) - 5) + 'px" title="' + esc(T("baseline") + " " + fd(b, true)) + '"></div>';
      h += '<div class="ms" style="left:' + (S.X(f) - 6) + 'px"></div><div class="lbl" style="left:' + (S.X(f) + 12) + 'px">' + esc(fd(f, true)) + (t.var > 0 ? " (+" + t.var + ")" : "") + "</div>";
      return '<div class="g-row"><div class="g-lab" style="width:' + S.labW + 'px"><span class="w">' + esc(t.gate || t.wbs) + '</span><span class="n">' + esc(pickJV(t)) + "</span>" + st(t.status) + '</div><div class="g-tl" style="width:' + S.width + 'px">' + h + "</div></div>";
    }).join("");
    $("#milestones").innerHTML = '<div class="g mst">' + header(S, "") + '<div class="g-body">' + background(S) + rows + "</div></div>";
  }

  function renderCrit(crit) {
    const byW = Object.fromEntries(D.tasks.map((t) => [t.wbs, t]));
    const chain = D.tasks.filter((t) => crit.has(t.wbs)).sort((a, b) => pd(a.fs) - pd(b.fs));
    const rows = chain.map((t) => "<tr><td class=nowrap><span class=crit-mark></span>" + esc(t.wbs) + "</td><td>" + esc(pickJV(t)) + "</td><td class=nowrap>" + esc(fd(t.fs, true)) + "</td><td class=nowrap>" + esc(fd(t.fe, true)) + "</td><td class=num>" + esc(t.var > 0 ? "+" + t.var : t.var || 0) + "</td><td>" + st(t.status) + "</td></tr>");
    const deps = D.tasks.filter((t) => t.pred && byW[t.pred]).map((t) => "<tr><td class=nowrap>" + (crit.has(t.wbs) && crit.has(t.pred) ? "<span class=crit-mark></span>" : "") + esc(t.pred) + " → " + esc(t.wbs) + "</td><td>" + esc(pickJV(byW[t.pred])) + " → " + esc(pickJV(t)) + "</td><td class=nowrap>" + esc(fd(byW[t.pred].fe)) + " → " + esc(fd(t.fs)) + "</td></tr>");
    $("#crit").innerHTML = tbl([T("hWbs"), T("hTask"), T("hStart"), T("hEnd"), T("hVar"), T("hStatus")], rows) +
      "<details><summary>" + esc(T("hPred") + " → " + T("hSucc")) + " (" + deps.length + ")</summary>" + tbl([T("hWbs"), T("hTask"), T("hEnd") + " → " + T("hStart")], deps) + "</details>";
  }

  function renderRisks() {
    const r = D.risks.filter(open).sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 8);
    $("#risks").innerHTML = tbl([T("hId"), T("hDesc"), T("hScore"), T("hResp"), T("hPic")],
      r.map((x) => "<tr><td class=nowrap>" + esc(x.id) + "</td><td>" + esc(pick(x.desc)) + "</td><td class=num><b>" + esc(x.score) + "</b></td><td>" + esc(pick(x.response)) + "</td><td>" + esc(x.pic) + "</td></tr>"));
  }

  function renderActions() {
    const a = allActions().filter(open).sort((x, y) => (y.overdue || 0) - (x.overdue || 0) || (pd(x.due) || 0) - (pd(y.due) || 0)).slice(0, 15);
    $("#actions").innerHTML = tbl([T("hId"), T("hSrc"), T("hDesc"), T("hPic"), T("hDue"), T("hStatus"), T("hOver")],
      a.map((x) => "<tr><td class=nowrap>" + esc(x.id) + "</td><td class=nowrap>" + esc(T(x.lvl)) + "</td><td>" + esc(x.text) + "</td><td>" + esc(x.pic) + "</td><td class=nowrap>" + esc(fd(x.due)) + "</td><td>" + st(x.status) + "</td><td class=num>" + esc(x.overdue > 0 ? x.overdue : "") + "</td></tr>"));
  }

  function renderDecisions() {
    const d = D.decisions.slice().sort((a, b) => (pd(b.date) || 0) - (pd(a.date) || 0)).slice(0, 6);
    $("#decisions").innerHTML = tbl([T("hDate"), T("hDecision"), T("hBy")],
      d.map((x) => "<tr><td class=nowrap>" + esc(fd(x.date)) + "</td><td><b>" + esc(x.id) + "</b> " + esc(pick(x.decision)) + "</td><td>" + esc(pick(x.by)) + "</td></tr>"));
  }

  function renderImprovement() {
    $("#improvement").innerHTML = tbl([T("hId"), T("hTheme"), T("hStage"), T("hAch"), T("hStatus")],
      D.improvements.map((p) => "<tr><td class=nowrap>" + esc(p.id) + "</td><td>" + esc(pick(p.theme)) + "</td><td>" + esc(p.stage) + "</td><td class=num>" + esc(p.ach == null ? "—" : Math.round(p.ach * 100) + "%") + "</td><td>" + st(p.status) + "</td></tr>"));
  }

  function render() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = T(el.dataset.i18n)));
    document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
    $("#asof").textContent = T("asof") + ": " + (D.generated_at ? fd(D.generated_at.slice(0, 10), true) + " " + D.generated_at.slice(11, 16) : "—");
    $("#sampleNote").hidden = !D.sample;
    const SRC = { plan: "01-01", raid: "01-03", wact: "01-04", imp: "02-01", dlog: "04-02" };
    $("#srcs").textContent = (D.sources || []).map((k) => SRC[k] || k).sort().join(" · ");
    const crit = critical();
    renderKPI(crit); renderAlerts(crit); renderGantt(crit); renderMilestones(); renderCrit(crit);
    renderRisks(); renderActions(); renderDecisions(); renderImprovement();
  }

  function setLang(l) { lang = I18N[l] ? l : "ja"; try { localStorage.setItem("ovnpmo-lang", lang); } catch (e) {} if (D) render(); }

  async function load() {
    for (const f of ["data.json", "data.sample.json"]) {
      try { const r = await fetch(f, { cache: "no-store" }); if (r.ok) return await r.json(); } catch (e) {}
    }
    throw new Error("no data");
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const q = new URLSearchParams(location.search).get("lang");
    let saved = null; try { saved = localStorage.getItem("ovnpmo-lang"); } catch (e) {}
    lang = I18N[q] ? q : I18N[saved] ? saved : "ja";
    $("#syncBtn").href = CONFIG.syncUrl;
    $("#pdfBtn").addEventListener("click", () => window.print());
    document.querySelectorAll(".lang button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));
    $("#critOnly").addEventListener("change", () => renderGantt(critical()));
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => D && render(), 200); });
    try { D = await load(); render(); }
    catch (e) { document.querySelector("main").innerHTML = '<p class="cap">Data could not be loaded.</p>'; }
  });
})();
