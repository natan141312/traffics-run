import { art, emptyArt, icons } from "./icons.js";
import { locate, quiet, readAt, refusal } from "./gps.js";
import { along, atStop, compassHeading, distanceText, inStation, mapsLink, nextStep, side, towards, turnTo, walkLink, wrongStop, waitText } from "./walk.js";
import { checkSign, readSign } from "./sign.js";
import { onBoard, platformText, platformsAt, viaText } from "./rail.js";
import { drawMap } from "./map.js";
import * as account from "./account.js";
import { dueAlert, shareText } from "./alerts.js";
import { reasons } from "./why.js";
import { boardScreens } from "./board.js";
import { swipeToDelete, withoutIndex } from "./swipe.js";
import { SOURCE, byPhone, compare, liveTarget, missedChange, sourceText, withLive } from "./live.js";
import { addRecent, matching, mergePlaces, placesScreens, samePlace } from "./places.js";

const MODES = {
  moovit: { label: "מוביט", icon: "bus", what: "אוטובוסים", none: "לא נמצא מסלול באוטובוס בלבד." },
  train: { label: "רכבת", icon: "train", what: "רכבת ישראל", none: "לא נמצא מסלול ברכבת בלבד." },
  hybrid: { label: "הייבריד", icon: "hybrid", what: "אוטובוס ורכבת יחד", none: "לא נמצא מסלול." },
};
const KINDS = { bus: "אוטובוס", train: "רכבת", lightrail: "רכבת קלה", cable: "רכבל / כרמלית", taxi: "מונית שירות" };
const HERE = "המיקום שלי";

const $ = (sel) => document.querySelector(sel);
const view = $("#view");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Signed out, everything works but lasts only until the site is closed. Signed in, it stays on the device.
const store = {
  get(key, fallback) { try { return JSON.parse(sessionStorage.getItem(key) ?? localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) {
    try {
      const [use, other] = signedIn() ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
      use.setItem(key, JSON.stringify(value));
      if (S.account === "ready") other.removeItem(key);
    } catch { /* private mode: keep going */ }
  },
};
const signedIn = () => Boolean(S.user?.emailVerified);
// A picture chosen here stays on this device; a Google account brings its own.
const photo = () => { try { return localStorage.getItem(`tr:photo:${S.user?.uid}`) || S.user?.photoURL || ""; } catch { return S.user?.photoURL || ""; } };
// One identity everywhere: a chosen character, otherwise the person's picture, otherwise the boy.
const myFace = () => (!CHARACTERS[S.avatar] && S.user ? photo() : "");
const avatar = () => (myFace() ? `<img src="${esc(myFace())}" alt="" referrerpolicy="no-referrer"/>` : faceHtml());
// The chosen character's face, or the boy, wherever there is no photo.
const faceHtml = () => `<span class="face" style="background-image:url(/art/walk/${CHARACTERS[S.avatar] ? S.avatar : "kid"}.webp)"></span>`;
async function choosePhoto(file) {
  try {
    const image = await createImageBitmap(file), side = Math.min(image.width, image.height);
    const canvas = Object.assign(document.createElement("canvas"), { width: 192, height: 192 });
    canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192);
    localStorage.setItem(`tr:photo:${S.user.uid}`, canvas.toDataURL("image/jpeg", 0.85));
    S.avatar = "photo";
    store.set("tr:avatar", S.avatar);
    render();
  } catch { toast("לא הצלחנו לקרוא את התמונה. נסה תמונה אחרת."); }
}
const gmailLink = (email) => (/@(gmail|googlemail)\.com$/i.test(email.trim()) ? '<a class="ghost-btn" target="_blank" rel="noopener" href="https://mail.google.com/">פתיחת Gmail</a>' : "");
const guestNote = () => (S.account === "ready" && !signedIn()
  ? '<div class="guest"><p><b>אתה לא מחובר.</b> הכול עובד כרגיל, אבל מסלולים, מקומות מועדפים, חיפושים ונסיעה פעילה לא יישמרו אחרי סגירת האתר.</p><button type="button" class="text-btn" data-signin>כניסה</button></div>' : "");

const S = {
  view: "home", mode: "hybrid", from: null, to: null, when: null, result: null, trip: null,
  user: null, account: "loading", authMode: "login", routes: [],
  active: store.get("tr:active", null), recent: store.get("tr:recent", []), alerts: store.get("tr:alerts", false),
  places: store.get("tr:places", []), place: null, placeEdit: null,
  avatar: store.get("tr:avatar", "logo"), badge: store.get("tr:badge", false), display: store.get("tr:display", null),
};

/* ---------- small helpers ---------- */
const clock = (sec) => {
  const s = ((sec % 86400) + 86400) % 86400;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
};
const minutes = (sec) => Math.max(1, Math.round(sec / 60));
const duration = (sec) => {
  const m = minutes(sec), h = Math.floor(m / 60);
  return h ? `${h}:${String(m % 60).padStart(2, "0")} שע׳` : `${m} דק׳`;
};
const placeLabel = (p) => (p.city && !p.name.includes(p.city) ? `${p.name}, ${p.city}` : p.name);
const changes = (n) => (n === 0 ? "בלי החלפות" : n === 1 ? "החלפה אחת" : `${n} החלפות`);
const israelToday = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jerusalem" });
const israelClock = () => new Date().toLocaleTimeString("sv-SE", { timeZone: "Asia/Jerusalem" }).slice(0, 5);
const addDays = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
function dayName(date, sec = 0) {
  const day = addDays(date, Math.floor(sec / 86400));
  const today = israelToday();
  if (day === today) return "היום";
  if (day === addDays(today, 1)) return "מחר";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" });
}
const summary = (t) => `<section class="summary"><p class="big-times"><b>${clock(t.depart)}</b><i aria-hidden="true"></i><span class="sr">עד</span><b>${clock(t.arrive)}</b><span>${duration(t.arrive - t.depart)}</span></p>
  <p class="legs">${t.legs.map(lineChip).join('<span class="then" aria-hidden="true">←</span>')}</p></section>`;
const lineChip = (leg) => `<span class="chip ${leg.kind}">${icons[leg.kind]}<b>${esc(leg.line || KINDS[leg.kind])}</b></span>`;

let toastTimer;
function toast(text) {
  $("#toast").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 5000);
}

async function api(path, body) {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw Object.assign(new Error(`${path} ${res.status}`), { status: res.status });
  return res.json();
}

// The screen slides in from the side it comes from. Browsers without view transitions just switch.
function show(back) {
  const draw = () => { render(); window.scrollTo(0, 0); view.focus({ preventScroll: true }); };
  if (!document.startViewTransition || S.display === "quick" || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return draw();
  document.documentElement.dataset.nav = back ? "back" : "forward";
  const change = document.startViewTransition(draw);
  for (const p of [change.ready, change.updateCallbackDone, change.finished]) p.catch(() => {}); // a skipped animation is fine
}
function go(name, { replace = false } = {}) {
  S.view = name;
  history[replace ? "replaceState" : "pushState"]({ view: name }, "");
  show(false);
}

/* ---------- search ---------- */
const fieldHtml = (key, label, placeholder) => `
  <div class="field">
    <label for="${key}">${label}</label>
    <input id="${key}" data-end="${key}" type="text" role="combobox" aria-expanded="false" aria-controls="${key}List" aria-autocomplete="list"
      autocomplete="off" enterkeyhint="search" placeholder="${placeholder}" value="${esc(S[key] ? S[key].label : "")}"/>
    <ul id="${key}List" class="suggest" role="listbox" aria-label="${label}" hidden></ul>
  </div>`;

const savedList = () => S.routes.map((r) => `
    <li><button type="button" class="trip-link" data-saved="${esc(r.id)}"><b>${esc(r.name || "מסלול ללא שם")}</b><span>${esc(r.from)} ← ${esc(r.to)}</span></button>
    <button type="button" class="icon-btn" data-remove="${esc(r.id)}" aria-label="מחיקת ${esc(r.name || "המסלול")}">${icons.close}</button></li>`).join("");

function homeHtml() {
  const saved = savedList();
  const recent = S.recent.map((r, i) => `
    <li class="swipe" data-row="${i}"><span class="swipe-under" aria-hidden="true">${icons.close}מחיקה</span><div class="swipe-row"><button type="button" class="trip-link" data-recent="${i}"><b>${esc(r.to.label)}</b><span>מ־${esc(r.from.label)}</span></button>
    <button type="button" class="icon-btn" data-forget="${i}" aria-label="מחיקת החיפוש ל${esc(r.to.label)}">${icons.close}</button></div></li>`).join("");
  return `
  <section class="search">
    <h1>לאן נוסעים?</h1>
    <form id="searchForm" novalidate>
      <div class="ends">
        ${fieldHtml("from", "מאיפה", "תחנה או עיר")}
        ${fieldHtml("to", "לאן", "תחנה או עיר")}
        <button type="button" class="swap" id="swapBtn" aria-label="החלפה בין מוצא ליעד">${icons.swap}</button>
      </div>
      <div class="when">
        <button type="button" class="pill" id="hereBtn">${icons.here}מהמיקום שלי</button>
        <label class="pill when-pill">${icons.clock}<span id="whenText">${whenText()}</span>
          <input id="when" type="datetime-local" aria-label="שעת יציאה" value="${S.when ? `${S.when.date}T${S.when.time}` : ""}"/></label>
        ${S.when ? '<button type="button" class="pill" id="nowBtn">עכשיו</button>' : ""}
      </div>
      <p class="form-error" id="searchError" role="alert"></p>
      <button class="primary" type="submit">חיפוש מסלול</button>
    </form>
  </section>
  <div class="page">
    ${favourites.chipsHtml()}
    <button type="button" class="board-entry" id="boardBtn">${art("bus", 40)}<span><b>קווים ויציאות</b><small>יציאות מתחנה, ומידע על כל קו</small></span></button>
    ${S.display ? "" : `<section class="first-run"><h2>איך נוח לך לראות?</h2>${displayButtons()}<p class="note">אפשר לשנות בכל רגע בפרופיל.</p></section>`}
    ${explain("כותבים מאיפה ולאן, ולוחצים ״חיפוש מסלול״. אפשר לבחור תחנה מהרשימה שנפתחת.")}
    ${!installed() || !S.alerts ? alertsHtml() : ""}
    ${guestNote()}
    ${saved ? `<section><h2>המסלולים שלי</h2><ul class="links">${saved}</ul></section>` : ""}
    ${recent ? `<section><h2>חיפושים אחרונים</h2><ul class="links">${recent}</ul><p class="note swipe-hint">החלקה ימינה מוחקת חיפוש.</p></section>` : ""}
    ${!saved && !recent ? `
    <section class="legend"><h2>ככה נראה מסלול</h2>
      ${railHtml([
        { node: "board", title: "עולים", text: S.mode === "hybrid" ? "אוטובוס עד תחנת הרכבת" : "התחנה, הקו והשעה" },
        { seg: S.mode === "train" ? "train" : "bus" },
        { node: "change", title: "מחליפים", text: S.mode === "hybrid" ? "רכבת ברוב הדרך" : "כמה הולכים וכמה זמן יש" },
        { seg: S.mode === "moovit" ? "bus" : "train" },
        ...(S.mode === "hybrid" ? [{ node: "change", title: "ממשיכים", text: "אוטובוס מהתחנה ליעד" }, { seg: "bus" }] : []),
        { node: "alight", title: "יורדים", text: "היעד שלך" },
      ])}</section>` : ""}
    <p class="note">הזמנים לפי לוחות הזמנים הרשמיים של משרד התחבורה, ולא זמן אמת. עיכובים וביטולים לא מופיעים.</p>
  </div>`;
}

const whenText = () => (S.when ? `${dayName(S.when.date)} ${S.when.time}` : "יוצאים עכשיו");

function bindHome() {
  bindDisplay();
  favourites.bindChips();
  $("#alertsBtn")?.addEventListener("click", enableAlerts);
  $("#boardBtn").addEventListener("click", () => go("board"));
  bindField("from");
  bindField("to");
  $("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); runSearch(); });
  $("#swapBtn").addEventListener("click", () => { [S.from, S.to] = [S.to, S.from]; render(); });
  $("#hereBtn").addEventListener("click", useLocation);
  $("#nowBtn")?.addEventListener("click", () => { S.when = null; render(); });
  $("#when").addEventListener("click", (e) => { try { e.target.showPicker(); } catch { /* the browser opens its own */ } });
  $("#when").addEventListener("change", (e) => {
    const [date, time] = e.target.value.split("T");
    S.when = time ? { date, time: time.slice(0, 5) } : null;
    render();
  });
  view.querySelectorAll("[data-recent]").forEach((b) => b.addEventListener("click", () => {
    ({ from: S.from, to: S.to } = S.recent[b.dataset.recent]);
    S.when = null;
    runSearch();
  }));
  const forget = (i) => {
    S.recent = withoutIndex(S.recent, i);
    store.set("tr:recent", S.recent);
    render();
    toast("החיפוש נמחק.");
  };
  view.querySelectorAll("[data-forget]").forEach((b) => b.addEventListener("click", () => forget(b.dataset.forget)));
  view.querySelectorAll("li.swipe").forEach((li) => swipeToDelete(li.querySelector(".swipe-row"), () => forget(li.dataset.row)));
  bindSaved();
}
function bindSaved() {
  view.querySelectorAll("[data-saved]").forEach((b) => b.addEventListener("click", () => openSaved(S.routes.find((r) => r.id === b.dataset.saved))));
  view.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("למחוק את המסלול השמור?")) return;
    try { await account.removeRoute(b.dataset.remove); toast("המסלול נמחק."); } catch (error) { toast(account.friendlyError(error)); }
  }));
}

// stopsOnly: stations of every kind and nothing from the outside search. onChoose runs after a pick.
function bindField(key, { stopsOnly = false, onChoose } = {}) {
  const input = $(`#${key}`), list = $(`#${key}List`);
  let items = [], current = -1, ticket = 0, timer;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); current = -1; };
  const choose = (p) => {
    S[key] = p.place ? p.place : p.id ? { id: p.id, label: placeLabel(p) } : { lat: p.lat, lon: p.lon, label: p.detail ? `${p.name}, ${p.detail}` : p.name };
    input.value = S[key].label;
    ticket++;
    close();
    if (key === "from" && !S.to) $("#to").focus();
    onChoose?.();
  };
  const mark = (i) => {
    current = i;
    [...list.children].forEach((li, n) => li.setAttribute("aria-selected", String(n === i)));
    if (i >= 0) { input.setAttribute("aria-activedescendant", `${key}-${i}`); list.children[i].scrollIntoView({ block: "nearest" }); }
  };
  // Favourites by name, and all of them in an empty field.
  const saved = (q) => (stopsOnly || key === "place" ? [] : matching(S.places, q).filter((p) => !samePlace(p.place, S[key === "from" ? "to" : "from"])));
  const savedRow = (p, i) => `<li id="${key}-${i}" role="option" aria-selected="false">${icons[p.kind] ?? icons.star}<span><b>${esc(p.name)}</b><small>${esc(p.place.label)}</small></span></li>`;
  const showSaved = () => {
    items = saved("");
    if (!items.length) return close();
    list.innerHTML = items.map(savedRow).join("");
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    current = -1;
  };
  input.addEventListener("focus", () => { input.select(); if (!input.value) showSaved(); });
  input.addEventListener("input", () => {
    S[key] = null;
    clearTimeout(timer);
    const q = input.value.trim(), mine = ++ticket;
    if (!q) return showSaved();
    if (q.length < 2) return close();
    timer = setTimeout(async () => {
      let stopList = [], failed = false, busyServer = false;
      try { stopList = (await api("stops", { q, mode: stopsOnly ? undefined : key === "place" ? "hybrid" : S.mode })).places; } catch (error) { failed = true; busyServer = error.status === 429; }
      if (mine !== ticket) return;
      const show = (places, busy) => {
        items = [...saved(q), ...stopList, ...places];
        const rows = items.map((p, i) => (p.place ? savedRow(p, i) : `<li id="${key}-${i}" role="option" aria-selected="false">${p.id ? art(p.train ? "train" : "bus", 36) : icons.here}<span><b>${esc(p.name)}</b><small>${esc(p.id ? (p.train ? "תחנת רכבת" : p.city) : p.detail || "מקום")}</small></span></li>`)).join("");
        const note = busy ? "מחפש כתובות ועסקים…" : places.length ? "כתובות ועסקים: © תורמי OpenStreetMap, Overture Maps Foundation. כשאין אצלנו תוצאה מדויקת, הטקסט שהוקלד נשלח לשירות החיפוש Photon." : items.length ? "" : busyServer ? "יותר מדי חיפושים ברצף. חכה דקה ונסה שוב." : failed ? "אין חיבור לשרת. נסה שוב." : stopsOnly ? "לא נמצאה תחנה בשם הזה" : "לא נמצאו תחנה, כתובת או עסק בשם הזה";
        list.innerHTML = rows + (note ? `<li class="empty" role="option" aria-disabled="true">${note}</li>` : "");
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        current = -1;
      };
      show([], !stopsOnly && q.length >= 3);
      if (stopsOnly || q.length < 3) return;
      // A longer pause before asking the outside service, so it is not asked on every letter.
      timer = setTimeout(async () => {
        let places = [];
        try { places = (await api("places", { q })).places; } catch { /* stations still work */ }
        if (mine === ticket) show(places, false);
      }, 350);
    }, 160);
  });
  input.addEventListener("keydown", (e) => {
    if (list.hidden || !items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); mark((current + (e.key === "ArrowDown" ? 1 : items.length)) % items.length); }
    else if (e.key === "Enter") { e.preventDefault(); choose(items[Math.max(current, 0)]); }
    else if (e.key === "Escape") close();
  });
  list.addEventListener("pointerdown", (e) => e.preventDefault()); // keep focus so blur does not close first
  list.addEventListener("click", (e) => { const li = e.target.closest("li:not(.empty)"); if (li) choose(items[[...list.children].indexOf(li)]); });
  input.addEventListener("blur", close);
}

function useLocation() {
  if (!navigator.geolocation) return toast("הדפדפן לא תומך במיקום. בחר תחנה מהרשימה.");
  toast("מאתר את המיקום שלך…");
  navigator.geolocation.getCurrentPosition(
    (p) => {
      const { latitude: lat, longitude: lon } = p.coords; // the server takes points around Israel only
      if (lat < 29 || lat > 34 || lon < 34 || lon > 36.5) return toast("המיקום שלך מחוץ לישראל. בחר תחנה מהרשימה.");
      allowLocation(true); setHere(p); toast("");
    },
    () => toast("אין גישה למיקום. אפשר לאשר בהגדרות הדפדפן או לבחור תחנה."),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  );
}
// Allowed once, the position is found by itself from then on, until it is refused or stopped by hand.
const locationAllowed = () => { try { return localStorage.getItem("tr:loc") === "yes"; } catch { return false; } };
const allowLocation = (yes) => { try { localStorage.setItem("tr:loc", yes ? "yes" : "no"); } catch { /* asked again next time */ } };
function setHere({ coords }) {
  const typing = view.contains(document.activeElement?.closest("input"));
  const known = isHere(S.from);
  S.from = { lat: coords.latitude, lon: coords.longitude, label: HERE, at: Date.now() };
  if (S.view !== "home" || (known && $("#from")?.value === HERE)) return; // the field already says so
  if (typing) { if (document.activeElement.id !== "from") $("#from").value = HERE; } else render();
}
// "My position" is where the person is now, never where they were at an earlier search.
const HERE_MAX = 60000;
function freshHere() {
  return new Promise((done) => {
    if (!navigator.geolocation) return done(false);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { S.from = { lat: coords.latitude, lon: coords.longitude, label: HERE, at: Date.now() }; done(true); },
      () => done(false), { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
  });
}
const isHere = (p) => p?.label === HERE && !p.id;
function autoHere() {
  if (S.view !== "home" || !locationAllowed() || (S.from && !isHere(S.from)) || $("#from")?.value.trim().replace(HERE, "")) return;
  navigator.geolocation?.getCurrentPosition((p) => { if (S.view === "home" && (!S.from || isHere(S.from)) && !$("#from")?.value.trim().replace(HERE, "")) setHere(p); }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
}

// Results that were found from another place are searched again after coming back to the app.
const MOVED = 150;
async function sameHere() {
  const old = S.from;
  if (S.view !== "results" || !isHere(old) || !locationAllowed() || S.result?.loading) return;
  if (await freshHere() && S.view === "results" && towards(old, S.from).metres > MOVED) runSearch();
}
// A favourite is one tap: from the place already chosen, otherwise from where the person is now.
let goingTo = 0;
async function goTo(place) {
  S.to = place;
  const typed = $("#from")?.value.trim();
  const here = isHere(S.from);
  if (here && Date.now() - (S.from.at ?? 0) <= HERE_MAX) return runSearch();
  if (!here && (S.from ? !samePlace(S.from, place) : typed)) return runSearch();
  const mine = ++goingTo;
  toast("מאתר את המיקום שלך…");
  const found = await freshHere();
  if (mine !== goingTo || S.view !== "home" || S.to !== place) return;
  toast("");
  if (found) { allowLocation(true); return runSearch(); }
  S.from = null;
  render();
  $("#searchError").textContent = "לא מצאנו את המיקום שלך. בוחרים מאיפה יוצאים, ולוחצים ״חיפוש מסלול״.";
  $("#from").focus();
}
// Signed in, each person's places have their own key, so nobody else on this device sees them after signing out.
const placesKey = () => `tr:places:${S.user.uid}`;
function savePlaces(list) {
  S.places = list;
  if (!signedIn()) return store.set("tr:places", list);
  try { localStorage.setItem(placesKey(), JSON.stringify(list)); } catch { toast("המכשיר לא הצליח לשמור את המקום."); }
}
function loadPlaces(wasIn) {
  if (!signedIn()) { if (wasIn) S.places = store.get("tr:places", []); return; }
  let own = [];
  try { own = JSON.parse(localStorage.getItem(placesKey())) ?? []; } catch { /* start empty */ }
  const guest = store.get("tr:places", []);
  try { sessionStorage.removeItem("tr:places"); localStorage.removeItem("tr:places"); } catch { /* private mode */ }
  savePlaces(mergePlaces(own, guest));
}
const favourites = placesScreens({ S, $, view, esc, icons, savePlaces, go, render, bindField, guestNote, goTo, HERE });

let searchTicket = 0;
async function runSearch() {
  // Text that was typed but not picked from the list: take it only when it names one clear place.
  for (const key of ["from", "to"]) {
    const typed = $(`#${key}`)?.value.trim();
    if (S[key] || !typed) continue;
    S[key] = await resolvePlace(typed);
  }
  if (isHere(S.from) && S.to && Date.now() - (S.from.at ?? 0) > HERE_MAX) {
    toast("מעדכן את המיקום שלך…");
    const found = await freshHere();
    toast("");
    if (!found) {
      S.from = null;
      if (S.view !== "home") go("home"); else render();
      $("#searchError").textContent = "לא הצלחנו למצוא את המיקום העכשווי שלך. נסה שוב, או בחר תחנה מהרשימה.";
      return;
    }
  }
  const missing = !S.from ? "from" : !S.to ? "to" : null;
  if (missing) {
    if (S.view !== "home") { S.view = "home"; history.pushState({ view: "home" }, ""); render(); }
    $("#searchError").textContent = missing === "from" ? "בחר מהרשימה מאיפה יוצאים." : "בחר מהרשימה לאן נוסעים.";
    return $(`#${missing}`).focus();
  }
  const mine = ++searchTicket;
  S.result = { loading: true };
  go("results", { replace: S.view === "results" });
  // The walking screen stays long enough to be seen, unless the fast mode was chosen.
  const seen = new Promise((done) => setTimeout(done, S.display === "quick" ? 0 : 1200));
  try {
    const [data] = await Promise.all([api("plan", { from: endBody(S.from), to: endBody(S.to), mode: S.mode, ...S.when }), seen]);
    if (mine !== searchTicket) return;
    S.result = data;
    S.recent = addRecent(S.recent, S.from, S.to, HERE);
    store.set("tr:recent", S.recent);
  } catch (error) {
    if (mine !== searchTicket) return;
    S.result = { failed: true, busy: error.status === 429 };
  }
  if (S.view === "results") render();
}
const endBody = (e) => (e.id ? { id: e.id } : { lat: e.lat, lon: e.lon });

async function resolvePlace(text) {
  try {
    const { places } = await api("stops", { q: text, mode: "hybrid" });
    const same = places.filter((p) => placeLabel(p) === text);
    const hit = same.length === 1 ? same[0] : places.length === 1 ? places[0] : null;
    return hit && { id: hit.id, label: placeLabel(hit) };
  } catch { return null; }
}

async function openSaved(route) {
  if (MODES[route.mode]) S.mode = route.mode;
  [S.from, S.to] = await Promise.all([resolvePlace(route.from), resolvePlace(route.to)]);
  S.when = null;
  if (S.from && S.to) return runSearch();
  if (S.view !== "home") { S.view = "home"; history.pushState({ view: "home" }, ""); }
  render(); // routes typed by hand in the old version may not name a real stop
  if (!S.from) $("#from").value = route.from;
  if (!S.to) $("#to").value = route.to;
  $("#searchError").textContent = "המסלול נשמר בטקסט חופשי. בחר את התחנות מהרשימה.";
  $(S.from ? "#to" : "#from").focus();
}

/* ---------- results ---------- */
function stripHtml(trip) {
  const parts = [];
  const walk = (sec) => sec >= 60 && parts.push(`<i class="seg walk" style="flex-grow:${sec}"></i>`);
  walk(trip.walkIn);
  trip.legs.forEach((leg, i) => {
    if (i) parts.push('<i class="dot change"></i>');
    parts.push(`<i class="seg ${leg.kind}" style="flex-grow:${leg.arrive - leg.depart}"></i>`);
  });
  walk(trip.walkOut);
  return `<div class="strip" aria-hidden="true"><i class="dot board"></i>${parts.join("")}<i class="dot alight"></i></div>`;
}

function resultsHtml() {
  const r = S.result ?? {};
  const head = `
    <section class="bar"><button type="button" class="icon-btn" data-back aria-label="חזרה לחיפוש">${icons.back}</button>
      <div><h1>${esc(S.to?.label)}</h1><p>מ־${esc(S.from?.label)}</p></div>${favourites.starHtml()}</section>`;
  const state = (title, text, action = "") => `${head}<div class="page"><div class="state">${emptyArt()}<h2>${title}</h2><p>${text}</p>${action}</div></div>`;
  if (r.loading) return `${head}<div class="page" aria-busy="true">${loader()}${'<div class="result ghost"></div>'.repeat(3)}</div>`;
  if (r.failed) return state("החיפוש לא הושלם", r.busy ? "יותר מדי חיפושים ברצף. חכה דקה ונסה שוב." : "לא הצלחנו להגיע לשרת. בדוק את החיבור ונסה שוב.", '<button type="button" class="primary" id="retryBtn">חיפוש מחדש</button>');
  if (r.outOfRange) return state("התאריך מחוץ ללוח", "יש לנו לוחות זמנים לשבועיים הקרובים בלבד. בחר תאריך קרוב יותר.");
  if (!r.trips?.length && r.walk) return `${head}<div class="page">${walkCard(r.walk)}<p class="info">אין נסיעה שמתאימה לדרך הזאת.</p></div>`;
  if (!r.trips?.length) {
    const other = S.mode !== "hybrid" ? '<button type="button" class="primary" id="hybridBtn">חיפוש אוטובוס ורכבת יחד</button>' : "";
    return state(MODES[S.mode].none, `אין שירות לפי הלוח ב־12 השעות שאחרי ${dayName(r.date)} ${clock(r.time ?? 0)}. נסה שעה אחרת או תחנה קרובה.`, other);
  }
  if (S.mode === "hybrid") return hybridHtml(r, head);
  const quickest = Math.min(...r.trips.map((t) => t.arrive - t.depart));
  return `${head}<div class="page"><p class="plan-tag">${icons.clock}לפי הלוח</p>${r.walk?.first ? walkCard(r.walk) : ""}${cardsHtml(r, 0, quickest)}${r.walk && !r.walk.first ? walkCard(r.walk) : ""}
    <button type="button" class="ghost-btn" id="laterBtn">יציאות מאוחרות יותר</button></div>`;
}
// Walking all the way. The time is an estimate from the straight line, so it says so.
const walkCard = (w) => `<section class="walk-only">${icons.walk}<div><h2>הליכה בלבד${w.fastest ? ' <span class="tag" id="walkTag">הכי מהר</span>' : ""}</h2>
  <p id="walkSum"><b>כ־${minutes(w.seconds)} דק׳</b>, בערך ${distanceText(w.metres)}</p></div>
  <div class="map" id="walkMap" hidden></div><ol class="walk-steps" id="walkSteps" hidden></ol>
  <button type="button" class="primary" id="walkShow">הצגת מסלול ההליכה</button>
  <a class="ghost-btn" target="_blank" rel="noopener" href="${esc(walkLink(w, !isHere(S.from)))}">ניווט בגוגל מפות</a></section>`;
// The street route is asked for only on a tap. It replaces the estimate with the real distance.
async function showWalk(w, button) {
  button.disabled = true;
  let route = null;
  try { ({ route } = await api("walk", { from: w.from, to: w.to })); } catch { /* the link to Google Maps still works */ }
  if (!button.isConnected) return;
  button.hidden = true;
  if (!route) { button.nextElementSibling.focus(); return toast("לא הצלחנו להביא מסלול לפי רחובות. אפשר לנווט בגוגל מפות."); }
  $("#walkSum").innerHTML = `<b>${minutes(route.seconds)} דק׳</b>, ${distanceText(route.metres)} לפי רחובות`;
  if (route.seconds > w.seconds + 60) $("#walkTag")?.remove();
  drawMap($("#walkMap"), { fix: w.from, stop: w.to, points: route.points });
  const steps = route.steps.map((s, i) => ({ ...s, text: s.type === "arrive" ? "הגעתם ליעד" : s.text, long: (route.steps[i + 1]?.at ?? s.at) - s.at }));
  $("#walkSteps").innerHTML = steps.map((s) => `<li>${esc(s.text)}${s.long >= 10 ? `<small>${distanceText(s.long)}</small>` : ""}</li>`).join("");
  $("#walkSteps").hidden = false;
}
function cardsHtml(r, first, quickest) {
  let shown = "";
  return r.trips.slice(first).map((t, n) => {
    const i = first + n;
    const day = dayName(r.date, t.depart);
    const sep = day !== shown ? `<h2 class="day">${day}</h2>` : "";
    shown = day;
    const tag = t.arrive - t.depart === quickest && r.trips.length > 1 ? '<span class="tag">הכי קצר</span>' : "";
    return `${sep}<button type="button" class="result" data-trip="${i}">
      <span class="times"><b>${clock(t.depart)}</b><i aria-hidden="true"></i><span class="sr">עד</span><b>${clock(t.arrive)}</b></span>
      <span class="dur"><b>${duration(t.arrive - t.depart)}</b>${tag}</span>
      ${stripHtml(t)}
      <span class="legs">${t.legs.map(lineChip).join("")}</span>
      ${trainsHtml(t)}
      <span class="meta">${changes(t.transfers)}${walkTotal(t) ? `, ${walkTotal(t)} דק׳ הליכה` : ""}</span>
    </button>`;
  }).join("");
}

// Hybrid answers with one complete route, drawn in full. Other departures come after it.
function hybridHtml(r, head) {
  const t = withEnds(r.trips[0]);
  const byTrain = (x) => x.legs.some((l) => l.kind === "train");
  const other = r.trips.some(byTrain) ? "כאן האוטובוס מגיע קודם. מסלול עם רכבת מופיע למטה." : "כאן הדרך המתאימה היא בלי רכבת.";
  return `${head}<div class="page">
    ${r.walk?.first ? `${walkCard(r.walk)}<h2 class="more">או בנסיעה</h2>` : ""}
    <p class="plan-tag">${icons.clock}${dayName(r.date, t.depart)}, לפי הלוח</p>
    ${summary(t)}
    ${whyHtml(t)}
    ${explain("״התחלת נסיעה״ פותחת את המסך שמלווה אותך בדרך. לחיצה על יציאה אחרת למטה מציגה אותה.")}
    ${byTrain(t) ? "" : `<p class="info">${other}</p>`}
    ${railHtml(tripRows(t), "ribbon")}
    ${tripActions(t)}
    ${r.trips.length > 1 ? `<h2 class="more">יציאות נוספות</h2>${cardsHtml(r, 1, 0)}` : ""}
    ${r.walk && !r.walk.first ? walkCard(r.walk) : ""}
    <button type="button" class="ghost-btn" id="laterBtn">יציאות מאוחרות יותר</button></div>`;
}
const withEnds = (t) => ({ ...t, date: S.result.date, from: S.from, to: S.to, mode: S.mode });
const walkTotal = (t) => Math.round((t.walkIn + t.walkOut + t.legs.reduce((a, l) => a + (l.walkBefore ?? 0), 0)) / 60);

function bindResults() {
  bindBack();
  favourites.bindStar();
  $("#walkShow")?.addEventListener("click", (e) => showWalk(S.result.walk, e.currentTarget));
  $("#retryBtn")?.addEventListener("click", runSearch);
  $("#hybridBtn")?.addEventListener("click", () => setMode("hybrid"));
  $("#laterBtn")?.addEventListener("click", () => {
    const next = Math.max(...S.result.trips.map((t) => t.depart)) + 60;
    S.when = { date: addDays(S.result.date, Math.floor(next / 86400)), time: clock(next) };
    runSearch();
  });
  view.querySelectorAll("[data-trip]").forEach((b) => b.addEventListener("click", () => {
    S.trip = withEnds(S.result.trips[b.dataset.trip]);
    go("trip");
  }));
  if ($("#startBtn")) bindTripActions(withEnds(S.result.trips[0]));
}

/* ---------- trip ---------- */
function railHtml(rows, look = "") {
  const tag = (r) => ["board", "ride", "walk"].map((k) => (r[k] === undefined ? "" : `data-${k}="${r[k]}"`)).join(" ");
  return `<ol class="rail ${look}">${rows.map((r, i) => (r.node
    ? `<li ${tag(r)} class="node ${r.node} ${rows[i + 1]?.seg ? `to ${rows[i + 1].seg}` : ""}"><i aria-hidden="true"></i>${r.time ? `<time>${r.time}</time>` : ""}<div><b>${r.title}</b>${r.text ? `<span>${r.text}</span>` : ""}</div></li>`
    : `<li ${tag(r)} class="link ${r.seg}"><i aria-hidden="true"></i>${r.body ? `<div>${r.body}</div>` : ""}</li>`)).join("")}</ol>`;
}
const where = (leg, stop) => (leg.kind === "train" ? `תחנת הרכבת ${esc(stop.name)}` : esc(stop.name));
const platform = (stop) => (stop.platform ? `רציף ${esc(stop.platform)}` : "");
// The number on the sign at the stop. Trips stored before it was kept have none.
// At a train station no sign shows it, so there it is a side detail.
const stopNo = (stop, leg) => (!stop.code ? "" : leg?.kind === "train" ? `<span class="station-no">מספר תחנה ${esc(stop.code)}</span>` : `<span class="stop-no">תחנה ${esc(stop.code)}</span>`);
// The way of a train: every station until getting off.
const viaHtml = (leg) => (leg.kind === "train" ? `<span class="via">${esc(viaText(leg))}</span>` : "");
// The trains of a result, each by its last station, boarding and getting off.
const trainsHtml = (t) => t.legs.filter((l) => l.kind === "train").map((l) => `<span class="train-line"><b>רכבת לכיוון ${esc(l.headsign)}</b>
      <span>${clock(l.depart)} ${esc(l.stops[0].name)} ${stopNo(l.stops[0], l)}</span><span>${clock(l.arrive)} ${esc(l.stops.at(-1).name)} ${stopNo(l.stops.at(-1), l)}</span>${viaHtml(l)}</span>`).join("");
// Where to board a train: what the board in the station says, and the platform as far as it is known.
const boardHtml = (leg) => (leg.kind === "train" ? `<span class="rail-sign"><small>חפש בשלט</small><b>${esc(onBoard(leg))}</b><span>${esc(platformText(leg.stops[0]))}</span>${platformsAt(leg.stops[0]).platform ? "" : '<a href="https://www.rail.co.il/" target="_blank" rel="noopener">לראות את הרציף באתר רכבת ישראל</a>'}</span>` : "");
const tag = (word, kind = "") => `<em class="do-tag ${kind}">${word}</em>`;
const walkRow = (sec, leg) => ({ walk: leg, seg: "walk", body: `<p class="ride">${icons.walk}הליכה, ${minutes(sec)} דק׳</p>` });

function tripRows(t) {
  const rows = [];
  if (t.walkIn >= 60) rows.push({ node: "start", time: clock(t.depart), title: esc(t.from.label) }, walkRow(t.walkIn, 0));
  t.legs.forEach((leg, i) => {
    const first = leg.stops[0], last = leg.stops.at(-1), mid = leg.stops.slice(1, -1);
    const next = t.legs[i + 1];
    if (!i || leg.walkBefore >= 60) rows.push({ board: i, node: "board", time: clock(leg.depart), title: where(leg, first), text: tag(i ? "עולים שוב" : "עולים") + stopNo(first, leg) + (platform(first) ? `<span class="stop-no">${platform(first)}</span>` : "") + boardHtml(leg) });
    const count = `${leg.stops.length - 1} ${leg.stops.length === 2 ? "תחנה" : "תחנות"}, ${duration(leg.arrive - leg.depart)}`;
    rows.push({ ride: i, seg: leg.kind, body: `<p class="ride">${lineChip(leg)}<span>${leg.headsign ? `לכיוון ${esc(leg.headsign)}` : KINDS[leg.kind]}</span></p>
      <p class="op">${esc(leg.operator)}</p>
      ${mid.length ? `<details ${leg.kind === "train" ? "open" : ""}><summary>${count}</summary><ul>${mid.map((s) => `<li><time>${clock(s.time)}</time>${esc(s.name)}</li>`).join("")}</ul></details>` : `<p class="op">${count}</p>`}` });
    if (next && next.walkBefore < 60) {
      const wait = minutes(next.depart - leg.arrive);
      const to = next.stops[0], same = last.code === to.code, trains = leg.kind === "train" && next.kind === "train";
      rows.push({ board: i + 1, node: "change", time: clock(leg.arrive), title: where(leg, last), text: tag(`מחליפים, ${wait} דק׳`, "change")
        + (trains ? `<span class="from-to">יורדים מהרכבת לכיוון ${esc(leg.headsign)}, עולים על הרכבת לכיוון ${esc(next.headsign)}</span>${stopNo(last, leg)}`
          : same ? stopNo(last, leg) : `${leg.kind === "train" ? "" : `<span class="stop-no">יורדים בתחנה ${esc(last.code)}</span>`}${next.kind === "train" ? "" : `<span class="stop-no">עולים בתחנה ${esc(to.code)}</span>`}`)
        + (platform(to) ? `<span class="stop-no">${platform(to)}</span>` : "") + boardHtml(next) + `<small>ממשיכים ב־${clock(next.depart)}</small>` });
    } else {
      rows.push({ node: "alight", time: clock(leg.arrive), title: where(leg, last), text: tag(next ? "יורדים, ממשיכים ברגל" : "יורדים", "off") + stopNo(last, leg) });
      if (next) rows.push(walkRow(next.walkBefore, i + 1));
    }
  });
  if (t.walkOut >= 60) rows.push(walkRow(t.walkOut, t.legs.length), { node: "end", time: clock(t.arrive), title: esc(t.to.label) });
  return rows;
}

function tripHtml() {
  const t = S.trip;
  return `
  <div class="page">
    <section class="title"><button type="button" class="icon-btn" data-back aria-label="חזרה לתוצאות">${icons.back}</button>
      <h1>פרטי נסיעה</h1><span class="tag-plan">לוח זמנים מתוכנן</span></section>
    <p class="note">${esc(t.to.label)}, ${dayName(t.date, t.depart)}</p>
    <section class="ride-head"><p><small>יציאה</small><b>${clock(t.depart)}</b></p><p class="mid"><span>${duration(t.arrive - t.depart)}</span><span>${changes(t.transfers)}</span></p><p><small>הגעה</small><b>${clock(t.arrive)}</b></p></section>
    ${S.result?.trips?.length ? whyHtml(t) : ""}
    ${explain("״התחלת נסיעה״ פותחת את המסך שמלווה אותך בדרך.")}
    ${railHtml(tripRows(t), "ribbon")}
    ${tripActions(t)}</div>`;
}
const tripActions = (t) => `<div class="actions"><button type="button" class="primary" id="startBtn">התחלת נסיעה</button>
      ${t.from.id && t.to.id ? `<button type="button" class="ghost-btn" id="saveBtn">${icons.save}${signedIn() ? "שמירה" : "כניסה ושמירה"}</button>` : ""}</div>${guestNote()}`;

function bindTrip() {
  bindBack();
  bindTripActions(S.trip);
}
function bindTripActions(trip) {
  $("#startBtn").addEventListener("click", () => {
    if (S.active && !confirm("יש כבר נסיעה פעילה. להחליף אותה בנסיעה הזאת?")) return;
    setActive({ ...trip, leg: 0, aboard: false });
    go("active");
    startGps(); // one permission, straight from the tap, for the whole trip
    // Leaving soon: straight to the way to the stop.
    if (walkStop(S.active) && trip.legs[0].depart - serviceSeconds(trip.date) < 3600) { startWalk(); go("walk"); }
  });
  $("#saveBtn")?.addEventListener("click", async (e) => {
    if (!signedIn()) { S.afterSignIn = true; toast("מסלולים נשמרים בחשבון. התחבר, ואז אפשר לשמור."); return go("account"); }
    const t = trip, button = e.currentTarget;
    button.disabled = true;
    try {
      await account.saveRoute({
        name: `${t.from.label} ← ${t.to.label}`, from: t.from.label, to: t.to.label, mode: t.mode,
        note: t.legs.map((l) => (l.line ? `קו ${l.line}` : KINDS[l.kind])).join(", "),
      });
      toast("המסלול נשמר בחשבון שלך.");
    } catch (error) { button.disabled = false; toast(account.friendlyError(error)); }
  });
}

/* ---------- active trip ---------- */
function setActive(value) {
  S.active = value;
  store.set("tr:active", value);
}

function untilText(t, sec) {
  const now = israelClock().split(":");
  const diff = Math.round((Date.parse(addDays(t.date, Math.floor(sec / 86400))) - Date.parse(israelToday())) / 60000)
    + Math.floor((((sec % 86400) + 86400) % 86400) / 60) - (now[0] * 60 + +now[1]);
  if (diff > 90) return dayName(t.date, sec);
  if (diff > 0) return `בעוד ${diff} דק׳`;
  return diff === 0 || (t.legs[t.leg]?.source && diff === -1) ? "עכשיו" : "השעה עברה";
}

function activeHtml() {
  const t = liveTrip();
  if (!t) return `
    <section class="bar"><div><h1>נסיעה פעילה</h1><p>כאן רואים רק את הצעד הבא</p></div></section>
    <div class="page"><div class="state">${emptyArt()}<h2>אין נסיעה פעילה</h2><p>נראה שאין לך נסיעה פעילה כרגע.<br>חפש מסלול וצא לדרך!</p><button type="button" class="primary" id="toSearch">חיפוש מסלול</button></div></div>`;
  const total = t.legs.length * 2, step = t.leg * 2 + (t.aboard ? 1 : 0);
  const head = `<section class="bar"><div><h1>${esc(t.to.label)}</h1><p>הגעה ${clock(t.arrive)}, ${t.estimated ? SOURCE.estimate : SOURCE.plan}</p></div></section>
    <div class="progress" role="progressbar" aria-label="התקדמות בנסיעה" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${step}">
      ${t.legs.map((l, i) => `<i class="seg ${l.kind} ${i < t.leg ? "done" : i === t.leg && t.aboard ? "now" : ""}" style="flex-grow:${l.arrive - l.depart}"></i>`).join('<i class="dot change"></i>')}</div>`;
  if (t.leg >= t.legs.length) return `${head}<div class="page"><section class="step alight"><p class="do">הגעת</p><h2>${esc(t.to.label)}</h2>
      ${t.walkOut >= 60 ? `<p>נשארו ${minutes(t.walkOut)} דק׳ הליכה.</p>` : ""}</section><button type="button" class="primary" id="endBtn">סיום הנסיעה</button>${liveRail(t)}</div>`;
  const leg = t.legs[t.leg], next = t.legs[t.leg + 1];
  const stop = t.aboard ? leg.stops.at(-1) : leg.stops[0];
  const time = t.aboard ? leg.arrive : leg.depart;
  const walk = t.leg ? leg.walkBefore : t.walkIn;
  const rides = leg.stops.length - 1;
  return `${head}<div class="page">
    <section class="step ${t.aboard ? (next ? "change" : "alight") : "board"}">
      <img class="step-art" src="/art/${t.aboard ? (next ? "swap" : "alight") : "board"}.webp" alt=""/>
      <p class="do">${t.aboard ? "יורדים ב" : "עולים ב"}</p>
      <h2>${where(leg, stop)}</h2>
      ${stopNo(stop, leg)}
      <p class="step-time"><b>${clock(time)}</b><span><span id="stepUntil">${untilText(t, time)}</span></span></p>
      ${liveHtml()}
      <div class="step-line">${lineChip(leg)}<span>${t.aboard ? `${rides === 1 ? "תחנה אחת" : `${rides} תחנות`} מהעלייה` : leg.headsign ? `לכיוון ${esc(leg.headsign)}` : ""}</span>${platform(stop) ? `<b class="plat">${platform(stop)}</b>` : ""}</div>
      ${t.aboard ? "" : boardHtml(leg)}
      ${viaHtml(leg)}
      ${!t.aboard && walk >= 60 ? `<p class="hint">${icons.walk}${minutes(walk)} דק׳ הליכה עד התחנה</p>` : ""}
      ${t.aboard && rides > 1 ? `<p class="hint">התחנה שלפני: ${esc(leg.stops.at(-2).name)}</p>` : ""}
    </section>
    ${walkStop(t) ? `${guideHtml()}<button type="button" class="ghost-btn" id="walkBtn">${icons.walk}הדרך לתחנה במסך מלא</button>${signHtml(t, stop)}` : ""}
    ${explain(t.aboard ? "כשירדת, לוחצים ״ירדתי״ ועוברים לצעד הבא." : "כשעלית, לוחצים ״עליתי״. המסך מראה רק את הצעד הבא.")}
    ${alertsHtml()}
    <button type="button" class="confirm ${t.aboard ? "yes" : "no"}" id="aboardBtn" aria-pressed="${t.aboard}">${t.aboard ? icons.check : ""}עליתי</button>
    ${t.aboard ? '<button type="button" class="primary" id="offBtn">ירדתי</button>' : ""}
    ${next ? `<p class="next">אחר כך: ${lineChip(next)} ב־${clock(next.depart)} מ${where(next, next.stops[0])} ${stopNo(next.stops[0], next)}</p>${boardHtml(next)}${viaHtml(next)}` : ""}
    ${guestNote()}<p class="note">״עליתי״ ו״ירדתי״ מסומנים רק על ידך.</p>
    ${liveRail(t)}
    ${shareLink(t)}
    <button type="button" class="text-btn" id="endBtn">ביטול הנסיעה</button></div>`;
}

/* ---------- alerts and sharing ---------- */
const shareLink = (t) => `<a class="ghost-btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText(t, location.origin))}">${icons.share}שיתוף בוואטסאפ</a>`;

// Installing to the home screen: Android offers its own dialog, iPhone only by hand.
let installPrompt;
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function alertsHtml() {
  const permission = "Notification" in window ? Notification.permission : "unsupported";
  const system = permission === "granted" ? "כולל התראת מערכת."
    : permission === "denied" ? "התראות המערכת חסומות בדפדפן, אז רק באנר, צליל ורטט."
    : permission === "default" ? "" : "כאן אין התראות מערכת, אז רק באנר וצליל.";
  const button = !S.alerts || permission === "default" || installPrompt;
  const how = installed() ? ""
    : isIos() ? "<p><b>באייפון:</b> ב־Safari לוחצים על כפתור השיתוף, ואז ״הוסף למסך הבית״. פותחים מהאייקון החדש ומפעילים שם התראות. כדאי לעשות את זה לפני שמתחילים נסיעה.</p>"
    : installPrompt ? "" : "<p class=\"note\">להתקנה: בתפריט הדפדפן בוחרים ״הוספה למסך הבית״.</p>";
  return `<div class="alerts">
    ${S.alerts ? `<p><b>ההתראות פועלות.</b> ${system}</p>` : ""}
    ${button ? `<button type="button" class="ghost-btn" id="alertsBtn">${installed() ? "הפעלת התראות" : "התקנה / הפעלת התראות"}</button>` : ""}
    ${how}
    <p class="note">התראה 5 דק׳ לפני עלייה (ואם צריך ללכת לתחנה, מוקדם יותר) ו־3 דק׳ לפני ירידה או החלפה. ההתראה לפי המיקום שלך, אחר כך לפי מיקום האוטובוס, ורק אם אין שניהם לפי הלוח. כשהטלפון נעול או האתר סגור אי אפשר לסמוך עליהן.</p></div>`;
}

let audio;
function beep() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (const start of [0, 0.3, 0.6]) {
      const tone = audio.createOscillator(), gain = audio.createGain(), from = audio.currentTime + start;
      tone.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, from);
      gain.gain.exponentialRampToValueAtTime(0.001, from + 0.22);
      tone.connect(gain).connect(audio.destination);
      tone.start(from);
      tone.stop(from + 0.22);
    }
  } catch { /* no sound in this browser */ }
}

async function enableAlerts() {
  S.alerts = true;
  store.set("tr:alerts", true);
  beep();
  try {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      await prompt.prompt();
    }
    if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
    await navigator.serviceWorker?.register("/sw.js");
  } catch { /* the banner still works */ }
  refresh("home", "active", "account");
}

async function notify({ title, body }) {
  if (!S.alerts) return;
  beep();
  navigator.vibrate?.([300, 150, 300]);
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const worker = await navigator.serviceWorker.ready;
    await worker.showNotification(title, { body, tag: "trip", renotify: true, lang: "he", dir: "rtl", icon: "/icons/icon-192.png" });
  } catch { /* the banner still works */ }
}

// The banner sits outside the view, so redraws keep it. It stays until dismissed or its step is marked done.
function checkAlerts() {
  const banner = $("#alert"), t = S.active;
  const shown = banner.dataset.key;
  if (shown) {
    const [i, step] = shown.split(":");
    if (!t || banner.dataset.trip !== tripId(t) || t.leg > +i || (step === "board" && t.leg === +i && t.aboard)) hideAlert();
  }
  if (!t) return;
  const due = alertNow(t);
  if (!due) {
    if (banner.dataset.key) hideAlert();
    // Called off by a live position: it has to sound again when the stop is really near.
    const key = `${t.leg}:off`;
    if (t.alerted?.includes(key)) setActive({ ...t, alerted: t.alerted.filter((k) => k !== key) });
    return;
  }
  const fresh = !t.alerted?.includes(due.key);
  if (!fresh && banner.dataset.key !== due.key) return;
  if (fresh) setActive({ ...t, alerted: [...(t.alerted ?? []), due.key] });
  banner.dataset.key = due.key;
  banner.dataset.trip = tripId(t);
  banner.className = `alert ${due.type}`;
  banner.querySelector("a").href = `https://wa.me/?text=${encodeURIComponent(shareText(t, location.origin))}`;
  // Only changed text is written, so a screen reader is not told the same thing every second.
  for (const [sel, text] of [["b", due.title], ["p", due.body]]) {
    const el = banner.querySelector(sel);
    if (el.textContent !== text) el.textContent = text;
  }
  banner.hidden = false;
  if (fresh) notify(due);
}
const tripId = (t) => `${t.date} ${t.depart} ${t.arrive} ${t.to.label}`;
function hideAlert() {
  const banner = $("#alert");
  banner.hidden = true;
  delete banner.dataset.key;
}

// The whole route under the next step, every stop listed, with the logo moving along it.
function liveRows(t) {
  const rows = [];
  const stop = (leg, i, s, node, title, text) => ({ node, leg: i, at: s.time, to: leg, time: clock(s.time), title, text });
  if (t.walkIn >= 60) rows.push({ node: "start", at: t.depart, leg: -1, time: clock(t.depart), title: esc(t.from.label), to: "walk" });
  t.legs.forEach((leg, i) => {
    const next = t.legs[i + 1];
    leg.stops.forEach((s, n) => {
      const last = n === leg.stops.length - 1;
      if (!n) rows.push(stop(leg.kind, i, s, i ? "change" : "board", where(leg, s), [lineChip(leg), platform(s), leg.kind === "train" ? `<span>לכיוון ${esc(leg.headsign)}</span>` : "", stopNo(s, leg), boardHtml(leg)].filter(Boolean).join(" ")));
      else if (!last) rows.push(stop(leg.kind, i, s, "pass", esc(s.name)));
      else rows.push(stop(next || t.walkOut >= 60 ? "walk" : "", i, s, next ? "change" : "alight", where(leg, s), (next ? (next.kind === "train" ? `מחליפים לרכבת לכיוון ${esc(next.headsign)}` : "מחליפים") : "יורדים כאן") + stopNo(s, leg)));
    });
  });
  if (t.walkOut >= 60) rows.push({ node: "end", at: t.arrive, leg: t.legs.length, time: clock(t.arrive), title: esc(t.to.label), to: "" });
  return rows;
}
const liveRail = (t) => `<h2>איפה אני במסלול</h2><p class="source" id="source"></p><p class="next-stop" id="nextStop"></p>
  ${t.legs[t.leg] ? `<button type="button" class="ghost-btn" id="gpsBtn" aria-pressed="${gps.watch !== null}">${icons.here}${gps.watch !== null ? "הפסקת השימוש במיקום" : "הזזה לפי המיקום שלי"}</button>` : ""}
  <button type="button" class="ghost-btn" id="demoBtn">${demo ? "עצירת ההדגמה" : "הדגמה: כך זה נע במסלול"}</button>
  <div class="live-rail"><ol class="rail">${liveRows(t).map((r) => `<li class="node ${r.node} ${r.to ? `to ${r.to}` : ""}" data-at="${r.at}" data-leg="${r.leg}"><i aria-hidden="true"></i><time>${r.time}</time><div><b>${r.title}</b>${r.text ? `<span>${r.text}</span>` : ""}</div></li>`).join("")}</ol>
  <span class="trail" id="trail" aria-hidden="true"></span><span class="veh" id="veh" aria-hidden="true">${markerHtml()}</span></div>
  ${pickerHtml()}
  <p class="note">אחרי שאישרת פעם אחת, המיקום נקרא לבד בזמן נסיעה פעילה, עד שמפסיקים אותו כאן. כדי לחשב הליכה לפי רחובות הוא נשלח לשרת שלנו ולשירות המסלולים החופשי של OpenStreetMap. אנחנו לא שומרים אותו בחשבון.</p>`;

// A fast run through the whole trip, to see the logo travel. Always labelled, never mixed with real position.
let demo = null;
const DEMO_MS = 20000;
function runDemo() {
  const veh = $("#veh"), rows = [...view.querySelectorAll(".live-rail li")];
  if (!demo || !veh) { demo = null; return; }
  const f = ((performance.now() - demo.from) / DEMO_MS) % 1;
  const y = (li) => li.offsetTop + li.firstElementChild.offsetTop + li.firstElementChild.offsetHeight / 2;
  const at = f * (rows.length - 1), i = Math.floor(at);
  place(y(rows[i]) + (at - i) * (y(rows[i + 1] ?? rows[i]) - y(rows[i])), y(rows[0]));
  veh.classList.add("moving");
  rows.forEach((li, n) => li.classList.toggle("done", n < i));
  write("#source", "הדגמה, לא זמן אמת");
  write("#nextStop", "");
  cancelAnimationFrame(demo.frame);
  demo.frame = requestAnimationFrame(runDemo);
}
function place(top, start) {
  $("#veh").style.top = `${top}px`;
  Object.assign($("#trail").style, { top: `${start}px`, height: `${Math.max(0, top - start)}px` });
}

// The phone's position, kept in memory only. got: when the last reading arrived; tries: denials in a row since the last return.
const gps = { watch: null, fix: null, denied: false, asked: 0, got: 0, poked: 0, tries: 0 };
const GPS = { enableHighAccuracy: true, maximumAge: 0 };
function onFix({ coords, timestamp }) {
  const at = readAt(timestamp, Date.now());
  gps.got = Date.now();
  gps.tries = 0;
  if (gps.fix && at < gps.fix.at) return; // an older reading never replaces a newer one
  gps.fix = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, at };
  allowLocation(true);
  moveVehicle();
  drawWalk();
}
function startGps() {
  if (!navigator.geolocation) return toast("הדפדפן לא תומך במיקום. התנועה לפי הלוח.");
  if (gps.watch !== null) navigator.geolocation.clearWatch(gps.watch);
  gps.denied = false;
  gps.asked = Date.now();
  let ran = false;
  const mine = (gps.watch = navigator.geolocation.watchPosition(
    (p) => { ran = true; if (gps.watch === mine) onFix(p); },
    (error) => {
      if (error.code !== 1 || gps.watch !== mine) return; // no signal for a moment: the old fix goes stale by itself
      const kind = refusal({ ran, took: Date.now() - gps.asked, known: locationAllowed() });
      stopGps();
      if (kind === "refused") allowLocation(false);
      if (kind === "refused" || ++gps.tries >= 3) { gps.denied = true; render(); } // else keepGps tries again
    },
    GPS,
  ));
}
// Phones freeze a watch when the app goes to the background, and it can stay on the old place. So this does by itself what
// leaving and entering the app would do: on every return, and whenever the readings stop for a few seconds.
function keepGps(returned) {
  if (document.hidden || !S.active || S.active.leg >= S.active.legs.length || !navigator.geolocation) return;
  const now = Date.now();
  if (returned) {
    gps.tries = 0;
    if (locationAllowed()) gps.denied = false;
    if (gps.fix && now - gps.fix.at > 10000) gps.fix = null; // where the person was before is not where they are
  }
  if (gps.watch === null) {
    if (locationAllowed() && !gps.denied && (returned || !gps.tries || now - gps.asked > 4000)) { startGps(); if (S.view === "active") redraw(); }
    return;
  }
  const next = returned ? "restart" : quiet(now - Math.max(gps.asked, gps.got));
  if (next === "restart") startGps();
  else if (next === "ask" && now - gps.poked > 5000) {
    gps.poked = now;
    navigator.geolocation.getCurrentPosition((p) => { if (gps.watch !== null) onFix(p); }, () => {}, { ...GPS, timeout: 5000 });
  }
}
function stopGps() {
  if (gps.watch !== null) navigator.geolocation.clearWatch(gps.watch);
  gps.watch = gps.fix = null;
}
const WHY = {
  waiting: "מאתר אותך. בינתיים לפי הלוח",
  far: "אתה רחוק מהקו, אז לפי הלוח",
  inaccurate: "המיקום לא מדויק מספיק, אז לפי הלוח",
  stale: "אין קליטת מיקום כרגע, אז לפי הלוח",
  "no-route": "בנסיעה הזאת אין מיקומי תחנות. חפש אותה מחדש. בינתיים לפי הלוח",
};

// Seconds since the start of the trip's service day, in Israel.
function serviceSeconds(date) {
  const [h, m, s] = new Date().toLocaleTimeString("sv-SE", { timeZone: "Asia/Jerusalem" }).split(":").map(Number);
  return (Date.parse(israelToday()) - Date.parse(date)) / 1000 + h * 3600 + m * 60 + s;
}

// The moment of the trip to draw: from the phone on the current ride when it can be trusted, else from the timetable.
function position(t, now) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const leg = t.legs[t.leg], prev = t.legs[t.leg - 1];
  // Once the timetable says the ride left, the logo travels with it even before "עליתי" is marked.
  if (leg && !t.aboard && gps.watch !== null) {
    const stop = leg.stops[0], fix = gps.fix, good = fix && Date.now() - fix.at <= 60000 && fix.accuracy <= 100 && Number.isFinite(stop.lat);
    if (good) {
      // Where the person really is wins over the timetable: at the stop, on the way to it, or already riding.
      const { metres } = towards(fix, stop), walk = t.leg ? leg.walkBefore : t.walkIn;
      if (metres <= 60) return { leg: t.leg, at: leg.depart, gps: true, near: true };
      const riding = now > leg.depart ? locate(leg, fix, Date.now()).time : undefined;
      if (riding !== undefined && metres > 300) return { leg: t.leg, at: riding, gps: true, moving: true };
      if (walk >= 60) return { leg: t.leg, walking: true, at: leg.depart - Math.min(walk, (metres * 1.3) / 1.25), gps: true, moving: true };
      return { leg: t.leg, at: leg.depart, gps: true };
    }
  }
  if (leg && !t.aboard && now > leg.depart) return { leg: t.leg, at: clamp(now, leg.depart, leg.arrive), moving: now < leg.arrive, unmarked: true };
  if (leg && t.aboard) {
    const found = gps.watch === null ? null : locate(leg, gps.fix, Date.now());
    const at = found?.time ?? clamp(now, leg.depart, leg.arrive);
    const why = found?.why ?? (gps.denied ? "denied" : null);
    return { leg: t.leg, at, gps: found?.time !== undefined, why, moving: true };
  }
  // Not aboard: at the boarding stop, or on the walk that leads to it.
  const walk = !leg ? t.walkOut : t.leg ? leg.walkBefore : t.walkIn;
  const to = leg ? leg.depart : t.arrive;
  if (walk >= 60 && (prev || t.walkIn >= 60)) {
    const at = clamp(now, to - walk, to);
    return { at, walking: true, leg: t.leg, moving: now > to - walk && now < to };
  }
  return { at: leg ? leg.depart : t.arrive, leg: leg ? t.leg : t.legs.length - 1 };
}

function moveVehicle() {
  const veh = $("#veh"), t = liveTrip();
  if (!veh || !t || demo) return;
  const now = serviceSeconds(t.date), p = position(t, now);
  const rows = [...view.querySelectorAll(".live-rail li")];
  const y = (li) => li.offsetTop + li.firstElementChild.offsetTop + li.firstElementChild.offsetHeight / 2;
  // The last row already reached, and the one after it.
  let a, b;
  if (p.walking) {
    b = rows.find((li) => +li.dataset.leg === p.leg) ?? rows.at(-1);
    a = rows[rows.indexOf(b) - 1] ?? b;
  } else {
    const mine = rows.filter((li) => +li.dataset.leg === p.leg);
    if (!mine.length) return;
    const i = mine.findLastIndex((li) => +li.dataset.at <= p.at);
    a = mine[Math.max(i, 0)];
    b = mine[i + 1] ?? a;
  }
  const span = b.dataset.at - a.dataset.at;
  const f = span > 0 ? Math.min(1, Math.max(0, (p.at - a.dataset.at) / span)) : 0;
  place(y(a) + f * (y(b) - y(a)), y(rows[0]));
  veh.classList.toggle("moving", Boolean(p.moving));
  const reached = rows.indexOf(f >= 1 ? b : a);
  rows.forEach((li, n) => li.classList.toggle("done", n < reached));
  const leg = t.legs[t.leg];
  const next = leg && t.aboard && leg.stops.find((s, i) => i && s.time > p.at);
  const source = p.gps ? "לפי המיקום שלך" : p.why === "denied" ? "אין גישה למיקום, אז לפי הלוח" : p.why ? WHY[p.why] : p.unmarked ? "לפי הלוח. עוד לא סימנת ״עליתי״" : "לפי הלוח";
  write("#source", source);
  $("#source").classList.toggle("live-gps", Boolean(p.gps));
  write("#nextStop", next ? `התחנה הבאה: ${next.name}${p.gps ? "" : `, ב־${clock(next.time)}`}` : "");
  const bar = view.querySelector(".progress .now");
  if (bar) bar.style.setProperty("--at", `${leg ? Math.min(1, Math.max(0, (p.at - leg.depart) / (leg.arrive - leg.depart))) * 100 : 0}%`);
}
const write = (sel, text) => { const el = $(sel); if (el && el.textContent !== text) el.textContent = text; };

function bindActive() {
  bindPicker();
  if (demo) runDemo(); else moveVehicle();
  keepMap();
  drawWalk();
  $("#demoBtn")?.addEventListener("click", () => {
    demo = demo ? null : { from: performance.now() };
    render();
    $("#demoBtn").focus({ preventScroll: true });
    $(".live-rail")?.scrollIntoView({ block: "center", behavior: "smooth" });
  });
  $("#alertsBtn")?.addEventListener("click", enableAlerts);
  $("#signBtn")?.addEventListener("click", () => camera.click());
  $("#walkBtn")?.addEventListener("click", () => { startWalk(); go("walk"); });
  $("#gpsBtn")?.addEventListener("click", () => { if (gps.watch === null) startGps(); else { stopGps(); allowLocation(false); } render(); $("#gpsBtn")?.focus(); });
  requestAnimationFrame(() => $("#veh")?.classList.add("glide"));
  const update = (patch) => { setActive({ ...S.active, ...patch }); render(); checkAlerts(); };
  $("#toSearch")?.addEventListener("click", () => go("home"));
  $("#aboardBtn")?.addEventListener("click", () => { update({ aboard: !S.active.aboard }); $("#aboardBtn").focus(); });
  $("#offBtn")?.addEventListener("click", () => { if (S.active.leg === S.active.legs.length - 1) stopGps(); update({ leg: S.active.leg + 1, aboard: false }); });
  $("#endBtn")?.addEventListener("click", () => {
    if (S.active.leg < S.active.legs.length && !confirm("לבטל את הנסיעה הפעילה?")) return;
    setActive(null);
    stopGps();
    hideAlert();
    go("home");
  });
}

/* ---------- walk to the stop ---------- */
// The stop to walk to now: the next boarding, when its position is known.
function walkStop(t) {
  const stop = t && !t.aboard && t.legs[t.leg]?.stops[0];
  return stop && Number.isFinite(stop.lat) ? stop : null;
}

// Sensors run only while this screen is open; nothing they read is stored or sent.
let walking = null;
function startWalk() {
  stopWalk();
  const w = (walking = { heading: null, turn: 0, noCompass: false });
  if (gps.watch === null) startGps();
  w.orient = (event) => {
    const heading = compassHeading(event, screen.orientation?.angle ?? 0);
    if (heading === null) return;
    w.heading = heading;
    drawWalk();
  };
  const listen = () => {
    if (walking !== w) return;
    window.addEventListener("deviceorientationabsolute", w.orient);
    window.addEventListener("deviceorientation", w.orient);
  };
  listen();
  // Some browsers ask first, and only straight from a tap, so nothing is awaited before this. A refusal just means no events.
  window.DeviceOrientationEvent?.requestPermission?.(true).then(listen, () => {});
  w.tick = setInterval(drawWalk, 1000);
  w.wait = setTimeout(() => { w.noCompass = w.heading === null; drawWalk(); }, 4000);
}
function stopWalk() {
  if (!walking) return;
  window.removeEventListener("deviceorientationabsolute", walking.orient);
  window.removeEventListener("deviceorientation", walking.orient);
  clearInterval(walking.tick);
  clearTimeout(walking.wait);
  walking = null;
}

// The way to the stop and, once there, the wait for the ride. The same on the trip screen and on the full screen.
const guideHtml = () => `<section class="arrived" id="arrived" role="status" hidden></section>
    <p class="wrong-stop" id="wrongStop" role="alert" hidden></p>
    <div class="map" id="map" hidden></div>
    <p class="walk-step" id="walkStep"></p>
    <p class="walk-far" id="walkFar"></p>`;
// Screens are drawn anew often; the map itself stays, so it never blinks.
let mapBox = null;
function keepMap() {
  const box = $("#map");
  if (mapBox && box) box.replaceWith(mapBox); else mapBox = box ?? mapBox;
}
// A photo of the sign, to be sure this is the stop. The answer belongs to this stop only.
const sign = { key: null, busy: false, result: null };
const camera = Object.assign(document.createElement("input"), { type: "file", accept: "image/*" });
camera.setAttribute("capture", "environment");
const signKey = (t) => `${tripId(t)}:${t.leg}`;
const signHtml = (t, stop) => (!stop.code || t.legs[t.leg]?.kind === "train" ? "" : `<button type="button" class="ghost-btn" id="signBtn" ${sign.busy ? "disabled" : ""}>${sign.busy ? "קורא את השלט…" : "צילום שלט התחנה"}</button>
    ${sign.result && sign.key === signKey(t) ? `<p class="sign-result ${sign.result.ok === true ? "yes" : sign.result.ok === false ? "no" : ""}" role="status">${esc(sign.result.text)}</p>` : ""}`);
camera.addEventListener("change", async () => {
  const file = camera.files[0], t = S.active, stop = walkStop(t);
  camera.value = "";
  if (!file || !stop) return;
  Object.assign(sign, { key: signKey(t), busy: true, result: null });
  render();
  try {
    if (!way || way.key !== wayKey(stop)) way = { key: wayKey(stop), asked: 0, route: null, stops: [] };
    if (!way.stops.length) way.stops = await api("walk", { from: { lat: stop.lat, lon: stop.lon }, to: { lat: stop.lat, lon: stop.lon }, code: stop.code }).then((r) => r.stops, () => []);
    const around = way.stops, numbers = await readSign(file, [stop.code, ...around.map((s) => s.code)]);
    sign.result = checkSign({ numbers, stop, around, fix: goodFix() });
  } catch { sign.result = { ok: null, text: "לא הצלחנו לקרוא את הצילום. בדוק את החיבור ונסה שוב." }; }
  sign.busy = false;
  if (S.view === "walk" || S.view === "active") render();
});

function walkHtml() {
  const t = liveTrip(), leg = t.legs[t.leg], stop = walkStop(t);
  return `
  <div class="page walk">
    <section class="title"><button type="button" class="icon-btn" data-back aria-label="חזרה לנסיעה">${icons.back}</button><h1 id="walkTitle">לך לתחנה</h1></section>
    <section class="walk-stop">
      <h2>${where(leg, stop)}</h2>
      <p>${stopNo(stop, leg)}${platform(stop) ? `<b class="plat">${platform(stop)}</b>` : ""}</p>${boardHtml(leg)}
      <p class="step-line">${lineChip(leg)}<span>יוצא ב־${clock(leg.depart)}, <span id="stepUntil">${untilText(t, leg.depart)}</span></span></p>${viaHtml(leg)}
      ${liveHtml()}
    </section>
    ${guideHtml()}
    ${walking ? `<div class="compass" id="compass" hidden><span id="arrow" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="M50 6 84 88 50 70 16 88Z"/></svg></span></div>` : ""}
    <button type="button" class="${walking ? "ghost-btn" : "primary"}" id="walkStart" hidden>${walking ? "הפעלת מצפן" : "הפעלת מצפן ומיקום"}</button>
    ${walking ? '<button type="button" class="primary" id="walkDone">לנסיעה הפעילה</button>' : ""}
    ${signHtml(t, stop)}
    <a class="ghost-btn" target="_blank" rel="noopener" href="${esc(mapsLink(stop))}">נווט בגוגל מפות</a>
    ${walking ? '<p class="walk-note" id="walkNote" role="status"></p>' : ""}
    <p class="note">המסלול במפה הוא לפי רחובות, והחץ מראה את הכיוון בקו ישר. ${leg.kind === "train" ? "בתחנה בודקים בשלט את השעה, היעד והרציף." : "בסוף בודקים תמיד שמספר התחנה בשלט תואם."}</p>
  </div>`;
}

// Being at the stop, decided by the phone alone. It holds until the person really leaves, so a jumpy reading does not flip it.
let there = null;
function atTheStop(key, metres, fix, station) {
  const close = station ? 120 : 30, wide = station ? 150 : 50;
  if (metres <= close && fix.accuracy <= wide) there = key;
  else if (there === key && metres > close + 30 + fix.accuracy) there = null;
  return there === key;
}

// Updates in place: sensor events come many times a second.
function drawWalk() {
  const stop = walkStop(S.active);
  if ((S.view !== "active" && (!walking || S.view !== "walk")) || !stop || !$("#map")) return;
  const { heading, noCompass } = walking ?? { heading: null }, { fix, denied } = gps;
  const good = !denied && fix && fix.accuracy <= 500;
  const to = good ? towards(fix, stop) : null;
  const fresh = good && Date.now() - fix.at <= 60000;
  const trip = liveTrip(), leg = trip.legs[trip.leg], station = inStation(leg, stop); // a station is big, and roofs weaken the reading
  const near = fresh && atTheStop(liveKey(trip), to.metres, fix, station);
  // An arrow looks certain, so it needs a new fix whose error is smaller than the way left.
  const sure = fresh && fix.accuracy < to.metres;
  const arrow = sure && !near && heading !== null;
  if ($("#compass")) $("#compass").hidden = !arrow;
  if (arrow && $("#arrow")) {
    walking.turn = turnTo(walking.turn, to.bearing - heading);
    $("#arrow").style.transform = `rotate(${walking.turn}deg)`;
  }
  const way = fresh ? drawWay(stop, fix, { heading, leg, near }) : null;
  const other = fresh && !station && wrongStop(fix, stop, way?.stops ?? []);
  const here = $("#arrived"), arrived = near && !other;
  here.hidden = !arrived;
  $("#map").hidden = !way;
  write("#walkTitle", arrived ? "הגעת, מחכים לנסיעה" : "לך לתחנה");
  if (arrived) {
    const { title, facts, how } = atStop(leg, stop);
    const html = `<h2>${esc(title)}</h2><p class="facts">${facts.map((f) => `<b>${esc(f)}</b>`).join("")}</p><p class="wait">${waitText(untilText(trip, leg.depart))}</p>${how ? `<small>${esc(how)}</small>` : ""}`;
    if (here.dataset.html !== html) { here.dataset.html = html; here.innerHTML = html; }
  }
  $("#wrongStop").hidden = !other;
  write("#wrongStop", other ? `זו לא התחנה שלך. נראה שאתה ליד תחנה ${other.code}, והתחנה שלך היא ${stop.code}, במרחק ${distanceText(to.metres)}.` : "");
  write("#walkStep", !near && way?.none ? "אין כאן מסלול רחובות אמין. לכו לפי המפה והחץ." : !near && way?.step ? `${way.step.metres > 15 ? `בעוד ${distanceText(way.step.metres)}: ` : ""}${way.step.text}` : "");
  if ($("#walkStart")) $("#walkStart").hidden = !(heading === null && noCompass && typeof window.DeviceOrientationEvent?.requestPermission === "function");
  write("#walkFar", arrived ? "" : to ? distanceText(other ? to.metres : way?.left ?? to.metres) : "");
  write("#walkNote",
    denied ? "אין הרשאה למיקום. אפשר לאשר בהגדרות הדפדפן, או לנווט בגוגל מפות."
    : !navigator.geolocation ? "הדפדפן לא תומך במיקום."
    : !fix ? "מאתר אותך…"
    : !good ? "המיקום לא מדויק מספיק. צאו לשטח פתוח."
    : !fresh ? "אין מיקום עדכני. המרחק מהקריאה האחרונה."
    : other ? ""
    : near ? ""
    : !sure ? `המיקום לא מדויק מספיק לחץ (±${Math.round(fix.accuracy)} מ׳).`
    : arrow ? `בקו ישר. החזיקו את הטלפון שטוח${fix.accuracy > 60 ? `, דיוק המיקום ±${Math.round(fix.accuracy)} מ׳` : ""}.`
    : noCompass ? `אין מצפן זמין. התחנה מ${side(to.bearing)} לך, בקו ישר.`
    : "מחפש מצפן…");
}

// The street route to the stop: asked once, and again only after really leaving it.
let way = null;
const wayKey = (stop) => `${stop.code}|${stop.lat}|${stop.lon}`;
function drawWay(stop, fix, { heading, leg, near }) {
  const key = wayKey(stop), far = towards(fix, stop).metres;
  if (way?.key !== key) way = { key, asked: 0, route: null, stops: [] };
  const place = way.route && along(way.route.points, fix);
  const lost = !place || place.off > 40 + fix.accuracy;
  if (lost && fix.accuracy <= 100 && far <= 5000 && Date.now() - way.asked > (way.route ? 15000 : 30000)) {
    const mine = way;
    mine.asked = Date.now();
    api("walk", { from: { lat: fix.lat, lon: fix.lon }, to: { lat: stop.lat, lon: stop.lon }, code: stop.code || "" })
      .then((r) => { if (way === mine) { if (r.route) mine.route = r.route; mine.none = !r.route; mine.stops = r.stops; mine.platforms = r.platforms ?? []; drawWalk(); } }, () => {});
  }
  const points = way.route && !lost && !(near && inStation(leg, stop)) ? way.route.points : null; // inside a station a street route would lead back out
  const sign = stop.platform ? "אזור הרציפים" : leg.kind === "train" ? "התחנה" : stop.code || "התחנה";
  drawMap($("#map"), { fix, stop, points, next: place?.next, heading, sign, platforms: way.platforms });
  return { none: way.none, stops: way.stops, left: place && !lost ? place.left : undefined, step: place && !lost ? nextStep(way.route.steps, place.done) : null };
}

function bindWalk() {
  if (!walking && locationAllowed()) { startWalk(); return render(); }
  keepMap();
  $("#walkStart").hidden = Boolean(walking);
  $("#walkDone")?.addEventListener("click", () => history.back());
  bindBack();
  $("#signBtn")?.addEventListener("click", () => camera.click());
  $("#walkStart")?.addEventListener("click", () => { startWalk(); render(); });
  drawWalk();
}

/* ---------- live times ---------- */
// One question at a time about the next stop, every 30 seconds while the site is on screen.
const LIVE_EVERY = 30000, LIVE_AHEAD = 3600;
const live = { key: null, asked: 0, answer: null };
const liveKey = (t) => `${tripId(t)}:${t.leg}:${t.aboard}`;
// The start of the trip's service day in milliseconds, whole so that minutes never flicker.
const midnight = (date) => Math.round((Date.now() / 1000 - serviceSeconds(date)) / 60) * 60000;
function liveFound() {
  const t = S.active;
  if (!t) return { state: "none" };
  const mine = t.aboard && phoneOnLine(t);
  if (mine) return mine;
  if (live.key !== liveKey(t)) return { state: "none" };
  return compare(live.answer, liveTarget(t), midnight(t.date), Date.now());
}
const goodFix = () => (gps.watch !== null && gps.fix && Date.now() - gps.fix.at <= 60000 && gps.fix.accuracy <= 200 ? gps.fix : null);
// On the current ride, judged by the phone: works for trains too. Null when it is not on this line now.
function phoneOnLine(t) {
  const leg = t.legs[t.leg], fix = leg && goodFix(), time = fix && locate(leg, fix, Date.now()).time;
  return Number.isFinite(time) ? byPhone({ at: leg.arrive }, time, (fix.at - midnight(t.date)) / 1000, fix.at) : null;
}
// The alert that is due. A phone that is far from the stop is not told to get off there, whatever the timetable says.
const FAR = 1500;
function alertNow(t) {
  const now = serviceSeconds(t.date), leg = t.legs[t.leg], fix = goodFix();
  let shown = liveTrip();
  if (leg && !t.aboard && fix && now > leg.depart && Number.isFinite(leg.stops[0].lat) && towards(fix, leg.stops[0]).metres > 300) {
    const found = phoneOnLine(t); // riding, without having marked it
    if (found) shown = { ...withLive({ ...t, aboard: true }, found), aboard: false };
  }
  const due = dueAlert(shown, now);
  const off = due?.key === `${t.leg}:off` && leg.stops.at(-1);
  return off && fix && Number.isFinite(off.lat) && towards(fix, off).metres > FAR ? null : due;
}
const liveTrip = () => S.active && withLive(S.active, liveFound());

function liveHtml() {
  const t = S.active, found = liveFound(), leg = t.legs[t.leg], shown = liveTrip(), missed = missedChange(shown);
  return `<p class="live-line ${found.state}" id="liveLine">${sourceText(found, clock(t.aboard ? leg.arrive : leg.depart))}</p>
      ${missed ? `<p class="live-warn">${SOURCE.estimate}: אפשר לפספס את ההמשך (${missed.line ? `קו ${esc(missed.line)}` : KINDS[missed.kind]} ב־${clock(missed.depart)}). כדאי לחפש מסלול חדש.</p>` : ""}`;
}

async function askLive(t, target, key) {
  Object.assign(live, { asked: Date.now(), answer: live.key === key ? live.answer : null, key });
  let answer = null;
  try { answer = await api("live", { stop: target.stop, line: target.line, operator: target.operator, start: target.start, date: t.date }); } catch { /* the last answer goes stale by itself */ }
  if (live.key === key && answer) live.answer = answer;
}

// Every second: the countdown is written in place, and the screen is drawn again only when a time or its source changed.
let drawn = "";
function liveTick() {
  const t = S.active;
  if (!t || document.hidden) return;
  const target = liveTarget(t), key = liveKey(t);
  const ahead = target ? target.at - serviceSeconds(t.date) : Infinity;
  if (ahead < LIVE_AHEAD && ahead > -LIVE_AHEAD && (live.key !== key || Date.now() - live.asked >= LIVE_EVERY)) askLive(t, target, key);
  if ((S.view !== "active" && S.view !== "walk") || !$("#stepUntil")) return;
  const now = liveTrip(), leg = now.legs[now.leg];
  write("#stepUntil", untilText(now, now.aboard ? leg.arrive : leg.depart));
  const look = liveHtml() + clock(leg.depart) + clock(leg.arrive);
  if (look !== drawn && redraw()) drawn = look;
}
// Draws again without losing the button in focus. A control that cannot be found again is left alone for now.
function redraw() {
  const focus = document.activeElement?.closest("#view button, #view a, #view input");
  if (focus && !focus.id) return false;
  render();
  if (focus) document.getElementById(focus.id)?.focus({ preventScroll: true });
  return true;
}

/* ---------- traveller and display ---------- */
const CHARACTERS = { kid: "ילד", teen: "נער", soldier: "חייל", worker: "בדרך לעבודה", woman: "אישה", senior: "סבא", fox: "שועל", dog: "כלב", cat: "חתול", rabbit: "ארנב", hedgehog: "קיפוד", penguin: "פינגווין" };
const walker = (id) => `<span class="walker" style="background-image:url(/art/walk/${id}.webp)"></span>`;
const myPhoto = () => (signedIn() ? photo() : "");
function markerHtml() {
  const face = myPhoto() ? `<img src="${esc(myPhoto())}" alt="" referrerpolicy="no-referrer"/>` : "";
  if (S.avatar === "photo" && face) return face;
  if (!CHARACTERS[S.avatar]) return '<img src="/art/mark.png" alt=""/>';
  return walker(S.avatar) + (S.badge && face ? `<span class="badge">${face}</span>` : "");
}
function pickerHtml() {
  const option = (id, label, art) => `<button type="button" data-avatar="${id}" aria-pressed="${S.avatar === id}">${art}<span>${label}</span></button>`;
  return `<details class="picker"><summary>הדמות שלי</summary><div class="picker-grid">
    ${option("logo", "הלוגו", '<img src="/art/mark.png" alt=""/>')}
    ${myPhoto() ? option("photo", "התמונה שלי", `<img src="${esc(myPhoto())}" alt="" referrerpolicy="no-referrer"/>`) : ""}
    ${Object.entries(CHARACTERS).map(([id, label]) => option(id, label, walker(id))).join("")}</div>
    ${myPhoto() ? `<label class="badge-choice"><input type="checkbox" id="badge" ${S.badge ? "checked" : ""}/> להוסיף את התמונה שלי ליד הדמות</label>` : ""}
    <p class="note">הבחירה היא רק ציור על המסך.</p></details>`;
}
function bindPicker() {
  const redraw = () => { render(); const d = view.querySelector(".picker"); if (d) d.open = true; };
  view.querySelectorAll("[data-avatar]").forEach((b) => b.addEventListener("click", () => {
    S.avatar = b.dataset.avatar;
    store.set("tr:avatar", S.avatar);
    redraw();
    view.querySelector(`[data-avatar="${S.avatar}"]`)?.focus({ preventScroll: true });
  }));
  $("#badge")?.addEventListener("change", (e) => { S.badge = e.target.checked; store.set("tr:badge", S.badge); redraw(); });
}
// The chosen character without its white background; the boy until one is chosen.
const hero = () => `${CHARACTERS[S.avatar] ? S.avatar : "kid"}-clear`;
// The picture is remembered so the opening screen can show it before sign-in has loaded.
function rememberFace() {
  try { if (myFace()) localStorage.setItem("tr:face", myFace()); else localStorage.removeItem("tr:face"); } catch { /* storage is off */ }
}
const knownFace = () => { if (S.account === "ready") return myFace(); try { return CHARACTERS[S.avatar] ? "" : localStorage.getItem("tr:face") || ""; } catch { return ""; } };
function heroHtml() {
  const face = knownFace();
  return face ? `<span class="walker still" style="background-image:url('${esc(face)}')"></span>` : walker(hero());
}
const offlineNote = () => { document.getElementById("offline").hidden = navigator.onLine; };
addEventListener("online", offlineNote);
addEventListener("offline", offlineNote);
offlineNote();
const splashHero = document.querySelector(".splash .walker");
if (splashHero) splashHero.outerHTML = heroHtml();
const loader = () => `<div class="loader" role="status"><img class="hex" src="/art/badge.png" width="72" alt=""/><div class="road">${heroHtml()}<i></i><i></i><i></i></div><p>מחשב מסלולים…</p></div>`;

// How the screens look. Only the choice is kept, nothing about who is looking.
const DISPLAYS = { regular: ["רגיל", "כמו עכשיו"], big: ["כתב גדול", "אותיות וכפתורים גדולים"], explain: ["עם הסברים", "משפט קצר בכל שלב"], quick: ["מהיר", "רק מה שצריך, בלי אנימציות"] };
const displayButtons = () => `<div class="modes" role="group" aria-label="מצב תצוגה">${Object.entries(DISPLAYS).map(([key, [label, what]]) =>
  `<button type="button" data-display-choice="${key}" aria-pressed="${S.display === key}"><b>${label}</b><span>${what}</span></button>`).join("")}</div>`;
const applyDisplay = () => { document.documentElement.dataset.display = S.display ?? "regular"; };
function bindDisplay() {
  view.querySelectorAll("[data-display-choice]").forEach((b) => b.addEventListener("click", () => {
    S.display = b.dataset.displayChoice;
    store.set("tr:display", S.display);
    applyDisplay();
    render();
    view.querySelector(`[data-display-choice="${S.display}"]`)?.focus({ preventScroll: true });
  }));
}
const explain = (text) => `<p class="explain">${text}</p>`;
const whyHtml = (t) => `<section class="why"><h2>למה המסלול הזה</h2><ul>${reasons(t, S.result?.trips?.length ? S.result.trips : [t])
  .map((line, i) => `<li${i ? ' class="more-why"' : ""}>${esc(line)}</li>`).join("")}</ul></section>`;

/* ---------- account ---------- */
function accountHtml() {
  const back = `<button type="button" class="icon-btn" data-back aria-label="חזרה">${icons.back}</button>`;
  if (S.account !== "ready") return `<section class="bar">${back}<div><h1>החשבון שלך</h1></div></section><div class="page"><div class="state">
      <h2>${S.account === "loading" ? "מתחבר…" : "הכניסה לא זמינה כרגע"}</h2>${S.account === "loading" ? "" : "<p>חיפוש המסלולים עובד כרגיל. בדוק את החיבור וטען את הדף מחדש.</p>"}</div></div>`;
  if (S.user && !S.user.emailVerified) return `
    <section class="bar">${back}<div><h1>אימות המייל</h1><p dir="ltr">${esc(S.user.email)}</p></div></section>
    <div class="page narrow"><p class="lead">שלחנו אליך מייל אימות. נשאר רק לאשר שהכתובת שלך.</p>
      ${railHtml([
        { node: "board", title: "פתח את תיבת המייל", text: "לא רואה? בדוק גם בספאם" }, { seg: "bus" },
        { node: "change", title: "לחץ על קישור האימות" }, { seg: "bus" },
        { node: "alight", title: "חזור לכאן ולחץ ״אימתתי״" },
      ])}
      <p class="form-error" id="accountMessage" role="status"></p>
      ${gmailLink(S.user.email)}
      <button type="button" class="primary" id="checkBtn">אימתתי</button>
      <button type="button" class="ghost-btn" id="resendBtn">שליחת המייל שוב</button>
      <button type="button" class="text-btn" id="leaveBtn">יציאה מהחשבון</button></div>`;
  if (S.user) return `
    <section class="bar profile-head">${back}<label class="avatar">${avatar()}<input id="photo" type="file" accept="image/*" aria-label="החלפת תמונת פרופיל"/><i aria-hidden="true">+</i></label><div><h1>${esc(S.user.displayName || "הפרופיל שלך")}</h1><p dir="ltr">${esc(S.user.email)}</p></div></section>
    <div class="page narrow">
      <form id="nameForm" class="name-form"><div class="plain-field"><label for="name">שם</label><input id="name" type="text" autocomplete="name" maxlength="60" value="${esc(S.user.displayName)}"/></div><button type="submit" class="ghost-btn">שמירה</button></form>
      <p class="note">לחיצה על העיגול למעלה מחליפה תמונה. התמונה נשמרת במכשיר הזה.</p>
      <h2>מסלולים שמורים</h2>
      ${S.routes.length ? `<ul class="links">${savedList()}</ul>` : '<p class="note">עוד לא שמרת מסלולים. חפש מסלול ולחץ ״שמירה״.</p>'}
      ${settingsHtml()}
      <button type="button" class="ghost-btn" id="leaveBtn">${icons.logout}יציאה מהחשבון</button></div>`;
  const isNew = S.authMode === "register";
  return `
    <div class="page narrow signin">
      <section class="title">${back}</section>
      <img class="hero day-only" src="/art/logo.png" width="300" alt="Traffic Run"/><img class="hero night-only" src="/art/logo-night.png" width="300" alt="Traffic Run"/>
      <h1>${isNew ? "פתיחת חשבון" : "ברוכים הבאים ל-Traffic Run"}</h1>
      <p class="sub">${isNew ? "כמה פרטים ויוצאים לדרך" : "התחברו כדי להתחיל לנסוע"}</p>
      ${S.google ? `<button type="button" class="google" id="googleBtn">${GOOGLE_G}המשך עם Google</button><p class="or">או באמצעות אימייל</p>` : ""}
      <form id="authForm" class="auth">
        <div class="plain-field"><label class="sr" for="email">מייל</label>${icons.mail}<input id="email" type="email" autocomplete="email" inputmode="email" placeholder="אימייל" required/></div>
        <div class="plain-field"><label class="sr" for="password">סיסמה</label>${icons.lock}<input id="password" type="password" placeholder="סיסמה" autocomplete="${isNew ? "new-password" : "current-password"}" minlength="6" required aria-describedby="pwHint"/>
          <button type="button" id="eyeBtn" aria-label="הצגת הסיסמה" aria-pressed="false">${icons.eye}</button>
          ${isNew ? '<small id="pwHint">לפחות 6 תווים</small>' : ""}</div>
        <p class="form-error" id="accountMessage" role="status"></p>
        <button type="submit" class="primary">${isNew ? "פתיחת חשבון" : "התחברות"}</button></form>
      ${isNew ? "" : '<button type="button" class="text-btn" id="resetBtn">שכחת סיסמה?</button>'}
      <div id="afterReset"></div>
      <button type="button" class="ghost-btn" id="switchBtn">${isNew ? "יש לי כבר חשבון" : "פתיחת חשבון חדש"}</button>
      ${perks()}
      <p class="note">המסלולים שלך פרטיים. אף משתמש אחר לא רואה אותם.</p>
      ${settingsHtml()}</div>`;
}

const GOOGLE_G = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.700 1.2 9.200 3.600l6.900-6.9C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.2C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.1-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.7 6c4.500-4.200 7.200-10.400 7.200-17.700z"/><path fill="#FBBC05" d="M10.500 28.6c-.5-1.400-.8-3-.8-4.600s.3-3.2.8-4.6l-8-6.2C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.7-6c-2.2 1.5-4.900 2.300-8.200 2.3-6.3 0-11.6-4.200-13.5-9.9l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;
// What signing in adds.
const perks = () => `<ul class="perks"><li>${icons.save}מסלולים שמורים</li><li>${icons.star}בית, עבודה ומקומות מועדפים</li><li>${icons.search}חיפושים אחרונים</li><li>${icons.active}נסיעה פעילה</li></ul>`;
const THEMES = [["auto", "לפי השמש"], ["day", "יום"], ["night", "לילה"]];
function settingsHtml() {
  const theme = store.get("tr:theme", "auto");
  return `<h2>איך נוח לך לראות</h2>
    ${displayButtons()}
    ${pickerHtml()}
    <h2>התראות</h2>
    ${alertsHtml()}
    ${S.alerts ? '<button type="button" class="ghost-btn" id="alertsOff">כיבוי ההתראות</button>' : ""}
    <h2>תצוגה</h2>
    <div class="choice" role="group" aria-label="יום או לילה">${THEMES.map(([key, label]) => `<button type="button" data-theme-choice="${key}" aria-pressed="${theme === key}">${icons[key === "day" ? "sun" : key === "night" ? "moon" : "auto"]}${label}</button>`).join("")}</div>`;
}

function bindAccount() {
  bindBack();
  bindDisplay();
  bindPicker();
  const say = (text) => { const el = $("#accountMessage"); if (el) el.textContent = text; };
  const act = (sel, run) => $(sel)?.addEventListener("click", async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try { await run(); } catch (error) { say(account.friendlyError(error)); }
    button.disabled = false;
  });
  $("#authForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = e.target.querySelector("[type=submit]");
    button.disabled = true;
    say("");
    try { await (S.authMode === "register" ? account.register : account.signIn)($("#email").value.trim(), $("#password").value); }
    catch (error) { say(account.friendlyError(error)); }
    button.disabled = false;
  });
  $("#switchBtn")?.addEventListener("click", () => { S.authMode = S.authMode === "login" ? "register" : "login"; render(); $("#email").focus(); });
  act("#resetBtn", async () => {
    const email = $("#email").value.trim();
    if (!email) { say("כתוב את המייל שלך למעלה, ואז לחץ שוב."); return $("#email").focus(); }
    await account.resetPassword(email);
    say("אם יש חשבון עם המייל הזה, שלחנו אליו קישור לאיפוס.");
    $("#afterReset").innerHTML = gmailLink(email);
  });
  act("#resendBtn", async () => { await account.resendVerification(); say("המייל נשלח שוב."); });
  act("#checkBtn", async () => { if (!(await account.refreshUser())) say("המייל עוד לא אומת. לחץ על הקישור במייל ונסה שוב."); });
  act("#leaveBtn", account.leave);
  bindSaved();
  act("#googleBtn", account.signInGoogle);
  $("#eyeBtn")?.addEventListener("click", (e) => {
    const input = $("#password"), shown = input.type === "password";
    input.type = shown ? "text" : "password";
    e.currentTarget.setAttribute("aria-pressed", String(shown));
  });
  $("#photo")?.addEventListener("change", (e) => e.target.files[0] && choosePhoto(e.target.files[0]));
  $("#alertsBtn")?.addEventListener("click", enableAlerts);
  $("#alertsOff")?.addEventListener("click", () => { S.alerts = false; store.set("tr:alerts", false); hideAlert(); render(); });
  view.querySelectorAll("[data-theme-choice]").forEach((b) => b.addEventListener("click", () => {
    store.set("tr:theme", b.dataset.themeChoice);
    globalThis.trSun.apply();
    render();
    view.querySelector(`[data-theme-choice="${b.dataset.themeChoice}"]`).focus();
  }));
  $("#nameForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = e.target.querySelector("[type=submit]");
    button.disabled = true;
    try {
      await account.updateName($("#name").value.trim());
      render();
      toast("השם נשמר.");
    } catch (error) { button.disabled = false; toast(account.friendlyError(error)); }
  });
}

/* ---------- frame ---------- */
function bindBack() {
  view.querySelector("[data-back]")?.addEventListener("click", () => history.back());
}

function setMode(mode) {
  S.mode = mode;
  if (S.view === "results" && S.from && S.to) return runSearch();
  if (S.view === "home") return render();
  go("home");
}

function renderFrame() {
  if (S.account === "ready") rememberFace();
  const onActive = S.view === "active" || S.view === "walk";
  $("#tabs").innerHTML = Object.entries(MODES).map(([key, m]) =>
    `<button type="button" data-mode="${key}" ${!onActive && S.mode === key ? 'aria-current="true"' : ""}>${art(m.icon)}<span>${m.label}</span></button>`).join("")
    + `<button type="button" data-mode="active" ${onActive ? 'aria-current="true"' : ""}>${art("active")}<span>נסיעה פעילה</span>${S.active ? '<i class="live" aria-label="יש נסיעה פעילה"></i>' : ""}</button>`;
  $("#accountBtn").innerHTML = `<span class="mini">${avatar()}</span><span>${S.user ? "הפרופיל שלי" : "כניסה"}</span>`;
}

const { linesHtml, bindLines, lineHtml, bindLine } = boardScreens({ S, $, view, esc, icons, api, clock, dayName, israelToday, israelClock, placeLabel, KINDS, go, render: () => render(), bindField });

const VIEWS = {
  board: [linesHtml, bindLines], line: [lineHtml, bindLine],
  home: [homeHtml, bindHome], results: [resultsHtml, bindResults], trip: [tripHtml, bindTrip],
  active: [activeHtml, bindActive], account: [accountHtml, bindAccount], walk: [walkHtml, bindWalk],
  places: [favourites.placesHtml, favourites.bindPlaces],
};
function render() {
  if (S.view !== "active") demo = null;
  if ((S.view === "results" && !S.result) || (S.view === "trip" && !S.trip)) S.view = "home";
  if (S.view === "line" && !S.line) S.view = "board";
  if (S.view === "walk" && !walkStop(S.active)) S.view = "active";
  if (S.view !== "walk") stopWalk();
  const [html, bind] = VIEWS[S.view];
  view.className = `view-${S.view}`;
  view.innerHTML = html();
  bind();
  view.querySelector("[data-signin]")?.addEventListener("click", () => go("account"));
  renderFrame();
}
// Background updates must not wipe what the person is typing.
const refresh = (...views) => {
  if (views.includes(S.view) && !view.contains(document.activeElement?.closest("input"))) render();
  else renderFrame();
};

setInterval(() => { if (S.view === "active" && !document.hidden) moveVehicle(); }, 1000);
navigator.serviceWorker?.register("/sw.js").catch(() => {});
window.addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); installPrompt = event; refresh("home", "active"); });
window.addEventListener("appinstalled", () => { installPrompt = null; refresh("home", "active"); });
// Alerts run on every screen and in a background tab, as far as the browser lets timers run.
const tick = () => { keepGps(); liveTick(); checkAlerts(); };
setInterval(tick, 1000);
// Back in the app: everything that was frozen is asked again at once.
const returned = () => { if (document.hidden) return; keepGps(true); if (Date.now() - live.asked > 10000) live.asked = 0; autoHere(); sameHere(); tick(); newVersion(); };
// While the search screen waits, "my position" follows the person too.
setInterval(() => { if (!document.hidden && isHere(S.from)) autoHere(); }, 15000);
// An app on the home screen can stay open for days on old code. A newer version loads by itself on every screen, on a return and
// every two minutes, also in the middle of a trip, and the person lands where they were. It waits only while something is being typed or signed in.
const PARTS = ["/", "/app.js", "/rail.js", "/styles.css"];
const RESUME = "tr:resume";
let version = null, versionAt = 0;
async function newVersion() {
  if (Date.now() - versionAt < 60000) return;
  versionAt = Date.now();
  const tags = await Promise.all(PARTS.map((path) => fetch(path, { method: "HEAD", cache: "no-store" }).then((r) => (r.ok ? (r.headers.get("etag") ?? "").replace("W/", "") : null), () => null)));
  if (tags.includes(null)) return;
  const tag = tags.join();
  const busy = document.hidden || S.result?.loading || sign.busy || ["account", "places"].includes(S.view) || view.contains(document.activeElement?.closest("input"));
  if (version && tag !== version && !busy) {
    const { view: screen, mode, from, to, when, trip } = S;
    try { sessionStorage.setItem(RESUME, JSON.stringify({ at: Date.now(), screen, mode, from, to, when, trip, scroll: scrollY })); } catch { return; } // nowhere to keep the place: stay
    return location.reload();
  }
  version ??= tag;
}
// After such a reload: the same screen again. Results are searched anew, so they come from the new version too.
function resume() {
  let kept = null;
  try { kept = JSON.parse(sessionStorage.getItem(RESUME)); sessionStorage.removeItem(RESUME); } catch { /* nothing kept */ }
  if (!kept || Date.now() - kept.at > 600000) return false; // a slow network can take a while to reload
  const { mode, from, to, when, trip, screen } = kept;
  Object.assign(S, { mode, from, to, when, trip });
  S.view = screen === "results" ? "home" : screen;
  requestAnimationFrame(() => window.scrollTo(0, kept.scroll ?? 0));
  return screen === "results";
}
setInterval(() => { if (!document.hidden) newVersion(); }, 120000);
newVersion();
document.addEventListener("visibilitychange", returned);
window.addEventListener("pageshow", (e) => { if (e.persisted) returned(); });
$("#alert button").addEventListener("click", hideAlert);
// Sound is locked again after a reload; the next tap anywhere unlocks it.
document.addEventListener("click", () => { if (S.alerts) { audio ??= new AudioContext(); audio.resume(); } });
$("#tabs").addEventListener("click", (e) => {
  const mode = e.target.closest("button")?.dataset.mode;
  if (mode === "active") { if (S.view !== "active") go("active"); } else if (mode) setMode(mode);
});
// An app opened from the home screen has no refresh of its own, so the logo is it: opening screen, fresh page, search screen.
let refreshing = false;
$("#homeBtn").addEventListener("click", async () => {
  if (refreshing) return;
  refreshing = true;
  const splash = $(".splash");
  splash.classList.add("again");
  const covered = new Promise((done) => setTimeout(done, 350));
  // Without a connection a reload would leave an error page instead of the app, so check first.
  const online = await fetch("/", { cache: "no-store", signal: AbortSignal.timeout(5000) }).then((res) => res.ok, () => false);
  await covered;
  if (online) {
    history[S.view === "home" ? "replaceState" : "pushState"]({ view: "home", refreshed: true }, "");
    return location.reload();
  }
  if (S.view !== "home") go("home");
  splash.classList.remove("again");
  refreshing = false;
  toast("אין חיבור כרגע, אז לא רעננו. נסה שוב כשיש קליטה.");
});
$("#accountBtn").addEventListener("click", () => S.view !== "account" && go("account"));
window.addEventListener("popstate", (e) => { Object.assign(S, e.state?.board); S.view = e.state?.view ?? "home"; show(true); });
setInterval(() => { if (S.view === "active" && document.visibilityState === "visible") redraw(); }, 30000);

const params = new URLSearchParams(location.search);
const mailCode = params.get("mode") === "verifyEmail" ? params.get("code") : null;
const fromEmail = params.get("from") === "email";
if (mailCode) S.view = "account";
else if (fromEmail) { S.view = "account"; toast("חזרת מהמייל. אם אימתת, אפשר להתחבר."); }
else if (S.active && !history.state?.refreshed) S.view = "active"; // the logo leads to the search screen, also during a trip
const searchAgain = !mailCode && !fromEmail && resume();
applyDisplay();
history.replaceState({ view: S.view }, "", location.pathname);
render();
if (searchAgain) runSearch();
autoHere();

account.googleEnabled().then((on) => { S.google = on; if (on) refresh("account"); });
account.start({
  code: mailCode,
  onVerified: (ok) => toast(ok ? "המייל אומת. אפשר להתחיל." : "קישור האימות כבר לא בתוקף. התחבר ובקש מייל חדש."),
  onUser(user) {
    // Signing out, or another account in the same tab: nothing of the last person stays for the next one.
    if (S.user && S.user.uid !== user?.uid) Object.assign(S, { active: null, recent: [], from: null, to: null, when: null, result: null, trip: null, afterSignIn: false, station: null, line: null, lineQuery: "", day: null });
    const entered = !S.user?.emailVerified && user?.emailVerified && S.account === "ready";
    const wasIn = signedIn();
    S.user = user;
    S.account = "ready";
    loadPlaces(wasIn);
    store.set("tr:active", S.active);
    store.set("tr:recent", S.recent);
    store.set("tr:alerts", S.alerts);
    store.set("tr:avatar", S.avatar);
    store.set("tr:badge", S.badge);
    if (S.display) store.set("tr:display", S.display);
    store.set("tr:theme", store.get("tr:theme", "auto"));
    if (entered && S.view === "account") {
      toast(S.afterSignIn ? "נכנסת. עכשיו אפשר ללחוץ ״שמירה״." : "נכנסת לחשבון.");
      if (S.afterSignIn) { S.afterSignIn = false; return history.back(); }
    }
    if (S.view === "account") render(); else refresh("home", "results", "trip", "active");
  },
  onRoutes(routes) { S.routes = routes; refresh("home", "account"); },
  onError(error) { toast(account.friendlyError(error)); },
}).catch(() => { S.account = "failed"; refresh("account"); });
