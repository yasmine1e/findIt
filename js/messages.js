import { collection, addDoc, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db, isFirebaseConfigured } from "./firebase.js";
import { escapeHtml, toJsDate, showToast } from "./app.js";
import { authReady } from "./auth.js";

function initQuickContact() {
  const box = document.getElementById("quick-message-box");
  document.getElementById("contact-owner-btn")?.addEventListener("click", async () => {
    if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js.", "info");
    const { user } = await authReady;
    if (!user) { location.href = `login.html?redirect=${encodeURIComponent(location.href)}`; return; }
    box.classList.toggle("hidden");
  });
  document.getElementById("quick-message-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { user, profile } = await authReady;
    const ann = window.currentDetailAnnouncement;
    if (!user || !ann) return;
    const inp = document.getElementById("quick-message-text"), content = inp.value.trim();
    if (!content) return;
    await addDoc(collection(db, "messages"), {
      announcementId: ann.id, announcementTitle: ann.title,
      senderId: user.uid, senderName: profile?.fullName || user.displayName || "Membre",
      receiverId: ann.userId, receiverName: ann.authorName || "Propriétaire",
      participants: [user.uid, ann.userId], content, createdAt: serverTimestamp()
    });
    inp.value = ""; box.classList.add("hidden"); showToast("Message privé envoyé !", "success");
  });
}

async function initMessagesPage() {
  const { user, profile } = await authReady;
  if (!isFirebaseConfigured()) return showToast("Configurez Firebase dans js/firebase.js.", "error");
  if (!user) { location.href = "login.html?redirect=messages.html"; return; }

  const listEl = document.getElementById("conversations-list"), empty = document.getElementById("chat-empty"), active = document.getElementById("chat-active");
  const titleEl = document.getElementById("chat-header-title"), annEl = document.getElementById("chat-header-ann"), msgsEl = document.getElementById("chat-messages");
  let all = [], convs = [], selKey = null, mode = "all";

  async function load() {
    const snap = await getDocs(query(collection(db, "messages"), where("participants", "array-contains", user.uid)));
    all = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (toJsDate(a.createdAt)?.getTime() || 0) - (toJsDate(b.createdAt)?.getTime() || 0));
    build(); renderList(); if (selKey) renderChat();
  }
  function build() {
    const map = new Map();
    all.forEach((m) => {
      if (mode === "received" && m.receiverId !== user.uid) return;
      if (mode === "sent" && m.senderId !== user.uid) return;
      const otherId = m.senderId === user.uid ? m.receiverId : m.senderId;
      const otherName = m.senderId === user.uid ? m.receiverName : m.senderName;
      const key = `${m.announcementId}__${otherId}`;
      if (!map.has(key)) map.set(key, { key, announcementId: m.announcementId, announcementTitle: m.announcementTitle, otherId, otherName, messages: [] });
      map.get(key).messages.push(m);
    });
    convs = Array.from(map.values());
  }
  function renderList() {
    listEl.innerHTML = convs.length ? convs.map((c) => `
      <div class="conv-item ${c.key === selKey ? "active" : ""}" data-key="${escapeHtml(c.key)}">
        <h4>${escapeHtml(c.otherName)}</h4>
        <p style="font-size:0.8rem;color:var(--primary);font-weight:600;">${escapeHtml(c.announcementTitle)}</p>
        <p style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(c.messages[c.messages.length - 1].content)}</p>
      </div>`).join("") : `<div style="padding:1.5rem;text-align:center;color:var(--text-muted);">Aucun message.</div>`;
  }
  function renderChat() {
    const c = convs.find((x) => x.key === selKey);
    if (!c) { active.classList.add("hidden"); empty.classList.remove("hidden"); return; }
    empty.classList.add("hidden"); active.classList.remove("hidden");
    titleEl.textContent = c.otherName; annEl.textContent = c.announcementTitle; annEl.href = `details.html?id=${encodeURIComponent(c.announcementId)}`;
    msgsEl.innerHTML = c.messages.map((m) => `<div class="msg-bubble ${m.senderId === user.uid ? "msg-sent" : "msg-received"}">${escapeHtml(m.content)}</div>`).join("");
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }
  listEl.onclick = (e) => { const it = e.target.closest(".conv-item"); if (it) { selKey = it.dataset.key; renderList(); renderChat(); } };
  document.querySelectorAll("[data-msg-filter]").forEach((b) => b.onclick = () => {
    document.querySelectorAll("[data-msg-filter]").forEach((x) => x.classList.remove("active")); b.classList.add("active");
    mode = b.dataset.msgFilter; build(); renderList();
  });
  document.getElementById("chat-form").onsubmit = async (e) => {
    e.preventDefault();
    const c = convs.find((x) => x.key === selKey), inp = document.getElementById("chat-input"), content = inp.value.trim();
    if (!c || !content) return; inp.value = "";
    await addDoc(collection(db, "messages"), {
      announcementId: c.announcementId, announcementTitle: c.announcementTitle,
      senderId: user.uid, senderName: profile?.fullName || user.displayName || "Membre",
      receiverId: c.otherId, receiverName: c.otherName, participants: [user.uid, c.otherId], content, createdAt: serverTimestamp()
    });
    await load();
  };
  await load();
}

document.addEventListener("DOMContentLoaded", () => {
  if (document.body.dataset.page === "details") initQuickContact();
  if (document.body.dataset.page === "messages") initMessagesPage();
});