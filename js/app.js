export const EXPIRATION_DAYS = 30;
export const DEFAULT_AVATAR = "assets/images/avatar-man.svg";
export const PLACEHOLDER_IMG = "assets/images/placeholder.svg";

export const CATEGORIES = [
  "Téléphones", "Écouteurs", "Clés", "Sacs", "Portefeuilles",
  "Bagages", "Documents", "Vêtements", "Fournitures scolaires", "Autres"
];

export const GOVERNORATES = [
  "Ariana", "Béja", "Ben Arous", "Bizerte", "Gabès", "Gafsa", "Jendouba",
  "Kairouan", "Kasserine", "Kébili", "Le Kef", "Mahdia", "La Manouba",
  "Médenine", "Monastir", "Nabeul", "Sfax", "Sidi Bouzid", "Siliana",
  "Sousse", "Tataouine", "Tozeur", "Tunis", "Zaghouan"
];

export const DEMO_ANNOUNCEMENTS = [
  {
    id: "demo-1", title: "iPhone 13 Bleu nuit", type: "perdu", category: "Téléphones",
    description: "Perdu près de la station TGM avec coque transparente.",
    governorate: "Tunis", city: "Lac 2", location: "Café central", eventDate: "2026-12-01",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/3/3c/IPhone_13.jpg",
    authorName: "Amine B.", status: "active",
    createdAt: new Date(Date.now() - 2 * 86400000), expiresAt: new Date(Date.now() + 28 * 86400000)
  },
  {
    id: "demo-2", title: "Clés de voiture avec porte-clé", type: "trouve", category: "Clés",
    description: "Trouvées sur un banc face à la corniche Boujaafar.",
    governorate: "Sousse", city: "Sousse Ville", location: "Corniche", eventDate: "2026-12-02",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/1/1f/Car_keys_with_keychain.jpg",
    authorName: "Sarra M.", status: "active",
    createdAt: new Date(Date.now() - 1 * 86400000), expiresAt: new Date(Date.now() + 29 * 86400000)
  },
  {
    id: "demo-3", title: "Portefeuille en cuir marron", type: "perdu", category: "Portefeuilles",
    description: "Contient carte étudiant. Merci de me contacter en privé.",
    governorate: "Sfax", city: "Sfax Médina", location: "Av. Habib Bourguiba", eventDate: "2026-11-29",
    imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Aarong_leather_wallet.jpg/500px-Aarong_leather_wallet.jpg",
    authorName: "Youssef K.", status: "active",
    createdAt: new Date(Date.now() - 4 * 86400000), expiresAt: new Date(Date.now() + 26 * 86400000)
  },
  {
    id: "demo-4", title: "Boîtier écouteurs sans fil blancs", type: "trouve", category: "Écouteurs",
    description: "Trouvé dans le hall de la faculté des sciences.",
    governorate: "Monastir", city: "Monastir", location: "Campus", eventDate: "2026-12-03",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/5/53/Earbuds_with_UKCA_marking.jpg",
    authorName: "Nour H.", status: "active",
    createdAt: new Date(Date.now() - 1 * 86400000), expiresAt: new Date(Date.now() + 29 * 86400000)
  },
  {
    id: "demo-5", title: "Sac à dos noir Eastpak", type: "perdu", category: "Sacs",
    description: "Oublié dans le métro léger ligne 2. Contient des cahiers.",
    governorate: "Ariana", city: "El Menzah", location: "Station Ariana", eventDate: "2026-12-02",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/0/02/Eastpak_Sugarbush_backpack_black.jpg",
    authorName: "Mehdi R.", status: "active",
    createdAt: new Date(Date.now() - 1 * 86400000), expiresAt: new Date(Date.now() + 29 * 86400000)
  }
];

export function escapeHtml(str = "") {
  return String(str).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}

export function toJsDate(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  if (v instanceof Date) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(v) {
  const d = toJsDate(v);
  return d ? d.toLocaleDateString("fr-TN", { day: "2-digit", month: "short", year: "numeric" }) : "-";
}

export function isAnnouncementExpired(a) {
  const exp = toJsDate(a?.expiresAt);
  return exp ? exp.getTime() <= Date.now() : false;
}

export function getRemainingDays(a) {
  const exp = toJsDate(a?.expiresAt);
  return exp ? Math.max(0, Math.ceil((exp.getTime() - Date.now()) / 86400000)) : EXPIRATION_DAYS;
}

export function populateSelect(el, items, firstLabel = "Tous") {
  if (!el) return;
  el.innerHTML = `<option value="">${escapeHtml(firstLabel)}</option>`;
  items.forEach((x) => {
    const o = document.createElement("option");
    o.value = x; o.textContent = x;
    el.appendChild(o);
  });
}

// Compresse l'image pour stockage gratuit dans Firestore (sans carte bancaire)
export function compressImage(file, maxWidth = 680, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function showToast(msg, type = "info") {
  let c = document.getElementById("toast-container");
  if (!c) { c = document.createElement("div"); c.id = "toast-container"; c.className = "toast-container"; document.body.appendChild(c); }
  const t = document.createElement("div");
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

export function showConfirm(msg, title = "Confirmation") {
  return new Promise((resolve) => {
    const ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = `<div class="modal-box"><h3>${escapeHtml(title)}</h3><p style="margin-top:0.5rem;color:var(--text-muted);">${escapeHtml(msg)}</p><div class="modal-actions"><button class="btn btn-secondary" id="mc">Annuler</button><button class="btn btn-danger" id="mo">Confirmer</button></div></div>`;
    document.body.appendChild(ov);
    ov.querySelector("#mc").onclick = () => { ov.remove(); resolve(false); };
    ov.querySelector("#mo").onclick = () => { ov.remove(); resolve(true); };
  });
}

export function setupMobileNavbar() {
  const nav = document.querySelector(".navbar"), btn = document.getElementById("nav-toggle");
  if (nav && btn) btn.addEventListener("click", () => nav.classList.toggle("open"));
}