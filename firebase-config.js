/* =========================================================
   لقاء العرب - ملف ربط Firebase و ImgBB API (firebase-config.js)
   ========================================================= */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  ref,
  set,
  get,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  onDisconnect,
  serverTimestamp,
  query,
  orderByChild,
  limitToLast
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// إعدادات مشروع Firebase (onchat-ef657)
const firebaseConfig = {
  apiKey: "AIzaSyAcWT6udXyxaO-NX85N1v-PFTzVJ9---NM",
  authDomain: "onchat-ef657.firebaseapp.com",
  databaseURL: "https://onchat-ef657-default-rtdb.firebaseio.com",
  projectId: "onchat-ef657",
  storageBucket: "onchat-ef657.appspot.com",
  messagingSenderId: "633382463794",
  appId: "1:633382463794:android:b400aefd8dc6c905390f2b"
};

// معرّف مدير الموقع الأساسي
const ADMIN_UID = "otdlWaB35AS5cNtnAo2VuUebadz2";

// مفتاح رفع الصور المجاني (ImgBB)
const IMGBB_API_KEY = "589c50c4032453500b69bc3c932cb710";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// توليد معرّف محادثة ثابت بين عضوين
function getChatId(uid1, uid2) {
  return [String(uid1 || ""), String(uid2 || "")].sort().join("_");
}

// دالة رفع الصور إلى ImgBB وإرجاع الرابط المباشر والحجم
async function uploadToImgBB(file) {
  const formData = new FormData();
  formData.append("image", file);

  const res = await fetch(`https://api.imgbb.com/1/upload?key=${IMGBB_API_KEY}`, {
    method: "POST",
    body: formData
  });
  const data = await res.json();
  if (!data.success) {
    throw new Error(data.error?.message || "فشل رفع الصورة إلى الخادم");
  }
  return {
    url: data.data.display_url || data.data.url,
    thumb: data.data.thumb?.url || data.data.display_url,
    deleteUrl: data.data.delete_url || "",
    sizeBytes: file.size || data.data.size || 0,
    sizeText: formatFileSize(file.size || data.data.size || 0),
    width: data.data.width || 0,
    height: data.data.height || 0
  };
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return "غير معروف";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// إنشاء أو تحديث ملف العضو تلقائياً عند تسجيل الدخول
async function ensureUserProfile(user, extra = {}) {
  if (!user) return null;
  const userRef = ref(db, `users/${user.uid}`);
  const snap = await get(userRef);
  const isOwnerAdmin = user.uid === ADMIN_UID;

  const nowDate = new Date().toLocaleDateString("ar-IQ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  if (!snap.exists()) {
    const newProfile = {
      uid: user.uid,
      name: extra.name || user.displayName || (user.email ? user.email.split("@")[0] : "عضو جديد"),
      email: user.email || "",
      avatar: user.photoURL || "./logo.png",
      cover: "",
      bio: isOwnerAdmin ? "المدير العام لموقع لقاء العرب" : "عضو جديد في مجتمع لقاء العرب",
      gender: extra.gender || "ذكر",
      country: extra.country || "العراق 🇮🇶",
      role: isOwnerAdmin ? "admin" : "member",
      badge: isOwnerAdmin ? "المدير العام" : "عضو جديد",
      points: isOwnerAdmin ? 10000 : 100,
      level: isOwnerAdmin ? 100 : 1,
      online: true,
      appearOnline: true,
      enableNotifications: true,
      banned: false,
      joinDate: nowDate,
      createdAt: Date.now(),
      lastSeen: Date.now()
    };
    await set(userRef, newProfile);
    localStorage.setItem("leqaa_user", JSON.stringify(newProfile));
    return newProfile;
  } else {
    const existing = snap.val();
    const shouldAppearOnline = existing.appearOnline !== false;
    const updates = {
      online: shouldAppearOnline,
      lastSeen: Date.now()
    };
    if (isOwnerAdmin && existing.role !== "admin") {
      updates.role = "admin";
      updates.badge = "المدير العام";
    }
    await update(userRef, updates);
    const merged = { ...existing, ...updates };
    localStorage.setItem("leqaa_user", JSON.stringify(merged));
    return merged;
  }
}

// تتبع حالة الاتصال المباشر مع احترام خصوصية العضو
let presenceUnsub = null;
function setupPresence(uid, appearOnline = true) {
  if (presenceUnsub) {
    presenceUnsub();
    presenceUnsub = null;
  }
  if (!uid) return;

  const connectedRef = ref(db, ".info/connected");
  const userStatusRef = ref(db, `users/${uid}`);

  presenceUnsub = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(userStatusRef).update({
        online: false,
        lastSeen: Date.now()
      });
      update(userStatusRef, {
        online: appearOnline !== false,
        lastSeen: Date.now()
      }).catch(() => {});
    }
  });
}

// دالة إرسال إشعار عام (مفصولة تماماً عن الرسائل الخاصة)
async function sendNotification(toUid, payload = {}) {
  try {
    const me = auth.currentUser;
    if (!toUid || !me) return;
    if (toUid === me.uid && payload.allowSelf !== true) return;
    // منع إرسال إشعارات من نوع message للحفاظ على فصل الإشعارات عن الرسائل الخاصة
    if (payload.type === "message") return;

    let cachedMe = {};
    try {
      cachedMe = JSON.parse(localStorage.getItem("leqaa_user") || "{}");
    } catch {}

    await push(ref(db, `notifications/${toUid}`), {
      type: payload.type || "general",
      text: String(payload.text || "").trim(),
      link: payload.link || "./index.html",
      fromUid: me.uid,
      fromName: payload.fromName || cachedMe.name || me.displayName || "عضو",
      fromAvatar: payload.fromAvatar || cachedMe.avatar || me.photoURL || "./logo.png",
      read: false,
      createdAt: Date.now()
    });
  } catch (err) {
    console.warn("sendNotification skipped:", err);
  }
}

// دالة إرسال رسالة خاصة + تحديث فهرس المحادثات وعداد الرسائل (بدون إرسال إشعار للجرس)
async function sendPrivateMessage(fromUid, toUid, { text = "", image = "" } = {}) {
  if (!fromUid || !toUid) throw new Error("بيانات المرسل أو المستلم ناقصة");
  const chatId = getChatId(fromUid, toUid);
  const now = Date.now();

  const msgRef = push(ref(db, `private_messages/${chatId}`));
  const msgId = msgRef.key;

  await set(msgRef, {
    from: fromUid,
    to: toUid,
    text: String(text || ""),
    image: String(image || ""),
    read: false,
    edited: false,
    createdAt: now
  });

  const preview = text ? String(text).trim().slice(0, 90) : (image ? "📷 صورة" : "");

  // تحديث فهرس المحادثة للطرفين (يضمن عمل عداد الرسائل بسرعة ودقة عالية)
  await Promise.allSettled([
    update(ref(db, `user_chats/${fromUid}/${toUid}`), {
      peerUid: toUid,
      chatId,
      lastText: preview,
      lastAt: now,
      lastFrom: fromUid,
      unreadIds: null
    }),
    update(ref(db, `user_chats/${toUid}/${fromUid}`), {
      peerUid: fromUid,
      chatId,
      lastText: preview,
      lastAt: now,
      lastFrom: fromUid,
      [`unreadIds/${msgId}`]: true
    })
  ]);

  return msgId;
}

// دالة تحديد رسائل محادثة خاصة كمقروءة وتصفير عدادها فوراً
async function markChatAsRead(myUid, peerUid, msgs = []) {
  if (!myUid || !peerUid) return;
  const chatId = getChatId(myUid, peerUid);
  const msgUpdates = {};

  (msgs || []).forEach((m) => {
    if (m && m.id && m.to === myUid && m.read !== true) {
      msgUpdates[`${m.id}/read`] = true;
    }
  });

  const tasks = [
    remove(ref(db, `user_chats/${myUid}/${peerUid}/unreadIds`)).catch(() => {})
  ];

  if (Object.keys(msgUpdates).length > 0) {
    tasks.push(update(ref(db, `private_messages/${chatId}`), msgUpdates).catch(() => {}));
  }

  await Promise.allSettled(tasks);
}

// حذف رسالة خاصة واحدة وتنظيف العداد إذا كانت غير مقروءة
async function deletePrivateMessage(myUid, peerUid, msgId) {
  if (!myUid || !peerUid || !msgId) return;
  const chatId = getChatId(myUid, peerUid);
  await remove(ref(db, `private_messages/${chatId}/${msgId}`));
  await Promise.allSettled([
    remove(ref(db, `user_chats/${myUid}/${peerUid}/unreadIds/${msgId}`)),
    remove(ref(db, `user_chats/${peerUid}/${myUid}/unreadIds/${msgId}`))
  ]);
}

// حذف محادثة كاملة وتصفير عدادها
async function deleteConversation(myUid, peerUid) {
  if (!myUid || !peerUid) return;
  const chatId = getChatId(myUid, peerUid);
  await remove(ref(db, `private_messages/${chatId}`));
  await Promise.allSettled([
    remove(ref(db, `user_chats/${myUid}/${peerUid}`)),
    remove(ref(db, `user_chats/${peerUid}/${myUid}/unreadIds`))
  ]);
}

// تصدير جميع الأدوات على النافذة العالمية
window.LaqaaFB = {
  app,
  auth,
  db,
  googleProvider,
  ADMIN_UID,
  IMGBB_API_KEY,
  currentUser: null,
  currentProfile: null,
  authReady: false,
  getChatId,
  uploadToImgBB,
  formatFileSize,
  ensureUserProfile,
  setupPresence,
  sendNotification,
  sendPrivateMessage,
  markChatAsRead,
  deletePrivateMessage,
  deleteConversation,
  // Auth helpers
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  // Realtime DB helpers
  ref,
  set,
  get,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  onDisconnect,
  serverTimestamp,
  query,
  orderByChild,
  limitToLast
};

// مراقبة حالة المستخدم وتفعيل التواجد المباشر
onAuthStateChanged(auth, async (user) => {
  if (user) {
    let profile = null;
    try {
      profile = await ensureUserProfile(user);
    } catch (err) {
      console.warn("ensureUserProfile fallback:", err);
      try {
        profile = JSON.parse(localStorage.getItem("leqaa_user") || "null");
      } catch {}
    }
    setupPresence(user.uid, profile ? profile.appearOnline !== false : true);
    window.LaqaaFB.currentUser = user;
    window.LaqaaFB.currentProfile = profile;
    window.LaqaaFB.authReady = true;
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user, profile } }));
  } else {
    setupPresence(null);
    window.LaqaaFB.currentUser = null;
    window.LaqaaFB.currentProfile = null;
    window.LaqaaFB.authReady = true;
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user: null, profile: null } }));
  }
});

window.dispatchEvent(new CustomEvent("laqaa:fb-ready"));
