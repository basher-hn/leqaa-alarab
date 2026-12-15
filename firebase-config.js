/* =========================================================
   لقاء العرب - المحرك الموحد لـ Firebase و ImgBB (firebase-config.js)
   متوافق 100% مع database.rules.json:
   - نظام المستويات التصاعدي الصعب (1-100 MAX عند 55,000 نقطة + قفل الماكس)
   - الأشياف والبرتقال بنظام مضاعفات الـ 20 (برتقالة V حصرياً عند Lv.100 MAX)
   - الرتب والمجموعات الإدارية المعتمدة وألوانها وصلاحياتها
   - التواجد الحقيقي (Heartbeat + توقيت السيرفر + إطفاء فوري)
   - فصل كامل بين الإشعارات والرسائل الخاصة (user_chats)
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
const ONLINE_TIMEOUT_MS = 2 * 60 * 1000; // مهلة دقيقتان للاتصال الحقيقي
const MAX_POINTS = 55000;                // سقف الماكس للمستوى 100

// قيم نقاط التفاعل المعتمدة (قابلة للتعديل من لوحة المدير)
const DEFAULT_POINTS_CONFIG = {
  post: 5,       // نشر منشور في المجتمع
  comment: 2,    // تعليق على منشور
  topic: 12,     // إنشاء موضوع في المنتدى
  reply: 4,      // رد في المنتدى
  photo: 8,      // رفع صورة للمعرض
  chat: 1,       // رسالة بالدردشة العامة (بفاصل دقيقة)
  like: 2,       // استلام إعجاب (مرة واحدة لكل عضو)
  friend: 5,     // قبول صداقة جديدة
  daily: 10,     // مكافأة الحضور اليومي
  dailyCap: 150  // السقف اليومي الأقصى للنقاط
};

// تعريف المجموعات والرتب الإدارية الرسمية
const ROLES_CATALOG = {
  owner: {
    id: "owner",
    label: "المدير العام",
    icon: "fa-crown",
    nameClass: "",
    pillClass: "leqaa-pill-owner",
    isOwner: true,
    isAdmin: true,
    isStaff: true
  },
  admin_m: {
    id: "admin_m",
    label: "إداري",
    icon: "fa-shield-halved",
    nameClass: "leqaa-name-admin-m",
    pillClass: "leqaa-pill-admin-m",
    isOwner: false,
    isAdmin: true,
    isStaff: true
  },
  admin_f: {
    id: "admin_f",
    label: "إدارية",
    icon: "fa-shield-heart",
    nameClass: "leqaa-name-admin-f",
    pillClass: "leqaa-pill-admin-f",
    isOwner: false,
    isAdmin: true,
    isStaff: true
  },
  mod_m: {
    id: "mod_m",
    label: "مشرف",
    icon: "fa-user-shield",
    nameClass: "leqaa-name-mod-m",
    pillClass: "leqaa-pill-mod-m",
    isOwner: false,
    isAdmin: false,
    isStaff: true
  },
  mod_f: {
    id: "mod_f",
    label: "مشرفة",
    icon: "fa-user-shield",
    nameClass: "leqaa-name-mod-f",
    pillClass: "leqaa-pill-mod-f",
    isOwner: false,
    isAdmin: false,
    isStaff: true
  },
  member: {
    id: "member",
    label: "عضو",
    icon: "fa-user",
    nameClass: "",
    pillClass: "leqaa-pill-member",
    isOwner: false,
    isAdmin: false,
    isStaff: false
  },
  new_member: {
    id: "new_member",
    label: "عضو جديد",
    icon: "fa-seedling",
    nameClass: "leqaa-name-new",
    pillClass: "leqaa-pill-new",
    isOwner: false,
    isAdmin: false,
    isStaff: false
  }
};

function getRoleMeta(role, uid) {
  if (uid === ADMIN_UID || role === "owner") return ROLES_CATALOG.owner;
  if (role === "admin") return ROLES_CATALOG.admin_m;
  return ROLES_CATALOG[role] || ROLES_CATALOG.member;
}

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

/* =========================================================
   معادلة المستويات التصاعدية الصعبة + أوسمة البرتقال (مضاعفات الـ 20)
   - Lv.1  -> Lv.18 : 100 نقطة لكل مستوى (0 .. 1,799)
   - Lv.19 -> Lv.20 : 200 نقطة لفتح البرتقالة الأولى (1,800 .. 1,999 -> 2,000)
   - Lv.20 -> Lv.40 : 250 نقطة لكل مستوى (2,000 .. 6,999 -> 7,000)
   - Lv.40 -> Lv.60 : 500 نقطة لكل مستوى (7,000 .. 16,999 -> 17,000)
   - Lv.60 -> Lv.80 : 800 نقطة لكل مستوى (17,000 .. 32,999 -> 33,000)
   - Lv.80 -> Lv.100: 1,100 نقطة لكل مستوى (33,000 .. 54,999 -> 55,000 MAX)
   ========================================================= */
function calcRank(rawPoints, userObj = {}) {
  const numericPts = Number.isFinite(Number(rawPoints)) ? Math.max(0, Math.floor(Number(rawPoints))) : 0;
  const isMax = Boolean(numericPts >= MAX_POINTS || userObj?.maxLocked === true);
  const pts = isMax ? MAX_POINTS : Math.min(MAX_POINTS, numericPts);

  let level = 1;
  let levelStep = 100;
  let pointsIntoLevel = 0;

  if (isMax) {
    level = 100;
    levelStep = 1100;
    pointsIntoLevel = 1100;
  } else if (pts < 1800) {
    level = Math.floor(pts / 100) + 1;
    levelStep = 100;
    pointsIntoLevel = pts % 100;
  } else if (pts < 2000) {
    level = 19;
    levelStep = 200;
    pointsIntoLevel = pts - 1800;
  } else if (pts < 7000) {
    level = 20 + Math.floor((pts - 2000) / 250);
    levelStep = 250;
    pointsIntoLevel = (pts - 2000) % 250;
  } else if (pts < 17000) {
    level = 40 + Math.floor((pts - 7000) / 500);
    levelStep = 500;
    pointsIntoLevel = (pts - 7000) % 500;
  } else if (pts < 33000) {
    level = 60 + Math.floor((pts - 17000) / 800);
    levelStep = 800;
    pointsIntoLevel = (pts - 17000) % 800;
  } else {
    level = 80 + Math.floor((pts - 33000) / 1100);
    if (level > 99) level = 99;
    levelStep = 1100;
    pointsIntoLevel = (pts - 33000) % 1100;
  }

  const pointsToNext = isMax ? 0 : Math.max(1, levelStep - pointsIntoLevel);
  const progressPct = isMax ? 100 : Math.min(99, Math.round((pointsIntoLevel / levelStep) * 100));

  let vOranges = 0;
  let wholeOranges = 0;
  let slices = 0;
  let tierText = "";
  let stageLabel = "مرحلة الأشياف";

  if (isMax) {
    vOranges = 1;
    wholeOranges = 0;
    slices = 0;
    tierText = "برتقالة V (ماكس)";
    stageLabel = "نخبة الماكس Lv.100";
  } else {
    wholeOranges = Math.floor(level / 20);
    const rem = level % 20;
    slices = rem === 0 ? 0 : Math.min(5, Math.ceil(rem / 4));
    const parts = [];
    if (wholeOranges > 0) parts.push(`${wholeOranges} برتقالة`);
    if (slices > 0) parts.push(`${slices} شيف`);
    tierText = parts.join(" + ") || "1 شيف";
    stageLabel = wholeOranges >= 1 ? "مرحلة البرتقال الكامل" : "مرحلة الأشياف";
  }

  const roleMeta = getRoleMeta(userObj?.role, userObj?.uid);
  // اللون الأحمر حصري 100% لمن وصل للمستوى 100 MAX (بغض النظر عن الرتبة)
  const isRedName = isMax;
  // التوثيق حصري 100% من المدير العام فقط عبر verified === true
  const isVerified = userObj?.verified === true;

  return {
    pts,
    maxPts: MAX_POINTS,
    level,
    levelStep,
    pointsIntoLevel,
    pointsToNext,
    progressPct,
    vOranges,
    wholeOranges,
    slices,
    isMax,
    isRedName,
    isVip: isMax,
    isVerified,
    roleMeta,
    isOwner: roleMeta.isOwner,
    isAdmin: roleMeta.isAdmin,
    isStaff: roleMeta.isStaff,
    tierText,
    stageLabel
  };
}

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

// إنشاء أو مزامنة ملف العضو بما يتوافق 100% مع قواعد database.rules.json
async function ensureUserProfile(user, extra = {}) {
  if (!user) return null;
  const userRef = ref(db, `users/${user.uid}`);
  const snap = await get(userRef);
  const isOwner = user.uid === ADMIN_UID;

  const nowDate = new Date().toLocaleDateString("ar-IQ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  if (!snap.exists()) {
    const newProfile = {
      uid: user.uid,
      name: (extra.name || user.displayName || (user.email ? user.email.split("@")[0] : "عضو جديد")).slice(0, 40),
      email: user.email || "",
      avatar: user.photoURL || "./logo.png",
      cover: "",
      bio: isOwner ? "المدير العام لموقع لقاء العرب" : "عضو جديد في مجتمع لقاء العرب",
      gender: extra.gender === "أنثى" ? "أنثى" : "ذكر",
      country: extra.country || "العراق 🇮🇶",
      role: isOwner ? "owner" : "new_member",
      badge: isOwner ? "المدير العام" : "عضو جديد",
      verified: false,
      isVip: false,
      maxLocked: false,
      points: 0,
      level: 1,
      online: true,
      appearOnline: true,
      allowFriendReq: true,
      showDemo: true,
      enableNotifications: true,
      banned: false,
      banInfo: "",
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
      lastSeen: serverTimestamp()
    };

    // مزامنة المستوى الصحيح مع النظام الجديد إذا اختلف عن القديم
    if (Number(existing.level) !== rank.level) {
      updates.level = rank.level;
    }

    // ترقية تلقائية من "عضو جديد" إلى "عضو" عند عبور المستوى 5
    if (existing.role === "new_member" && rank.level >= 5 && !existing.banned) {
      updates.role = "member";
      updates.badge = "عضو";
    }

    // قفل الماكس تلقائياً عند 55,000 نقطة
    if (rank.isMax && existing.maxLocked !== true && !existing.banned) {
      updates.maxLocked = true;
      updates.isVip = true;
    }

    // مزامنة صلاحية المدير العام للآيدي الأساسي دون لمس نقاطه أو توثيقه أو لونه
    if (isOwner && existing.role !== "owner") {
      updates.role = "owner";
      if (!existing.badge || existing.badge === "عضو جديد" || existing.badge === "عضو") {
        updates.badge = "المدير العام";
      }
    }

    await update(userRef, updates);
    const merged = { ...existing, ...updates, lastSeen: getServerNow() };
    localStorage.setItem("leqaa_user", JSON.stringify(merged));
    return merged;
  }
}

// إرسال إشعار عام (مفصول تماماً عن الرسائل الخاصة ومتوافق مع القواعد)
async function sendNotification(toUid, payload = {}) {
  try {
    const me = auth.currentUser;
    if (!toUid || !me) return;
    if (toUid === me.uid && payload.allowSelf !== true) return;
    if (payload.type === "message") return;

    const text = String(payload.text || "").trim().slice(0, 290);
    if (!text) return;

    let cachedMe = {};
    try { cachedMe = JSON.parse(localStorage.getItem("leqaa_user") || "{}"); } catch {}

    await push(ref(db, `notifications/${toUid}`), {
      type: payload.type || "general",
      text,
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

// منح النقاط التلقائي المحمي بقواعد Firebase (مع السقف اليومي وقفل الماكس)
let lastChatPointAt = 0;
async function awardPoints(targetUid, actionKey, opts = {}) {
  try {
    const me = auth.currentUser;
    if (!targetUid || !me) return null;

    const isSelf = targetUid === me.uid;
    if (isSelf && actionKey === "chat") {
      const nowLocal = Date.now();
      if (nowLocal - lastChatPointAt < 60000) return null; // نقطة دردشة مرة كل دقيقة
      lastChatPointAt = nowLocal;
    }

    const rawDelta = Number(livePointsConfig[actionKey] ?? DEFAULT_POINTS_CONFIG[actionKey] ?? 0);
    if (!rawDelta || isNaN(rawDelta) || rawDelta < 1) return null;

    const userRef = ref(db, `users/${targetUid}`);
    const snap = await get(userRef);
    if (!snap.exists()) return null;

    const data = snap.val();
    if (data.banned || data.maxLocked === true) return { locked: true, delta: 0 };

    const oldPts = Math.max(0, Math.floor(Number(data.points) || 0));
    if (oldPts >= MAX_POINTS) return { locked: true, delta: 0 };

    const serverNow = getServerNow();
    const oldRank = calcRank(oldPts, { uid: targetUid, ...data });

    let actualDelta = 0;
    const updates = {};

    if (isSelf) {
      // احترام الفاصل الزمني (3.5 ثوانٍ)
      const lastAt = Number(data.lastPointAt) || 0;
      if (lastAt && (serverNow - lastAt) < 3500) return null;

      const dailyCap = Math.max(10, Number(livePointsConfig.dailyCap ?? DEFAULT_POINTS_CONFIG.dailyCap ?? 150));
      const winStart = Number(data.dailyWindowStart) || 0;
      const isNewWindow = !winStart || (serverNow - winStart) >= 86400000;
      const usedToday = isNewWindow ? 0 : Math.max(0, Number(data.dailyPts) || 0);
      const remainingDaily = Math.max(0, dailyCap - usedToday);

      if (remainingDaily < 1) {
        return { capped: true, delta: 0 };
      }

      actualDelta = Math.min(Math.round(rawDelta), 25, remainingDaily, MAX_POINTS - oldPts);
      if (actualDelta < 1) return null;

      updates.lastPointAt = serverTimestamp();
      updates.dailyPts = usedToday + actualDelta;
      if (isNewWindow) {
        updates.dailyWindowStart = serverTimestamp();
      }
    } else {
      // مكافأة من عضو آخر (مثل استلام إعجاب أو قبول صداقة)
      const lastBonus = Number(data.lastBonusAt) || 0;
      if (lastBonus && (serverNow - lastBonus) < 3500) return null;

      actualDelta = Math.min(Math.round(rawDelta), 10, MAX_POINTS - oldPts);
      if (actualDelta < 1) return null;

      updates.lastBonusAt = serverTimestamp();
    }

    const newPts = Math.min(MAX_POINTS, oldPts + actualDelta);
    const newRank = calcRank(newPts, { uid: targetUid, ...data, maxLocked: newPts >= MAX_POINTS });

    updates.points = newPts;
    updates.level = newRank.level;

    if (newPts >= MAX_POINTS) {
      updates.maxLocked = true;
      updates.isVip = true;
      updates.level = 100;
    }

    if (isSelf && data.role === "new_member" && newRank.level >= 5) {
      updates.role = "member";
      updates.badge = "عضو";
    }

    await update(userRef, updates);

    if (isSelf) {
      const merged = {
        ...data,
        ...updates,
        lastPointAt: serverNow,
        dailyWindowStart: updates.dailyWindowStart ? serverNow : data.dailyWindowStart
      };
      localStorage.setItem("leqaa_user", JSON.stringify(merged));
      window.LaqaaFB.currentProfile = merged;
      if (window.Laqaa) window.Laqaa.syncDrawerUser();
    }

    // إشعارات الترقية التلقائية
    if (newRank.level > oldRank.level && opts.silentLevelUp !== true) {
      let msg = `🎉 مبروك! ارتقيت إلى المستوى ${newRank.level} (${newRank.tierText})`;
      if (newRank.isMax && !oldRank.isMax) {
        msg = `👑 إنجاز أسطوري! وصلت للماكس (المستوى 100) وحصلت على برتقالة V الذهبية واللون الأحمر الحصري!`;
      } else if (newRank.wholeOranges > oldRank.wholeOranges) {
        msg = `🍊 مبروك! وصلت للمستوى ${newRank.level} وحصلت على البرتقالة الكاملة رقم ${newRank.wholeOranges}!`;
      } else if (data.role === "new_member" && newRank.level >= 5) {
        msg = `✨ مبروك! وصلت للمستوى ${newRank.level} وترقّيت من عضو جديد إلى عضو رسمي في لقاء العرب!`;
      }
      await sendNotification(targetUid, {
        type: "levelup",
        text: msg,
        link: "./profile.html",
        allowSelf: true
      });
    }

    return { oldPts, newPts, oldRank, newRank, delta: actualDelta };
  } catch (err) {
    console.warn("awardPoints skipped:", err);
    return null;
  }
}

// منع تكرار نقاط الإعجاب (تُمنح مرة واحدة فقط لكل عضو على كل محتوى)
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

// مكافأة الدخول اليومي (تُمنح مرة واحدة في اليوم مع احترام قفل الماكس)
async function checkDailyBonus(uid, profile) {
  try {
    if (!uid || !profile || profile.banned || profile.maxLocked === true) return;
    if ((Number(profile.points) || 0) >= MAX_POINTS) return;
    const today = getTodayKey();
    if (profile.lastDailyBonus === today) return;
    await update(ref(db, `users/${uid}`), { lastDailyBonus: today });
    const res = await awardPoints(uid, "daily");
    if (res && res.delta > 0 && window.Laqaa) {
      setTimeout(() => {
        window.Laqaa.toast(`🎁 مكافأة حضورك اليومي: +${res.delta} نقطة!`);
      }, 1100);
    }
  } catch {}
}

// إرسال إشعار عام من المدير إلى جميع الأعضاء
async function broadcastNotification(text, link = "./index.html") {
  const me = auth.currentUser;
  if (!me || me.uid !== ADMIN_UID || !text) return 0;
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

// تتبع التواجد المباشر (Heartbeat كل 45 ثانية + إطفاء فوري عند الخروج/الإغلاق)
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

// مزامنة قائمة المحظورين الخاصة بالعضو عبر user_private/$uid/blocked
async function syncBlockedList(uid, blockedArray) {
  localStorage.setItem("leqaa_blocked", JSON.stringify(blockedArray));
  window.dispatchEvent(new CustomEvent("laqaa:blocked-changed"));
  if (!uid) return;
  try {
    const map = {};
    blockedArray.forEach((b) => { map[b] = true; });
    await set(ref(db, `user_private/${uid}/blocked`), Object.keys(map).length ? map : null);
  } catch {}
}

// إرسال رسالة خاصة + تحديث فهرس المحادثات (user_chats فقط — بدون أي إشعار جرس)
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
  MAX_POINTS,
  DEFAULT_POINTS_CONFIG,
  ROLES_CATALOG,
  pointsConfig: livePointsConfig,
  currentUser: null,
  currentProfile: null,
  authReady: false,
  getServerNow,
  getRoleMeta,
  calcRank,
  isUserOnline,
  getChatId,
  uploadToImgBB,
  formatFileSize,
  ensureUserProfile,
  setupPresence,
  setOffline,
  syncBlockedList,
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

// مراقبة حالة المستخدم
onAuthStateChanged(auth, async (user) => {
  if (user) {
    let profile = null;
    try {
      profile = await ensureUserProfile(user);
    } catch (err) {
      console.warn("ensureUserProfile fallback:", err);
      try { profile = JSON.parse(localStorage.getItem("leqaa_user") || "null"); } catch {}
    }

    // استعادة قائمة المحظورين الخاصة من user_private
    try {
      const blkSnap = await get(ref(db, `user_private/${user.uid}/blocked`));
      if (blkSnap.exists()) {
        localStorage.setItem("leqaa_blocked", JSON.stringify(Object.keys(blkSnap.val())));
        window.dispatchEvent(new CustomEvent("laqaa:blocked-changed"));
      }
    } catch {}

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
