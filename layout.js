/* =========================================================
   لقاء العرب - الهيكل الموحد والقائمة الجانبية (layout.js)
   مطابق للترتيب الأصلي 100%
   ========================================================= */
(function () {
  const savedTheme = localStorage.getItem('leqaa_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const GUEST_USER = {
    uid: null,
    name: 'زائر لقاء العرب',
    level: 1,
    points: 0,
    role: 'guest',
    avatar: './logo.png'
  };

  let deferredPrompt = null;

  const Laqaa = {
    getTheme() {
      return document.documentElement.getAttribute('data-theme') || 'light';
    },

    applyTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      localStorage.setItem('leqaa_theme', theme);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0f172a' : '#2463eb');
      this.syncThemeIcons();
    },

    toggleTheme() {
      const next = this.getTheme() === 'dark' ? 'light' : 'dark';
      this.applyTheme(next);
      this.toast(next === 'dark' ? 'تم تفعيل الوضع الليلي' : 'تم تفعيل الوضع النهاري');
    },

    syncThemeIcons() {
      const isDark = this.getTheme() === 'dark';
      const headerIcon = document.getElementById('leqaaThemeIcon');
      const drawerLabel = document.getElementById('leqaaDrawerThemeLabel');
      const drawerIcon = document.getElementById('leqaaDrawerThemeIcon');
      if (headerIcon) headerIcon.className = isDark ? 'fa-solid fa-sun text-amber-400' : 'fa-solid fa-moon';
      if (drawerLabel) drawerLabel.textContent = isDark ? 'الوضع النهاري' : 'الوضع الليلي';
      if (drawerIcon) drawerIcon.className = isDark ? 'fa-solid fa-sun text-amber-400 w-4 text-center text-[13.5px]' : 'fa-solid fa-moon text-indigo-500 w-4 text-center text-[13.5px]';
    },

    getUser() {
      try {
        return JSON.parse(localStorage.getItem('leqaa_user')) || GUEST_USER;
      } catch {
        return GUEST_USER;
      }
    },

    setUser(user) {
      if (!user) {
        localStorage.removeItem('leqaa_user');
      } else {
        localStorage.setItem('leqaa_user', JSON.stringify(user));
      }
      this.syncDrawerUser();
    },

    syncDrawerUser() {
      const u = this.getUser();
      const nameEl = document.getElementById('leqaaDrawerName');
      const roleEl = document.getElementById('leqaaDrawerRoleBadge');
      const lvlEl = document.getElementById('leqaaDrawerLevel');
      const ptsEl = document.getElementById('leqaaDrawerPoints');
      const avEl = document.getElementById('leqaaDrawerAvatar');
      const vipBadge = document.getElementById('leqaaDrawerVipV');
      const adminLink = document.getElementById('leqaaAdminLink');
      const authLinkText = document.getElementById('leqaaAuthLinkText');

      const pts = Number(u.points) || 0;
      const lvl = Math.max(1, Math.min(100, Math.floor(pts / 100)));
      const isAdm = u.role === 'admin';
      const isVip = isAdm || u.isVip === true || lvl >= 36;

      if (nameEl) nameEl.textContent = u.name || 'زائر لقاء العرب';
      if (avEl) avEl.src = u.avatar || './logo.png';
      if (lvlEl) lvlEl.textContent = `Lv.${lvl}`;
      if (ptsEl) ptsEl.textContent = u.uid ? `${pts.toLocaleString('en-US')} نقطة` : 'سجّل الدخول للمشاركة';
      if (vipBadge) vipBadge.classList.toggle('hidden', !isVip);

      if (roleEl) {
        if (isAdm) {
          roleEl.textContent = 'مدير الموقع';
          roleEl.className = 'bg-amber-400 text-slate-900 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full leading-none shrink-0';
        } else {
          roleEl.textContent = u.badge || (u.uid ? 'عضو' : 'زائر');
          roleEl.className = 'bg-white/20 border border-white/30 text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0';
        }
      }

      if (adminLink) adminLink.classList.toggle('hidden', !isAdm);
      if (authLinkText) authLinkText.textContent = u.uid ? 'تسجيل الخروج' : 'تسجيل الدخول / حساب جديد';
    },

    updateBadges(counts = {}) {
      const map = [
        ['badgeMsg', 'drawerBadgeMsg', counts.messages || 0],
        ['badgeFrd', 'drawerBadgeFrd', counts.friends || 0],
        ['badgeNtf', 'drawerBadgeNtf', counts.notifications || 0]
      ];
      map.forEach(([hId, dId, val]) => {
        const hEl = document.getElementById(hId);
        const dEl = document.getElementById(dId);
        if (hEl) {
          hEl.textContent = val > 99 ? '99+' : val;
          hEl.classList.toggle('hidden', val <= 0);
        }
        if (dEl) {
          dEl.textContent = val > 99 ? '99+' : val;
          dEl.classList.toggle('hidden', val <= 0);
        }
      });
    },

    updateOnlineCount(count) {
      const el = document.getElementById('drawerOnlineCount');
      if (el) el.textContent = `${count} متصل`;
    },

    toast(msg) {
      let el = document.getElementById('leqaaToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'leqaaToast';
        el.className = 'leqaa-toast';
        (document.getElementById('appShell') || document.body).appendChild(el);
      }
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
    },

    copyText(text, successMsg = 'تم النسخ بنجاح') {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => this.toast(successMsg)).catch(() => {
          this._copyFallback(text, successMsg);
        });
      } else {
        this._copyFallback(text, successMsg);
      }
    },

    _copyFallback(text, successMsg) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        this.toast(successMsg);
      } catch {
        this.toast('تعذر النسخ التلقائي');
      }
      document.body.removeChild(ta);
    },

    async installPWA() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          this.toast('جاري تثبيت تطبيق لقاء العرب...');
        }
        deferredPrompt = null;
      } else {
        this.toast('افتح قائمة المتصفح (⋮) واختر "تثبيت التطبيق" أو "إضافة للشاشة الرئيسية"');
      }
    }
  };

  window.Laqaa = Laqaa;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const installBtn = document.getElementById('leqaaInstallBtn');
    if (installBtn) installBtn.classList.add('ring-2', 'ring-blue-400');
  });

  window.addEventListener('laqaa:auth', (e) => {
    const { user, profile } = e.detail || {};
    if (user && profile) {
      Laqaa.setUser(profile);
      if (window.LaqaaFB) {
        const { db, ref, onValue } = window.LaqaaFB;

        // 1. Notifications count (Likes, comments, replies, accepted friends)
        onValue(ref(db, `notifications/${user.uid}`), (snap) => {
          let unread = 0;
          if (snap.exists()) {
            Object.values(snap.val()).forEach((n) => { if (!n.read) unread++; });
          }
          const cur = Laqaa._counts || { messages: 0, friends: 0, notifications: 0 };
          cur.notifications = unread;
          Laqaa._counts = cur;
          Laqaa.updateBadges(cur);
        });

        // 2. Friend Requests count
        onValue(ref(db, `friends/${user.uid}/requests`), (snap) => {
          const count = snap.exists() ? Object.keys(snap.val()).length : 0;
          const cur = Laqaa._counts || { messages: 0, friends: 0, notifications: 0 };
          cur.friends = count;
          Laqaa._counts = cur;
          Laqaa.updateBadges(cur);
        });

        // 3. Unread Private Messages count
        onValue(ref(db, 'private_messages'), (snap) => {
          let unreadMsgs = 0;
          if (snap.exists()) {
            Object.values(snap.val()).forEach((chatObj) => {
              if (!chatObj) return;
              Object.values(chatObj).forEach((m) => {
                if (m && m.to === user.uid && m.read === false) unreadMsgs++;
              });
            });
          }
          const cur = Laqaa._counts || { messages: 0, friends: 0, notifications: 0 };
          cur.messages = unreadMsgs;
          Laqaa._counts = cur;
          Laqaa.updateBadges(cur);
        });

        // 4. Online Users live count
        onValue(ref(db, 'users'), (snap) => {
          let onlineCount = 0;
          if (snap.exists()) {
            Object.values(snap.val()).forEach((u) => {
              if (u && u.online === true && !u.banned) onlineCount++;
            });
          }
          Laqaa.updateOnlineCount(onlineCount);
        });
      }
    } else {
      Laqaa.setUser(null);
      Laqaa.updateBadges({ messages: 0, friends: 0, notifications: 0 });
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    const shell = document.getElementById('appShell');
    if (!shell || document.body.dataset.layout === 'none') {
      Laqaa.syncThemeIcons();
      return;
    }

    const page = document.body.dataset.page || 'index';
    const user = Laqaa.getUser();

    if (document.body.dataset.hideHeader !== 'true') {
      const header = document.createElement('header');
      header.className = 'leqaa-header';
      header.innerHTML = `
        <div class="flex items-center gap-2">
          <button id="leqaaMenuBtn" type="button" aria-label="القائمة الجانبية" class="leqaa-icon-btn !rounded-full">
            <i class="fa-solid fa-bars text-[15px]"></i>
          </button>
          <a href="./index.html" class="flex items-center gap-2 no-underline">
            <img src="./logo.png" alt="لقاء العرب" class="w-8 h-8 rounded-[10px] object-cover border border-slate-200/70" onerror="this.style.display='none'" />
            <div class="leading-tight">
              <div class="text-[15.5px] font-extrabold" style="color: var(--primary-title)">لقاء العرب</div>
              <div class="text-[10px] font-semibold" style="color: var(--text-muted)">ملتقى القلوب والعقول</div>
            </div>
          </a>
        </div>

        <div class="flex items-center gap-1.5">
          <button id="leqaaThemeBtn" type="button" aria-label="الوضع الليلي" class="leqaa-icon-btn !rounded-full">
            <i id="leqaaThemeIcon" class="fa-solid fa-moon text-[14px]"></i>
          </button>
          <a href="./messages.html" aria-label="الرسائل الخاصة" class="leqaa-icon-btn !rounded-full">
            <i class="fa-regular fa-envelope text-[15px]"></i>
            <span id="badgeMsg" class="leqaa-badge hidden !bg-[#ff4d67]">0</span>
          </a>
          <a href="./friends.html" aria-label="طلبات الصداقة" class="leqaa-icon-btn !rounded-full">
            <i class="fa-solid fa-user-plus text-[13.5px]"></i>
            <span id="badgeFrd" class="leqaa-badge hidden !bg-[#2463eb]">0</span>
          </a>
          <a href="./notifications.html" aria-label="الإشعارات" class="leqaa-icon-btn !rounded-full">
            <i class="fa-regular fa-bell text-[15px]"></i>
            <span id="badgeNtf" class="leqaa-badge hidden !bg-[#ff4d67]">0</span>
          </a>
        </div>
      `;
      shell.insertBefore(header, shell.firstChild);
    }

    // Bottom Navigation Bar — Exact Original 5 Tabs Order:
    // الرئيسية | المعرض | المجتمع | الأصدقاء | حسابي
    if (document.body.dataset.hideBottom !== 'true') {
      const navItems = [
        { id: 'index', href: './index.html', icon: 'fa-house', label: 'الرئيسية' },
        { id: 'photos', href: './photos.html', icon: 'fa-images', label: 'المعرض' },
        { id: 'chat', href: './chat.html', icon: 'fa-comments', label: 'المجتمع' },
        { id: 'friends', href: './friends.html', icon: 'fa-user-group', label: 'الأصدقاء' },
        { id: 'profile', href: './profile.html', icon: 'fa-circle-user', label: 'حسابي' }
      ];
      const nav = document.createElement('nav');
      nav.className = 'leqaa-bottom-nav';
      nav.innerHTML = navItems
        .map(
          (item) => `
          <a href="${item.href}" class="leqaa-nav-link ${page === item.id ? 'active' : ''}">
            <i class="fa-solid ${item.icon}"></i>
            <span>${item.label}</span>
          </a>`
        )
        .join('');
      shell.appendChild(nav);
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'leqaaDrawerBackdrop';
    backdrop.className = 'leqaa-drawer-backdrop';

    const drawer = document.createElement('aside');
    drawer.id = 'leqaaDrawer';
    drawer.className = 'leqaa-drawer';

    function navLinkCls(isActive) {
      return isActive
        ? 'w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-bold border no-underline transition'
        : 'w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-semibold no-underline transition hover:bg-slate-100/80';
    }

    function navLinkStyle(isActive) {
      return isActive
        ? 'background: var(--soft-blue-bg); border-color: var(--soft-blue-border); color: var(--primary);'
        : 'color: var(--text-body);';
    }

    drawer.innerHTML = `
      <!-- Blue Gradient User Profile Header Card -->
      <div class="bg-gradient-to-br from-[#1d63ed] to-[#3b82f6] p-4 text-white relative shrink-0">
        <button id="leqaaCloseDrawer" type="button" aria-label="إغلاق القائمة"
          class="absolute top-3 left-3 w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-[13px] cursor-pointer transition">
          <i class="fa-solid fa-xmark"></i>
        </button>

        <a href="./profile.html" class="flex items-center gap-3 mt-1 no-underline text-white">
          <div class="relative shrink-0">
            <img id="leqaaDrawerAvatar" src="${user.avatar || './logo.png'}" alt="الصورة الشخصية"
              class="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm bg-white/20" />
            <span id="leqaaDrawerVipV" title="برتقالة V الذهبية"
              class="hidden absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-white text-[10px] font-extrabold border-2 border-white flex items-center justify-center shadow-sm">
              V
            </span>
          </div>

          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span id="leqaaDrawerName" class="text-[14.5px] font-extrabold leading-tight truncate">${user.name}</span>
              <span id="leqaaDrawerRoleBadge" class="bg-white/20 border border-white/30 text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0">عضو</span>
            </div>
            <div class="text-[11px] text-white/90 font-semibold mt-1 flex items-center gap-1.5">
              <span id="leqaaDrawerLevel" class="bg-white/20 px-1.5 py-0.5 rounded text-[10px] font-bold">Lv.1</span>
              <span id="leqaaDrawerPoints">0 نقطة</span>
            </div>
          </div>
        </a>
      </div>

      <!-- Drawer Navigation Links — EXACT Original 12-Item Order -->
      <div class="flex-1 overflow-y-auto no-scrollbar p-2.5 flex flex-col gap-1">
        <!-- 1. الرئيسية -->
        <a href="./index.html" class="${navLinkCls(page === 'index')}" style="${navLinkStyle(page === 'index')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-house w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الرئيسية</span>
          </span>
        </a>

        <!-- 2. المجتمع -->
        <a href="./index.html#feedList" class="${navLinkCls(false)}" style="${navLinkStyle(false)}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-comments w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المجتمع</span>
          </span>
        </a>

        <!-- 3. غرفة الدردشة -->
        <a href="./chat.html" class="${navLinkCls(page === 'chat')}" style="${navLinkStyle(page === 'chat')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-message w-4 text-center text-[13.5px]"></i>
            <span class="truncate">غرفة الدردشة</span>
          </span>
        </a>

        <!-- 4. المنتديات -->
        <a href="./forums.html" class="${navLinkCls(page === 'forums')}" style="${navLinkStyle(page === 'forums')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-newspaper w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المنتديات</span>
          </span>
        </a>

        <!-- 5. المعرض التفاعلي -->
        <a href="./photos.html" class="${navLinkCls(page === 'photos')}" style="${navLinkStyle(page === 'photos')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-images w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المعرض التفاعلي</span>
          </span>
        </a>

        <!-- 6. المتواجدون الآن -->
        <a href="./online_users.html" class="${navLinkCls(page === 'online_users')}" style="${navLinkStyle(page === 'online_users')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-circle-dot text-emerald-500 w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المتواجدون الآن</span>
          </span>
          <span id="drawerOnlineCount" class="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0">0 متصل</span>
        </a>

        <!-- 7. المسجلين بالموقع -->
        <a href="./members.html" class="${navLinkCls(page === 'members')}" style="${navLinkStyle(page === 'members')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-users w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المسجلين بالموقع</span>
          </span>
        </a>

        <!-- 8. الأصدقاء -->
        <a href="./friends.html" class="${navLinkCls(page === 'friends')}" style="${navLinkStyle(page === 'friends')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-user-group w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الأصدقاء</span>
          </span>
          <span id="drawerBadgeFrd" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#2463eb] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <!-- 9. الرسائل الخاصة -->
        <a href="./messages.html" class="${navLinkCls(page === 'messages')}" style="${navLinkStyle(page === 'messages')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-envelope w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الرسائل الخاصة</span>
          </span>
          <span id="drawerBadgeMsg" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#ff4d67] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <!-- 10. الإشعارات -->
        <a href="./notifications.html" class="${navLinkCls(page === 'notifications')}" style="${navLinkStyle(page === 'notifications')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-bell w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الإشعارات</span>
          </span>
          <span id="drawerBadgeNtf" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#ff4d67] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <!-- 11. تعديل الملف الشخصي -->
        <a href="./edit_profile.html" class="${navLinkCls(page === 'edit_profile')}" style="${navLinkStyle(page === 'edit_profile')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-user-pen w-4 text-center text-[13.5px]"></i>
            <span class="truncate">تعديل الملف الشخصي</span>
          </span>
        </a>

        <!-- 12. لوحة تحكم المدير -->
        <a id="leqaaAdminLink" href="./admin.html"
           class="${user.role !== 'admin' ? 'hidden' : ''} w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 mt-1 no-underline transition">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-screwdriver-wrench w-4 text-center text-[13.5px]"></i>
            <span class="truncate">لوحة تحكم المدير</span>
          </span>
        </a>

        <div class="my-1.5 border-t" style="border-color: var(--border-soft)"></div>

        <button id="leqaaDrawerThemeBtn" type="button" class="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-semibold cursor-pointer transition hover:bg-slate-100/80" style="color: var(--text-body); background: transparent; border: none;">
          <span class="flex items-center gap-2.5 truncate">
            <i id="leqaaDrawerThemeIcon" class="fa-solid fa-moon text-indigo-500 w-4 text-center text-[13.5px]"></i>
            <span id="leqaaDrawerThemeLabel">الوضع الليلي</span>
          </span>
        </button>

        <button id="leqaaInstallBtn" type="button" class="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-bold text-white cursor-pointer border-0 mt-0.5"
          style="background: linear-gradient(135deg, #2463eb, #3b82f6);">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-mobile-screen-button w-4 text-center text-[13.5px]"></i>
            <span>تثبيت تطبيق لقاء العرب</span>
          </span>
          <i class="fa-solid fa-download text-[11px]"></i>
        </button>

        <button id="leqaaAuthActionBtn" type="button" class="w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-[12.5px] font-bold text-red-500 cursor-pointer transition hover:bg-red-50 border-0 bg-transparent mt-0.5">
          <i class="fa-solid fa-right-from-bracket w-4 text-center text-[13.5px]"></i>
          <span id="leqaaAuthLinkText">${user.uid ? 'تسجيل الخروج' : 'تسجيل الدخول / حساب جديد'}</span>
        </button>
      </div>
    `;

    shell.appendChild(backdrop);
    shell.appendChild(drawer);

    const openDrawer = () => {
      backdrop.classList.add('open');
      drawer.classList.add('open');
    };
    const closeDrawer = () => {
      backdrop.classList.remove('open');
      drawer.classList.remove('open');
    };

    const menuBtn = document.getElementById('leqaaMenuBtn');
    const closeBtn = document.getElementById('leqaaCloseDrawer');
    const themeBtn = document.getElementById('leqaaThemeBtn');
    const drawerThemeBtn = document.getElementById('leqaaDrawerThemeBtn');
    const installBtn = document.getElementById('leqaaInstallBtn');
    const authActionBtn = document.getElementById('leqaaAuthActionBtn');

    if (menuBtn) menuBtn.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    backdrop.addEventListener('click', closeDrawer);
    if (themeBtn) themeBtn.addEventListener('click', () => Laqaa.toggleTheme());
    if (drawerThemeBtn) drawerThemeBtn.addEventListener('click', () => Laqaa.toggleTheme());
    if (installBtn) installBtn.addEventListener('click', () => Laqaa.installPWA());

    if (authActionBtn) {
      authActionBtn.addEventListener('click', async () => {
        const u = Laqaa.getUser();
        if (u.uid && window.LaqaaFB) {
          await window.LaqaaFB.signOut(window.LaqaaFB.auth);
          Laqaa.setUser(null);
          Laqaa.toast('تم تسجيل الخروج بنجاح');
          setTimeout(() => { window.location.href = './auth.html'; }, 600);
        } else {
          window.location.href = './auth.html';
        }
      });
    }

    Laqaa.syncThemeIcons();
    Laqaa.syncDrawerUser();
  });
})();
