// Firebase Web App config for project traffics-run.
// Copied character-for-character from Firebase Console Project settings,
// verified 2026-12-22. Project number 442666452593.
export const firebaseConfig = {
  apiKey: "AIzaSyB79GK057Z6hPg0azxyss4UYZi1GVUprDg",
  authDomain: "traffics-run.firebaseapp.com",
  projectId: "traffics-run",
  storageBucket: "traffics-run.firebasestorage.app",
  messagingSenderId: "442666452593",
  appId: "1:442666452593:web:324a3554380fa5c351bdd0"
};

export const isFirebaseConfigured = !Object.values(firebaseConfig).some((value) => value === "REPLACE_ME");
