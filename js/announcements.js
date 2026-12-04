import {
  collection, addDoc, doc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db, isFirebaseConfigured } from "./firebase.js";
import {
  CATEGORIES, GOVERNORATES, DEMO_ANNOUNCEMENTS, EXPIRATION_DAYS, DEFAULT_AVATAR, PLACEHOLDER_IMG,
  escapeHtml, formatDate, toJsDate, isAnnouncementExpired, getRemainingDays,
  populateSelect, compressImage, showToast, showConfirm
} from "./app.js";
import { authReady, updateUserProfileData } from "./auth.js";

function renderCard(a) {
  const isLost = a.type === "perdu";
  const img = a.imageUrl || PLACEHOLDER_IMG;
  return `
    <article class="card">
      <div class="card-img-wrap">
        <img src="${escapeHtml(img)}" onerror="this.src='${PLACEHOLDER_IMG}'" alt="${escapeHtml(a.title)}" loading="lazy" />
        <span class="badge ${isLost ? "badge-lost" : "badge-found"}">${isLost ? "Perdu" : "Trouvé"}</span>
      </div>
      <div class="card-body">
        <div class="card-meta-top"><span>${escapeHtml(a.category)}</span><span>${getRemainingDays(a)} j restants</span></div>
        <h3 class="card-title">${escapeHtml(a.title)}</h3>
        <p class="card-desc">${escapeHtml(a.description)}</p>
        <div class="card-footer">
          <span>${escapeHtml(a.governorate)} • ${escapeHtml(a.city)}</span>
          <a href="details.html?id=${encodeURIComponent(a.id)}" class="btn btn-primary btn-sm">Voir</a>
        </div>
      </div>
    </article>`;
}

async function initHomePage() {
  const grid = document.getElementById("announcements-grid");
  const empty = document.getElementById("empty-state");
  const count = document.getElementById("results-count");
  const sIn = document.getElementById("search-input"), tSel = document.getElementById("filter-type");
  const cSel = document.getElementById("filter-category"), gSel = document.getElementById("filter-governorate");
  const cityIn = document.getElementById("filter-city");

  populateSelect(cSel, CATEGORIES, "Toutes catégories");
  populateSelect(gSel, GOVERNORATES, "Tous gouvernorats");

  let allActive = [];
  if (!isFirebaseConfigured()) {
    document.getElementById("demo-banner")?.classList.remove("hidden");
    allActive = DEMO_ANNOUNCEMENTS;
  } else {
    const snap = await getDocs(query(collection(db, "announcements"), where("status", "==", "active")));
    allActive = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((a) => !isAnnouncementExpired(a))
      .sort((a, b) => (toJsDate(b.createdAt)?.getTime() || 0) - (toJsDate(a.createdAt)?.getTime() || 0));
  }

  function apply() {
    const kw = sIn.value.trim().toLowerCase(), tp = tSel.value, cat = cSel.value, gov = gSel.value, ct = cityIn.value.trim().toLowerCase();
    const res = allActive.filter((a) =>
      (!kw || a.title.toLowerCase().includes(kw) || a.description.toLowerCase().includes(kw)) &&
      (!tp || a.type === tp) && (!cat || a.category === cat) &&
      (!gov || a.governorate === gov) && (!ct || (a.city || "").toLowerCase().includes(ct))
    );
    count.textContent = `${res.length} annonce(s)`;
    empty.classList.toggle("hidden", res.length > 0);
    grid.innerHTML = res.map(renderCard).join("");
  }

  [sIn, tSel, cSel, gSel, cityIn].forEach((el) => { el?.addEventListener("input", apply); el?.addEventListener("change", apply); });
  document.getElementById("reset-filters-btn")?.addEventListener("click", () => {
    sIn.value = ""; tSel.value = ""; cSel.value = ""; gSel.value = ""; cityIn.value = ""; apply();
  });
  apply();
}

async function initPublishPage() {
  const { user, profile } = await authReady;
  if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js pour publier.", "error");
  if (!user) { location.href = "login.html?redirect=publish.html"; return; }

  const catSel = document.getElementById("ann-category"), govSel = document.getElementById("ann-governorate");
  populateSelect(catSel, CATEGORIES, "Sélectionner une catégorie");
  populateSelect(govSel, GOVERNORATES, "Sélectionner un gouvernorat");
  const dateIn = document.getElementById("ann-date");
  dateIn.max = new Date().toISOString().split("T")[0];

  const imgIn = document.getElementById("ann-image"), prevWrap = document.getElementById("image-preview-wrapper"), prevImg = document.getElementById("image-preview");
  const params = new URLSearchParams(location.search), editId = params.get("edit"), presetType = params.get("type");
  if (presetType === "perdu" || presetType === "trouve") document.querySelector(`input[name="type"][value="${presetType}"]`).checked = true;

  let existing = null, removeImg = false;
  if (editId) {
    const snap = await getDoc(doc(db, "announcements", editId));
    if (!snap.exists() || snap.data().userId !== user.uid) { location.href = "index.html"; return; }
    existing = { id: snap.id, ...snap.data() };
    document.getElementById("publish-title-heading").textContent = "Modifier l'annonce";
    document.querySelector(`input[name="type"][value="${existing.type}"]`).checked = true;
    document.getElementById("ann-title").value = existing.title;
    catSel.value = existing.category;
    document.getElementById("ann-description").value = existing.description;
    govSel.value = existing.governorate;
    document.getElementById("ann-city").value = existing.city;
    document.getElementById("ann-location").value = existing.location;
    dateIn.value = existing.eventDate;
    if (existing.imageUrl) { prevImg.src = existing.imageUrl; prevWrap.classList.remove("hidden"); }
  }

  imgIn?.addEventListener("change", async () => {
    const file = imgIn.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return showToast("Fichier image invalide.", "error");
    prevImg.src = await compressImage(file);
    prevWrap.classList.remove("hidden"); removeImg = false;
  });

  document.getElementById("remove-image-btn")?.addEventListener("click", () => {
    imgIn.value = ""; prevImg.src = ""; prevWrap.classList.add("hidden"); removeImg = true;
  });

  document.getElementById("publish-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("publish-submit"); btn.disabled = true;
    try {
      let imageUrl = removeImg ? "" : (existing?.imageUrl || "");
      if (imgIn.files[0]) imageUrl = await compressImage(imgIn.files[0]);

      const payload = {
        type: document.querySelector('input[name="type"]:checked').value,
        title: document.getElementById("ann-title").value.trim(),
        category: catSel.value,
        description: document.getElementById("ann-description").value.trim(),
        governorate: govSel.value,
        city: document.getElementById("ann-city").value.trim(),
        location: document.getElementById("ann-location").value.trim(),
        eventDate: dateIn.value,
        imageUrl
      };

      if (existing) {
        await updateDoc(doc(db, "announcements", existing.id), payload);
        location.href = `details.html?id=${encodeURIComponent(existing.id)}`;
      } else {
        const ref = await addDoc(collection(db, "announcements"), {
          ...payload, userId: user.uid, authorName: profile?.fullName || user.displayName || "Membre",
          status: "active", createdAt: serverTimestamp(),
          expiresAt: Timestamp.fromDate(new Date(Date.now() + EXPIRATION_DAYS * 86400000))
        });
        location.href = `details.html?id=${encodeURIComponent(ref.id)}`;
      }
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de la publication.", "error");
      btn.disabled = false;
    }
  });
}

async function initDetailsPage() {
  const { user, profile } = await authReady;
  const id = new URLSearchParams(location.search).get("id");
  const load = document.getElementById("details-loading"), nf = document.getElementById("details-not-found"), cont = document.getElementById("details-content");

  let ann = null;
  if (id) {
    if (!isFirebaseConfigured()) ann = DEMO_ANNOUNCEMENTS.find((a) => a.id === id) || null;
    else { const s = await getDoc(doc(db, "announcements", id)); if (s.exists()) ann = { id: s.id, ...s.data() }; }
  }
  load.classList.add("hidden");
  if (!ann) { nf.classList.remove("hidden"); return; }

  cont.classList.remove("hidden");
  document.getElementById("detail-image").src = ann.imageUrl || PLACEHOLDER_IMG;
  const tb = document.getElementById("detail-type-badge");
  tb.textContent = ann.type === "perdu" ? "Objet Perdu" : "Objet Trouvé";
  tb.className = `badge ${ann.type === "perdu" ? "badge-lost" : "badge-found"}`;

  const sb = document.getElementById("detail-status-badge");
  if (ann.status === "recovered") { sb.textContent = "Récupéré"; sb.className = "badge badge-recovered"; }
  else if (isAnnouncementExpired(ann)) { sb.textContent = "Expiré"; sb.className = "badge badge-expired"; }
  else { sb.textContent = `Actif • ${getRemainingDays(ann)} j restants`; sb.className = "badge badge-warning"; }

  document.getElementById("detail-title").textContent = ann.title;
  document.getElementById("detail-category").textContent = ann.category;
  document.getElementById("detail-governorate").textContent = ann.governorate;
  document.getElementById("detail-city").textContent = ann.city;
  document.getElementById("detail-location").textContent = ann.location;
  document.getElementById("detail-date").textContent = ann.eventDate;
  document.getElementById("detail-published-at").textContent = formatDate(ann.createdAt);
  document.getElementById("detail-author").textContent = ann.authorName || "Membre FindIt";
  document.getElementById("detail-description").textContent = ann.description;

  const isOwner = user && ann.userId === user.uid;
  if (isOwner) {
    document.getElementById("owner-actions").classList.remove("hidden");
    document.getElementById("edit-ann-btn").href = `publish.html?edit=${encodeURIComponent(ann.id)}`;
    const mb = document.getElementById("mark-recovered-btn");
    if (ann.status === "recovered") mb.classList.add("hidden");
    mb.onclick = async () => {
      if (await showConfirm("Marquer cet objet comme récupéré ?")) {
        await updateDoc(doc(db, "announcements", ann.id), { status: "recovered" });
        location.reload();
      }
    };
    document.getElementById("delete-ann-btn").onclick = async () => {
      if (await showConfirm("Supprimer définitivement cette annonce ?")) {
        await deleteDoc(doc(db, "announcements", ann.id));
        location.href = "profile.html";
      }
    };
  } else {
    document.getElementById("contact-actions").classList.remove("hidden");
    window.currentDetailAnnouncement = ann;
    if (profile?.role === "admin") {
      const ad = document.getElementById("admin-delete-detail-btn");
      ad?.classList.remove("hidden");
      ad?.addEventListener("click", async () => {
        if (await showConfirm("Action Admin : supprimer cette annonce ?")) {
          await deleteDoc(doc(db, "announcements", ann.id));
          location.href = "admin.html";
        }
      });
    }
  }

  const rModal = document.getElementById("report-modal");
  document.getElementById("report-btn")?.addEventListener("click", () => {
    if (!isFirebaseConfigured()) return showToast("Disponible avec Firebase configuré.", "info");
    if (!user) { location.href = `login.html?redirect=${encodeURIComponent(location.href)}`; return; }
    rModal.classList.remove("hidden");
  });
  document.getElementById("report-cancel")?.addEventListener("click", () => rModal.classList.add("hidden"));
  document.getElementById("report-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await addDoc(collection(db, "reports"), {
      announcementId: ann.id, announcementTitle: ann.title, reportedBy: user.uid,
      reason: document.getElementById("report-reason").value,
      details: document.getElementById("report-details").value.trim(),
      status: "pending", createdAt: serverTimestamp()
    });
    rModal.classList.add("hidden");
    showToast("Signalement envoyé à l'administration.", "success");
  });
}

async function initProfilePage() {
  const { user, profile } = await authReady;
  if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js.", "error");
  if (!user) { location.href = "login.html?redirect=profile.html"; return; }

  const govSel = document.getElementById("prof-governorate");
  populateSelect(govSel, GOVERNORATES, "Choisir un gouvernorat");
  document.getElementById("profile-avatar-img").src = profile?.avatarUrl || DEFAULT_AVATAR;
  document.getElementById("profile-name-display").textContent = profile?.fullName || user.displayName || "Membre";
  document.getElementById("profile-email-display").textContent = user.email;
  document.getElementById("profile-role-badge").textContent = profile?.role === "admin" ? "Administrateur" : "Membre FindIt";
  document.getElementById("prof-name").value = profile?.fullName || user.displayName || "";
  govSel.value = profile?.governorate || "";

  document.getElementById("avatar-upload-input")?.addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const b64 = await compressImage(f, 220, 0.75);
    await updateUserProfileData(user.uid, { avatarUrl: b64 });
    document.getElementById("profile-avatar-img").src = b64;
    showToast("Photo de profil mise à jour !", "success");
  });

  document.getElementById("profile-form").onsubmit = async (e) => {
    e.preventDefault();
    const fullName = document.getElementById("prof-name").value.trim();
    await updateUserProfileData(user.uid, { fullName, governorate: govSel.value });
    document.getElementById("profile-name-display").textContent = fullName;
    showToast("Profil mis à jour !", "success");
  };

  const snap = await getDocs(query(collection(db, "announcements"), where("userId", "==", user.uid)));
  const myAnns = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (toJsDate(b.createdAt)?.getTime() || 0) - (toJsDate(a.createdAt)?.getTime() || 0));

  const list = document.getElementById("my-announcements-list");
  let tab = "active";
  function render() {
    const items = myAnns.filter((a) => tab === "active" ? (a.status === "active" && !isAnnouncementExpired(a)) : (a.status === "recovered" || isAnnouncementExpired(a)));
    list.innerHTML = items.length ? items.map((a) => `
      <div class="list-item">
        <div><strong>${escapeHtml(a.title)}</strong><div style="font-size:0.83rem;color:var(--text-muted);">${a.type === "perdu" ? "Perdu" : "Trouvé"} • ${escapeHtml(a.governorate)}</div></div>
        <div class="list-item-actions">
          <a href="details.html?id=${encodeURIComponent(a.id)}" class="btn btn-secondary btn-sm">Voir</a>
          ${tab === "active" ? `<a href="publish.html?edit=${encodeURIComponent(a.id)}" class="btn btn-secondary btn-sm">Modifier</a><button class="btn btn-success btn-sm" data-rec="${escapeHtml(a.id)}">Récupéré</button>` : ""}
          <button class="btn btn-danger btn-sm" data-del="${escapeHtml(a.id)}">Supprimer</button>
        </div>
      </div>`).join("") : `<div class="empty-state">Aucune annonce ici.</div>`;
  }
  list.onclick = async (e) => {
    if (e.target.dataset.rec && await showConfirm("Marquer comme récupéré ?")) {
      await updateDoc(doc(db, "announcements", e.target.dataset.rec), { status: "recovered" });
      myAnns.find((x) => x.id === e.target.dataset.rec).status = "recovered"; render();
    }
    if (e.target.dataset.del && await showConfirm("Supprimer cette annonce ?")) {
      await deleteDoc(doc(db, "announcements", e.target.dataset.del));
      const idx = myAnns.findIndex((x) => x.id === e.target.dataset.del); if (idx > -1) myAnns.splice(idx, 1); render();
    }
  };
  document.getElementById("tab-active-btn").onclick = (e) => { tab = "active"; e.target.classList.add("active"); document.getElementById("tab-archive-btn").classList.remove("active"); render(); };
  document.getElementById("tab-archive-btn").onclick = (e) => { tab = "archive"; e.target.classList.add("active"); document.getElementById("tab-active-btn").classList.remove("active"); render(); };
  render();
}

async function initAdminPage() {
  const { user, profile } = await authReady;
  if (!isFirebaseConfigured() || !user || profile?.role !== "admin") {
    document.getElementById("admin-denied").classList.remove("hidden"); return;
  }
  document.getElementById("admin-dashboard").classList.remove("hidden");
  const [aS, rS, uS] = await Promise.all([getDocs(collection(db, "announcements")), getDocs(collection(db, "reports")), getDocs(collection(db, "users"))]);
  let anns = aS.docs.map((d) => ({ id: d.id, ...d.data() }));
  let reps = rS.docs.map((d) => ({ id: d.id, ...d.data() }));
  let users = uS.docs.map((d) => ({ id: d.id, ...d.data() }));
  const box = document.getElementById("admin-tab-content");

  const stats = () => {
    document.getElementById("admin-stat-users").textContent = users.length;
    document.getElementById("admin-stat-announcements").textContent = anns.length;
    document.getElementById("admin-stat-reports").textContent = reps.filter((r) => r.status === "pending").length;
  };
  const showReps = () => {
    box.innerHTML = reps.length ? reps.map((r) => `
      <div class="list-item">
        <div><strong>${escapeHtml(r.announcementTitle)}</strong><div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(r.reason)} • ${escapeHtml(r.status)}</div></div>
        <div class="list-item-actions">
          <a href="details.html?id=${encodeURIComponent(r.announcementId)}" class="btn btn-secondary btn-sm">Voir</a>
          ${r.status === "pending" ? `<button class="btn btn-secondary btn-sm" data-dis="${escapeHtml(r.id)}">Ignorer</button><button class="btn btn-danger btn-sm" data-res="${escapeHtml(r.id)}" data-aid="${escapeHtml(r.announcementId)}">Supprimer annonce</button>` : ""}
        </div>
      </div>`).join("") : `<div class="empty-state">Aucun signalement.</div>`;
  };
  const showAnns = () => {
    box.innerHTML = anns.map((a) => `
      <div class="list-item">
        <div><strong>${escapeHtml(a.title)}</strong><div style="font-size:0.84rem;color:var(--text-muted);">${a.type} • ${escapeHtml(a.governorate)} • ${a.status}</div></div>
        <div class="list-item-actions"><a href="details.html?id=${encodeURIComponent(a.id)}" class="btn btn-secondary btn-sm">Voir</a><button class="btn btn-danger btn-sm" data-da="${escapeHtml(a.id)}">Supprimer</button></div>
      </div>`).join("") || `<div class="empty-state">Aucune annonce.</div>`;
  };
  const showUsers = () => {
    box.innerHTML = users.map((u) => `
      <div class="list-item">
        <div><strong>${escapeHtml(u.fullName)}</strong><div style="font-size:0.84rem;color:var(--text-muted);">${escapeHtml(u.email)} • ${escapeHtml(u.role)} • ${escapeHtml(u.status || "active")}</div></div>
        ${u.id !== user.uid ? `<button class="btn btn-sm ${u.status === "banned" ? "btn-success" : "btn-danger"}" data-tu="${escapeHtml(u.id)}" data-st="${escapeHtml(u.status || "active")}">${u.status === "banned" ? "Réactiver" : "Suspendre"}</button>` : `<span class="badge badge-recovered">Vous</span>`}
      </div>`).join("");
  };

  box.onclick = async (e) => {
    if (e.target.dataset.dis) { await updateDoc(doc(db, "reports", e.target.dataset.dis), { status: "dismissed" }); reps.find((r) => r.id === e.target.dataset.dis).status = "dismissed"; stats(); showReps(); }
    if (e.target.dataset.res && await showConfirm("Supprimer l'annonce signalée ?")) {
      await deleteDoc(doc(db, "announcements", e.target.dataset.aid)); anns = anns.filter((a) => a.id !== e.target.dataset.aid);
      await updateDoc(doc(db, "reports", e.target.dataset.res), { status: "resolved" }); reps.find((r) => r.id === e.target.dataset.res).status = "resolved"; stats(); showReps();
    }
    if (e.target.dataset.da && await showConfirm("Supprimer cette annonce ?")) {
      await deleteDoc(doc(db, "announcements", e.target.dataset.da)); anns = anns.filter((a) => a.id !== e.target.dataset.da); stats(); showAnns();
    }
    if (e.target.dataset.tu) {
      const next = e.target.dataset.st === "banned" ? "active" : "banned";
      await updateDoc(doc(db, "users", e.target.dataset.tu), { status: next }); users.find((u) => u.id === e.target.dataset.tu).status = next; showUsers();
    }
  };
  document.getElementById("admin-tab-reports").onclick = (e) => { setTab(e.target); showReps(); };
  document.getElementById("admin-tab-announcements").onclick = (e) => { setTab(e.target); showAnns(); };
  document.getElementById("admin-tab-users").onclick = (e) => { setTab(e.target); showUsers(); };
  const setTab = (b) => { document.querySelectorAll(".tabs .tab-btn").forEach((x) => x.classList.remove("active")); b.classList.add("active"); };
  stats(); showReps();
}

document.addEventListener("DOMContentLoaded", () => {
  const p = document.body.dataset.page;
  if (p === "home") initHomePage();
  if (p === "publish") initPublishPage();
  if (p === "details") initDetailsPage();
  if (p === "profile") initProfilePage();
  if (p === "admin") initAdminPage();
});