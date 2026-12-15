/* =========================================================
   لقاء العرب - الهيكل الموحد والربط المباشر مع Firebase (layout.js)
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
      if (drawerIcon) drawerIcon.className = isDark ? 'fa-solid fa-sun text-amber-400 w-5 text-center' : 'fa-solid fa-moon text-indigo-500 w-5 text-center';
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
      const metaEl = document.getElementById('leqaaDrawerMeta');
      const avEl = document.getElementById('leqaaDrawerAvatar');
      const adminLink = document.getElementById('leqaaAdminLink');
      const authLinkText = document.getElementById('leqaaAuthLinkText');

      if (nameEl) nameEl.textContent = u.name || 'زائر لقاء العرب';
      if (metaEl) metaEl.textContent = u.uid ? `المستوى ${u.level || 1} · ${u.points || 0} نقطة` : 'سجّل الدخول للمشاركة';
      if (avEl) avEl.src = u.avatar || './logo.png';
      if (adminLink) adminLink.classList.toggle('hidden', u.role !== 'admin');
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
          dEl.textContent = val;
          dEl.classList.toggle('hidden', val <= 0);
        }
      });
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
        onValue(ref(db, `friends/${user.uid}/requests`), (snap) => {
          const count = snap.exists() ? Object.keys(snap.val()).length : 0;
          const cur = Laqaa._counts || { messages: 0, friends: 0, notifications: 0 };
          cur.friends = count;
          Laqaa._counts = cur;
          Laqaa.updateBadges(cur);
        });
        onValue(ref(db, 'private_messages'), (snap) => {
          let unreadMsgs = 0;
          if (snap.exists()) {
            const chats = snap.val();
            Object.values(chats).forEach((chatObj) => {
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
          <button id="leqaaMenuBtn" type="button" aria-label="القائمة" class="leqaa-icon-btn">
            <i class="fa-solid fa-bars text-[15px]"></i>
          </button>
          <a href="./index.html" class="flex items-center gap-2 no-underline">
            <img src="./logo.png" alt="لقاء العرب" class="w-8 h-8 rounded-xl object-cover border border-slate-200/70" onerror="this.style.display='none'" />
            <div class="leading-tight">
              <div class="text-[15px] font-extrabold" style="color: var(--primary-title)">لقاء العرب</div>
              <div class="text-[10px] font-semibold" style="color: var(--text-muted)">ملتقى القلوب والعقول</div>
            </div>
          </a>
        </div>

        <div class="flex items-center gap-1.5">
          <button id="leqaaThemeBtn" type="button" aria-label="الوضع الليلي" class="leqaa-icon-btn">
            <i id="leqaaThemeIcon" class="fa-solid fa-moon text-[14px]"></i>
          </button>
          <a href="./messages.html" aria-label="الرسائل الخاصة" class="leqaa-icon-btn">
            <i class="fa-solid fa-envelope text-[14px]"></i>
            <span id="badgeMsg" class="leqaa-badge hidden">0</span>
          </a>
          <a href="./friends.html" aria-label="طلبات الصداقة" class="leqaa-icon-btn">
            <i class="fa-solid fa-user-group text-[13px]"></i>
            <span id="badgeFrd" class="leqaa-badge hidden">0</span>
          </a>
          <a href="./notifications.html" aria-label="الإشعارات" class="leqaa-icon-btn">
            <i class="fa-solid fa-bell text-[14px]"></i>
            <span id="badgeNtf" class="leqaa-badge hidden">0</span>
          </a>
        </div>
      `;
      shell.insertBefore(header, shell.firstChild);
    }

    if (document.body.dataset.hideBottom !== 'true') {
      const navItems = [
        { id: 'index', href: './index.html', icon: 'fa-house', label: 'الرئيسية' },
        { id: 'chat', href: './chat.html', icon: 'fa-comments', label: 'الدردشة' },
        { id: 'forums', href: './forums.html', icon: 'fa-newspaper', label: 'المنتدى' },
        { id: 'photos', href: './photos.html', icon: 'fa-images', label: 'الصور' },
        { id: 'profile', href: './profile.html', icon: 'fa-user', label: 'حسابي' }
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
    drawer.innerHTML = `
      <div class="p-4 border-b flex items-center justify-between" style="border-color: var(--border-soft)">
        <div class="flex items-center gap-2.5 min-w-0">
          <img id="leqaaDrawerAvatar" src="${user.avatar || './logo.png'}" alt="الصورة الشخصية" class="w-11 h-11 rounded-2xl object-cover border-2 border-blue-500/40 shrink-0" />
          <div class="min-w-0">
            <div id="leqaaDrawerName" class="text-[14px] font-extrabold truncate" style="color: var(--text-main)">${user.name}</div>
            <div id="leqaaDrawerMeta" class="text-[11px] font-bold text-blue-500">${user.uid ? `المستوى ${user.level || 1} · ${user.points || 0} نقطة` : 'سجّل الدخول للمشاركة'}</div>
          </div>
        </div>
        <button id="leqaaCloseDrawer" type="button" class="leqaa-icon-btn shrink-0" aria-label="إغلاق">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <div class="flex-1 overflow-y-auto no-scrollbar p-3 space-y-1">
        <a href="./index.html" class="leqaa-drawer-item ${page === 'index' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-house w-5 text-center text-blue-500"></i> الرئيسية والمجتمع</span>
        </a>
        <a href="./chat.html" class="leqaa-drawer-item ${page === 'chat' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-comments w-5 text-center text-sky-500"></i> غرفة الدردشة العامة</span>
        </a>
        <a href="./messages.html" class="leqaa-drawer-item ${page === 'messages' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-envelope w-5 text-center text-emerald-500"></i> الرسائل الخاصة</span>
          <span id="drawerBadgeMsg" class="hidden text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-red-500 text-white">0</span>
        </a>
        <a href="./forums.html" class="leqaa-drawer-item ${page === 'forums' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-newspaper w-5 text-center text-indigo-500"></i> المنتديات والمواضيع</span>
        </a>
        <a href="./photos.html" class="leqaa-drawer-item ${page === 'photos' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-cloud-arrow-up w-5 text-center text-cyan-500"></i> معرض ورفع الصور</span>
        </a>
        <a href="./user_photos.html" class="leqaa-drawer-item ${page === 'user_photos' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-images w-5 text-center text-purple-500"></i> ألبوم صوري الخاصة</span>
        </a>
        <a href="./friends.html" class="leqaa-drawer-item ${page === 'friends' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-user-group w-5 text-center text-teal-500"></i> الأصدقاء والطلبات</span>
          <span id="drawerBadgeFrd" class="hidden text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-red-500 text-white">0</span>
        </a>
        <a href="./online_users.html" class="leqaa-drawer-item ${page === 'online_users' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-circle-dot w-5 text-center text-green-500"></i> المتواجدون الآن</span>
        </a>
        <a href="./members.html" class="leqaa-drawer-item ${page === 'members' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-users w-5 text-center text-amber-500"></i> المسجلون بالموقع</span>
        </a>
        <a href="./notifications.html" class="leqaa-drawer-item ${page === 'notifications' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-bell w-5 text-center text-rose-500"></i> الإشعارات</span>
          <span id="drawerBadgeNtf" class="hidden text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-red-500 text-white">0</span>
        </a>

        <div class="my-2 border-t" style="border-color: var(--border-soft)"></div>

        <a href="./profile.html" class="leqaa-drawer-item ${page === 'profile' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-id-card w-5 text-center text-blue-600"></i> الملف الشخصي</span>
        </a>
        <a href="./edit_profile.html" class="leqaa-drawer-item ${page === 'edit_profile' ? 'active' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-user-pen w-5 text-center text-slate-500"></i> تعديل الملف الشخصي</span>
        </a>
        <a id="leqaaAdminLink" href="./admin.html" class="leqaa-drawer-item ${page === 'admin' ? 'active' : ''} ${user.role !== 'admin' ? 'hidden' : ''}">
          <span class="flex items-center gap-2.5"><i class="fa-solid fa-shield-halved w-5 text-center text-red-500"></i> لوحة تحكم المدير</span>
        </a>

        <div class="my-2 border-t" style="border-color: var(--border-soft)"></div>

        <button id="leqaaDrawerThemeBtn" type="button" class="leqaa-drawer-item">
          <span class="flex items-center gap-2.5">
            <i id="leqaaDrawerThemeIcon" class="fa-solid fa-moon text-indigo-500 w-5 text-center"></i>
            <span id="leqaaDrawerThemeLabel">الوضع الليلي</span>
          </span>
        </button>

        <button id="leqaaInstallBtn" type="button" class="leqaa-drawer-item text-white mt-1" style="background: linear-gradient(135deg, #2463eb, #3b82f6); color: #fff;">
          <span class="flex items-center gap-2.5">
            <i class="fa-solid fa-mobile-screen-button w-5 text-center"></i>
            تثبيت تطبيق لقاء العرب
          </span>
          <i class="fa-solid fa-download text-xs"></i>
        </button>

        <button id="leqaaAuthActionBtn" type="button" class="leqaa-drawer-item text-red-500 mt-1">
          <span class="flex items-center gap-2.5">
            <i class="fa-solid fa-right-from-bracket w-5 text-center"></i>
            <span id="leqaaAuthLinkText">${user.uid ? 'تسجيل الخروج' : 'تسجيل الدخول / حساب جديد'}</span>
          </span>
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
