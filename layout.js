/* =========================================================
   لقاء العرب - الهيكل الموحد والقائمة الجانبية (layout.js)
   - ميزة السحب للأسفل لتحديث الصفحة (Pull-to-Refresh)
   - المستوى داخل صورة العضو + ألوان المجموعات الإدارية + الماكس الأحمر + التوثيق
   - فصل كامل بين الإشعارات والرسائل الخاصة (قراءة آمنة من user_chats فقط)
   ========================================================= */
(function () {
  const savedTheme = localStorage.getItem('leqaa_theme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const ADMIN_UID_FALLBACK = 'otdlWaB35AS5cNtnAo2VuUebadz2';
  const MAX_POINTS_FALLBACK = 55000;

  const GUEST_USER = {
    uid: null,
    name: 'زائر لقاء العرب',
    level: 1,
    points: 0,
    role: 'guest',
    verified: false,
    avatar: './logo.png'
  };

  let deferredPrompt = null;
  let activeUnsubs = [];
  let usersUnsub = null;
  let onlineRecheckTimer = null;
  let attachedUid = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getBlockedSet() {
    try {
      return new Set(JSON.parse(localStorage.getItem('leqaa_blocked') || '[]'));
    } catch {
      return new Set();
    }
  }

  function fallbackRoleMeta(role, uid) {
    if (uid === ADMIN_UID_FALLBACK || role === 'owner') {
      return { id: 'owner', label: 'المدير العام', icon: 'fa-crown', nameClass: '', pillClass: 'leqaa-pill-owner', isOwner: true, isAdmin: true, isStaff: true };
    }
    if (role === 'admin_m' || role === 'admin') {
      return { id: 'admin_m', label: 'إداري', icon: 'fa-shield-halved', nameClass: 'leqaa-name-admin-m', pillClass: 'leqaa-pill-admin-m', isOwner: false, isAdmin: true, isStaff: true };
    }
    if (role === 'admin_f') {
      return { id: 'admin_f', label: 'إدارية', icon: 'fa-shield-heart', nameClass: 'leqaa-name-admin-f', pillClass: 'leqaa-pill-admin-f', isOwner: false, isAdmin: true, isStaff: true };
    }
    if (role === 'mod_m') {
      return { id: 'mod_m', label: 'مشرف', icon: 'fa-user-shield', nameClass: 'leqaa-name-mod-m', pillClass: 'leqaa-pill-mod-m', isOwner: false, isAdmin: false, isStaff: true };
    }
    if (role === 'mod_f') {
      return { id: 'mod_f', label: 'مشرفة', icon: 'fa-user-shield', nameClass: 'leqaa-name-mod-f', pillClass: 'leqaa-pill-mod-f', isOwner: false, isAdmin: false, isStaff: true };
    }
    if (role === 'new_member') {
      return { id: 'new_member', label: 'عضو جديد', icon: 'fa-seedling', nameClass: 'leqaa-name-new', pillClass: 'leqaa-pill-new', isOwner: false, isAdmin: false, isStaff: false };
    }
    return { id: 'member', label: 'عضو', icon: 'fa-user', nameClass: '', pillClass: 'leqaa-pill-member', isOwner: false, isAdmin: false, isStaff: false };
  }

  const Laqaa = {
    _counts: { messages: 0, friends: 0, notifications: 0 },
    _onlineCount: 0,
    usersMap: {},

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

    getRoleMeta(role, uid) {
      if (window.LaqaaFB?.getRoleMeta) return window.LaqaaFB.getRoleMeta(role, uid);
      return fallbackRoleMeta(role, uid);
    },

    calcRank(rawPoints, userObj = {}) {
      if (window.LaqaaFB?.calcRank) {
        return window.LaqaaFB.calcRank(rawPoints, userObj);
      }
      const numericPts = Number.isFinite(Number(rawPoints)) ? Math.max(0, Math.floor(Number(rawPoints))) : 0;
      const isMax = Boolean(numericPts >= MAX_POINTS_FALLBACK || userObj?.maxLocked === true);
      const pts = isMax ? MAX_POINTS_FALLBACK : Math.min(MAX_POINTS_FALLBACK, numericPts);
      let level = 1, levelStep = 100, pointsIntoLevel = 0;
      if (isMax) { level = 100; levelStep = 1100; pointsIntoLevel = 1100; }
      else if (pts < 1800) { level = Math.floor(pts / 100) + 1; levelStep = 100; pointsIntoLevel = pts % 100; }
      else if (pts < 2000) { level = 19; levelStep = 200; pointsIntoLevel = pts - 1800; }
      else if (pts < 7000) { level = 20 + Math.floor((pts - 2000) / 250); levelStep = 250; pointsIntoLevel = (pts - 2000) % 250; }
      else if (pts < 17000) { level = 40 + Math.floor((pts - 7000) / 500); levelStep = 500; pointsIntoLevel = (pts - 7000) % 500; }
      else if (pts < 33000) { level = 60 + Math.floor((pts - 17000) / 800); levelStep = 800; pointsIntoLevel = (pts - 17000) % 800; }
      else { level = Math.min(99, 80 + Math.floor((pts - 33000) / 1100)); levelStep = 1100; pointsIntoLevel = (pts - 33000) % 1100; }
      const wholeOranges = isMax ? 0 : Math.floor(level / 20);
      const rem = level % 20;
      const slices = isMax ? 0 : (rem === 0 ? 0 : Math.min(5, Math.ceil(rem / 4)));
      const parts = [];
      if (wholeOranges > 0) parts.push(`${wholeOranges} برتقالة`);
      if (slices > 0) parts.push(`${slices} شيف`);
      const roleMeta = fallbackRoleMeta(userObj?.role, userObj?.uid);
      return {
        pts, maxPts: MAX_POINTS_FALLBACK, level, levelStep, pointsIntoLevel,
        pointsToNext: isMax ? 0 : Math.max(1, levelStep - pointsIntoLevel),
        progressPct: isMax ? 100 : Math.min(99, Math.round((pointsIntoLevel / levelStep) * 100)),
        vOranges: isMax ? 1 : 0, wholeOranges, slices,
        isMax, isRedName: isMax, isVip: isMax,
        isVerified: userObj?.verified === true,
        roleMeta, isOwner: roleMeta.isOwner, isAdmin: roleMeta.isAdmin, isStaff: roleMeta.isStaff,
        tierText: isMax ? 'برتقالة V (ماكس)' : (parts.join(' + ') || '1 شيف'),
        stageLabel: isMax ? 'نخبة الماكس Lv.100' : (wholeOranges >= 1 ? 'مرحلة البرتقال الكامل' : 'مرحلة الأشياف')
      };
    },

    getLiveUser(uid, fallback = {}) {
      const live = uid && this.usersMap[uid] ? { uid, ...this.usersMap[uid] } : null;
      const merged = live
        ? { ...fallback, ...live, uid }
        : { uid: uid || fallback.uid || '', ...fallback };
      const rank = this.calcRank(merged.points || 0, merged);
      return {
        ...merged,
        name: merged.name || 'عضو',
        avatar: merged.avatar || './logo.png',
        level: rank.level,
        points: rank.pts,
        rank,
        isOnline: window.LaqaaFB?.isUserOnline ? window.LaqaaFB.isUserOnline(merged) : false
      };
    },

    // صورة العضو + المستوى صغير جداً وواضح داخل الصورة + نقطة الاتصال الحقيقية
    renderAvatarHtml(uid, fallback = {}, opts = {}) {
      const u = this.getLiveUser(uid, fallback);
      const sizeClass = opts.sizeClass || 'w-11 h-11';
      const radiusClass = opts.radiusClass || 'rounded-full';
      const imgClass = opts.imgClass || 'border border-slate-200 bg-slate-100';
      const lvlSize = opts.lvlSize || '';
      const showLevel = opts.showLevel !== false;
      const showOnline = opts.showOnline === true;
      const dotStatus = opts.isBlocked ? 'blocked' : (u.isOnline ? 'online' : 'offline');

      const lvlLabel = u.rank.isMax ? 'MAX' : `Lv.${u.level}`;
      const lvlHtml = showLevel
        ? `<span class="leqaa-av-lvl ${u.rank.isMax ? 'max' : ''} ${lvlSize}" title="المستوى ${u.level}">${lvlLabel}</span>`
        : '';
      const dotHtml = showOnline
        ? `<span class="leqaa-av-dot ${dotStatus}" title="${opts.isBlocked ? 'محظور' : u.isOnline ? 'متصل الآن' : 'غير متصل'}"></span>`
        : '';

      return `
        <span class="leqaa-av-box ${sizeClass}">
          <img src="${escapeHtml(u.avatar)}" alt="${escapeHtml(u.name)}" class="w-full h-full ${radiusClass} object-cover ${imgClass}" onerror="this.src='./logo.png'" />
          ${lvlHtml}
          ${dotHtml}
        </span>`;
    },

    // اسم العضو بلون رتبته الإدارية أو اللون الأحمر الحصري للماكس + شارة التوثيق الزرقاء
    renderNameHtml(uid, fallback = {}, opts = {}) {
      const u = this.getLiveUser(uid, fallback);
      const colorClass = u.rank.isRedName ? 'leqaa-max-name' : (u.rank.roleMeta.nameClass || '');
      const cls = `${opts.className || ''} ${colorClass}`.trim();
      const style = colorClass ? '' : (opts.style || '');
      const verifiedHtml = u.rank.isVerified
        ? `<i class="fa-solid fa-circle-check leqaa-verified-badge" title="حساب موثق"></i>`
        : '';

      const inner = `<span class="truncate">${escapeHtml(u.name)}</span>${verifiedHtml}`;
      if (opts.href) {
        const stopAttr = opts.stopPropagation ? 'onclick="event.stopPropagation()"' : '';
        return `<a href="${escapeHtml(opts.href)}" ${stopAttr} class="leqaa-name-wrap no-underline ${cls}" ${style ? `style="${style}"` : ''}>${inner}</a>`;
      }
      return `<span class="leqaa-name-wrap ${cls}" ${style ? `style="${style}"` : ''}>${inner}</span>`;
    },

    // شارة الرتبة/المجموعة الملونة بجانب الاسم
    renderRolePillHtml(uid, fallback = {}) {
      const u = this.getLiveUser(uid, fallback);
      const rm = u.rank.roleMeta;
      const customLabel = (rm.isStaff || rm.id === 'new_member') ? rm.label : (u.badge || rm.label);
      const iconHtml = rm.isOwner
        ? `<i class="fa-solid fa-crown text-[8.5px]"></i>`
        : (rm.isStaff ? `<i class="fa-solid ${rm.icon} text-[8.5px]"></i>` : '');
      return `<span class="leqaa-role-pill ${rm.pillClass}">${iconHtml}<span>${escapeHtml(customLabel)}</span></span>`;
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
      const verifiedEl = document.getElementById('leqaaDrawerVerified');
      const roleEl = document.getElementById('leqaaDrawerRoleBadge');
      const lvlEl = document.getElementById('leqaaDrawerLevel');
      const avLvlEl = document.getElementById('leqaaDrawerAvatarLvl');
      const ptsEl = document.getElementById('leqaaDrawerPoints');
      const avEl = document.getElementById('leqaaDrawerAvatar');
      const vipBadge = document.getElementById('leqaaDrawerVipV');
      const adminLink = document.getElementById('leqaaAdminLink');
      const adminLinkLabel = document.getElementById('leqaaAdminLinkLabel');
      const authLinkText = document.getElementById('leqaaAuthLinkText');

      const rank = this.calcRank(u.points || 0, u);
      const rm = rank.roleMeta;

      if (nameEl) nameEl.textContent = u.name || 'زائر لقاء العرب';
      if (verifiedEl) verifiedEl.classList.toggle('hidden', !(u.uid && rank.isVerified));
      if (avEl) avEl.src = u.avatar || './logo.png';
      if (lvlEl) lvlEl.textContent = rank.isMax ? 'Lv.100 MAX' : `Lv.${rank.level}`;
      if (avLvlEl) {
        avLvlEl.textContent = rank.isMax ? 'MAX' : `Lv.${rank.level}`;
        avLvlEl.classList.toggle('max', rank.isMax);
        avLvlEl.classList.toggle('hidden', !u.uid);
      }
      if (ptsEl) ptsEl.textContent = u.uid ? `${rank.pts.toLocaleString('en-US')} نقطة` : 'سجّل الدخول للمشاركة';
      if (vipBadge) vipBadge.classList.toggle('hidden', !(u.uid && rank.isMax));

      if (roleEl) {
        if (!u.uid) {
          roleEl.textContent = 'زائر';
          roleEl.className = 'bg-white/20 border border-white/30 text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0';
        } else if (rm.isOwner) {
          roleEl.textContent = 'المدير العام';
          roleEl.className = 'bg-amber-400 text-slate-900 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full leading-none shrink-0';
        } else if (rm.isStaff) {
          roleEl.textContent = rm.label;
          roleEl.className = 'bg-white text-[#1d4ed8] text-[9.5px] font-extrabold px-2 py-0.5 rounded-full leading-none shrink-0';
        } else {
          roleEl.textContent = u.badge || rm.label;
          roleEl.className = 'bg-white/20 border border-white/30 text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0';
        }
      }

      if (adminLink) adminLink.classList.toggle('hidden', !(u.uid && rm.isStaff));
      if (adminLinkLabel) {
        adminLinkLabel.textContent = rm.isOwner ? 'لوحة تحكم المدير' : (rm.isAdmin ? 'لوحة الإدارة' : 'لوحة الإشراف');
      }
      if (authLinkText) authLinkText.textContent = u.uid ? 'تسجيل الخروج' : 'تسجيل الدخول / حساب جديد';
    },

    updateBadges(counts = {}) {
      this._counts = {
        messages: Number(counts.messages) || 0,
        friends: Number(counts.friends) || 0,
        notifications: Number(counts.notifications) || 0
      };
      const map = [
        ['badgeMsg', 'drawerBadgeMsg', this._counts.messages],
        ['badgeFrd', 'drawerBadgeFrd', this._counts.friends],
        ['badgeNtf', 'drawerBadgeNtf', this._counts.notifications]
      ];
      map.forEach(([hId, dId, val]) => {
        const hEl = document.getElementById(hId);
        const dEl = document.getElementById(dId);
        const txt = val > 99 ? '99+' : String(val);
        if (hEl) {
          hEl.textContent = txt;
          hEl.classList.toggle('hidden', val <= 0);
        }
        if (dEl) {
          dEl.textContent = txt;
          dEl.classList.toggle('hidden', val <= 0);
        }
      });
    },

    updateOnlineCount(count) {
      this._onlineCount = Number(count) || 0;
      const el = document.getElementById('drawerOnlineCount');
      if (el) el.textContent = `${this._onlineCount} متصل`;
    },

    showBanOverlay(banInfo = '') {
      if (document.getElementById('leqaaBanOverlay')) return;
      const overlay = document.createElement('div');
      overlay.id = 'leqaaBanOverlay';
      overlay.className = 'absolute inset-0 z-[99] bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-5 text-center';
      overlay.innerHTML = `
        <div class="leqaa-card p-6 max-w-[330px] w-full space-y-3">
          <div class="w-14 h-14 rounded-full bg-red-50 text-red-600 border border-red-200 flex items-center justify-center mx-auto text-[24px]">
            <i class="fa-solid fa-ban"></i>
          </div>
          <h2 class="text-[16px] font-extrabold text-red-600">تم حظر حسابك من الموقع</h2>
          <p class="text-[12.5px] leading-relaxed" style="color: var(--text-body)">
            ${escapeHtml(banInfo || 'تم تقييد هذا الحساب من قِبل إدارة لقاء العرب لمخالفة القوانين.')}
          </p>
          <button id="leqaaBanLogoutBtn" type="button" class="w-full py-2.5 rounded-xl bg-red-600 text-white text-[13px] font-bold cursor-pointer">
            تسجيل الخروج
          </button>
        </div>`;
      (document.getElementById('appShell') || document.body).appendChild(overlay);
      document.getElementById('leqaaBanLogoutBtn').addEventListener('click', async () => {
        if (window.LaqaaFB) {
          await window.LaqaaFB.setOffline();
          await window.LaqaaFB.signOut(window.LaqaaFB.auth);
        }
        Laqaa.setUser(null);
        window.location.href = './auth.html';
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
      this._toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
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

  // =========================================================
  // ميزة تحديث الصفحة عند السحب للأسفل (Pull-to-Refresh للجوال)
  // =========================================================
  function initPullToRefresh(shell) {
    const page = document.body.dataset.page || '';
    if (page === 'chat' || page === '404') return;

    const ptr = document.createElement('div');
    ptr.id = 'leqaaPtr';
    ptr.className = 'leqaa-ptr' + (document.body.dataset.hideHeader === 'true' || document.body.dataset.layout === 'none' ? ' no-header' : '');
    ptr.innerHTML = `
      <div class="leqaa-ptr-pill">
        <span class="leqaa-ptr-icon"><i id="leqaaPtrIcon" class="fa-solid fa-arrow-down"></i></span>
        <span id="leqaaPtrText">اسحب للأسفل للتحديث</span>
      </div>`;
    shell.appendChild(ptr);

    const ptrIcon = ptr.querySelector('#leqaaPtrIcon');
    const ptrText = ptr.querySelector('#leqaaPtrText');
    const THRESHOLD = 72;

    let startX = 0, startY = 0, pullDist = 0, tracking = false, ready = false, refreshing = false;
    let activeScroller = null;

    function getActiveScrollContainer(target) {
      if (target.closest('.carousel-viewport, input, textarea, select, [contenteditable="true"], .lightbox-overlay.open, .leqaa-drawer.open')) {
        return null;
      }
      // تجنب التفعيل داخل النوافذ المنبثقة المفتوحة أو نافذة المحادثة النشطة
      if (target.closest('#chatView, #chatMessagesArea, #chatMessages')) return null;
      const openModal = shell.querySelector('.z-50.flex');
      if (openModal) return null;

      const scroller = target.closest('.app-main') || shell.querySelector('.app-main') || shell.querySelector('.overflow-y-auto');
      if (!scroller) return null;
      return scroller.scrollTop <= 1 ? scroller : null;
    }

    shell.addEventListener('touchstart', (e) => {
      if (refreshing || e.touches.length !== 1) return;
      const scroller = getActiveScrollContainer(e.target);
      if (!scroller) return;
      activeScroller = scroller;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      pullDist = 0;
      ready = false;
      tracking = true;
    }, { passive: true });

    shell.addEventListener('touchmove', (e) => {
      if (!tracking || refreshing || !activeScroller) return;
      if (activeScroller.scrollTop > 1) {
        tracking = false;
        return;
      }
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (dy <= 6 || Math.abs(dx) > Math.abs(dy) * 0.85) {
        if (pullDist === 0) tracking = false;
        return;
      }

      // مقاومة مطاطية ناعمة
      pullDist = Math.min(115, Math.pow(dy, 0.86));
      ptr.classList.add('pulling');
      const progress = Math.min(1, pullDist / THRESHOLD);
      ptr.style.opacity = String(Math.min(1, progress * 1.25));
      ptr.style.transform = `translate(-50%, ${pullDist - 52}px)`;

      const isReadyNow = pullDist >= THRESHOLD;
      if (isReadyNow !== ready) {
        ready = isReadyNow;
        ptr.classList.toggle('ready', ready);
        if (ready) {
          ptrIcon.style.transform = 'rotate(180deg)';
          ptrText.textContent = 'أفلت لتحديث الصفحة';
          if (navigator.vibrate) { try { navigator.vibrate(12); } catch {} }
        } else {
          ptrIcon.style.transform = 'rotate(0deg)';
          ptrText.textContent = 'اسحب للأسفل للتحديث';
        }
      }
    }, { passive: true });

    function finishPull() {
      if (!tracking) return;
      tracking = false;
      ptr.classList.remove('pulling');

      if (ready && !refreshing) {
        refreshing = true;
        ptr.classList.add('refreshing');
        ptr.style.opacity = '1';
        ptr.style.transform = 'translate(-50%, 10px)';
        ptrIcon.style.transform = 'none';
        ptrIcon.className = 'fa-solid fa-spinner fa-spin';
        ptrText.textContent = 'جاري تحديث الصفحة...';
        setTimeout(() => {
          window.location.reload();
        }, 420);
      } else {
        ptr.classList.remove('ready');
        ptr.style.opacity = '0';
        ptr.style.transform = 'translate(-50%, -60px)';
        ptrIcon.style.transform = 'rotate(0deg)';
      }
      pullDist = 0;
      activeScroller = null;
    }

    shell.addEventListener('touchend', finishPull, { passive: true });
    shell.addEventListener('touchcancel', finishPull, { passive: true });
  }

  // مراقبة جميع الأعضاء لحظياً
  function recomputeOnlineCount() {
    if (!window.LaqaaFB?.isUserOnline) return;
    let onlineCount = 0;
    Object.values(Laqaa.usersMap).forEach((u) => {
      if (window.LaqaaFB.isUserOnline(u)) onlineCount++;
    });
    Laqaa.updateOnlineCount(onlineCount);
  }

  function startGlobalUsersListener() {
    if (usersUnsub || !window.LaqaaFB) return;
    const { db, ref, onValue } = window.LaqaaFB;
    usersUnsub = onValue(
      ref(db, 'users'),
      (snap) => {
        Laqaa.usersMap = snap.exists() ? snap.val() : {};
        recomputeOnlineCount();

        const curUid = window.LaqaaFB.currentUser?.uid;
        if (curUid && Laqaa.usersMap[curUid]) {
          const liveMe = { uid: curUid, ...Laqaa.usersMap[curUid] };
          Laqaa.setUser(liveMe);
          window.LaqaaFB.currentProfile = liveMe;
          if (liveMe.banned && curUid !== window.LaqaaFB.ADMIN_UID) {
            Laqaa.showBanOverlay(liveMe.banInfo);
          }
        }

        window.dispatchEvent(new CustomEvent('laqaa:users-updated', { detail: Laqaa.usersMap }));
      },
      () => {}
    );
    if (!onlineRecheckTimer) {
      onlineRecheckTimer = setInterval(recomputeOnlineCount, 30000);
    }
  }

  // عداد الرسائل الخاصة يقرأ حصرياً من user_chats/$uid (آمن ومتوافق 100% مع القواعد)
  let unreadByPeerIndex = {};
  let lastNotifiedMsgTotal = null;

  function recomputeUnreadMessages(allowToast = false) {
    const blocked = getBlockedSet();
    let total = 0;
    Object.keys(unreadByPeerIndex).forEach((peerUid) => {
      if (!blocked.has(peerUid)) {
        total += Number(unreadByPeerIndex[peerUid]) || 0;
      }
    });

    Laqaa.updateBadges({ ...Laqaa._counts, messages: total });

    const page = document.body?.dataset?.page || '';
    const u = Laqaa.getUser();
    if (
      allowToast &&
      lastNotifiedMsgTotal !== null &&
      total > lastNotifiedMsgTotal &&
      page !== 'messages' &&
      u.enableNotifications !== false
    ) {
      Laqaa.toast('✉️ وصلتك رسالة خاصة جديدة');
    }
    lastNotifiedMsgTotal = total;
  }

  function clearUserListeners() {
    activeUnsubs.forEach((fn) => {
      try { if (typeof fn === 'function') fn(); } catch {}
    });
    activeUnsubs = [];
    attachedUid = null;
    unreadByPeerIndex = {};
    lastNotifiedMsgTotal = null;
  }

  function bindAuthListeners(user, profile) {
    startGlobalUsersListener();

    if (!user) {
      clearUserListeners();
      Laqaa.setUser(null);
      Laqaa.updateBadges({ messages: 0, friends: 0, notifications: 0 });
      return;
    }

    if (profile) {
      Laqaa.setUser(profile);
      if (profile.banned && user.uid !== window.LaqaaFB?.ADMIN_UID) {
        Laqaa.showBanOverlay(profile.banInfo);
        return;
      }
    }

    if (!window.LaqaaFB || attachedUid === user.uid) return;

    clearUserListeners();
    attachedUid = user.uid;

    const { db, ref, onValue } = window.LaqaaFB;

    // 1. الإشعارات العامة فقط (مفصولة تماماً عن الرسائل الخاصة)
    let notifReady = false;
    const seenNotifIds = new Set();
    activeUnsubs.push(
      onValue(
        ref(db, `notifications/${user.uid}`),
        (snap) => {
          let unread = 0;
          let newestUnreadText = '';
          if (snap.exists()) {
            const val = snap.val();
            Object.keys(val).forEach((id) => {
              const n = val[id];
              if (!n || n.type === 'message') return;
              if (!n.read) {
                unread++;
                if (notifReady && !seenNotifIds.has(id)) {
                  newestUnreadText = n.text || 'لديك إشعار جديد';
                }
              }
              seenNotifIds.add(id);
            });
          }
          notifReady = true;
          Laqaa.updateBadges({ ...Laqaa._counts, notifications: unread });

          const page = document.body?.dataset?.page || '';
          const u = Laqaa.getUser();
          if (newestUnreadText && page !== 'notifications' && u.enableNotifications !== false) {
            Laqaa.toast(`🔔 ${newestUnreadText}`);
          }
        },
        () => {}
      )
    );

    // 2. عداد طلبات الصداقة الواردة
    activeUnsubs.push(
      onValue(
        ref(db, `friends/${user.uid}/requests`),
        (snap) => {
          const count = snap.exists() ? Object.keys(snap.val()).length : 0;
          Laqaa.updateBadges({ ...Laqaa._counts, friends: count });
        },
        () => {}
      )
    );

    // 3. عداد الرسائل الخاصة من user_chats/$uid (خاص وآمن 100%)
    let chatsReady = false;
    activeUnsubs.push(
      onValue(
        ref(db, `user_chats/${user.uid}`),
        (snap) => {
          const map = {};
          if (snap.exists()) {
            const val = snap.val();
            Object.keys(val).forEach((peerUid) => {
              const c = val[peerUid];
              if (c && c.unreadIds && typeof c.unreadIds === 'object') {
                const cnt = Object.keys(c.unreadIds).length;
                if (cnt > 0) map[peerUid] = cnt;
              }
            });
          }
          unreadByPeerIndex = map;
          recomputeUnreadMessages(chatsReady);
          chatsReady = true;
        },
        () => {}
      )
    );
  }

  window.addEventListener('laqaa:auth', (e) => {
    const { user, profile } = e.detail || {};
    bindAuthListeners(user, profile);
  });

  window.addEventListener('laqaa:fb-ready', () => {
    startGlobalUsersListener();
    if (window.LaqaaFB?.authReady) {
      bindAuthListeners(window.LaqaaFB.currentUser, window.LaqaaFB.currentProfile);
    }
  });

  window.addEventListener('laqaa:blocked-changed', () => {
    recomputeUnreadMessages(false);
  });

  document.addEventListener('DOMContentLoaded', () => {
    const shell = document.getElementById('appShell');
    if (!shell) {
      Laqaa.syncThemeIcons();
      return;
    }

    initPullToRefresh(shell);

    if (document.body.dataset.layout === 'none') {
      Laqaa.syncThemeIcons();
      return;
    }

    const page = document.body.dataset.page || 'index';
    const user = Laqaa.getUser();
    const userRank = Laqaa.calcRank(user.points || 0, user);

    if (document.body.dataset.hideHeader !== 'true') {
      const header = document.createElement('header');
      header.className = 'leqaa-header';
      header.innerHTML = `
        <div class="flex items-center gap-2">
          <button id="leqaaMenuBtn" type="button" aria-label="القائمة الجانبية" class="leqaa-icon-btn !rounded-full">
            <i class="fa-solid fa-bars text-[15px]"></i>
          </button>
          <a href="./index.html" class="flex items-center gap-2 no-underline">
            <img src="./logo.png" alt="لقاء العرب" class="w-8 h-8 rounded-[10px] object-cover border border-slate-200/70 shadow-xs" onerror="this.style.display='none'" />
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
      <div class="bg-gradient-to-br from-[#1d63ed] to-[#3b82f6] p-4 text-white relative shrink-0">
        <button id="leqaaCloseDrawer" type="button" aria-label="إغلاق القائمة"
          class="absolute top-3 left-3 w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center text-[13px] cursor-pointer transition">
          <i class="fa-solid fa-xmark"></i>
        </button>

        <a href="./profile.html" class="flex items-center gap-3 mt-1 no-underline text-white">
          <div class="leqaa-av-box w-12 h-12 shrink-0">
            <img id="leqaaDrawerAvatar" src="${user.avatar || './logo.png'}" alt="الصورة الشخصية"
              class="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm bg-white/20" />
            <span id="leqaaDrawerAvatarLvl" class="leqaa-av-lvl">Lv.1</span>
            <span id="leqaaDrawerVipV" title="برتقالة V الذهبية (ماكس)"
              class="hidden absolute -top-1 -left-1 w-4 h-4 rounded-full bg-gradient-to-br from-orange-400 to-red-600 text-white text-[9px] font-extrabold border border-yellow-300 flex items-center justify-center shadow-sm z-10">
              V
            </span>
          </div>

          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span id="leqaaDrawerName" class="text-[14.5px] font-extrabold leading-tight truncate">${escapeHtml(user.name)}</span>
              <i id="leqaaDrawerVerified" class="hidden fa-solid fa-circle-check text-sky-200 text-[13px] shrink-0" title="حساب موثق"></i>
              <span id="leqaaDrawerRoleBadge" class="bg-white/20 border border-white/30 text-white text-[9.5px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0">عضو</span>
            </div>
            <div class="text-[11px] text-white/90 font-semibold mt-1 flex items-center gap-1.5">
              <span id="leqaaDrawerLevel" class="bg-white/20 px-1.5 py-0.5 rounded text-[10px] font-bold">Lv.1</span>
              <span id="leqaaDrawerPoints">0 نقطة</span>
            </div>
          </div>
        </a>
      </div>

      <div class="flex-1 overflow-y-auto no-scrollbar p-2.5 flex flex-col gap-1">
        <a href="./index.html" class="${navLinkCls(page === 'index')}" style="${navLinkStyle(page === 'index')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-house w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الرئيسية</span>
          </span>
        </a>

        <a href="./index.html#feedList" class="${navLinkCls(false)}" style="${navLinkStyle(false)}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-comments w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المجتمع</span>
          </span>
        </a>

        <a href="./chat.html" class="${navLinkCls(page === 'chat')}" style="${navLinkStyle(page === 'chat')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-message w-4 text-center text-[13.5px]"></i>
            <span class="truncate">غرفة الدردشة</span>
          </span>
        </a>

        <a href="./forums.html" class="${navLinkCls(page === 'forums')}" style="${navLinkStyle(page === 'forums')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-newspaper w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المنتديات</span>
          </span>
        </a>

        <a href="./photos.html" class="${navLinkCls(page === 'photos')}" style="${navLinkStyle(page === 'photos')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-images w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المعرض التفاعلي</span>
          </span>
        </a>

        <a href="./online_users.html" class="${navLinkCls(page === 'online_users')}" style="${navLinkStyle(page === 'online_users')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-circle-dot text-emerald-500 w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المتواجدون الآن</span>
          </span>
          <span id="drawerOnlineCount" class="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0">0 متصل</span>
        </a>

        <a href="./members.html" class="${navLinkCls(page === 'members')}" style="${navLinkStyle(page === 'members')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-users w-4 text-center text-[13.5px]"></i>
            <span class="truncate">المسجلين بالموقع</span>
          </span>
        </a>

        <a href="./friends.html" class="${navLinkCls(page === 'friends')}" style="${navLinkStyle(page === 'friends')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-user-group w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الأصدقاء</span>
          </span>
          <span id="drawerBadgeFrd" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#2463eb] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <a href="./messages.html" class="${navLinkCls(page === 'messages')}" style="${navLinkStyle(page === 'messages')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-envelope w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الرسائل الخاصة</span>
          </span>
          <span id="drawerBadgeMsg" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#ff4d67] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <a href="./notifications.html" class="${navLinkCls(page === 'notifications')}" style="${navLinkStyle(page === 'notifications')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-bell w-4 text-center text-[13.5px]"></i>
            <span class="truncate">الإشعارات</span>
          </span>
          <span id="drawerBadgeNtf" class="hidden min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#ff4d67] text-white text-[10px] font-bold flex items-center justify-center leading-none">0</span>
        </a>

        <a href="./edit_profile.html" class="${navLinkCls(page === 'edit_profile')}" style="${navLinkStyle(page === 'edit_profile')}">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-user-pen w-4 text-center text-[13.5px]"></i>
            <span class="truncate">تعديل الملف الشخصي</span>
          </span>
        </a>

        <a id="leqaaAdminLink" href="./admin.html"
           class="${!userRank.isStaff ? 'hidden' : ''} w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[12.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 mt-1 no-underline transition">
          <span class="flex items-center gap-2.5 truncate">
            <i class="fa-solid fa-screwdriver-wrench w-4 text-center text-[13.5px]"></i>
            <span id="leqaaAdminLinkLabel" class="truncate">لوحة تحكم المدير</span>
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
          await window.LaqaaFB.setOffline(u.uid);
          await window.LaqaaFB.signOut(window.LaqaaFB.auth);
          clearUserListeners();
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
    Laqaa.updateBadges(Laqaa._counts);
    Laqaa.updateOnlineCount(Laqaa._onlineCount);

    if (window.LaqaaFB) {
      startGlobalUsersListener();
      if (window.LaqaaFB.authReady) {
        bindAuthListeners(window.LaqaaFB.currentUser, window.LaqaaFB.currentProfile);
      }
    }
  });
})();
