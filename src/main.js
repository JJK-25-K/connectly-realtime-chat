
import "./style.css";
import { auth, db } from "./firebase";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "firebase/auth";

import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  serverTimestamp
} from "firebase/firestore";

const app = document.querySelector("#app");

let currentUser = null;
let selectedUser = null;
let unsubscribeMessages = null;
let unsubscribeUsers = null;
let allUsers = [];

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function initials(name = "User") {
  return name.trim().split(/\s+/).slice(0, 2)
    .map(part => part[0]?.toUpperCase() || "").join("");
}

function avatar(name, photo = "") {
  if (photo) {
    return `<img class="avatar-img" src="${escapeHTML(photo)}" alt="">`;
  }
  return `<div class="avatar-placeholder">${escapeHTML(initials(name))}</div>`;
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2800);
}

function renderAuth() {
  app.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <div class="brand-mark">C</div>
        <h1>Connectly</h1>
        <p class="auth-subtitle">Your conversations, connected.</p>

        <div class="auth-tabs">
          <button class="auth-tab active" id="loginTab">Login</button>
          <button class="auth-tab" id="registerTab">Create account</button>
        </div>

        <form id="authForm">
          <div id="nameField" class="field hidden">
            <label>Full name</label>
            <input id="name" type="text" placeholder="Your name">
          </div>

          <div class="field">
            <label>Email address</label>
            <input id="email" type="email" placeholder="you@example.com" required>
          </div>

          <div class="field">
            <label>Password</label>
            <input id="password" type="password" placeholder="Enter password" minlength="6" required>
          </div>

          <p class="form-error" id="authError"></p>
          <button class="primary-btn" id="authSubmit" type="submit">Sign in</button>
        </form>

        <p class="auth-footer">Secure authentication powered by Firebase</p>
      </div>
    </div>
    <div id="toast" class="toast"></div>
  `;

  let mode = "login";

  const loginTab = document.querySelector("#loginTab");
  const registerTab = document.querySelector("#registerTab");
  const nameField = document.querySelector("#nameField");
  const submit = document.querySelector("#authSubmit");
  const form = document.querySelector("#authForm");

  function setMode(nextMode) {
    mode = nextMode;
    loginTab.classList.toggle("active", mode === "login");
    registerTab.classList.toggle("active", mode === "register");
    nameField.classList.toggle("hidden", mode === "login");
    document.querySelector("#name").required = mode === "register";
    submit.textContent = mode === "login" ? "Sign in" : "Create account";
    document.querySelector("#authError").textContent = "";
  }

  loginTab.addEventListener("click", () => setMode("login"));
  registerTab.addEventListener("click", () => setMode("register"));

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const email = document.querySelector("#email").value.trim();
    const password = document.querySelector("#password").value;
    const name = document.querySelector("#name").value.trim();
    const error = document.querySelector("#authError");

    submit.disabled = true;
    submit.textContent = "Please wait...";
    error.textContent = "";

    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(
          auth, email, password
        );

        await updateProfile(credential.user, {
          displayName: name
        });

        await setDoc(doc(db, "users", credential.user.uid), {
          uid: credential.user.uid,
          name,
          email,
          photoURL: "",
          status: "online",
          lastSeen: serverTimestamp(),
          createdAt: serverTimestamp()
        });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      error.textContent = friendlyError(err.code);
      submit.disabled = false;
      submit.textContent = mode === "login" ? "Sign in" : "Create account";
    }
  });
}

function friendlyError(code) {
  const errors = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Please enter a valid email.",
    "auth/weak-password": "Password must contain at least 6 characters.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "No account found with this email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/too-many-requests": "Too many attempts. Try again later."
  };
  return errors[code] || "Something went wrong. Please try again.";
}

function renderChat() {
  app.innerHTML = `
    <div class="chat-layout">
      <aside class="sidebar">
        <div class="sidebar-header">
          <div class="brand">
            <div class="brand-mark small">C</div>
            <span>Connectly</span>
          </div>
          <button class="icon-btn" id="logoutBtn" title="Sign out">↗</button>
        </div>

        <div class="current-profile">
          ${avatar(currentUser.displayName || currentUser.email)}
          <div class="profile-info">
            <strong>${escapeHTML(currentUser.displayName || "User")}</strong>
            <span><i class="online-dot"></i> Online</span>
          </div>
        </div>

        <div class="sidebar-section">
          <div class="section-heading">
            <span>MESSAGES</span>
            <span class="section-count" id="userCount">0</span>
          </div>
          <div class="search-box">
            <span>⌕</span>
            <input id="searchUsers" placeholder="Search people...">
          </div>
          <div id="userList" class="user-list">
            <div class="loading-text">Loading people...</div>
          </div>
        </div>

        <div class="sidebar-bottom">
          <span>CONNECTLY</span>
          <span>Real-time messaging</span>
        </div>
      </aside>

      <main class="chat-main" id="chatMain">
        <div class="welcome-screen">
          <div class="welcome-icon">✉</div>
          <h2>Your space to connect.</h2>
          <p>Select someone from your contacts to start a conversation.</p>
        </div>
      </main>
    </div>
    <div id="toast" class="toast"></div>
  `;

  document.querySelector("#logoutBtn").addEventListener("click", async () => {
    try {
      await updateDoc(doc(db, "users", currentUser.uid), {
        status: "offline",
        lastSeen: serverTimestamp()
      });
    } catch (error) {
      console.error(error);
    }
    await signOut(auth);
  });

  document.querySelector("#searchUsers").addEventListener("input", event => {
    renderUserList(event.target.value);
  });

  loadUsers();
}

function loadUsers() {
  const usersQuery = query(collection(db, "users"));

  unsubscribeUsers = onSnapshot(usersQuery, snapshot => {
    allUsers = snapshot.docs
      .map(item => item.data())
      .filter(user => user.uid !== currentUser.uid);

    document.querySelector("#userCount").textContent = allUsers.length;
    renderUserList(document.querySelector("#searchUsers")?.value || "");
  }, error => {
    console.error("User loading error:", error);
    showToast("Could not load users. Check Firestore rules.");
  });
}

function renderUserList(search = "") {
  const list = document.querySelector("#userList");
  if (!list) return;

  const filtered = allUsers.filter(user =>
    (user.name || "").toLowerCase().includes(search.toLowerCase()) ||
    (user.email || "").toLowerCase().includes(search.toLowerCase())
  );

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-users">No people found.</div>`;
    return;
  }

  list.innerHTML = filtered.map(user => `
    <button class="user-item ${selectedUser?.uid === user.uid ? "selected" : ""}"
      data-uid="${escapeHTML(user.uid)}">
      ${avatar(user.name || user.email, user.photoURL)}
      <div class="user-details">
        <strong>${escapeHTML(user.name || "User")}</strong>
        <span>${escapeHTML(user.email || "")}</span>
      </div>
      <i class="status-dot ${user.status === "online" ? "online" : ""}"></i>
    </button>
  `).join("");

  list.querySelectorAll(".user-item").forEach(button => {
    button.addEventListener("click", () => {
      const user = allUsers.find(item => item.uid === button.dataset.uid);
      if (user) openChat(user);
    });
  });
}

async function openChat(user) {
  selectedUser = user;
  renderUserList(document.querySelector("#searchUsers")?.value || "");

  const chatMain = document.querySelector("#chatMain");
  const chatId = [currentUser.uid, user.uid].sort().join("_");

  chatMain.innerHTML = `
    <header class="chat-header">
      <div class="header-user">
        ${avatar(user.name || user.email, user.photoURL)}
        <div>
          <strong>${escapeHTML(user.name || "User")}</strong>
          <span><i class="status-dot ${user.status === "online" ? "online" : ""}"></i>
            ${user.status === "online" ? "Online" : "Offline"}
          </span>
        </div>
      </div>
      <div class="header-label">PRIVATE CONVERSATION</div>
    </header>

    <section class="messages-area" id="messagesArea">
      <div class="loading-text">Loading messages...</div>
    </section>

    <form class="message-form" id="messageForm">
      <input id="messageInput" placeholder="Write a message..." autocomplete="off" maxlength="4000" required>
      <button type="submit" class="send-btn" title="Send message">➤</button>
    </form>
  `;

  try {
    const chatRef = doc(db, "chats", chatId);
    const chatSnap = await getDoc(chatRef);

    if (!chatSnap.exists()) {
      await setDoc(chatRef, {
        members: [currentUser.uid, user.uid].sort(),
        createdAt: serverTimestamp(),
        lastMessage: "",
        updatedAt: serverTimestamp()
      });
    }

    if (unsubscribeMessages) unsubscribeMessages();

    const messagesQuery = query(
      collection(db, "chats", chatId, "messages"),
      orderBy("createdAt", "asc")
    );

    unsubscribeMessages = onSnapshot(messagesQuery, snapshot => {
      const area = document.querySelector("#messagesArea");
      if (!area) return;

      if (snapshot.empty) {
        area.innerHTML = `
          <div class="empty-chat">
            <div>✦</div>
            <strong>Start the conversation</strong>
            <span>Send your first message below.</span>
          </div>
        `;
        return;
      }

      area.innerHTML = snapshot.docs.map(item => {
        const message = item.data();
        const own = message.senderId === currentUser.uid;
        const time = message.createdAt?.toDate()
          .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) || "";

        return `
          <div class="message-row ${own ? "own" : ""}">
            <div class="message-bubble">
              <p>${escapeHTML(message.text)}</p>
              <span>${time}${own ? " · You" : ""}</span>
            </div>
          </div>
        `;
      }).join("");

      area.scrollTop = area.scrollHeight;
    }, error => {
      console.error("Message listener error:", error);
      showToast("Unable to load messages.");
    });

    document.querySelector("#messageForm").addEventListener("submit", async event => {
      event.preventDefault();
      const input = document.querySelector("#messageInput");
      const text = input.value.trim();
      if (!text) return;

      input.disabled = true;

      try {
        await addDoc(collection(db, "chats", chatId, "messages"), {
          text,
          senderId: currentUser.uid,
          receiverId: user.uid,
          createdAt: serverTimestamp()
        });

        await updateDoc(chatRef, {
          lastMessage: text,
          updatedAt: serverTimestamp()
        });

        input.value = "";
      } catch (error) {
        console.error(error);
        showToast("Message could not be sent.");
      } finally {
        input.disabled = false;
        input.focus();
      }
    });

    document.querySelector("#messageInput").focus();
  } catch (error) {
    console.error(error);
    showToast("Could not open conversation. Check database rules.");
  }
}

onAuthStateChanged(auth, async user => {
  if (unsubscribeMessages) unsubscribeMessages();
  if (unsubscribeUsers) unsubscribeUsers();
  unsubscribeMessages = null;
  unsubscribeUsers = null;
  selectedUser = null;

  if (user) {
    currentUser = user;

    try {
      const userRef = doc(db, "users", user.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          name: user.displayName || "User",
          email: user.email,
          photoURL: user.photoURL || "",
          status: "online",
          lastSeen: serverTimestamp(),
          createdAt: serverTimestamp()
        });
      } else {
        await updateDoc(userRef, {
          status: "online",
          lastSeen: serverTimestamp()
        });
      }

      renderChat();
    } catch (error) {
      console.error(error);
      renderAuth();
      showToast("Profile setup failed. Check Firestore rules.");
    }
  } else {
    currentUser = null;
    renderAuth();
  }
});
