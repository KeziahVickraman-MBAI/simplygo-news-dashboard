(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const fmt = (iso, opts) => iso
    ? new Date(`${iso}T12:00:00+08:00`).toLocaleDateString("en-SG", { timeZone: "Asia/Singapore", ...opts })
    : "";
  const longDate = (iso) => fmt(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const shortDate = (iso) => fmt(iso, { weekday: "short", day: "numeric", month: "short" });

  const state = { data: null, apps: {}, view: "day", date: null, filter: "all", q: "" };

  const isGo = (item) => item.apps.includes("simplygo");
  const others = (item) => item.apps.filter((a) => a !== "simplygo");
  const appName = (id) => state.apps[id]?.name ?? id;
  const reportByDate = (d) => state.data.reports.find((r) => r.date === d);
  const storyKey = (item) => item.link || item.title.toLowerCase();

  /* ---------- Rail ---------- */
  function renderRail() {
    $("#line").innerHTML = state.data.reports.map((r) => {
      const go = r.items.filter(isGo).length;
      const other = r.items.filter((i) => others(i).length).length;
      const cls = go ? "has-go" : other ? "has-app" : "";
      const meta = go || other
        ? [go && `${go} SimplyGo`, other && plural(other, "other app story", "other app stories")].filter(Boolean).join(", ")
        : plural(r.items.length, "story", "stories");
      const current = state.view === "day" && !state.q && r.date === state.date ? ' aria-current="page"' : "";
      return `<li><a class="stop ${cls}" href="#${r.date}"${current}>
        <span class="dot" aria-hidden="true"></span>
        <span class="stop-name">${esc(shortDate(r.date))}</span>
        <span class="stop-meta">${esc(meta)}</span></a></li>`;
    }).join("");
    const all = $("#all-link");
    if (state.view === "simplygo" && !state.q) all.setAttribute("aria-current", "page");
    else all.removeAttribute("aria-current");
  }

  /* ---------- Story pieces ---------- */
  function tags(item) {
    if (!item.apps.length) return "";
    return `<ul class="tags" aria-label="Apps mentioned">${item.apps.map((id) =>
      `<li class="tag${id === "simplygo" ? " is-go" : ""}">${esc(appName(id))}</li>`).join("")}</ul>`;
  }

  function story(item, extraWhen = "", showAngle = true) {
    const title = item.link
      ? `<a href="${esc(item.link)}" target="_blank" rel="noopener">${esc(item.title)}</a>`
      : esc(item.title);
    const angle = showAngle && isGo(item) && item.simplygo_detail
      ? `<p class="angle"><strong>SimplyGo angle:</strong> ${esc(item.simplygo_detail)}</p>` : "";
    const when = [item.date_text, extraWhen].filter(Boolean).join(". ");
    return `<li class="story${isGo(item) ? " is-go" : ""}">
      <span class="rank">${esc(item.rank ?? "")}</span>
      <div>
        <h3>${title}</h3>
        ${when ? `<p class="when">${esc(when)}</p>` : ""}
        ${item.summary ? `<p class="summary">${esc(item.summary)}</p>` : ""}
        ${angle}${tags(item)}
      </div></li>`;
  }

  /* ---------- Day view ---------- */
  function renderDay(r) {
    const items = r.items;
    const go = items.filter(isGo);
    const goList = go.length ? go : r.highlight.filter(isGo);
    const otherCount = items.filter((i) => others(i).length).length;

    const appCounts = {};
    items.forEach((i) => others(i).forEach((a) => { appCounts[a] = (appCounts[a] || 0) + 1; }));

    const filtered = items.filter((i) =>
      state.filter === "all" ? true
        : state.filter === "simplygo" ? isGo(i)
        : state.filter === "other" ? others(i).length > 0
        : i.apps.includes(state.filter));

    const chip = (id, label, n, cls = "") =>
      `<button type="button" class="chip ${cls}" data-filter="${esc(id)}" aria-pressed="${state.filter === id}">${esc(label)} (${n})</button>`;

    const sub = [
      plural(items.length, "story", "stories") + ".",
      go.length ? `${go.length} mention${go.length === 1 ? "s" : ""} SimplyGo.` : "No SimplyGo mentions.",
      otherCount ? `${otherCount} mention${otherCount === 1 ? "s" : ""} other transport apps.` : "",
      r.checked_time ? `Checked at ${r.checked_time}.` : "",
    ].filter(Boolean).join(" ");

    const panel = goList.length
      ? `<section class="go-panel" aria-labelledby="go-h"><h3 id="go-h">SimplyGo in the news</h3>
          ${goList.map((i) => `<article class="go-entry">
            <h4>${i.link ? `<a href="${esc(i.link)}" target="_blank" rel="noopener">${esc(i.title)}</a>` : esc(i.title)}</h4>
            <p>${esc(i.simplygo_detail || i.summary)}</p>
            ${i.date_text ? `<p class="when">${esc(i.date_text)}</p>` : ""}</article>`).join("")}
        </section>`
      : `<section class="go-panel is-quiet"><h3>No SimplyGo mentions in this check</h3>
          <p>The stories below were checked and none mention SimplyGo.</p></section>`;

    $("#main").innerHTML = `
      <header class="day-head"><h2>${esc(longDate(r.date))}</h2><p class="day-sub">${esc(sub)}</p></header>
      ${panel}
      <div class="filters" role="group" aria-label="Filter stories">
        ${chip("all", "All stories", items.length)}
        ${chip("simplygo", "SimplyGo", go.length, "is-go")}
        ${chip("other", "Other apps", otherCount, "is-app")}
        ${Object.entries(appCounts).sort((a, b) => b[1] - a[1]).map(([id, n]) => chip(id, appName(id), n, "is-app")).join("")}
      </div>
      ${filtered.length
        ? `<ol class="stories">${filtered.map((i) => story(i, "", !goList.some((g) => storyKey(g) === storyKey(i)))).join("")}</ol>`
        : `<p class="empty">No stories match this filter. Choose “All stories” to see the full list.</p>`}
      <details class="about"><summary>About this check</summary>
        ${r.checked ? `<p><strong>Checked:</strong> ${esc(r.checked)}</p>` : ""}
        ${r.coverage ? `<p><strong>Coverage:</strong> ${esc(r.coverage)}</p>` : ""}
        ${r.notes ? `<p><strong>Notes:</strong> ${esc(r.notes)}</p>` : ""}
        <p>Source file: <code>${esc(r.source_file)}</code></p>
      </details>`;
  }

  /* ---------- All SimplyGo mentions ---------- */
  function renderAllGo() {
    const seen = new Map();
    [...state.data.reports].reverse().forEach((r) => {
      [...r.items, ...r.highlight].filter(isGo).forEach((i) => {
        const k = storyKey(i);
        const e = seen.get(k) || { item: i, dates: new Set() };
        e.item = i;
        e.dates.add(r.date);
        seen.set(k, e);
      });
    });
    const list = [...seen.values()].map((e) => ({ ...e, dates: [...e.dates].sort() }))
      .sort((a, b) => b.dates.at(-1).localeCompare(a.dates.at(-1)));

    $("#main").innerHTML = `
      <header class="day-head"><h2>All SimplyGo mentions</h2>
        <p class="day-sub">${esc(plural(list.length, "story", "stories"))} across ${esc(plural(state.data.reports.length, "daily check", "daily checks"))}. Each story is listed once.</p></header>
      ${list.length
        ? `<ol class="stories">${list.map((e) => story({ ...e.item, rank: "" },
            e.dates.length > 1
              ? `In ${e.dates.length} checks, first ${shortDate(e.dates[0])}, latest ${shortDate(e.dates.at(-1))}`
              : `In the check of ${shortDate(e.dates[0])}`)).join("")}</ol>`
        : `<p class="empty">No SimplyGo mentions yet. They appear here as soon as a daily report includes one.</p>`}`;
  }

  /* ---------- Search ---------- */
  function renderSearch() {
    const terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
    const seen = new Map();
    state.data.reports.forEach((r) => r.items.forEach((i) => {
      const hay = [i.title, i.summary, i.simplygo_detail, i.apps.map(appName).join(" ")].join(" ").toLowerCase();
      if (terms.every((t) => hay.includes(t)) && !seen.has(storyKey(i))) seen.set(storyKey(i), { i, date: r.date });
    }));
    const hits = [...seen.values()];
    $("#main").innerHTML = `
      <header class="day-head"><h2>Results for “${esc(state.q)}”</h2>
        <p class="day-sub">${esc(plural(hits.length, "story", "stories"))} across all checks.</p></header>
      ${hits.length
        ? `<ol class="stories">${hits.map(({ i, date }) => story({ ...i, rank: "" }, `In the check of ${shortDate(date)}`)).join("")}</ol>`
        : `<p class="empty">No stories match. Try a shorter word, such as an app name or a place.</p>`}`;
  }

  /* ---------- Routing ---------- */
  function render() {
    renderRail();
    if (!state.data.reports.length) {
      $("#main").innerHTML = `<p class="empty">No reports yet. Add a file such as <code>reports/2026-11-27.txt</code> to the repository and the dashboard will update.</p>`;
      return;
    }
    if (state.q) return renderSearch();
    if (state.view === "simplygo") return renderAllGo();
    renderDay(reportByDate(state.date));
  }

  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === "simplygo") state.view = "simplygo";
    else {
      state.view = "day";
      const target = reportByDate(h) ? h : state.data.reports[0]?.date;
      if (target !== state.date) state.filter = "all";
      state.date = target;
    }
    if (state.q) { state.q = ""; $("#search").value = ""; }
    render();
  }

  async function init() {
    try {
      const res = await fetch("data/reports.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
    } catch (err) {
      $("#main").innerHTML = `<div class="error"><p><strong>The dashboard data didn’t load</strong> (${esc(err.message)}).</p>
        <p>If you opened <code>index.html</code> straight from your computer, start a local server instead: run <code>python3 -m http.server</code> in this folder and open <code>http://localhost:8000</code>.</p>
        <p>On GitHub Pages, open the repository’s Actions tab and check that “Build and deploy dashboard” finished.</p></div>`;
      return;
    }
    state.data.apps.forEach((a) => { state.apps[a.id] = a; });
    const newest = state.data.reports[0];
    if (newest) {
      $("#latest").textContent = `Latest check: ${shortDate(newest.date)}${newest.checked_time ? `, ${newest.checked_time}` : ""}`;
    }

    $("#main").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      state.filter = state.filter === btn.dataset.filter && btn.dataset.filter !== "all" ? "all" : btn.dataset.filter;
      render();
    });
    let t;
    $("#search").addEventListener("input", (e) => {
      clearTimeout(t);
      t = setTimeout(() => { state.q = e.target.value.trim(); render(); }, 150);
    });
    window.addEventListener("hashchange", () => { route(); $("#main").focus({ preventScroll: true }); });
    route();
  }

  init();
})();
