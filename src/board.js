// The lines and departures screens. Everything shown here is the printed schedule, never live.
export function boardScreens({ S, $, view, esc, icons, api, clock, dayName, israelToday, israelClock, placeLabel, KINDS, go, render, bindField }) {
  Object.assign(S, { boardTab: "stop", station: null, day: null, line: null, lineQuery: "" });
  const NOTE = '<p class="note">לפי הלוח של משרד התחבורה, לא זמן אמת. עיכובים וביטולים לא מופיעים.</p>';
  const failure = (error) => (error.status === 429 ? "יותר מדי בקשות ברצף. חכה דקה ונסה שוב." : "לא הצלחנו להביא את הלוח. בדוק את החיבור ונסה שוב.");

  // The last answer of each list, so coming back to a screen shows it at once. Older answers are dropped.
  const slots = {};
  async function load(name, key, path, body, draw, more) {
    const old = slots[name];
    if (!more && old?.key === key && !old.error) return draw(old);
    const slot = (slots[name] = { key, data: more ? old.data : null, loading: true });
    draw(slot);
    try {
      const data = await api(path, body);
      if (slot !== slots[name]) return;
      if (more) data.departures = [...old.data.departures, ...data.departures];
      Object.assign(slot, { data, loading: false });
    } catch (error) {
      if (slot !== slots[name]) return;
      Object.assign(slot, { error: failure(error), loading: false });
    }
    draw(slot);
  }
  const status = (slot) => (slot.error ? `<p class="form-error" role="alert">${slot.error}</p><button type="button" class="ghost-btn" data-again>ניסיון נוסף</button>`
    : slot.loading ? '<p class="sr" role="status">טוען…</p><ul class="skeleton" aria-hidden="true"><li></li><li></li><li></li></ul>' : "");

  const chip = (x) => `<span class="chip ${x.kind}">${icons[x.kind]}<b>${x.line ? esc(x.line) : KINDS[x.kind]}</b></span>`;
  const dayPick = (data) => (data ? `<label class="day-pick">יום<input type="date" id="day" min="${data.first}" max="${data.last}" value="${esc(data.date)}"/></label>` : "");
  const bindDay = (run) => $("#day")?.addEventListener("change", (e) => {
    if (!e.target.value) return;
    S.day = e.target.value === israelToday() ? null : e.target.value;
    run();
  });
  const openLine = (id) => { S.line = { id, variant: 0 }; go("line"); };
  const bar = (title, sub) => `<section class="bar"><button type="button" class="icon-btn" data-back aria-label="חזרה">${icons.back}</button><div><h1>${title}</h1><p>${sub}</p></div></section>`;
  const bindBack = () => view.querySelector("[data-back]").addEventListener("click", () => history.back());

  // Each history entry keeps what it showed, so Back and Forward bring the same station, search and line.
  const remember = () => history.replaceState({ ...history.state, board: { station: S.station, boardTab: S.boardTab, day: S.day, lineQuery: S.lineQuery, line: S.line && { ...S.line } } }, "");

  /* ---------- departures from a station ---------- */
  const depRow = (d, date) => {
    const where = [d.train ? `רכבת ${esc(d.train)}` : esc(d.operator), d.platform ? `רציף ${esc(d.platform)}` : "", d.code && d.kind !== "train" ? `תחנה ${esc(d.code)}` : ""].filter(Boolean).join(" · ");
    return `<li><button type="button" data-line="${d.id}">${chip(d)}<span><b>אל ${esc(d.to)}</b><small>${where}</small></span><time>${clock(d.time)}${d.time >= 86400 ? `<small>${dayName(date, d.time)}</small>` : ""}</time></button></li>`;
  };

  function drawDepartures(slot) {
    const box = $("#boardResult");
    if (!box || S.view !== "board" || S.boardTab !== "stop") return;
    const d = slot.data;
    const empty = d && !slot.loading && !d.departures.length
      ? `<p class="note">${d.outOfRange ? "אין לוח זמנים לתאריך הזה." : "אין יציאות ביום הזה מהשעה הזאת. אפשר לבחור יום אחר."}</p>` : "";
    box.innerHTML = `${dayPick(d)}${d?.departures.length ? `<ul class="deps">${d.departures.map((x) => depRow(x, d.date)).join("")}</ul>` : ""}${empty}${status(slot)}
      ${d?.next != null && !slot.loading ? '<button type="button" class="ghost-btn" id="moreBtn">יציאות מאוחרות יותר</button>' : ""}`;
    bindDay(showDepartures);
    $("#moreBtn")?.addEventListener("click", () => showDepartures(d.next));
    box.querySelector("[data-again]")?.addEventListener("click", () => showDepartures());
    box.querySelectorAll("[data-line]").forEach((b) => b.addEventListener("click", () => openLine(+b.dataset.line)));
  }

  function showDepartures(after) {
    remember();
    if (!S.station) return;
    const body = { id: S.station.id, date: S.day ?? undefined };
    // "Now" moves on, so the list of today is asked again after a few minutes.
    const key = JSON.stringify([body, S.day ?? Math.floor(Date.now() / 120000)]);
    if (after === undefined) return load("deps", key, "departures", body, drawDepartures);
    return load("deps", slots.deps.key, "departures", { ...body, date: slots.deps.data.date, after }, drawDepartures, true);
  }

  /* ---------- line search ---------- */
  function drawFound(slot) {
    const box = $("#boardResult");
    if (!box || S.view !== "board" || S.boardTab !== "line") return;
    const d = slot.data;
    box.innerHTML = `${d?.lines.length ? `<ul class="deps">${d.lines.map((x) => `<li><button type="button" data-line="${x.id}">${chip(x)}<span><b>אל ${esc(x.to)}</b><small>מ${esc(x.from)}</small><small>${esc(x.operator)}</small></span><span></span></button></li>`).join("")}</ul>` : ""}
      ${d && !d.lines.length ? '<p class="note">לא נמצא קו כזה.</p>' : ""}${d?.more ? '<p class="note">יש עוד תוצאות. הוסף שם של עיר אחרי המספר, למשל: 1 חיפה.</p>' : ""}${status(slot)}`;
    box.querySelector("[data-again]")?.addEventListener("click", showFound);
    box.querySelectorAll("[data-line]").forEach((b) => b.addEventListener("click", () => openLine(+b.dataset.line)));
  }
  const showFound = () => {
    remember();
    if (S.lineQuery) load("found", S.lineQuery, "lines", { q: S.lineQuery }, drawFound);
  };

  function linesHtml() {
    const tab = (key, title, sub) => `<button type="button" data-tab="${key}" aria-pressed="${S.boardTab === key}"><b>${title}</b><span>${sub}</span></button>`;
    return `${bar("קווים ויציאות", "לפי הלוח")}
    <div class="page">
      <div class="modes" role="group" aria-label="מה לחפש">${tab("stop", "מתחנה", "מה יוצא ומתי")}${tab("line", "לפי קו", "תחנות ושעות")}</div>
      ${S.boardTab === "stop" ? `<div class="field solo"><label for="station">תחנה</label>
        <input id="station" type="text" role="combobox" aria-expanded="false" aria-controls="stationList" aria-autocomplete="list" autocomplete="off" enterkeyhint="search" placeholder="שם תחנה או עיר" value="${esc(S.station?.label)}"/>
        <ul id="stationList" class="suggest" role="listbox" aria-label="תחנה" hidden></ul></div>`
      : `<form class="line-form" id="lineForm"><input id="lineQuery" type="search" enterkeyhint="search" autocomplete="off" maxlength="60" aria-label="מספר קו, ואפשר גם עיר" placeholder="מספר קו, למשל 480" value="${esc(S.lineQuery)}"/><button type="submit" class="primary">חיפוש</button></form>`}
      <div id="boardResult" class="page-part"></div>
      ${NOTE}
    </div>`;
  }

  function bindLines() {
    bindBack();
    view.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { S.boardTab = b.dataset.tab; render(); }));
    if (S.boardTab === "stop") {
      bindField("station", { stopsOnly: true, onChoose: () => { $("#station").blur(); showDepartures(); } });
      showDepartures();
    } else {
      $("#lineForm").addEventListener("submit", (e) => {
        e.preventDefault();
        S.lineQuery = $("#lineQuery").value.trim();
        $("#lineQuery").blur();
        delete slots.found;
        if (!S.lineQuery) $("#boardResult").innerHTML = "";
        showFound();
      });
      showFound();
    }
  }

  /* ---------- one line ---------- */
  function drawLine(slot) {
    const box = $("#lineResult");
    if (!box || S.view !== "line") return;
    const d = slot.data;
    if (!d) { box.innerHTML = status(slot); box.querySelector("[data-again]")?.addEventListener("click", showLine); return; }
    const [h, m] = israelClock().split(":");
    const now = d.date === israelToday() ? h * 3600 + m * 60 : 0;
    $("#lineTitle").innerHTML = `${d.line ? `קו ${esc(d.line)}` : KINDS[d.kind]} · ${esc(d.operator)}`;
    $("#lineSub").textContent = `מ${d.from} אל ${d.to}`;
    box.innerHTML = `${dayPick(d)}
      ${d.variants.length > 1 ? `<div class="modes" role="group" aria-label="חלופות של הקו">${d.variants.map((v, i) => `<button type="button" data-variant="${i}" aria-pressed="${i === d.variant}"><b>${i ? `חלופה ${i + 1}` : "המסלול העיקרי"}</b><span>${v.stops} תחנות · ${v.trips} יציאות</span></button>`).join("")}</div>` : ""}
      <h2>יציאות מהתחנה הראשונה</h2>
      ${d.times.length ? `<ul class="dep-times">${d.times.map((t) => `<li class="${t < now ? "past" : ""}">${clock(t)}${t >= 86400 ? `<small>${dayName(d.date, t)}</small>` : ""}</li>`).join("")}</ul>` : `<p class="note">${d.outOfRange ? "אין לוח זמנים לתאריך הזה." : "אין יציאות ביום הזה. אפשר לבחור יום אחר."}</p>`}
      <h2>התחנות לפי הסדר</h2>
      <ul class="line-stops">${d.stops.map((s) => `<li><button type="button" data-stop="${esc(s.id)}" data-name="${esc(placeLabel(s))}"><span><b>${esc(s.name)}</b><small>${esc(s.city)}${s.code && d.kind !== "train" ? ` · תחנה ${esc(s.code)}` : ""}</small></span><time>${s.after ? `+${Math.round(s.after / 60)} דק׳` : "מוצא"}</time></button></li>`).join("")}</ul>
      ${status(slot)}`;
    bindDay(() => { S.line.variant = 0; showLine(); });
    box.querySelectorAll("[data-variant]").forEach((b) => b.addEventListener("click", () => { S.line.variant = +b.dataset.variant; showLine(); }));
    box.querySelectorAll("[data-stop]").forEach((b) => b.addEventListener("click", () => {
      S.station = { id: b.dataset.stop, label: b.dataset.name };
      S.boardTab = "stop";
      go("board");
    }));
  }
  function showLine() {
    remember();
    const body = { line: S.line.id, variant: S.line.variant, date: S.day ?? undefined };
    return load("line", JSON.stringify([body, S.day ?? israelToday()]), "lines", body, drawLine);
  }

  const lineHtml = () => `<section class="bar"><button type="button" class="icon-btn" data-back aria-label="חזרה">${icons.back}</button><div><h1 id="lineTitle">מידע על קו</h1><p id="lineSub">לפי הלוח</p></div></section>
    <div class="page"><div id="lineResult" class="page-part"></div>${NOTE}</div>`;
  const bindLine = () => { bindBack(); showLine(); };

  return { linesHtml, bindLines, lineHtml, bindLine };
}
