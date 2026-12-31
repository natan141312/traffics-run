// Favourite places: home, work and any others. They stay on this device; signed in, under the person's own key.
// Pure helpers first, so they can be tested without a browser.
export const FIXED = { home: "בית", work: "עבודה" };

export const samePlace = (a, b) => Boolean(a && b) && (a.id || b.id ? a.id === b.id : a.lat === b.lat && a.lon === b.lon);
const slim = ({ id, lat, lon, label }) => (id ? { id, label } : { lat, lon, label });

// One home, one work. Another place is replaced when it is edited (at) or saved again.
export function putPlace(list, { kind, name, place }, at = -1) {
  const item = { kind, name: FIXED[kind] ?? (name?.trim() || place.label), place: slim(place) };
  const same = (p, i) => i === at || (kind in FIXED ? p.kind === kind : p.kind === kind && samePlace(p.place, place));
  const i = list.findIndex(same);
  const rest = list.filter((p, n) => n === i || !same(p, n));
  return i < 0 ? [...rest, item] : rest.map((p) => (p === list[i] ? item : p));
}
// What was saved before signing in joins the account's own places, which win.
export const mergePlaces = (own, guest) => guest.reduce((all, p) => (all.some((o) => (p.kind in FIXED ? o.kind === p.kind : samePlace(o.place, p.place))) ? all : [...all, p]), own);

export const matching = (list, q) => list.filter((p) => !q || p.name.startsWith(q));

// Recent searches: addresses too, but never the person's own position.
export function addRecent(list, from, to, here) {
  if ([from, to].some((p) => !p.id && p.label === here)) return list;
  return [{ from: slim(from), to: slim(to) }, ...list.filter((r) => !samePlace(r.from, from) || !samePlace(r.to, to))].slice(0, 5);
}

export function placesScreens({ S, $, view, esc, icons, savePlaces, go, render, bindField, guestNote, goTo, HERE }) {
  const icon = (kind) => icons[kind] ?? icons.star;

  function chipsHtml() {
    const chip = (p, i) => `<button type="button" class="place" data-place="${i}">${icon(p.kind)}<span><b>${esc(p.name)}</b>${p.kind in FIXED ? `<small>${esc(p.place.label)}</small>` : ""}</span></button>`;
    const missing = Object.keys(FIXED).filter((kind) => !S.places.some((p) => p.kind === kind))
      .map((kind) => `<button type="button" class="place unset" data-add="${kind}">${icon(kind)}<span><b>${FIXED[kind]}</b><small>הוספת כתובת</small></span></button>`);
    const order = S.places.map((p, i) => [p, i]).sort(([a], [b]) => rank(a) - rank(b));
    return `<section class="places" aria-label="מקומות מועדפים"><div class="place-row">${order.map(([p, i]) => chip(p, i)).join("")}${missing.join("")}
      <button type="button" class="place unset" data-add="other">${icons.star}<span><b>מקום נוסף</b><small>הוספה</small></span></button></div>
      ${S.places.length ? '<button type="button" class="text-btn" data-manage>עריכת המועדפים</button>' : ""}</section>`;
  }
  const rank = (p) => ({ home: 0, work: 1 })[p.kind] ?? 2;
  const edit = (kind, at = -1, place = null) => {
    const old = S.places[at];
    S.placeEdit = { kind, at, name: old?.name ?? "" };
    S.place = old?.place ?? place;
    go("places");
  };
  function bindChips() {
    view.querySelectorAll("[data-place]").forEach((b) => b.addEventListener("click", () => goTo(S.places[b.dataset.place].place)));
    view.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => edit(b.dataset.add)));
    view.querySelector("[data-manage]")?.addEventListener("click", () => { S.placeEdit = null; go("places"); });
  }

  // The star on the results screen.
  const canSave = () => S.to && !(S.to.label === HERE && !S.to.id) && !S.places.some((p) => samePlace(p.place, S.to));
  const starHtml = () => (canSave() ? `<button type="button" class="icon-btn" id="starBtn" aria-label="שמירת היעד במועדפים">${icons.star}</button>` : "");
  const bindStar = () => $("#starBtn")?.addEventListener("click", () => edit("other", -1, S.to));

  function placesHtml() {
    const e = S.placeEdit;
    const head = (title) => `<section class="bar"><button type="button" class="icon-btn" data-back aria-label="חזרה">${icons.back}</button><div><h1>${title}</h1></div></section>`;
    if (!e) return `${head("המקומות שלי")}<div class="page">
      ${S.places.length ? `<ul class="links">${S.places.map((p, i) => `<li><button type="button" class="trip-link" data-edit="${i}"><b>${esc(p.name)}</b><span>${esc(p.place.label)}</span></button>
        <button type="button" class="icon-btn" data-drop="${i}" aria-label="מחיקת ${esc(p.name)}">${icons.close}</button></li>`).join("")}</ul>` : '<p class="note">עוד אין מקומות שמורים.</p>'}
      <button type="button" class="ghost-btn" data-add="other">${icons.star}הוספת מקום</button>${note()}</div>`;
    return `${head(e.at >= 0 ? "עריכת מקום" : "הוספת מקום")}<div class="page">
      <form id="placeForm" class="auth" novalidate>
        <div class="choice" role="group" aria-label="סוג המקום">${[...Object.entries(FIXED), ["other", "אחר"]].map(([kind, label]) => `<button type="button" data-kind="${kind}" aria-pressed="${e.kind === kind}">${icon(kind)}${label}</button>`).join("")}</div>
        <div class="field solo"><label for="place">כתובת, עסק או תחנה</label>
          <input id="place" type="text" role="combobox" aria-expanded="false" aria-controls="placeList" aria-autocomplete="list" autocomplete="off" enterkeyhint="search" placeholder="רחוב, מספר ועיר" value="${esc(S.place?.label)}"/>
          <ul id="placeList" class="suggest" role="listbox" aria-label="מקום" hidden></ul></div>
        ${e.kind === "other" ? `<div class="plain-field"><label for="placeName">שם קצר</label><input id="placeName" type="text" maxlength="30" autocomplete="off" placeholder="למשל: סבתא" value="${esc(e.name)}"/></div>` : ""}
        <p class="form-error" id="placeError" role="alert"></p>
        <button type="submit" class="primary">שמירה</button>
      </form>${note()}</div>`;
  }
  const note = () => `<p class="note">המקומות נשמרים רק במכשיר הזה.</p>${guestNote()}`;

  function bindPlaces() {
    view.querySelector("[data-back]").addEventListener("click", () => history.back());
    view.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => edit(S.places[b.dataset.edit].kind, +b.dataset.edit)));
    view.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => edit(b.dataset.add)));
    view.querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.drop;
      if (!confirm(`למחוק את ״${S.places[i].name}״ מהמועדפים?`)) return;
      savePlaces(S.places.filter((_, n) => n !== i));
      render();
    }));
    if (!S.placeEdit) return;
    bindField("place");
    const keep = () => { S.placeEdit.name = $("#placeName")?.value ?? S.placeEdit.name; };
    view.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
      keep();
      const typed = $("#place").value;
      S.placeEdit.kind = b.dataset.kind;
      render();
      $("#place").value = typed;
      view.querySelector(`[data-kind="${b.dataset.kind}"]`).focus();
    }));
    $("#placeForm").addEventListener("submit", (event) => {
      event.preventDefault();
      keep();
      if (!S.place) { $("#placeError").textContent = "בוחרים את הכתובת מהרשימה שנפתחת."; return $("#place").focus(); }
      const { kind, name, at } = S.placeEdit;
      const old = S.places.find((p, i) => p.kind === kind && i !== at);
      if (kind in FIXED && old && !confirm(`כבר שמורה כתובת ל״${FIXED[kind]}״: ${old.place.label}. להחליף אותה?`)) return;
      savePlaces(putPlace(S.places, { kind, name, place: S.place }, at));
      history.back();
    });
  }

  return { chipsHtml, bindChips, starHtml, bindStar, placesHtml, bindPlaces };
}
