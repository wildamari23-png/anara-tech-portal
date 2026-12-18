/* ==========================================================================
   ANARA TECH — Portal Aplikasi
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'anara_tech_portal_data';
  const LEGACY_STORAGE_KEYS = [
    'anara_tech_portal_config_v2',
    'anara_tech_portal_config_v1',
    'anara_tech_portal_config_v3'
  ];
  const UNSYNCED_KEY = 'anara_tech_portal_unsynced';

  let deferredInstallPrompt = null;
  let isStandaloneInstalled =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  let svgLogoCounter = 0;

  function createDefaultSvgLogo() {
    const gid = `anaraGrad_${++svgLogoCounter}`;
    return `
      <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Logo ANARA TECH">
        <defs>
          <linearGradient id="${gid}" x1="10" y1="10" x2="110" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#19B5A5"/>
            <stop offset="100%" stop-color="#0EA5E9"/>
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="26" fill="url(#${gid})"/>
        <path d="M60 24L92 92H77.2L70.4 76.5H49.6L42.8 92H28L60 24Z" fill="#FFFFFF"/>
        <path d="M60 45.5L54 64H66L60 45.5Z" fill="#14A8B8"/>
        <circle cx="92" cy="28" r="6" fill="#FDE68A"/>
      </svg>
    `;
  }

  const FALLBACK_CONFIG = {
    configVersion: 2,
    branding: {
      name: 'ANARA TECH',
      tagline: 'Portal Aplikasi Saya',
      logo: ''
    },
    categories: [
      { id: 'apps-klien', name: 'Apps Klien', icon: '⚡' },
      { id: 'aplikasi-kerja', name: 'Aplikasi Kerja', icon: '💼' }
    ],
    apps: [
      {
        id: 'app-lebang',
        name: 'Presensi Lebang',
        url: 'https://presensi-lebang.anara-id.workers.dev/',
        category: 'apps-klien',
        desc: 'Presensi Puskesmas Lebang.',
        logo: 'https://presensi-lebang.anara-id.workers.dev/icon.svg',
        accent: '#19B5A5',
        openMode: '_blank'
      },
      {
        id: 'app-labkesda',
        name: 'Labkesda Sintang',
        url: 'https://presensi-labkesda-sintang.anara-id.workers.dev/',
        category: 'apps-klien',
        desc: 'Presensi Labkesda Kabupaten Sintang.',
        logo: 'https://presensi-labkesda-sintang.anara-id.workers.dev/icon.svg',
        accent: '#0EA5E9',
        openMode: '_blank'
      },
      {
        id: 'app-darajuanti',
        name: 'Presensi Dara Juanti',
        url: 'https://bersamakita2020-max.github.io/presensi-darajuanti/#/login',
        category: 'apps-klien',
        desc: 'Presensi Puskesmas Dara Juanti.',
        logo: 'https://bersamakita2020-max.github.io/presensi-darajuanti/icons/apple-touch-icon.png',
        accent: '#6366F1',
        openMode: '_blank'
      },
      {
        id: 'app-jangkara',
        name: 'Jangkara',
        url: 'https://jangkara-puskesmas-tanjung-puri.anara-id.workers.dev/',
        category: 'aplikasi-kerja',
        desc: 'JANGKARA — UPTD Puskesmas Tanjung Puri, Kab. Sintang.',
        logo: 'https://jangkara-puskesmas-tanjung-puri.anara-id.workers.dev/icons/jangkara-icon.svg',
        accent: '#10B981',
        openMode: '_blank'
      },
      {
        id: 'app-sipblud',
        name: 'SIP-BLUD',
        url: 'https://sip-blud-tanjung-puri.anara-id.workers.dev/',
        category: 'aplikasi-kerja',
        desc: 'SIP-BLUD · UPTD Puskesmas Tanjung Puri.',
        logo: 'https://sip-blud-tanjung-puri.anara-id.workers.dev/assets/logo-puskesmas.png',
        accent: '#F97316',
        openMode: '_blank'
      },
      {
        id: 'app-presensitjp',
        name: 'Presensi TJP',
        url: 'https://presensi-tjp.anara-id.workers.dev/',
        category: 'aplikasi-kerja',
        desc: 'Presensi Digital UPTD Puskesmas Tanjung Puri.',
        logo: 'https://presensi-tjp.anara-id.workers.dev/icon-192.png',
        accent: '#19B5A5',
        openMode: '_blank'
      }
    ]
  };

  let state = {
    config: structuredClone(FALLBACK_CONFIG),
    activeCategory: 'all',
    searchQuery: '',
    compactMode: false,
    tempAppLogo: ''
  };

  /* 1. Anti-Zoom di HP */
  function initMobileZoomLock() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    document.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches && e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    let lastTouchEnd = 0;
    document.addEventListener(
      'touchend',
      (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
          e.preventDefault();
        }
        lastTouchEnd = now;
      },
      { passive: false }
    );

    document.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }

  /* 2. Muat & Simpan Data */
  async function loadConfig() {
    let remoteConfig = null;
    try {
      const res = await fetch('./config.json', { cache: 'no-store' });
      if (res.ok) {
        remoteConfig = await res.json();
      }
    } catch (_) {}

    const remoteVer = Number(remoteConfig?.configVersion || 0);

    // 1. Cek penyimpanan permanen terlebih dahulu
    const primaryRaw = localStorage.getItem(STORAGE_KEY);
    if (primaryRaw) {
      try {
        const parsed = JSON.parse(primaryRaw);
        const localVer = Number(parsed?.configVersion || 0);
        // Jika GitHub punya configVersion lebih baru, sinkronkan ke config permanen GitHub
        if (parsed && Array.isArray(parsed.apps) && Array.isArray(parsed.categories) && localVer >= remoteVer) {
          state.config = parsed;
          updateUnsyncedIndicator();
          return;
        }
      } catch (_) {}
    }

    // 2. Gunakan config.json resmi dari GitHub (permanen di semua perangkat)
    const baseConfig = remoteConfig || structuredClone(FALLBACK_CONFIG);
    state.config = baseConfig;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(baseConfig));
      localStorage.removeItem(UNSYNCED_KEY);
    } catch (_) {}
    updateUnsyncedIndicator();
  }

  function saveConfig(markUnsynced = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.config));
      if (markUnsynced) {
        localStorage.setItem(UNSYNCED_KEY, '1');
      } else {
        localStorage.removeItem(UNSYNCED_KEY);
      }
      updateUnsyncedIndicator();
    } catch (_) {
      showToast('⚠️ Penyimpanan penuh, coba pakai gambar logo yang lebih kecil.', 3800);
    }
  }

  function updateUnsyncedIndicator() {
    const dot = document.getElementById('unsynced-dot');
    if (!dot) return;
    dot.classList.toggle('visible', localStorage.getItem(UNSYNCED_KEY) === '1');
  }

  /* 3. Splash Intro, Jam & JARVIS Voice Engine */
  let jarvisHasGreeted = false;
  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playJarvisChime(type = 'boot') {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (type === 'boot') {
        // Futuristic Jarvis power-up chord (C5 -> G5 -> C6)
        const freqs = [523.25, 783.99, 1046.5];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(f * 0.92, now + idx * 0.08);
          osc.frequency.exponentialRampToValueAtTime(f, now + idx * 0.08 + 0.14);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.065, now + idx * 0.08 + 0.06);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.55);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.08);
          osc.stop(now + idx * 0.08 + 0.6);
        });
      } else if (type === 'click') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(720, now);
        osc.frequency.exponentialRampToValueAtTime(1080, now + 0.07);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'launch') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      }
    } catch (_) {}
  }

  function pickVoice(langPrefix, preferMale = false) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const matching = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()));
    if (matching.length === 0) return null;
    if (preferMale) {
      const maleHint = matching.find((v) =>
        /male|george|daniel|ryan|arthur|david|guy|uk english male/i.test(v.name)
      );
      if (maleHint) return maleHint;
    }
    return matching[0];
  }

  function speakJarvisWelcome(fromUserGesture = false) {
    const btn = document.getElementById('btn-jarvis-voice');
    const banner = document.getElementById('jarvis-banner');

    if (fromUserGesture) {
      banner?.classList.add('hidden');
    }

    playJarvisChime('boot');

    if (!('speechSynthesis' in window)) {
      jarvisHasGreeted = true;
      banner?.classList.add('hidden');
      return;
    }

    try {
      window.speechSynthesis.cancel();

      const u1 = new SpeechSynthesisUtterance('Welcome Sir Wilda, all setup.');
      const enVoice = pickVoice('en-GB', true) || pickVoice('en-US', true) || pickVoice('en', true);
      if (enVoice) u1.voice = enVoice;
      u1.lang = enVoice?.lang || 'en-GB';
      u1.pitch = 0.85;
      u1.rate = 0.96;
      u1.volume = 1;

      const u2 = new SpeechSynthesisUtterance('Silahkan akses aplikasi Anda.');
      const idVoice = pickVoice('id', false);
      if (idVoice) u2.voice = idVoice;
      u2.lang = idVoice?.lang || 'id-ID';
      u2.pitch = 0.92;
      u2.rate = 0.98;
      u2.volume = 1;

      let started = false;

      u1.onstart = () => {
        started = true;
        jarvisHasGreeted = true;
        btn?.classList.add('speaking');
        banner?.classList.add('hidden');
      };

      u2.onend = () => {
        btn?.classList.remove('speaking');
      };

      u2.onerror = () => {
        btn?.classList.remove('speaking');
      };

      u1.onerror = () => {
        btn?.classList.remove('speaking');
      };

      window.speechSynthesis.speak(u1);
      window.speechSynthesis.speak(u2);

      // Jika browser memblokir autoplay sebelum ada ketukan, tampilkan banner JARVIS & otomatis bunyi di ketukan pertama
      if (!fromUserGesture) {
        setTimeout(() => {
          if (!started && !jarvisHasGreeted) {
            banner?.classList.remove('hidden');
            const unlockOnce = () => {
              document.removeEventListener('pointerdown', unlockOnce);
              document.removeEventListener('keydown', unlockOnce);
              if (!jarvisHasGreeted) {
                speakJarvisWelcome(true);
              }
            };
            document.addEventListener('pointerdown', unlockOnce, { once: true });
            document.addEventListener('keydown', unlockOnce, { once: true });
          }
        }, 650);
      }
    } catch (_) {}
  }

  function runSplashIntro() {
    const bar = document.getElementById('splash-progress-bar');
    const splash = document.getElementById('splash-screen');

    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    requestAnimationFrame(() => {
      if (bar) bar.style.width = '100%';
    });

    setTimeout(() => {
      if (splash) splash.classList.add('fade-out');
      document.body.classList.remove('is-loading');
      document.body.classList.add('portal-ready');
      setTimeout(() => {
        if (splash) splash.style.display = 'none';
        positionCategoryIndicator();
        speakJarvisWelcome(false);
      }, 620);
    }, 1100);
  }

  function initClockAndGreeting() {
    const clockEl = document.getElementById('clock-time');
    const greetEl = document.getElementById('hero-greeting');

    const update = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      if (clockEl) clockEl.textContent = `${hh}:${mm}`;

      const h = now.getHours();
      let greet = 'Halo, Selamat Malam!';
      if (h >= 4 && h < 11) greet = 'Halo, Selamat Pagi!';
      else if (h >= 11 && h < 15) greet = 'Halo, Selamat Siang!';
      else if (h >= 15 && h < 18) greet = 'Halo, Selamat Sore!';

      if (greetEl) greetEl.textContent = greet;
    };

    update();
    setInterval(update, 15000);
  }

  /* 4. Branding & Logo Utama */
  function renderLogoInto(container, logoValue) {
    if (!container) return;
    if (logoValue && (logoValue.startsWith('data:image') || logoValue.startsWith('http') || logoValue.startsWith('./') || logoValue.startsWith('assets/'))) {
      container.innerHTML = `<img src="${escapeAttr(logoValue)}" alt="Logo" loading="eager" />`;
    } else {
      container.innerHTML = createDefaultSvgLogo();
    }
  }

  function renderBranding() {
    const { name, tagline, logo } = state.config.branding;
    const brandName = name || 'ANARA TECH';
    const brandTagline = tagline || 'Portal Aplikasi Saya';

    document.title = `${brandName} — Portal Aplikasi`;

    ['splash-brand-name', 'nav-brand-name', 'hero-brand-title', 'showcase-brand-name', 'footer-brand-name'].forEach(
      (id) => {
        const el = document.getElementById(id);
        if (el) el.textContent = brandName;
      }
    );

    const splashTag = document.getElementById('splash-tagline');
    if (splashTag) splashTag.textContent = brandTagline;

    ['splash-logo-container', 'nav-logo-container', 'hero-logo-container', 'footer-logo-container', 'main-logo-preview'].forEach(
      (id) => {
        renderLogoInto(document.getElementById(id), logo);
      }
    );

    const nameInput = document.getElementById('portal-name-input');
    const tagInput = document.getElementById('portal-tagline-input');
    if (nameInput) nameInput.value = brandName;
    if (tagInput) tagInput.value = brandTagline;
  }

  /* 5. Kategori & Indikator Geser */
  function renderCategories() {
    const tabsWrap = document.getElementById('category-tabs');
    if (!tabsWrap) return;

    const apps = state.config.apps;
    const cats = state.config.categories;

    tabsWrap.innerHTML = `<div class="dock-cat-indicator" id="category-indicator"></div>`;

    const allList = [{ id: 'all', name: 'Semua', icon: '🌐' }, ...cats];

    allList.forEach((cat) => {
      const count = cat.id === 'all' ? apps.length : apps.filter((a) => a.category === cat.id).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-pill ripple-target${state.activeCategory === cat.id ? ' active' : ''}`;
      btn.dataset.cat = cat.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', state.activeCategory === cat.id ? 'true' : 'false');
      btn.innerHTML = `<span>${escapeHtml(cat.icon || '📁')}</span><span>${escapeHtml(cat.name)}</span><span class="cat-count">${count}</span>`;

      btn.addEventListener('click', (e) => {
        createRipple(e, btn);
        if (state.activeCategory === cat.id) return;
        playJarvisChime('click');
        state.activeCategory = cat.id;
        renderCategories();
        renderApps();
        const label = cat.id === 'all' ? 'Semua Aplikasi' : cat.name;
        showToast(`${cat.icon || '📂'} Menampilkan: ${label}`, 1600);
      });

      tabsWrap.appendChild(btn);
    });

    const statApps = document.getElementById('stat-total-apps');
    const statCats = document.getElementById('stat-total-cats');
    if (statApps) statApps.textContent = apps.length;
    if (statCats) statCats.textContent = cats.length;

    const select = document.getElementById('app-category');
    if (select) {
      const prev = select.value;
      select.innerHTML = cats
        .map((c) => `<option value="${escapeAttr(c.id)}">${escapeHtml(c.icon)} ${escapeHtml(c.name)}</option>`)
        .join('');
      if (prev && cats.some((c) => c.id === prev)) {
        select.value = prev;
      }
    }

    requestAnimationFrame(positionCategoryIndicator);
  }

  function positionCategoryIndicator() {
    const indicator = document.getElementById('category-indicator');
    const activeBtn = document.querySelector('#category-tabs .cat-pill.active');
    if (!indicator || !activeBtn) return;

    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
  }

  /* 6. Smart Real-Logo Loader (Membaca Logo Asli dari Link + Anti Globe Abu-abu) */
  const resolvedLogoCache = new Map();

  function buildCandidateFavicons(rawUrl) {
    if (!rawUrl || !rawUrl.trim()) return [];
    try {
      const normalized = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
      const u = new URL(normalized);
      if (!u.hostname || !u.hostname.includes('.')) return [];

      const origin = u.origin;
      const pathParts = u.pathname.split('/').filter(Boolean);
      const baseDir =
        pathParts.length > 0 && !pathParts[0].includes('.')
          ? `${origin}/${pathParts[0]}`
          : origin;

      const list = [];
      if (baseDir !== origin) {
        list.push(
          { url: `${baseDir}/icon.svg`, isGoogle: false },
          { url: `${baseDir}/icons/apple-touch-icon.png`, isGoogle: false },
          { url: `${baseDir}/icons/favicon.png`, isGoogle: false },
          { url: `${baseDir}/apple-touch-icon.png`, isGoogle: false },
          { url: `${baseDir}/icon-192.png`, isGoogle: false },
          { url: `${baseDir}/logo.png`, isGoogle: false },
          { url: `${baseDir}/favicon.png`, isGoogle: false },
          { url: `${baseDir}/favicon.svg`, isGoogle: false },
          { url: `${baseDir}/favicon.ico`, isGoogle: false }
        );
      }

      list.push(
        { url: `${origin}/icon.svg`, isGoogle: false },
        { url: `${origin}/icons/apple-touch-icon.png`, isGoogle: false },
        { url: `${origin}/icons/favicon.png`, isGoogle: false },
        { url: `${origin}/apple-touch-icon.png`, isGoogle: false },
        { url: `${origin}/icon-192.png`, isGoogle: false },
        { url: `${origin}/logo.png`, isGoogle: false },
        { url: `${origin}/favicon.png`, isGoogle: false },
        { url: `${origin}/favicon.svg`, isGoogle: false },
        { url: `${origin}/favicon.ico`, isGoogle: false },
        { url: `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(normalized)}&sz=128`, isGoogle: true },
        { url: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(u.hostname)}.ico`, isGoogle: false }
      );
      return list;
    } catch (_) {
      return [];
    }
  }

  function probeImage(candidate) {
    return new Promise((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => {
        img.onload = img.onerror = null;
        resolve(null);
      }, 3200);

      img.onload = () => {
        clearTimeout(timer);
        // Tolak globe generik Google (16x16 saat diminta 128px)
        if (candidate.isGoogle && img.naturalWidth <= 16 && img.naturalHeight <= 16) {
          resolve(null);
          return;
        }
        if (img.naturalWidth > 0) {
          resolve(candidate.url);
        } else {
          resolve(null);
        }
      };

      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };

      img.src = candidate.url;
    });
  }

  async function resolveSmartLogo(rawUrl) {
    const key = (rawUrl || '').trim();
    if (!key) return null;
    if (resolvedLogoCache.has(key)) return resolvedLogoCache.get(key);

    const candidates = buildCandidateFavicons(key);
    if (candidates.length === 0) {
      resolvedLogoCache.set(key, null);
      return null;
    }

    // Uji semua kandidat paralel lalu ambil prioritas tertinggi yang berhasil
    const results = await Promise.all(candidates.map((c) => probeImage(c)));
    const winner = results.find(Boolean) || null;
    resolvedLogoCache.set(key, winner);
    return winner;
  }

  function getMonogram(name) {
    const words = (name || 'AP').trim().split(/[\s\-_]+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return (words[0] || 'AP').slice(0, 2).toUpperCase();
  }

  function buildAppLogoMarkup(app) {
    const logo = (app.logo || '').trim();
    const mono = escapeHtml(getMonogram(app.name));
    const accent = escapeAttr(app.accent || '#19B5A5');

    // 1. Jika user upload / isi URL gambar custom
    if (logo && (logo.startsWith('data:image') || logo.startsWith('http://') || logo.startsWith('https://') || logo.startsWith('./') || logo.startsWith('assets/'))) {
      return `<img src="${escapeAttr(logo)}" alt="${escapeAttr(app.name)}" loading="lazy" onerror="this.outerHTML='<span class=app-logo-monogram-badge style=--accent:${accent}>${mono}</span>'" />`;
    }

    // 2. Jika user isi emoji manual
    if (logo) {
      return `<span>${escapeHtml(logo)}</span>`;
    }

    // 3. Jika sudah ada di cache smart-logo, tampilkan langsung
    const cached = resolvedLogoCache.get((app.url || '').trim());
    if (cached) {
      return `<img class="auto-favicon" src="${escapeAttr(cached)}" alt="${escapeAttr(app.name)}" />`;
    }

    // 4. Tampilkan monogram gradasi cerah sambil mendeteksi logo asli dari link secara async
    return `<span class="app-logo-monogram-badge" data-auto-logo-url="${escapeAttr(app.url || '')}" data-app-name="${escapeAttr(app.name)}" style="--accent:${accent}">${mono}</span>`;
  }

  function hydrateSmartLogos(rootEl) {
    if (!rootEl) return;
    const placeholders = rootEl.querySelectorAll('[data-auto-logo-url]');
    placeholders.forEach((el) => {
      const url = el.getAttribute('data-auto-logo-url');
      const name = el.getAttribute('data-app-name') || 'App';
      if (!url) return;
      resolveSmartLogo(url).then((logoUrl) => {
        if (logoUrl && el.isConnected) {
          el.outerHTML = `<img class="auto-favicon" src="${escapeAttr(logoUrl)}" alt="${escapeAttr(name)}" />`;
        }
      });
    });
  }

  function extractHost(url) {
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./, '');
    } catch (_) {
      return url;
    }
  }

  function renderApps() {
    const emptyState = document.getElementById('empty-state');
    const q = state.searchQuery.trim().toLowerCase();
    const catMap = Object.fromEntries(state.config.categories.map((c) => [c.id, c]));

    const filtered = state.config.apps.filter((app) => {
      const matchCat = state.activeCategory === 'all' || app.category === state.activeCategory;
      if (!matchCat) return false;
      if (!q) return true;
      const catName = (catMap[app.category]?.name || '').toLowerCase();
      return (
        app.name.toLowerCase().includes(q) ||
        (app.desc || '').toLowerCase().includes(q) ||
        app.url.toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });

    if (filtered.length === 0) {
      emptyState?.classList.remove('hidden');
      renderHeroDock([]);
      return;
    }

    emptyState?.classList.add('hidden');
    renderHeroDock(filtered);
  }

  function renderHeroDock(filteredApps) {
    const dockGrid = document.getElementById('hero-dock-grid');
    const dockCount = document.getElementById('dock-apps-count');
    if (!dockGrid) return;

    const list = Array.isArray(filteredApps) ? filteredApps : state.config.apps;
    if (dockCount) dockCount.textContent = `${list.length} App`;

    dockGrid.innerHTML = '';

    list.forEach((app, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-app-btn ripple-target';
      btn.style.setProperty('--i', idx);
      btn.style.setProperty('--accent', app.accent || '#19B5A5');
      btn.title = `${app.name} — ${app.url}`;
      btn.innerHTML = `
        <span class="dock-app-icon">${buildAppLogoMarkup(app)}</span>
        <span class="dock-app-name">${escapeHtml(app.name)}</span>
      `;
      btn.addEventListener('click', (e) => {
        createRipple(e, btn);
        launchApp(app);
      });
      dockGrid.appendChild(btn);
    });

    // Tombol cepat + Tambah di akhir grid ikon kecil
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'dock-app-btn dock-add-btn ripple-target';
    addBtn.style.setProperty('--i', list.length);
    addBtn.title = 'Tambah aplikasi baru';
    addBtn.innerHTML = `
      <span class="dock-app-icon">+</span>
      <span class="dock-app-name">Tambah</span>
    `;
    addBtn.addEventListener('click', () => openSetupModal('apps'));
    dockGrid.appendChild(addBtn);

    hydrateSmartLogos(dockGrid);
  }

  function launchApp(app) {
    playJarvisChime('launch');
    const overlay = document.getElementById('launch-overlay');
    const iconEl = document.getElementById('launch-app-icon');
    const nameEl = document.getElementById('launch-app-name');
    const urlEl = document.getElementById('launch-app-url');

    if (iconEl) {
      iconEl.innerHTML = buildAppLogoMarkup(app);
      hydrateSmartLogos(iconEl);
    }
    if (nameEl) nameEl.textContent = `Lagi buka ${app.name}...`;
    if (urlEl) urlEl.textContent = app.url;

    overlay?.classList.add('active');

    setTimeout(() => {
      const target = app.openMode === '_self' ? '_self' : '_blank';
      if (target === '_blank') {
        window.open(app.url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = app.url;
      }
      setTimeout(() => {
        overlay?.classList.remove('active');
      }, 260);
    }, 520);
  }

  function attachDesktopTilt(el) {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.transform = `translateY(-6px) perspective(700px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg)`;
    });
    el.addEventListener('mouseleave', () => {
      el.style.transform = '';
    });
  }

  /* 7. Modal Atur Portal */
  function openSetupModal(tabName = 'apps') {
    const modal = document.getElementById('setup-modal');
    if (!modal) return;
    switchModalTab(tabName);
    renderManagedLists();
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function closeSetupModal() {
    const modal = document.getElementById('setup-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function switchModalTab(tabName) {
    document.querySelectorAll('.modal-tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab-${tabName}`);
    });
  }

  function updateAppLogoPreview(logoVal) {
    const preview = document.getElementById('app-logo-preview');
    const statusBadge = document.getElementById('app-logo-status');
    const urlVal = document.getElementById('app-url')?.value.trim() || '';
    const nameVal = document.getElementById('app-name')?.value.trim() || 'App';
    const accentVal = document.getElementById('app-accent')?.value || '#19B5A5';
    if (!preview) return;

    if (logoVal && (logoVal.startsWith('data:image') || logoVal.startsWith('http') || logoVal.startsWith('./'))) {
      preview.innerHTML = `<img src="${escapeAttr(logoVal)}" alt="Preview Logo" />`;
      if (statusBadge) statusBadge.textContent = '✨ Logo custom';
    } else if (logoVal) {
      preview.innerHTML = `<span>${escapeHtml(logoVal)}</span>`;
      if (statusBadge) statusBadge.textContent = '✨ Ikon custom';
    } else if (urlVal) {
      const mono = escapeHtml(getMonogram(nameVal));
      preview.innerHTML = `<span class="app-logo-monogram-badge" style="--accent:${escapeAttr(accentVal)}">${mono}</span>`;
      if (statusBadge) statusBadge.textContent = '⏳ Membaca logo link...';
      resolveSmartLogo(urlVal).then((logoUrl) => {
        if (state.tempAppLogo) return;
        if (logoUrl) {
          preview.innerHTML = `<img style="width:72%;height:72%;object-fit:contain;border-radius:8px;" src="${escapeAttr(logoUrl)}" alt="Logo Link" />`;
          if (statusBadge) statusBadge.textContent = '⚡ Logo ditemukan dari link';
        } else {
          if (statusBadge) statusBadge.textContent = '🎨 Ikon inisial otomatis';
        }
      });
    } else {
      preview.innerHTML = `<span>🌐</span>`;
      if (statusBadge) statusBadge.textContent = '⚡ Otomatis dari link';
    }
    preview.classList.remove('pop');
    void preview.offsetWidth;
    preview.classList.add('pop');
  }

  function resetAppForm() {
    document.getElementById('app-edit-id').value = '';
    document.getElementById('app-name').value = '';
    document.getElementById('app-url').value = '';
    document.getElementById('app-desc').value = '';
    document.getElementById('app-logo-url').value = '';
    document.getElementById('app-logo-file').value = '';
    document.getElementById('app-open-mode').value = '_blank';
    document.getElementById('app-form-title').textContent = 'Tambah Aplikasi Baru';
    document.getElementById('btn-save-app').textContent = 'Simpan Aplikasi';
    document.getElementById('btn-cancel-edit').classList.add('hidden');
    state.tempAppLogo = '';
    setAccentSwatch('#19B5A5');
    updateAppLogoPreview('');
  }

  function setAccentSwatch(color) {
    document.getElementById('app-accent').value = color;
    document.querySelectorAll('#app-accent-swatches .swatch').forEach((sw) => {
      sw.classList.toggle('active', sw.dataset.color.toLowerCase() === color.toLowerCase());
    });
  }

  function populateEditApp(app) {
    document.getElementById('app-edit-id').value = app.id;
    document.getElementById('app-name').value = app.name;
    document.getElementById('app-category').value = app.category;
    document.getElementById('app-url').value = app.url;
    document.getElementById('app-desc').value = app.desc || '';
    document.getElementById('app-open-mode').value = app.openMode || '_blank';
    state.tempAppLogo = app.logo || '';
    document.getElementById('app-logo-url').value = app.logo && !app.logo.startsWith('data:image') ? app.logo : '';
    setAccentSwatch(app.accent || '#19B5A5');
    updateAppLogoPreview(app.logo || '');

    document.getElementById('app-form-title').textContent = `Edit: ${app.name}`;
    document.getElementById('btn-save-app').textContent = 'Simpan Perubahan';
    document.getElementById('btn-cancel-edit').classList.remove('hidden');

    document.querySelector('.modal-body')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderManagedLists() {
    const appsList = document.getElementById('managed-apps-list');
    const appsCount = document.getElementById('managed-apps-count');
    const catMap = Object.fromEntries(state.config.categories.map((c) => [c.id, c]));

    if (appsCount) appsCount.textContent = `${state.config.apps.length} item`;
    if (appsList) {
      appsList.innerHTML = '';
      state.config.apps.forEach((app, index) => {
        const item = document.createElement('div');
        item.className = 'managed-item';
        item.innerHTML = `
          <div class="managed-item-left">
            <div class="managed-thumb">${buildAppLogoMarkup(app)}</div>
            <div class="managed-info">
              <strong>${escapeHtml(app.name)}</strong>
              <span>${escapeHtml(catMap[app.category]?.name || 'Umum')} • ${escapeHtml(extractHost(app.url))}</span>
            </div>
          </div>
          <div class="managed-actions">
            <button type="button" class="btn-mini" data-act="up" title="Geser ke atas" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn-mini" data-act="down" title="Geser ke bawah" ${index === state.config.apps.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn-mini" data-act="edit" title="Edit">✏️</button>
            <button type="button" class="btn-mini danger" data-act="delete" title="Hapus">🗑️</button>
          </div>
        `;

        item.querySelector('[data-act="up"]')?.addEventListener('click', () => {
          if (index === 0) return;
          const arr = state.config.apps;
          [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
          saveConfig();
          renderAll();
          showToast('↕️ Urutan aplikasi digeser', 1500);
        });

        item.querySelector('[data-act="down"]')?.addEventListener('click', () => {
          const arr = state.config.apps;
          if (index >= arr.length - 1) return;
          [arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
          saveConfig();
          renderAll();
          showToast('↕️ Urutan aplikasi digeser', 1500);
        });

        item.querySelector('[data-act="edit"]')?.addEventListener('click', () => {
          populateEditApp(app);
          showToast(`✏️ Lagi edit ${app.name}`, 1600);
        });

        item.querySelector('[data-act="delete"]')?.addEventListener('click', () => {
          state.config.apps = state.config.apps.filter((a) => a.id !== app.id);
          saveConfig();
          renderAll();
          showToast(`🗑️ ${app.name} dihapus`, 2200);
        });

        appsList.appendChild(item);
      });
      hydrateSmartLogos(appsList);
    }

    const catsList = document.getElementById('managed-cats-list');
    const catsCount = document.getElementById('managed-cats-count');
    if (catsCount) catsCount.textContent = `${state.config.categories.length} kategori`;

    if (catsList) {
      catsList.innerHTML = '';
      state.config.categories.forEach((cat) => {
        const count = state.config.apps.filter((a) => a.category === cat.id).length;
        const item = document.createElement('div');
        item.className = 'managed-item';
        item.innerHTML = `
          <div class="managed-item-left">
            <div class="managed-thumb">${escapeHtml(cat.icon || '📁')}</div>
            <div class="managed-info">
              <strong>${escapeHtml(cat.name)}</strong>
              <span>${count} aplikasi</span>
            </div>
          </div>
          <div class="managed-actions">
            <button type="button" class="btn-mini danger" data-act="del-cat" title="Hapus kategori">🗑️</button>
          </div>
        `;

        item.querySelector('[data-act="del-cat"]')?.addEventListener('click', () => {
          if (state.config.categories.length <= 1) {
            showToast('⚠️ Minimal harus ada 1 kategori ya.', 2400);
            return;
          }
          state.config.categories = state.config.categories.filter((c) => c.id !== cat.id);
          const fallbackCatId = state.config.categories[0].id;
          state.config.apps.forEach((a) => {
            if (a.category === cat.id) a.category = fallbackCatId;
          });
          if (state.activeCategory === cat.id) state.activeCategory = 'all';
          saveConfig();
          renderAll();
          showToast(`🗑️ Kategori "${cat.name}" dihapus`, 2200);
        });

        catsList.appendChild(item);
      });
    }
  }

  /* 8. Kompresi Gambar Logo */
  function compressImageFile(file, maxSize = 256) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let { width, height } = img;
          if (width > height && width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png', 0.9));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* 9. Export / Copy GitHub config.json */
  function exportConfigFile() {
    const json = JSON.stringify(state.config, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    localStorage.removeItem(UNSYNCED_KEY);
    updateUnsyncedIndicator();
    showToast('✅ config.json terunduh! Tinggal upload ke GitHub.', 3400);
  }

  async function copyConfigJson() {
    const json = JSON.stringify(state.config, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      showToast('📋 JSON sudah disalin!', 2400);
    } catch (_) {
      showToast('⚠️ Gagal salin otomatis, pakai tombol Download aja.', 2600);
    }
  }

  /* 10. Ripple & Toast */
  function createRipple(event, target) {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'ripple-wave';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;

    const clientX = event?.clientX ?? rect.left + rect.width / 2;
    const clientY = event?.clientY ?? rect.top + rect.height / 2;
    ripple.style.left = `${clientX - rect.left - size / 2}px`;
    ripple.style.top = `${clientY - rect.top - size / 2}px`;

    target.appendChild(ripple);
    setTimeout(() => ripple.remove(), 580);
  }

  function showToast(message, duration = 2500) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);

    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 280);
    }, duration);
  }

  /* 11. Helpers & Events */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  function renderAll() {
    renderBranding();
    renderCategories();
    renderApps();
    renderManagedLists();
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target.closest('.ripple-target');
      if (target && !target.classList.contains('app-card') && !target.classList.contains('cat-pill')) {
        createRipple(e, target);
      }
    });

    window.addEventListener(
      'scroll',
      () => {
        document.getElementById('navbar')?.classList.toggle('scrolled', window.scrollY > 18);
      },
      { passive: true }
    );

    window.addEventListener('resize', positionCategoryIndicator);

    document.getElementById('btn-view-toggle')?.addEventListener('click', () => {
      state.compactMode = !state.compactMode;
      renderApps();
      showToast(state.compactMode ? '🔲 Tampilan ringkas aktif' : '🗂️ Tampilan lengkap aktif', 1800);
    });

    // Tombol JARVIS Voice Replay & Banner
    document.getElementById('btn-jarvis-voice')?.addEventListener('click', () => {
      speakJarvisWelcome(true);
      showToast('🎙️ JARVIS: Welcome Sir Wilda, all setup.', 2600);
    });
    document.getElementById('jarvis-banner')?.addEventListener('click', () => {
      speakJarvisWelcome(true);
    });

    document.getElementById('btn-open-setup')?.addEventListener('click', () => openSetupModal('apps'));
    document.getElementById('btn-dock-manage')?.addEventListener('click', () => openSetupModal('apps'));
    document.getElementById('btn-quick-add-app')?.addEventListener('click', () => openSetupModal('apps'));
    document.getElementById('btn-empty-add')?.addEventListener('click', () => openSetupModal('apps'));
    document.getElementById('btn-footer-setup')?.addEventListener('click', () => openSetupModal('apps'));
    document.getElementById('btn-footer-export')?.addEventListener('click', exportConfigFile);
    document.getElementById('btn-close-setup')?.addEventListener('click', closeSetupModal);

    document.getElementById('setup-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'setup-modal') closeSetupModal();
    });

    // Tombol Pasang di Perangkat (PWA)
    ['btn-install-nav', 'btn-install-hero', 'btn-install-footer'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', handleInstallClick);
    });

    document.getElementById('btn-close-install')?.addEventListener('click', closeInstallModal);
    document.getElementById('btn-install-ok')?.addEventListener('click', closeInstallModal);
    document.getElementById('install-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'install-modal') closeInstallModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSetupModal();
        closeInstallModal();
      }
    });

    document.querySelectorAll('.modal-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchModalTab(tab.dataset.tab));
    });

    const searchInput = document.getElementById('search-input');
    const searchClear = document.getElementById('search-clear');
    searchInput?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      searchClear?.classList.toggle('visible', state.searchQuery.length > 0);
      renderApps();
    });

    searchClear?.addEventListener('click', () => {
      state.searchQuery = '';
      if (searchInput) searchInput.value = '';
      searchClear.classList.remove('visible');
      renderApps();
      searchInput?.focus();
    });

    document.querySelectorAll('#app-accent-swatches .swatch').forEach((sw) => {
      sw.addEventListener('click', () => setAccentSwatch(sw.dataset.color));
    });

    // Live auto-logo preview saat ketik/tempel Link Aplikasi
    let urlLogoTimer = null;
    document.getElementById('app-url')?.addEventListener('input', () => {
      if (state.tempAppLogo) return;
      clearTimeout(urlLogoTimer);
      urlLogoTimer = setTimeout(() => {
        updateAppLogoPreview('');
      }, 280);
    });

    document.getElementById('app-logo-url')?.addEventListener('input', (e) => {
      state.tempAppLogo = e.target.value.trim();
      updateAppLogoPreview(state.tempAppLogo);
    });

    document.getElementById('app-logo-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 220);
        state.tempAppLogo = dataUrl;
        document.getElementById('app-logo-url').value = '';
        updateAppLogoPreview(dataUrl);
        showToast('🖼️ Logo aplikasi udah siap!', 2000);
      } catch (_) {
        showToast('⚠️ Gagal baca file gambarnya.', 2400);
      }
    });

    document.getElementById('btn-clear-app-logo')?.addEventListener('click', () => {
      state.tempAppLogo = '';
      document.getElementById('app-logo-url').value = '';
      document.getElementById('app-logo-file').value = '';
      updateAppLogoPreview('');
    });

    document.getElementById('btn-cancel-edit')?.addEventListener('click', resetAppForm);

    document.getElementById('app-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = document.getElementById('app-edit-id').value;
      const name = document.getElementById('app-name').value.trim();
      let url = document.getElementById('app-url').value.trim();
      const category = document.getElementById('app-category').value;
      const desc = document.getElementById('app-desc').value.trim();
      const accent = document.getElementById('app-accent').value || '#19B5A5';
      const openMode = document.getElementById('app-open-mode').value || '_blank';

      if (!name || !url) return;
      if (!/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }

      const logo = state.tempAppLogo || document.getElementById('app-logo-url').value.trim();

      if (editId) {
        const idx = state.config.apps.findIndex((a) => a.id === editId);
        if (idx !== -1) {
          state.config.apps[idx] = { id: editId, name, url, category, desc, logo, accent, openMode };
        }
        showToast(`✅ "${name}" udah diupdate!`, 2300);
      } else {
        state.config.apps.push({
          id: `app-${Date.now()}`,
          name,
          url,
          category,
          desc,
          logo,
          accent,
          openMode
        });
        showToast(`🚀 "${name}" berhasil ditambah!`, 2300);
      }

      saveConfig();
      resetAppForm();
      renderAll();
    });

    document.getElementById('cat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const icon = document.getElementById('cat-icon').value.trim() || '📁';
      const name = document.getElementById('cat-name').value.trim();
      if (!name) return;

      const id = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `cat-${Date.now()}`;

      if (state.config.categories.some((c) => c.id === id)) {
        showToast('⚠️ Kategori itu udah ada.', 2200);
        return;
      }

      state.config.categories.push({ id, name, icon });
      document.getElementById('cat-name').value = '';
      saveConfig();
      renderAll();
      showToast(`✨ Kategori "${name}" ditambah!`, 2200);
    });

    document.getElementById('main-logo-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file, 320);
        state.config.branding.logo = dataUrl;
        saveConfig();
        renderBranding();
        const preview = document.getElementById('main-logo-preview');
        preview?.classList.remove('pop');
        void preview?.offsetWidth;
        preview?.classList.add('pop');
        showToast('✨ Logo utama berhasil diganti!', 2500);
      } catch (_) {
        showToast('⚠️ Gagal upload logo utama.', 2400);
      }
    });

    document.getElementById('btn-reset-main-logo')?.addEventListener('click', () => {
      state.config.branding.logo = '';
      document.getElementById('main-logo-file').value = '';
      saveConfig();
      renderBranding();
      showToast('↺ Balik ke logo bawaan ANARA TECH', 2200);
    });

    document.getElementById('btn-save-branding')?.addEventListener('click', () => {
      const name = document.getElementById('portal-name-input').value.trim() || 'ANARA TECH';
      const tagline = document.getElementById('portal-tagline-input').value.trim() || 'Portal Aplikasi Saya';
      state.config.branding.name = name;
      state.config.branding.tagline = tagline;
      saveConfig();
      renderBranding();
      showToast('✅ Nama & logo portal disimpan!', 2200);
    });

    document.getElementById('btn-export-config')?.addEventListener('click', exportConfigFile);
    document.getElementById('btn-copy-config')?.addEventListener('click', copyConfigJson);

    document.getElementById('import-config-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed.apps || !parsed.categories) throw new Error('Invalid');
          state.config = parsed;
          state.activeCategory = 'all';
          saveConfig(false);
          renderAll();
          showToast('✅ config.json berhasil di-import!', 2600);
        } catch (_) {
          showToast('⚠️ File JSON nggak valid.', 2600);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btn-reset-all')?.addEventListener('click', () => {
      if (!confirm('Reset semua aplikasi dan kategori ke pengaturan awal?')) return;
      localStorage.removeItem(STORAGE_KEY);
      LEGACY_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem(UNSYNCED_KEY);
      state.config = structuredClone(FALLBACK_CONFIG);
      state.activeCategory = 'all';
      renderAll();
      updateUnsyncedIndicator();
      showToast('↺ Portal balik ke pengaturan awal.', 2200);
    });
  }

  /* 12. PWA — Pasang di Perangkat */
  function initPWA() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateInstallButtons();
    });

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      isStandaloneInstalled = true;
      updateInstallButtons();
      closeInstallModal();
      showToast('🎉 Portal ANARA TECH berhasil dipasang di perangkat!', 3200);
    });

    updateInstallButtons();
  }

  function updateInstallButtons() {
    const navBtn = document.getElementById('btn-install-nav');
    const heroBtn = document.getElementById('btn-install-hero');
    const footerBtn = document.getElementById('btn-install-footer');

    if (isStandaloneInstalled) {
      if (navBtn) {
        navBtn.classList.add('installed');
        navBtn.innerHTML = '<span>✓</span><span class="install-label">Terpasang</span>';
      }
      if (heroBtn) {
        heroBtn.classList.add('installed');
        heroBtn.innerHTML = '<span>✓ Sudah Terpasang di Perangkat</span>';
      }
      if (footerBtn) {
        footerBtn.textContent = '✓ Sudah Terpasang';
      }
    }
  }

  async function handleInstallClick() {
    if (isStandaloneInstalled) {
      showToast('✅ Portal ini sudah terpasang di perangkat kamu!', 2400);
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        showToast('📲 Lagi memasang portal ke perangkat...', 2600);
      } else {
        showToast('ℹ️ Pemasangan dibatalkan. Bisa coba lagi kapan saja.', 2200);
      }
      deferredInstallPrompt = null;
      return;
    }

    // Jika browser (seperti iOS Safari) tidak punya auto-prompt, tampilkan panduan singkat
    openInstallModal();
  }

  function openInstallModal() {
    const modal = document.getElementById('install-modal');
    if (!modal) return;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
  }

  function closeInstallModal() {
    const modal = document.getElementById('install-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  async function init() {
    initMobileZoomLock();
    initClockAndGreeting();
    initPWA();
    await loadConfig();
    renderAll();
    bindEvents();
    runSplashIntro();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
