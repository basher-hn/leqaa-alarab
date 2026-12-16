/* =========================================================
   لقاء العرب - المحرك الموحد لـ Firebase و ImgBB (firebase-config.js - v6)
   - نظام المستويات التصاعدي الصعب (1-100 MAX عند 55,000 نقطة + قفل الماكس)
   - نظام VIP الذهبي (يومي / أسبوعي / شهري / سنوي + دائم حصري للمدير العام)
   - الرتب والمجموعات الإدارية المعتمدة + التوثيق المستقل
   - تتبع المهام اليومية + الدعوات + زوار الملف الشخصي + كتم الدردشة المؤقت
   - التواجد الحقيقي + فصل كامل بين الإشعارات والرسائل الخاصة
   - بدون أي إيموجي في النظام — نصوص نظيفة وأيقونات Font Awesome فقط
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
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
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
const ONLINE_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_POINTS = 55000;

const DEFAULT_POINTS_CONFIG = {
  post: 5,
  comment: 2,
  topic: 12,
  reply: 4,
  photo: 8,
  chat: 1,
  like: 2,
  friend: 5,
  referral: 10,
  daily: 10,
  taskBonus: 15,
  dailyCap: 150
};

// باقات اشتراك VIP المعتمدة
const VIP_PLANS = {
  none:      { id: "none",      tier: "none",    icon: "fa-gem",   label: "بدون VIP",              shortLabel: "",          durationMs: 0 },
  daily:     { id: "daily",     tier: "daily",   icon: "fa-bolt",  label: "مشترك VIP يومي",         shortLabel: "VIP يومي",   durationMs: 24 * 60 * 60 * 1000 },
  weekly:    { id: "weekly",    tier: "weekly",  icon: "fa-star",  label: "مشترك VIP أسبوعي",       shortLabel: "VIP أسبوعي", durationMs: 7 * 24 * 60 * 60 * 1000 },
  monthly:   { id: "monthly",   tier: "monthly", icon: "fa-gem",   label: "مشترك VIP شهري",         shortLabel: "VIP شهري",   durationMs: 30 * 24 * 60 * 60 * 1000 },
  yearly:    { id: "yearly",    tier: "royal",   icon: "fa-crown", label: "مشترك VIP سنوي (ملكي)",  shortLabel: "VIP سنوي",   durationMs: 365 * 24 * 60 * 60 * 1000 },
  permanent: { id: "permanent", tier: "royal",   icon: "fa-crown", label: "مشترك VIP دائم (الملكي)", shortLabel: "VIP دائم",   durationMs: 0, ownerOnly: true }
};

// غرف الدردشة العامة المتعددة
const CHAT_ROOMS = [
  { id: "general",    name: "الديوانية العامة", icon: "fa-comments",        path: "public_chat" },
  { id: "vip_lounge", name: "ديوانية VIP",      icon: "fa-crown",           path: "chat_rooms/vip_lounge", vipOnly: true },
  { id: "poetry",     name: "الشعر والخواطر",   icon: "fa-feather-pointed", path: "chat_rooms/poetry" },
  { id: "games",      name: "المسابقات",        icon: "fa-trophy",          path: "chat_rooms/games" },
  { id: "sports",     name: "الرياضة",          icon: "fa-futbol",          path: "chat_rooms/sports" }
];

function getChatRoom(roomId) {
  return CHAT_ROOMS.find((r) => r.id === roomId) || CHAT_ROOMS[0];
}

// المجموعات والرتب الإدارية الرسمية
const ROLES_CATALOG = {
  owner: {
    id: "owner", label: "المدير العام", icon: "fa-crown",
    nameClass: "", pillClass: "leqaa-pill-owner",
    isOwner: true, isAdmin: true, isStaff: true
  },
  admin_m: {
    id: "admin_m", label: "إداري", icon: "fa-shield-halved",
    nameClass: "leqaa-name-admin-m", pillClass: "leqaa-pill-admin-m",
    isOwner: false, isAdmin: true, isStaff: true
  },
  admin_f: {
    id: "admin_f", label: "إدارية", icon: "fa-shield-heart",
    nameClass: "leqaa-name-admin-f", pillClass: "leqaa-pill-admin-f",
    isOwner: false, isAdmin: true, isStaff: true
  },
  mod_m: {
    id: "mod_m", label: "مشرف", icon: "fa-user-shield",
    nameClass: "leqaa-name-mod-m", pillClass: "leqaa-pill-mod-m",
    isOwner: false, isAdmin: false, isStaff: true
  },
  mod_f: {
    id: "mod_f", label: "مشرفة", icon: "fa-user-shield",
    nameClass: "leqaa-name-mod-f", pillClass: "leqaa-pill-mod-f",
    isOwner: false, isAdmin: false, isStaff: true
  },
  member: {
    id: "member", label: "عضو", icon: "fa-user",
    nameClass: "", pillClass: "leqaa-pill-member",
    isOwner: false, isAdmin: false, isStaff: false
  },
  new_member: {
    id: "new_member", label: "عضو جديد", icon: "fa-seedling",
    nameClass: "leqaa-name-new", pillClass: "leqaa-pill-new",
    isOwner: false, isAdmin: false, isStaff: false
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

let serverTimeOffset = 0;
onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
  serverTimeOffset = Number(snap.val()) || 0;
});

function getServerNow() {
  return Date.now() + serverTimeOffset;
}

// فحص حالة اشتراك VIP بتوقيت السيرفر الدقيق (الدائم حصري للمدير العام فقط)
function getVipInfo(u = {}) {
  const empty = {
    active: false, plan: "none", tier: "none", icon: "fa-gem",
    label: "", shortLabel: "", remainingText: "", until: 0,
    isPermanent: false, vipTitle: "", ghostMode: false, canGhost: false, canTitle: false
  };
  if (!u) return empty;
  const plan = String(u.vipPlan || "none");
  const until = Number(u.vipUntil) || 0;
  const now = getServerNow();
  const customTitle = String(u.vipTitle || "").trim();

  if (plan === "permanent" && u.uid === ADMIN_UID) {
    return {
      active: true,
      plan: "permanent",
      tier: "royal",
      icon: "fa-crown",
      label: VIP_PLANS.permanent.label,
      shortLabel: VIP_PLANS.permanent.shortLabel,
      remainingText: "عضوية دائمة",
      until: 0,
      isPermanent: true,
      vipTitle: customTitle,
      ghostMode: u.vipGhostMode === true,
      canGhost: true,
      canTitle: true
    };
  }

  const meta = VIP_PLANS[plan];
  if (!meta || plan === "none" || plan === "permanent" || until <= now) {
    return empty;
  }

  const remMs = until - now;
  const remHours = Math.ceil(remMs / (60 * 60 * 1000));
  const remDays = Math.ceil(remMs / (24 * 60 * 60 * 1000));
  const remainingText = remHours < 24
    ? `متبقي ${remHours} ساعة`
    : (remDays === 1 ? "متبقي يوم واحد" : (remDays === 2 ? "متبقي يومان" : `متبقي ${remDays} يوم`));

  const canGhost = plan === "monthly" || plan === "yearly";
  const canTitle = plan === "weekly" || plan === "monthly" || plan === "yearly";

  return {
    active: true,
    plan,
    tier: meta.tier,
    icon: meta.icon,
    label: meta.label,
    shortLabel: meta.shortLabel,
    remainingText,
    until,
    isPermanent: false,
    vipTitle: canTitle ? customTitle : "",
    ghostMode: canGhost && u.vipGhostMode === true,
    canGhost,
    canTitle
  };
}

function getMuteRemaining(u = {}) {
  if (!u) return 0;
  const until = Number(u.chatMutedUntil) || 0;
  const rem = until - getServerNow();
  return rem > 0 ? rem : 0;
}

// معادلة المستويات التصاعدية الصعبة + أوسمة البرتقال (مضاعفات الـ 20)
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
  const vip = getVipInfo(userObj);
  const isRedName = isMax;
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
    isVip: vip.active,
    vip,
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
    const cleanRef = (extra.referredBy && extra.referredBy !== user.uid) ? String(extra.referredBy).slice(0, 80) : "";
    const newProfile = {
      uid: user.uid,
      name: (extra.name || user.displayName || (user.email ? user.email.split("@")[0] : "عضو جديد")).slice(0, 40),
      email: user.email || "",
      avatar: user.photoURL || "./logo.png",
      cover: "",
      bio: isOwner ? "المدير العام لموقع لقاء العرب" : "عضو جديد في مجتمع لقاء العرب",
      gender: extra.gender === "أنثى" ? "أنثى" : "ذكر",
      country: extra.country || "العراق",
      role: isOwner ? "owner" : "new_member",
      badge: isOwner ? "المدير العام" : "عضو جديد",
      verified: false,
      vipPlan: isOwner ? "permanent" : "none",
      vipUntil: 0,
      isVip: false,
      maxLocked: false,
      points: 0,
      level: 1,
      online: true,
      appearOnline: true,
      allowFriendReq: true,
      showDemo: true,
      enableNotifications: true,
      enableSound: true,
      banned: false,
      banInfo: "",
      joinDate: nowDate,
      createdAt: Date.now(),
      lastSeen: serverTimestamp()
    };
    if (cleanRef) newProfile.referredBy = cleanRef;

    await set(userRef, newProfile);

    // مكافأة الداعي تلقائياً عند تسجيل عضو جديد عبر رابطه
    if (cleanRef) {
      awardPoints(cleanRef, "referral").catch(() => {});
      sendNotification(cleanRef, {
        type: "referral",
        text: `انضم ${newProfile.name} إلى لقاء العرب عبر رابط دعوتك وحصلت على نقاط مكافأة`,
        link: `./profile.html?uid=${encodeURIComponent(user.uid)}`
      }).catch(() => {});
      try { localStorage.removeItem("leqaa_ref_uid"); } catch {}
    }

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

    if (Number(existing.level) !== rank.level) updates.level = rank.level;

    if (existing.role === "new_member" && rank.level >= 5 && !existing.banned) {
      updates.role = "member";
      updates.badge = "عضو";
    }

    if (rank.isMax && existing.maxLocked !== true && !existing.banned) {
      updates.maxLocked = true;
      updates.isVip = true;
    }

    if (isOwner) {
      if (existing.role !== "owner") {
        updates.role = "owner";
        if (!existing.badge || existing.badge === "عضو جديد" || existing.badge === "عضو") {
          updates.badge = "المدير العام";
        }
      }
      // لا نعيد تفعيل VIP تلقائياً إذا قام المدير العام بإلغائه (vipPlan === 'none')
      if (existing.vipPlan === undefined) {
        updates.vipPlan = "permanent";
        updates.vipUntil = 0;
      }
    }

    await update(userRef, updates);
    const merged = { ...existing, ...updates, lastSeen: getServerNow() };
    localStorage.setItem("leqaa_user", JSON.stringify(merged));
    return merged;
  }
}

// إرسال إشعار عام (مفصول تماماً عن الرسائل الخاصة — بدون إيموجي)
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

// تسجيل تقدم المهام اليومية للعضو تلقائياً
async function trackDailyTask(uid, taskKey) {
  try {
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
    const dayKey = getTodayKey();
    const taskRef = ref(db, `daily_tasks/${uid}/${dayKey}/${taskKey}`);
    const snap = await get(taskRef);
    const cur = Number(snap.val()) || 0;
    await set(taskRef, cur + 1);
  } catch {}
}

// تسجيل زيارة الملف الشخصي
async function recordProfileVisit(targetUid) {
  try {
    const me = auth.currentUser;
    if (!me || !targetUid || targetUid === me.uid) return;
    const myProf = window.LaqaaFB?.currentProfile;
    if (myProf && getVipInfo({ uid: me.uid, ...myProf }).ghostMode) return;
    await set(ref(db, `profile_visitors/${targetUid}/${me.uid}`), {
      uid: me.uid,
      visitedAt: Date.now()
    });
  } catch {}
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
      if (nowLocal - lastChatPointAt < 60000) return null;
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
      const lastAt = Number(data.lastPointAt) || 0;
      if (lastAt && (serverNow - lastAt) < 3500) return null;

      const dailyCap = Math.max(10, Number(livePointsConfig.dailyCap ?? DEFAULT_POINTS_CONFIG.dailyCap ?? 150));
      const winStart = Number(data.dailyWindowStart) || 0;
      const isNewWindow = !winStart || (serverNow - winStart) >= 86400000;
      const usedToday = isNewWindow ? 0 : Math.max(0, Number(data.dailyPts) || 0);
      const remainingDaily = Math.max(0, dailyCap - usedToday);

      if (remainingDaily < 1) return { capped: true, delta: 0 };

      actualDelta = Math.min(Math.round(rawDelta), 25, remainingDaily, MAX_POINTS - oldPts);
      if (actualDelta < 1) return null;

      updates.lastPointAt = serverTimestamp();
      updates.dailyPts = usedToday + actualDelta;
      if (isNewWindow) updates.dailyWindowStart = serverTimestamp();
    } else {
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

    if (newRank.level > oldRank.level && opts.silentLevelUp !== true) {
      let msg = `مبروك! ارتقيت إلى المستوى ${newRank.level} (${newRank.tierText})`;
      if (newRank.isMax && !oldRank.isMax) {
        msg = `إنجاز أسطوري! وصلت للماكس (المستوى 100) وحصلت على برتقالة V الذهبية واللون الأحمر الحصري`;
      } else if (newRank.wholeOranges > oldRank.wholeOranges) {
        msg = `مبروك! وصلت للمستوى ${newRank.level} وحصلت على البرتقالة الكاملة رقم ${newRank.wholeOranges}`;
      } else if (data.role === "new_member" && newRank.level >= 5) {
        msg = `مبروك! وصلت للمستوى ${newRank.level} وترقّيت من عضو جديد إلى عضو رسمي في لقاء العرب`;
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

async function checkDailyBonus(uid, profile) {
  try {
    if (!uid || !profile || profile.banned) return;
    const today = getTodayKey();
    await set(ref(db, `daily_tasks/${uid}/${today}/login`), 1).catch(() => {});
    if (profile.maxLocked === true || (Number(profile.points) || 0) >= MAX_POINTS) return;
    if (profile.lastDailyBonus === today) return;
    await update(ref(db, `users/${uid}`), { lastDailyBonus: today });
    const res = await awardPoints(uid, "daily");
    if (res && res.delta > 0 && window.Laqaa) {
      setTimeout(() => {
        window.Laqaa.toast(`مكافأة حضورك اليومي: +${res.delta} نقطة`, "fa-gift");
      }, 1100);
    }
  } catch {}
}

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
        text: `إعلان الإدارة: ${text}`,
        link
      })
    )
  );
  return uids.length;
}

// تتبع التواجد المباشر (Heartbeat كل 45 ثانية + إطفاء فوري)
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

// مؤشر الكتابة بالرسائل الخاصة
function setTyping(chatId, uid, isTyping) {
  if (!chatId || !uid) return;
  const typingRef = ref(db, `chat_typing/${chatId}/${uid}`);
  if (isTyping) {
    set(typingRef, Date.now()).catch(() => {});
    try { onDisconnect(typingRef).remove(); } catch {}
  } else {
    remove(typingRef).catch(() => {});
  }
}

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

  const preview = text ? String(text).trim().slice(0, 90) : (image ? "صورة مرفقة" : "");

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
  VIP_PLANS,
  CHAT_ROOMS,
  ROLES_CATALOG,
  pointsConfig: livePointsConfig,
  currentUser: null,
  currentProfile: null,
  authReady: false,
  getServerNow,
  getTodayKey,
  getChatRoom,
  getRoleMeta,
  getVipInfo,
  getMuteRemaining,
  calcRank,
  isUserOnline,
  getChatId,
  uploadToImgBB,
  formatFileSize,
  ensureUserProfile,
  setupPresence,
  setOffline,
  syncBlockedList,
  setTyping,
  sendNotification,
  broadcastNotification,
  trackDailyTask,
  recordProfileVisit,
  awardPoints,
  awardLikeOnce,
  sendPrivateMessage,
  markChatAsRead,
  deletePrivateMessage,
  deleteConversation,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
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

onAuthStateChanged(auth, async (user) => {
  if (user) {
    let profile = null;
    try {
      let pendingRef = "";
      try { pendingRef = localStorage.getItem("leqaa_ref_uid") || ""; } catch {}
      profile = await ensureUserProfile(user, { referredBy: pendingRef });
    } catch (err) {
      console.warn("ensureUserProfile fallback:", err);
      try { profile = JSON.parse(localStorage.getItem("leqaa_user") || "null"); } catch {}
    }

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
