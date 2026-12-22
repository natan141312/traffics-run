// Firebase: sign-in, email verification and the signed-in user's private routes.
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.5/firebase-";
// Verification and reset emails bring the user back to Traffic Run.
const actionCodeSettings = { url: "https://traffics-run.vercel.app/?from=email", handleCodeInApp: false };

let A, F, auth, db, stopRoutes, applyUser;

const MESSAGES = {
  "auth/email-already-in-use": "המייל הזה כבר רשום. נסה להתחבר.",
  "auth/invalid-email": "כתובת המייל לא תקינה.",
  "auth/weak-password": "הסיסמה חלשה מדי. צריך לפחות 6 תווים.",
  "auth/user-not-found": "לא נמצא משתמש עם המייל הזה.",
  "auth/wrong-password": "הסיסמה לא נכונה.",
  "auth/invalid-credential": "המייל או הסיסמה לא נכונים.",
  "auth/too-many-requests": "יותר מדי ניסיונות. חכה קצת ונסה שוב.",
  "auth/network-request-failed": "אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.",
  "auth/operation-not-allowed": "כניסה עם Google עוד לא הופעלה.",
  "auth/unauthorized-domain": "כניסה עם Google לא מאושרת בכתובת הזאת.",
  "auth/popup-blocked": "הדפדפן חסם את חלון הכניסה. אשר חלונות קופצים ונסה שוב.",
  "auth/popup-closed-by-user": "חלון הכניסה נסגר לפני שסיימת.",
  "permission-denied": "אין הרשאה. בדוק שהמייל אומת.",
};
export const friendlyError = (error) => MESSAGES[error?.code] || "הפעולה לא הצליחה. נסה שוב.";

export async function start({ onUser, onRoutes, onError, code, onVerified }) {
  if (!isFirebaseConfigured) throw new Error("firebase config missing");
  const [app, authSdk, storeSdk] = await Promise.all(["app", "auth", "firestore"].map((n) => import(`${SDK}${n}.js`)));
  [A, F] = [authSdk, storeSdk];
  const instance = app.initializeApp(firebaseConfig);
  auth = A.getAuth(instance);
  db = F.getFirestore(instance);
  applyUser = (user) => {
    stopRoutes?.();
    stopRoutes = null;
    onRoutes([]);
    onUser(user);
    if (user?.emailVerified) watch(user, onRoutes, onError);
  };
  A.onAuthStateChanged(auth, applyUser);
  if (!code) return;
  try {
    await A.applyActionCode(auth, code);
    await auth.authStateReady();
    if (auth.currentUser) await refreshUser();
    onVerified(true);
  } catch { onVerified(false); }
}

function watch(user, onRoutes, onError) {
  const q = F.query(F.collection(db, "users", user.uid, "routes"), F.orderBy("createdAt", "desc"));
  stopRoutes = F.onSnapshot(q, (snap) => onRoutes(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
}

// True only once Google is switched on in the Firebase console, so the button is never a dead end.
export async function googleEnabled() {
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${firebaseConfig.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ providerId: "google.com", continueUri: location.origin }),
    });
    return res.ok;
  } catch { return false; }
}
export const signInGoogle = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());
export const signIn = (email, password) => A.signInWithEmailAndPassword(auth, email, password);
export async function register(email, password) {
  const { user } = await A.createUserWithEmailAndPassword(auth, email, password);
  await verificationMail(user);
}
// Our own branded mail when the server is set up; otherwise Firebase's, so sign-up never stalls.
async function verificationMail(user) {
  try {
    const res = await fetch("/api/verify-mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: await user.getIdToken() }) });
    if (res.ok || res.status === 429) return;
  } catch { /* fall back */ }
  await A.sendEmailVerification(user, actionCodeSettings);
}
export const resetPassword = (email) => A.sendPasswordResetEmail(auth, email, actionCodeSettings);
export const resendVerification = () => verificationMail(auth.currentUser);
export async function refreshUser() {
  await A.reload(auth.currentUser);
  if (!auth.currentUser.emailVerified) return false;
  await auth.currentUser.getIdToken(true); // the database rules read the verified flag from the token
  applyUser(auth.currentUser);
  return true;
}
export const leave = () => A.signOut(auth);
export const updateName = (displayName) => A.updateProfile(auth.currentUser, { displayName });
export const removeRoute = (id) => F.deleteDoc(F.doc(db, "users", auth.currentUser.uid, "routes", id));
export const saveRoute = (route) =>
  F.addDoc(F.collection(db, "users", auth.currentUser.uid, "routes"), {
    ...route,
    ownerUid: auth.currentUser.uid,
    createdAt: F.serverTimestamp(),
    updatedAt: F.serverTimestamp(),
  });
