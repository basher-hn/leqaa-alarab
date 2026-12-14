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
    const updates = {
      online: existing.appearOnline !== false,
      lastSeen: Date.now()
    };
    // ضمان بقاء صلاحية المدير العام مفعّلة دائماً للآيدي المحدد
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

// تتبع حالة الاتصال المباشر (المتواجدون الآن)
function setupPresence(uid) {
  if (!uid) return;
  const connectedRef = ref(db, ".info/connected");
  const userStatusRef = ref(db, `users/${uid}`);

  onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(userStatusRef).update({
        online: false,
        lastSeen: Date.now()
      });
      update(userStatusRef, {
        online: true,
        lastSeen: Date.now()
      });
    }
  });
}

// تصدير جميع الأدوات على النافذة العالمية لتستخدمها كل صفحات الموقع
window.LaqaaFB = {
  app,
  auth,
  db,
  googleProvider,
  ADMIN_UID,
  IMGBB_API_KEY,
  uploadToImgBB,
  formatFileSize,
  ensureUserProfile,
  setupPresence,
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
    const profile = await ensureUserProfile(user);
    setupPresence(user.uid);
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user, profile } }));
  } else {
    window.dispatchEvent(new CustomEvent("laqaa:auth", { detail: { user: null, profile: null } }));
  }
});

window.dispatchEvent(new CustomEvent("laqaa:fb-ready"));
