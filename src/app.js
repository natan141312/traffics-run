import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  reload
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const modeLabels = { moovit: "מוביט", train: "רכבת", hybrid: "הייבריד", active: "נסיעה פעילה" };
const modeMeta = {
  moovit: { eyebrow: "מסלול באוטובוס", hint: "תחנת עלייה אחת ברורה, תחנת ירידה אחת ברורה. בלי ניחושים.", leg: "אוטובוס" },
  train: { eyebrow: "מסלול ברכבת", hint: "עלייה, רציף, החלפה וירידה — בסדר, תחנה אחרי תחנה.", leg: "רכבת" },
  hybrid: { eyebrow: "אוטובוס + רכבת", hint: "מהמיקום שלך לתחנה, רכבת, ואז אוטובוס המשך — מסלול אחד מחובר.", leg: "אוטובוס ← רכבת" },
  active: { eyebrow: "הנסיעה שלך עכשיו", hint: "רק המסלול המחובר שלך. סמן עליתי / ירדתי בעצמך — האפליקציה לא מנחשת.", leg: "בדרך" }
};
// Branded return: verification / reset emails bring the user back to Traffics Run.
const actionCodeSettings = {
  url: "https://traffics-run.vercel.app/?from=email",
  handleCodeInApp: false
};

let authMode = "login";
let currentMode = "moovit";
let currentUser = null;
let unsubscribeRoutes = null;
let auth = null;
let db = null;

function show(el, visible) {
  el.classList.toggle("hidden", !visible);
}

function setMessage(id, text) {
  $(id).textContent = text || "";
}

function friendlyError(error) {
  const code = error?.code || "";
  const messages = {
    "auth/email-already-in-use": "המייל הזה כבר רשום. נסה להתחבר.",
    "auth/invalid-email": "כתובת המייל לא תקינה.",
    "auth/weak-password": "הסיסמה חלשה מדי. צריך לפחות 6 תווים.",
    "auth/user-not-found": "לא נמצא משתמש עם המייל הזה.",
    "auth/wrong-password": "הסיסמה לא נכונה.",
    "auth/invalid-credential": "המייל או הסיסמה לא נכונים.",
    "auth/too-many-requests": "יותר מדי ניסיונות. חכה קצת ונסה שוב.",
    "permission-denied": "אין הרשאה. בדוק שהמייל אומת ושחוקי Firestore פורסמו."
  };
  return messages[code] || error?.message || "משהו השתבש. נסה שוב.";
}

function updateAuthMode() {
  const isRegister = authMode === "register";
  $("authTitle").textContent = isRegister ? "פתיחת חשבון" : "ברוך הבא";
  $("authHint").textContent = isRegister ? "פתח חשבון עם המייל שלך. נשלח אליך מייל אימות רשמי מ־Traffics Run." : "התחבר עם המייל שלך. המסלולים שלך מחכים רק לך.";
  $("authSubmit").textContent = isRegister ? "פתיחת חשבון ושליחת אימות" : "כניסה ל־Traffics Run";
  $("toggleAuthMode").textContent = isRegister ? "כבר יש חשבון? כניסה" : "אין חשבון? פתיחת חשבון";
  $("passwordInput").autocomplete = isRegister ? "new-password" : "current-password";
}

function renderRoutes(routes) {
  const list = $("routesList");
  list.innerHTML = "";
  show($("emptyRoutes"), routes.length === 0);
  for (const route of routes) {
    const article = document.createElement("article");
    article.className = "route";
    const boarded = localStorage.getItem(`boarded:${route.id}`) === "1";
    article.innerHTML = `
      <header><h4></h4><span class="badge"></span></header>
      <div class="diagram">
        <div class="stop done"><i></i><div><b class="from"></b><small>עלייה</small></div></div>
        <div class="leg"><span class="leglabel"></span></div>
        <div class="stop transfer"><i></i><div><b class="note"></b><small>החלפה / הערה</small></div></div>
        <div class="leg"><span>המשך ליעד</span></div>
        <div class="stop dest"><i></i><div><b class="to"></b><small>ירידה</small></div></div>
      </div>
      <div class="confirm-row">
        <button type="button" class="confirm ${boarded ? "yes" : "no"}" aria-pressed="${boarded}">${boarded ? "✓ עליתי — מסומן" : "✗ עליתי — לא מסומן"}</button>
        <button type="button" class="delete">מחיקה</button>
      </div>`;
    article.querySelector("h4").textContent = route.name || "מסלול ללא שם";
    article.querySelector(".from").textContent = route.from || "—";
    article.querySelector(".to").textContent = route.to || "—";
    article.querySelector(".note").textContent = route.note || "ללא החלפה";
    article.querySelector(".leglabel").textContent = modeMeta[route.mode]?.leg || "נסיעה";
    article.querySelector(".badge").textContent = modeLabels[route.mode] || "מסלול";
    article.querySelector(".confirm").addEventListener("click", (e) => {
      const next = localStorage.getItem(`boarded:${route.id}`) !== "1";
      localStorage.setItem(`boarded:${route.id}`, next ? "1" : "0");
      e.currentTarget.className = `confirm ${next ? "yes" : "no"}`;
      e.currentTarget.setAttribute("aria-pressed", String(next));
      e.currentTarget.textContent = next ? "✓ עליתי — מסומן" : "✗ עליתי — לא מסומן";
    });
    article.querySelector(".delete").addEventListener("click", async () => {
      if (!currentUser) return;
      await deleteDoc(doc(db, "users", currentUser.uid, "routes", route.id));
    });
    list.appendChild(article);
  }
}

function watchRoutes(user) {
  if (unsubscribeRoutes) unsubscribeRoutes();
  const routesRef = collection(db, "users", user.uid, "routes");
  const routesQuery = query(routesRef, orderBy("createdAt", "desc"));
  unsubscribeRoutes = onSnapshot(routesQuery, (snapshot) => {
    const routes = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    renderRoutes(routes);
  }, (error) => {
    setMessage("routeMessage", friendlyError(error));
  });
}

function renderUser(user) {
  currentUser = user;
  const signedIn = Boolean(user);
  const verified = Boolean(user?.emailVerified);

  show($("logoutBtn"), signedIn);
  show($("authView"), !signedIn);
  show($("verifyView"), signedIn && !verified);
  show($("appView"), signedIn && verified);
  show($("bottomNav"), signedIn && verified);

  if (signedIn && verified) {
    watchRoutes(user);
  } else if (unsubscribeRoutes) {
    unsubscribeRoutes();
    unsubscribeRoutes = null;
    renderRoutes([]);
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!auth) return;
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  setMessage("authMessage", "עובד...");

  try {
    if (authMode === "register") {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await sendEmailVerification(credential.user, actionCodeSettings);
      setMessage("authMessage", "החשבון נפתח. שלחנו מייל אימות רשמי מ־Traffics Run — פתח אותו ולחץ על כפתור האימות.");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      setMessage("authMessage", "נכנסת בהצלחה.");
    }
  } catch (error) {
    setMessage("authMessage", friendlyError(error));
  }
}

async function handleRouteSubmit(event) {
  event.preventDefault();
  if (!currentUser?.emailVerified) {
    setMessage("routeMessage", "צריך לאמת מייל לפני שמירת מסלולים.");
    return;
  }

  try {
    await addDoc(collection(db, "users", currentUser.uid, "routes"), {
      name: $("routeName").value.trim(),
      from: $("routeFrom").value.trim(),
      to: $("routeTo").value.trim(),
      note: $("routeNote").value.trim(),
      mode: currentMode,
      ownerUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    event.target.reset();
    setMessage("routeMessage", "המסלול נשמר בחשבון שלך בלבד.");
  } catch (error) {
    setMessage("routeMessage", friendlyError(error));
  }
}

function init() {
  updateAuthMode();
  show($("configWarning"), !isFirebaseConfigured);

  if (!isFirebaseConfigured) {
    setMessage("authMessage", "האפליקציה מוכנה בקוד, אבל חסר קונפיג Firebase אמיתי.");
    return;
  }

  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);

  $("authForm").addEventListener("submit", handleAuthSubmit);
  $("routeForm").addEventListener("submit", handleRouteSubmit);
  $("toggleAuthMode").addEventListener("click", () => {
    authMode = authMode === "login" ? "register" : "login";
    updateAuthMode();
    setMessage("authMessage", "");
  });
  $("resetPasswordBtn").addEventListener("click", async () => {
    const email = $("emailInput").value.trim();
    if (!email) {
      setMessage("authMessage", "כתוב מייל קודם, ואז לחץ שכחתי סיסמה.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email, actionCodeSettings);
      setMessage("authMessage", "שלחנו מייל רשמי מ־Traffics Run לאיפוס הסיסמה.");
    } catch (error) {
      setMessage("authMessage", friendlyError(error));
    }
  });
  $("logoutBtn").addEventListener("click", () => signOut(auth));
  $("resendVerifyBtn").addEventListener("click", async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser, actionCodeSettings);
      setMessage("verifyMessage", "שלחנו שוב מייל אימות מ־Traffics Run.");
    } catch (error) {
      setMessage("verifyMessage", friendlyError(error));
    }
  });
  $("checkVerifyBtn").addEventListener("click", async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    renderUser(auth.currentUser);
    if (!auth.currentUser.emailVerified) {
      setMessage("verifyMessage", "עדיין לא אומת. פתח את קישור האימות במייל ונסה שוב.");
    }
  });

  document.querySelectorAll("#bottomNav button").forEach((button) => {
    button.addEventListener("click", () => {
      currentMode = button.dataset.mode;
      document.querySelectorAll("#bottomNav button").forEach((item) => item.classList.toggle("active", item === button));
      $("screenTitle").textContent = modeLabels[currentMode];
      $("screenEyebrow").textContent = modeMeta[currentMode].eyebrow;
      $("screenHint").textContent = modeMeta[currentMode].hint;
      $("legLabel").textContent = modeMeta[currentMode].leg;
    });
  });

  $("logoBtn").addEventListener("click", () => location.reload());
  if (new URLSearchParams(location.search).get("from") === "email") {
    setMessage("authMessage", "חזרת מהמייל של Traffics Run. אם אימתת, התחבר והמסלולים שלך ייפתחו.");
  }
  $("screenHint").textContent = modeMeta[currentMode].hint;
  onAuthStateChanged(auth, renderUser);
}

init();
