(() => {
  const KEY = "matchday_manager_v0_1";
  const I18N = {
    en: { nav_dashboard: "Dashboard", nav_squad: "Squad", nav_matches: "Matches", nav_finance: "Finance", nav_more: "More", ready: "READY", saved: "SAVED" },
    th: { nav_dashboard: "ภาพรวม", nav_squad: "ทีม", nav_matches: "โปรแกรม", nav_finance: "การเงิน", nav_more: "เพิ่มเติม", ready: "พร้อม", saved: "บันทึกแล้ว" }
  };
  const defaults = () => ({
    lang: "en", club: "Lóco-O Athletic", budget: 1250000, pts: 0, w: 0, d: 0, l: 0,
    squad: [
      { id: "1", name: "Mateo Silva", pos: "GK", ovr: 78, wage: 4200, xi: true },
      { id: "2", name: "Kieran Reid", pos: "DEF", ovr: 79, wage: 5100, xi: true },
      { id: "3", name: "Tariq Mansour", pos: "MID", ovr: 82, wage: 6800, xi: true },
      { id: "4", name: "Arjun Verma", pos: "FWD", ovr: 84, wage: 8200, xi: true },
      { id: "5", name: "Noah Novak", pos: "FWD", ovr: 77, wage: 4400, xi: false }
    ],
    fixtures: [
      { id: "m1", r: 1, opp: "Ironbridge FC", home: true, ovr: 76, score: null },
      { id: "m2", r: 2, opp: "Harbor United", home: false, ovr: 80, score: null },
      { id: "m3", r: 3, opp: "Redline City", home: true, ovr: 83, score: null }
    ],
    ledger: [{ id: "t1", label: "Season Grant", amt: 1250000, type: "in" }]
  });

  let state = (() => {
    try { return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
    catch { return defaults(); }
  })();
  let route = "dashboard";
  let onConfirm = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const money = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
  const ovrAvg = () => {
    const pool = state.squad.filter((p) => p.xi);
    const arr = pool.length ? pool : state.squad;
    return arr.length ? Math.round(arr.reduce((a, p) => a + p.ovr, 0) / arr.length) : 70;
  };
  const wages = () => state.squad.reduce((a, p) => a + p.wage, 0);

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2000);
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
    const pill = $("save-status-pill");
    if (pill) pill.textContent = I18N[state.lang].saved;
  }
  function applyLang() {
    const d = I18N[state.lang] || I18N.en;
    const btn = $("lang-toggle-btn");
    if (btn) btn.textContent = state.lang.toUpperCase();
    document.querySelectorAll("[data-i18n]").forEach((n) => { if (d[n.dataset.i18n]) n.textContent = d[n.dataset.i18n]; });
  }
  function openModal(title, html, okText, cb) {
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = html;
    onConfirm = cb;
    $("modal-actions").innerHTML = `<button type="button" class="btn" id="m-cancel">Cancel</button><button type="button" class="btn btn-primary" id="m-ok">${esc(okText)}</button>`;
    $("m-cancel").onclick = closeModal;
    $("m-ok").onclick = () => { if (!onConfirm || onConfirm() !== false) closeModal(); };
    $("modal-backdrop").classList.add("open");
  }
  function closeModal() { $("modal-backdrop").classList.remove("open"); onConfirm = null; }

  function simMatch() {
    const f = state.fixtures.find((x) => !x.score);
    if (!f) return toast("All matches played");
    const diff = (ovrAvg() + (f.home ? 2 : 0) - f.ovr) / 10;
    const g1 = Math.max(0, Math.round(Math.random() * 2.2 + diff));
    const g2 = Math.max(0, Math.round(Math.random() * 2.1 - diff * 0.5));
    f.score = `${g1} - ${g2}`;
    let pay = f.home ? 40000 : 20000;
    if (g1 > g2) { state.w++; state.pts += 3; pay += 50000; toast(`Win ${f.score}`); }
    else if (g1 === g2) { state.d++; state.pts += 1; pay += 15000; toast(`Draw ${f.score}`); }
    else { state.l++; toast(`Loss ${f.score}`); }
    state.budget += pay;
    state.ledger.unshift({ id: String(Date.now()), label: `Match R${f.r} vs ${f.opp}`, amt: pay, type: "in" });
    save(); render();
  }

  function render() {
    const view = $("view-container");
    if (!view) return;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.route === route));
    if (route === "squad") {
      view.innerHTML = `<section class="card"><div class="section-head"><h2 class="section-title">Squad (${state.squad.length})</h2><button type="button" class="btn btn-primary btn-sm" id="add-p">+ Sign</button></div><div class="list">${
        state.squad.map((p) => `<div class="list-row"><div><div class="row-title">${esc(p.name)} ${p.xi ? '<span class="tag">XI</span>' : ""}</div><div class="row-sub">${p.pos} • OVR ${p.ovr} • ${money(p.wage)}/wk</div></div><div class="btn-row"><button type="button" class="btn btn-sm" data-xi="${p.id}">${p.xi ? "Bench" : "Start"}</button><button type="button" class="btn btn-sm btn-danger" data-del="${p.id}">×</button></div></div>`).join("")
      }</div></section>`;
      $("add-p").onclick = () => openModal("Sign Player", `<div class="form-grid"><div class="field"><label>Name</label><input id="pn" class="input"></div><div class="field"><label>OVR</label><input id="po" class="input" type="number" value="76"></div><div class="field"><label>Wage</label><input id="pw" class="input" type="number" value="4000"></div></div>`, "Sign", () => {
        const name = $("pn").value.trim(); if (!name) return false;
        state.squad.push({ id: String(Date.now()), name, pos: "MID", ovr: +$("po").value || 75, wage: +$("pw").value || 3000, xi: false });
        save(); render(); toast(`Signed ${name}`);
      });
      view.querySelectorAll("[data-xi]").forEach((b) => b.onclick = () => { const p = state.squad.find((x) => x.id === b.dataset.xi); p.xi = !p.xi; save(); render(); });
      view.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => { state.squad = state.squad.filter((x) => x.id !== b.dataset.del); save(); render(); });
    } else if (route === "matches") {
      view.innerHTML = `<section class="card"><div class="section-head"><h2 class="section-title">Fixtures</h2><button type="button" class="btn btn-primary btn-sm" id="sim-m">Sim Next</button></div><div class="list">${
        state.fixtures.map((f) => `<div class="list-row"><div><div class="row-title">R${f.r}: ${esc(f.home ? state.club + " vs " + f.opp : f.opp + " vs " + state.club)}</div><div class="row-sub">OVR ${f.ovr}</div></div><span class="tag">${f.score || "Upcoming"}</span></div>`).join("")
      }</div></section>`;
      $("sim-m").onclick = simMatch;
    } else if (route === "finance") {
      view.innerHTML = `<section class="card"><div class="section-head"><h2 class="section-title">Finance</h2><button type="button" class="btn btn-primary btn-sm" id="add-t">+ Entry</button></div><div class="kpi-grid"><div class="kpi-box"><div class="kpi-label">Balance</div><div class="kpi-value accent">${money(state.budget)}</div></div><div class="kpi-box"><div class="kpi-label">Weekly Wages</div><div class="kpi-value">${money(wages())}</div></div></div></section><section class="card"><div class="list">${
        state.ledger.slice(0, 10).map((t) => `<div class="list-row"><div class="row-title">${esc(t.label)}</div><span class="tag">${t.type === "in" ? "+" : "-"}${money(t.amt)}</span></div>`).join("")
      }</div></section>`;
      $("add-t").onclick = () => openModal("Finance Entry", `<div class="form-grid"><div class="field"><label>Label</label><input id="tl" class="input" value="Bonus"></div><div class="field"><label>Amount</label><input id="ta" class="input" type="number" value="25000"></div></div>`, "Add", () => {
        const amt = Math.max(1, +$("ta").value || 0);
        state.budget += amt;
        state.ledger.unshift({ id: String(Date.now()), label: $("tl").value.trim() || "Entry", amt, type: "in" });
        save(); render();
      });
    } else if (route === "more") {
      view.innerHTML = `<section class="card"><div class="section-head"><h2 class="section-title">Settings</h2></div><div class="form-grid"><div class="field"><label>Club Name</label><input id="cn" class="input" value="${esc(state.club)}"></div><div class="btn-row"><button type="button" class="btn btn-primary" id="save-c">Save</button><button type="button" class="btn btn-danger" id="reset-d">Reset Sample</button></div></div></section>`;
      $("save-c").onclick = () => { state.club = $("cn").value.trim() || state.club; save(); render(); toast("Saved"); };
      $("reset-d").onclick = () => { state = defaults(); save(); route = "dashboard"; render(); toast("Reset"); };
    } else {
      const next = state.fixtures.find((x) => !x.score);
      view.innerHTML = `<section class="card"><div class="section-head"><h2 class="section-title">${esc(state.club)}</h2><span class="tag">${state.w}W-${state.d}D-${state.l}L • ${state.pts} PTS</span></div><div class="kpi-grid"><div class="kpi-box"><div class="kpi-label">Budget</div><div class="kpi-value accent">${money(state.budget)}</div></div><div class="kpi-box"><div class="kpi-label">XI OVR</div><div class="kpi-value">${ovrAvg()}</div></div></div></section><section class="card"><div class="section-head"><h2 class="section-title">Next Match</h2><span class="tag">${next ? "R" + next.r : "Done"}</span></div>${
        next ? `<div class="fixture-row"><div class="team-pill">${esc(next.home ? state.club : next.opp)}</div><div class="vs-badge">VS</div><div class="team-pill">${esc(next.home ? next.opp : state.club)}</div></div><button type="button" class="btn btn-primary" id="sim-m">Simulate Match</button>` : ""
      }</section>`;
      $("sim-m")?.addEventListener("click", simMatch);
    }
  }

  $("bottom-nav")?.addEventListener("click", (e) => { const b = e.target.closest(".nav-btn"); if (b) { route = b.dataset.route; render(); } });
  $("brand-home-btn")?.addEventListener("click", () => { route = "dashboard"; render(); });
  $("lang-toggle-btn")?.addEventListener("click", () => { state.lang = state.lang === "en" ? "th" : "en"; save(); applyLang(); render(); });
  $("modal-close-btn")?.addEventListener("click", closeModal);
  $("modal-backdrop")?.addEventListener("click", (e) => { if (e.target === $("modal-backdrop")) closeModal(); });
  const pill = $("save-status-pill");
  if (pill) pill.textContent = (I18N[state.lang] || I18N.en).ready;
  applyLang();
  render();
})();
