import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail, updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { auth, db, isFirebaseConfigured } from "./firebase.js";
import { GOVERNORATES, DEFAULT_AVATAR, escapeHtml, populateSelect, setupMobileNavbar, showToast } from "./app.js";

let currentUser = null, currentProfile = null, resolveReady;
export const authReady = new Promise((r) => { resolveReady = r; });

export async function fetchUserProfile(uid) {
  if (!db || !uid) return null;
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}

function updateNavbarUI(user, profile) {
  const msgL = document.getElementById("nav-messages-link");
  const profL = document.getElementById("nav-profile-link");
  const admL = document.getElementById("nav-admin-link");
  const act = document.getElementById("nav-auth-actions");

  if (user) {
    msgL?.classList.remove("hidden");
    profL?.classList.remove("hidden");
    profile?.role === "admin" ? admL?.classList.remove("hidden") : admL?.classList.add("hidden");
    if (act) {
      const name = (profile?.fullName || user.displayName || "Membre").split(" ")[0];
      const av = profile?.avatarUrl || DEFAULT_AVATAR;
      act.innerHTML = `
        <a href="profile.html" class="profile-pill" title="Mon Profil">
          <span class="avatar-circle"><img src="${escapeHtml(av)}" alt="Profil" /></span>
          <span>${escapeHtml(name)}</span>
        </a>
        <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Déconnexion</button>`;
      document.getElementById("logout-btn")?.addEventListener("click", handleLogout);
    }
  } else {
    msgL?.classList.add("hidden"); profL?.classList.add("hidden"); admL?.classList.add("hidden");
    if (act) act.innerHTML = `<a href="login.html" class="btn btn-secondary btn-sm">Connexion</a><a href="register.html" class="btn btn-primary btn-sm">Inscription</a>`;
  }
}

export async function handleLogout() {
  if (!auth) return;
  await signOut(auth);
  window.location.href = "index.html";
}

function initAuthObserver() {
  if (!isFirebaseConfigured()) {
    updateNavbarUI(null, null);
    resolveReady({ user: null, profile: null });
    return;
  }
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
      currentProfile = await fetchUserProfile(user.uid).catch(() => null);
      if (currentProfile?.status === "banned") {
        await signOut(auth);
        currentUser = null; currentProfile = null;
        showToast("Compte suspendu par l'administration.", "error");
      }
    } else currentProfile = null;
    updateNavbarUI(currentUser, currentProfile);
    resolveReady({ user: currentUser, profile: currentProfile });
  });
}

function initLoginPage() {
  const form = document.getElementById("login-form"), err = document.getElementById("auth-error");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js.", "error");
    err.classList.add("hidden");
    try {
      await signInWithEmailAndPassword(auth, document.getElementById("login-email").value.trim(), document.getElementById("login-password").value);
      window.location.href = new URLSearchParams(location.search).get("redirect") || "index.html";
    } catch {
      err.textContent = "Email ou mot de passe incorrect.";
      err.classList.remove("hidden");
    }
  });
  document.getElementById("forgot-password-btn")?.addEventListener("click", async () => {
    if (!isFirebaseConfigured()) return showToast("Firebase non configuré.", "error");
    const email = document.getElementById("login-email").value.trim();
    if (!email) return showToast("Saisissez d'abord votre adresse email.", "error");
    await sendPasswordResetEmail(auth, email).then(() => showToast("Email envoyé.", "success")).catch(() => showToast("Erreur d'envoi.", "error"));
  });
}

function initRegisterPage() {
  const gov = document.getElementById("reg-governorate");
  populateSelect(gov, GOVERNORATES, "Choisir votre gouvernorat");
  const form = document.getElementById("register-form"), err = document.getElementById("auth-error");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js.", "error");
    err.classList.add("hidden");
    const fullName = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;
    const confirm = document.getElementById("reg-confirm").value;
    if (password !== confirm) { err.textContent = "Les mots de passe ne correspondent pas."; err.classList.remove("hidden"); return; }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: fullName });
      await setDoc(doc(db, "users", cred.user.uid), {
        fullName, email, governorate: gov.value, role: "user", status: "active", avatarUrl: "", createdAt: serverTimestamp()
      });
      window.location.href = "index.html";
    } catch (ex) {
      err.textContent = ex.code === "auth/email-already-in-use" ? "Cet email est déjà utilisé." : ex.message;
      err.classList.remove("hidden");
    }
  });
}

export async function updateUserProfileData(uid, data) {
  await updateDoc(doc(db, "users", uid), data);
  if (auth.currentUser && data.fullName) await updateProfile(auth.currentUser, { displayName: data.fullName });
}

document.addEventListener("DOMContentLoaded", () => {
  setupMobileNavbar();
  initAuthObserver();
  if (document.body.dataset.page === "login") initLoginPage();
  if (document.body.dataset.page === "register") initRegisterPage();
});