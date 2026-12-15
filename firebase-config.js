/* =========================================================
   لقاء العرب - المحرك الموحد لـ Firebase و ImgBB (firebase-config.js)
   التواجد الحقيقي + حساب النقاط التلقائي + الأشياف والبرتقال + التوثيق + فصل الإشعارات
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

const ADMIN_UID = "otdlWaB35AS5cNtnAo2VuUebadz2";
const IMGBB_API_KEY = "589c50c4032453500b69bc3c932cb710";
const ONLINE_TIMEOUT_MS = 2 * 60 * 1000; // دقيقتان مهلة الاتصال الحقيقي

// القيم الافتراضية لنقاط التفاعل (قابلة للتعديل من لوحة المدير)
const DEFAULT_POINTS_CONFIG = {
  post: 10,     // نشر منشور في المجتمع
  comment: 5,   // تعليق على منشور
  topic: 20,    // إنشاء موضوع بالمنتدى
  reply: 8,     // إضافة رد بالمنتدى
  photo: 15,    // رفع صورة للمعرض
  chat: 2,      // رسالة بالدردشة العامة (بفاصل 30 ثانية ضد السبام)
  like: 3,      // إعجاب يصلك على منشور/موضوع/صورة/رد (مرة واحدة لكل عضو)
  friend: 5,    // قبول صداقة جديدة
  daily: 15     // مكافأة الدخول اليومي
};

let livePointsConfig = { ...DEFAULT_POINTS_CONFIG };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// مزامنة إعدادات النقاط من لوحة المدير لحظياً
onValue(
  ref(db, "settings/points_config"),
  (snap) => {
    if (snap.exists() && typeof snap.val() === "object") {
      livePointsConfig = { ...DEFAULT_POINTS_CONFIG, ...snap.val() };
    } else {
      livePointsConfig = { ...DEFAULT_POINTS_CONFIG };
    }
    if (window.LaqaaFB) window.LaqaaFB.pointsConfig = livePointsConfig;
  },
  () => {}
);

// مزامنة فرق توقيت السيرفر
let serverTimeOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
  serverTimeOffset = Number(snap.val()) || 0;
});

function getServerNow() {
  return Date.now() + serverTimeOffset;
}

// حساب المستوى (1-100) + الأشياف + البرتقال الكامل + برتقالة V + التوثيق بدقة 100%
// كل 100 نقطة = مستوى جديد | كل 5 أشياف والسادس = برتقالة كاملة | كل 5 برتقالات والسادسة = برتقالة V + اسم أحمر
function calcRank(rawPoints, userObj = {}) {
  const pts = Number.isFinite(Number(rawPoints)) ? Math.max(0, Math.floor(Number(rawPoints))) : 0;
  const level = Math.min(100, Math.floor(pts / 100) + 1);
  const pointsIntoLevel = level >= 100 ? 100 : (pts % 100);
  const pointsToNext = level >= 100 ? 0 : (100 - pointsIntoLevel);
  const vOranges = Math.floor(level / 36);
  const wholeOranges = Math.floor((level % 36) / 6);
  const slices = level % 6;

  const isAdmin = Boolean(userObj?.role === "admin" || userObj?.uid === ADMIN_UID);
  const isVip = Boolean(isAdmin || userObj?.isVip === true || vOranges >= 1);
  const isVerified = Boolean(
    userObj?.verified === true ||
    (userObj?.verified !== false && (userObj?.badge === "عضو موثق" || isAdmin))
  );

  const parts = [];
  if (vOranges > 0) parts.push(`${vOranges} برتقالة V`);
  if (wholeOranges > 0) parts.push(`${wholeOranges} برتقالة`);
  if (slices > 0) parts.push(`${slices} شيف`);
  const tierText = parts.join(" + ") || "1 شيف";

  return {
    pts,
    level,
    pointsIntoLevel,
    pointsToNext,
    vOranges,
    wholeOranges,
    slices,
    isAdmin,
    isVip,
    isVerified,
    tierText
  };
}

// الدالة الموحّدة لفحص هل العضو متصل فعلياً الآن
function isUserOnline(u) {
  if (!u || u.banned || u.appearOnline === false || u.online !== true) return false;
  const last = Number(u.lastSeen) || 0;
  if (!last) return false;
  return (getServerNow() - last) <= ONLINE_TIMEOUT_MS;
}

function getChatId(uid1, uid2) {
  return [String(uid1 || ""), String(uid2 || "")].sort().join("_");
}

function getTodayKey() {
  const d = new Date(getServerNow());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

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

// إنشاء أو تحديث ملف العضو عند تسجيل الدخول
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
    const startPts = isOwnerAdmin ? 10000 : 0;
    const rank = calcRank(startPts, { uid: user.uid, role: isOwnerAdmin ? "admin" : "member" });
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
      verified: isOwnerAdmin,
      isVip: isOwnerAdmin,
      points: startPts,
      level: rank.level,
      online: true,
      appearOnline: true,
      enableNotifications: true,
      banned: false,
      joinDate: nowDate,
      createdAt: Date.now(),
      lastSeen: serverTimestamp()
    };
    await set(userRef, newProfile);
    const merged = { ...newProfile, lastSeen: getServerNow() };
    localStorage.setItem("leqaa_user", JSON.stringify(merged));
    return merged;
  } else {
    const existing = snap.val();
    const rank = calcRank(existing.points || 0, { uid: user.uid, ...existing });
    const shouldAppearOnline = existing.appearOnline !== false && !existing.banned;
    const updates = {
      online: shouldAppearOnline,
      level: rank.level,
      lastSeen: serverTimestamp()
    };
    if (rank.vOranges >= 1 && existing.isVip !== true) {
      updates.isVip = true;
    }
    if (isOwnerAdmin) {
      if (existing.role !== "admin") updates.role = "admin";
      if (existing.verified !== true) updates.verified = true;
    }
    await update(userRef, updates);
    const merged = { ...existing, ...updates, lastSeen: getServerNow() };
    localStorage.setItem("leqaa_user", JSON.stringify(merged));
    return merged;
  }
}

// إرسال إشعار عام (مفصول تماماً عن الرسائل الخاصة)
async function sendNotification(toUid, payload = {}) {
  try {
    const me = auth.currentUser;
    if (!toUid || !me) return;
    if (toUid === me.uid && payload.allowSelf !== true) return;
    if (payload.type === "message") return;

    let cachedMe = {};
    try { cachedMe = JSON.parse(localStorage.getItem("leqaa_user") || "{}"); } catch {}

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

// منح نقاط تلقائياً على التفاعل + ترقية المستوى والأشياف والبرتقال + إشعار الترقية
let lastChatPointAt = 0;
async function awardPoints(targetUid, actionKeyOrDelta, opts = {}) {
  try {
    if (!targetUid || !auth.currentUser) return null;

    // حماية ضد السبام في الدردشة العامة (مرة كل 30 ثانية)
    if (actionKeyOrDelta === "chat") {
      const now = Date.now();
      if (now - lastChatPointAt < 30000) return null;
      lastChatPointAt = now;
    }

    let delta = 0;
    if (typeof actionKeyOrDelta === "number") {
      delta = Math.round(actionKeyOrDelta);
    } else {
      delta = Number(livePointsConfig[actionKeyOrDelta] ?? DEFAULT_POINTS_CONFIG[actionKeyOrDelta] ?? 0);
    }
    if (!delta || isNaN(delta)) return null;

    const userRef = ref(db, `users/${targetUid}`);
    const snap = await get(userRef);
    if (!snap.exists()) return null;

    const data = snap.val();
    if (data.banned) return null;

    const oldPts = Math.max(0, Number(data.points) || 0);
    const oldRank = calcRank(oldPts, { uid: targetUid, ...data });
    const newPts = Math.max(0, oldPts + delta);
    const newRank = calcRank(newPts, { uid: targetUid, ...data });

    const updates = {
      points: newPts,
      level: newRank.level
    };
    if (newRank.vOranges >= 1 && data.isVip !== true) {
      updates.isVip = true;
    }

    await update(userRef, updates);

    // تحديث التخزين المحلي إذا كان للعضو الحالي
    if (auth.currentUser.uid === targetUid) {
      const merged = { ...data, ...updates };
      localStorage.setItem("leqaa_user", JSON.stringify(merged));
      window.LaqaaFB.currentProfile = merged;
      if (window.Laqaa) window.Laqaa.syncDrawerUser();
    }

    // إشعار تلقائي بالترقية عند صعود المستوى أو تطور البرتقال
    if (newRank.level > oldRank.level && opts.silentLevelUp !== true) {
      let msg = `🎉 مبروك! ارتقيت إلى المستوى ${newRank.level} (${newRank.tierText})`;
      if (newRank.vOranges > oldRank.vOranges) {
        msg = `👑 إنجاز أسطوري! وصلت للمستوى ${newRank.level} وحصلت على برتقالة V الذهبية وتحوّل اسمك للأحمر!`;
      } else if (newRank.wholeOranges > oldRank.wholeOranges) {
        msg = `🍊 مبروك! وصلت للمستوى ${newRank.level} وتحوّلت أشيافك إلى برتقالة كاملة!`;
      }
      await sendNotification(targetUid, {
        type: "levelup",
        text: msg,
        link: "./profile.html",
        allowSelf: true
      });
    }

    return { oldPts, newPts, oldRank, newRank, delta };
  } catch (err) {
    console.warn("awardPoints skipped:", err);
    return null;
  }
}

// منع تكرار نقاط الإعجاب (كل عضو يمنح صاحب المحتوى نقاط الإعجاب مرة واحدة فقط لكل منشور/موضوع/صورة/رد)
async function awardLikeOnce(contentPath, ownerUid) {
  try {
    const me = auth.currentUser;
    if (!me || !ownerUid || ownerUid === me.uid || !contentPath) return;
    const flagRef = ref(db, `${contentPath}/likesAwarded/${me.uid}`);
    const snap = await get(flagRef);
    if (snap.exists()) return;
    await set(flagRef, true);
    await awardPoints(ownerUid, "like");
  } catch {}
}

// مكافأة تسجيل الحضور اليومي تلقائياً مرة واحدة باليوم
async function checkDailyBonus(uid, profile) {
  try {
    if (!uid || !profile || profile.banned) return;
    const today = getTodayKey();
    if (profile.lastDailyBonus === today) return;
    await update(ref(db, `users/${uid}`), { lastDailyBonus: today });
    const res = await awardPoints(uid, "daily");
    if (res && res.delta > 0 && window.Laqaa) {
      setTimeout(() => {
        window.Laqaa.toast(`🎁 مكافأة حضورك اليومي: +${res.delta} نقطة!`);
      }, 1200);
    }
  } catch {}
}

// إرسال إشعار عام من المدير إلى جميع الأعضاء
async function broadcastNotification(text, link = "./index.html") {
  const me = auth.currentUser;
  if (!me || !text) return 0;
  const snap = await get(ref(db, "users"));
  if (!snap.exists()) return 0;
  const users = snap.val();
  const uids = Object.keys(users).filter((k) => k !== me.uid && !users[k]?.banned);
  await Promise.allSettled(
    uids.map((uid) =>
      sendNotification(uid, {
        type: "admin",
        text: `📢 إعلان الإدارة: ${text}`,
        link
      })
    )
  );
  return uids.length;
}

// تتبع التواجد المباشر + نبض كل 45 ثانية + إطفاء عند إغلاق الصفحة أو تسجيل الخروج
let presenceUnsub = null;
let heartbeatTimer = null;
let visibilityHandler = null;
let pageHideHandler = null;

function stopPresence() {
  if (presenceUnsub) { presenceUnsub(); presenceUnsub = null; }
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (visibilityHandler) { document.removeEventListener("visibilitychange", visibilityHandler); visibilityHandler = null; }
  if (pageHideHandler) { window.removeEventListener("pagehide", pageHideHandler); pageHideHandler = null; }
}

function setupPresence(uid, appearOnline = true) {
  stopPresence();
  if (!uid) return;

  const connectedRef = ref(db, ".info/connected");
  const userStatusRef = ref(db, `users/${uid}`);

  const canShowOnline = () => {
    try {
      const cached = JSON.parse(localStorage.getItem("leqaa_user") || "{}");
      if (cached && cached.uid === uid) {
        if (cached.banned) return false;
        if (cached.appearOnline === false) return false;
      }
    } catch {}
    return appearOnline !== false;
  };

  const pingOnline = () => {
    if (!auth.currentUser || auth.currentUser.uid !== uid) return;
    if (document.visibilityState !== "visible") return;
    update(userStatusRef, {
      online: canShowOnline(),
      lastSeen: serverTimestamp()
    }).catch(() => {});
  };

  presenceUnsub = onValue(connectedRef, async (snap) => {
    if (snap.val() === true) {
      try {
        await onDisconnect(userStatusRef).update({
          online: false,
          lastSeen: serverTimestamp()
        });
      } catch {}
      pingOnline();
    }
  });

  heartbeatTimer = setInterval(pingOnline, 45000);

  visibilityHandler = () => {
    if (document.visibilityState === "visible") pingOnline();
  };
  document.addEventListener("visibilitychange", visibilityHandler);

  pageHideHandler = () => {
    if (!auth.currentUser || auth.currentUser.uid !== uid) return;
    update(userStatusRef, {
      online: false,
      lastSeen: serverTimestamp()
    }).catch(() => {});
  };
  window.addEventListener("pagehide", pageHideHandler);
}

async function setOffline(uid) {
  const target = uid || auth.currentUser?.uid;
  stopPresence();
  if (!target) return;
  try {
    await update(ref(db, `users/${target}`), {
      online: false,
      lastSeen: serverTimestamp()
    });
  } catch {}
}

// إرسال رسالة خاصة + تحديث فهرس المحادثات (مفصولة تماماً عن الإشعارات)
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

async function deletePrivateMessage(myUid, peerUid, msgId) {
  if (!myUid || !peerUid || !msgId) return;
  const chatId = getChatId(myUid, peerUid);
  await remove(ref(db, `private_messages/${chatId}/${msgId}`));
  await Promise.allSettled([
    remove(ref(db, `user_chats/${myUid}/${peerUid}/unreadIds/${msgId}`)),
    remove(ref(db, `user_chats/${peerUid}/${myUid}/unreadIds/${msgId}`))
  ]);
}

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
  ONLINE_TIMEOUT_MS,
  DEFAULT_POINTS_CONFIG,
  pointsConfig: livePointsConfig,
  currentUser: null,
  currentProfile: null,
  authReady: false,
  getServerNow,
  calcRank,
  isUserOnline,
  getChatId,
  uploadToImgBB,
  formatFileSize,
  ensureUserProfile,
  setupPresence,
  setOffline,
  sendNotification,
  broadcastNotification,
  awardPoints,
  awardLikeOnce,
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

// مراقبة حالة المستخدم وتفعيل التواجد المباشر والمكافأة اليومية
onAuthStateChanged(auth, async (user) => {
  if (user) {
    let profile = null;
    try {
      profile = await ensureUserProfile(user);
    } catch (err) {
      console.warn("ensureUserProfile fallback:", err);
      try { profile = JSON.parse(localStorage.getItem("leqaa_user") || "null"); } catch {}
    }
    if (profile && !profile.banned) {
      setupPresence(user.uid, profile.appearOnline !== false);
      checkDailyBonus(user.uid, profile);
    } else {
      stopPresence();
    }
    window.LaqaaFB.currentUser = user;
    window.LaqaaFB.currentProfile = profile;
    window.LaqaaFB.authReady = true;
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user, profile } }));
  } else {
    stopPresence();
    window.LaqaaFB.currentUser = null;
    window.LaqaaFB.currentProfile = null;
    window.LaqaaFB.authReady = true;
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user: null, profile: null } }));
  }
});

window.dispatchEvent(new CustomEvent("laqaa:fb-ready"));
