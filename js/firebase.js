import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Collez ici les clés de votre projet Firebase Console
const firebaseConfig = {
  apiKey: "AIzaSyDB0BXnKleW2VZue7gI5WZpUUXrLYozC30",
  authDomain: "findit-1453c.firebaseapp.com",
  projectId: "findit-1453c",
  storageBucket: "findit-1453c.firebasestorage.app",
  messagingSenderId: "215713579885",
  appId: "1:215713579885:web:7ebe1fb6008c5e45e3d064"
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("VOTRE_"));
}

let app = null, auth = null, db = null;
if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}
export { app, auth, db };