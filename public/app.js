(function () {
  const TOKEN_KEY = 'hakawati_admin_token_v1';
  const STICKER_FALLBACK = '/assets/stickers/interactive/21_gift_box.png';
  const REACTIONS = [
    { file: '15_emoji_laugh.png', label: 'ضحك' },
    { file: '16_emoji_clap.png', label: 'تصفيق' },
    { file: '17_emoji_tea_love.png', label: 'حب الشاي' },
    { file: '18_emoji_wow.png', label: 'دهشة' },
    { file: '19_emoji_shush.png', label: 'هدوء' },
    { file: '20_emoji_tea_cup.png', label: 'كأس شاي' }
  ];
  const MEDIA_EXT = {
    png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image',
    mp4: 'video', webm: 'video'
  };

  let adminToken = '';
  try { adminToken = localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { adminToken = ''; }
  let currentCat = 'base';
  let currentWing = 'men';
  let giftsCatalog = [];
  let gameState = null;

  // عنصر مفقود لا يوقف التطبيق: نعيد عنصراً معزولاً بدلاً من null
  const $ = (id) => document.getElementById(id) || document.createElement('div');
  function safe(name, fn) {
    try { return fn(); } catch (err) { if (window.console) console.warn(name, err && err.message); return undefined; }
  }
  function openOverlay(id) { $(id).classList.add('open'); }
  function closeOverlay(id) { $(id).classList.remove('open'); }

  function escapeHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeImgUrl(u) {
    const s = String(u || '');
    return /^https:\/\//i.test(s) || s.startsWith('/assets/') ? s : STICKER_FALLBACK;
  }

  // يحدّث نص الشارة دون المساس بأيقونة PNG داخلها
  function setTxt(el, text) {
    const t = el.querySelector('.txt');
    if (t) t.textContent = text; else el.textContent = text;
  }

  function bindImgFallback(root) {
    root.querySelectorAll('img[data-fallback]').forEach((img) => {
      img.addEventListener('error', () => {
        img.removeAttribute('data-fallback');
        img.src = STICKER_FALLBACK;
      }, { once: true });
    });
  }

  const canvas = $('cafeCanvas');
  // ذاكرة تصاميم الشخصيات: تصميم الجهاز أولاً ثم المحفوظ على الخادم
  const avatarCache = new Map();
  function normName(n) { return String(n || '').trim().toLowerCase().replace(/^@/, '').slice(0, 30); }
  function resolveAvatar(username) {
    const key = normName(username);
    if (!key) return null;
    try {
      const local = localStorage.getItem(window.HakawatiAvatar.LS_PREFIX + key);
      if (local) return JSON.parse(local);
    } catch (_) { /* تجاهل */ }
    if (avatarCache.has(key)) return avatarCache.get(key);
    avatarCache.set(key, null);
    fetch(`/api/avatar/${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j && j.avatar) {
          avatarCache.set(key, j.avatar);
          stage.bumpAvatars();
        }
      })
      .catch(() => {});
    return null;
  }

  const noop = () => {};
  let stage = safe('stage', () => new window.Cafe3DStage(canvas, { resolveAvatar }));
  if (!stage) {
    stage = {
      updateState: noop, setWing: noop, bumpAvatars: noop, applyQuality: noop, zoomIn: noop, zoomOut: noop,
      resetCamera: noop, clearPhotoEnvironment: noop,
      setPhotoEnvironment: () => Promise.reject(new Error('العرض ثلاثي الأبعاد غير متاح'))
    };
  }
  window.hakawatiStage = stage; // للفحص والتشخيص فقط
  const socket = typeof window.io === 'function' ? window.io() : null;

  const liveBadge = $('liveBadge');
  const queueBadge = $('queueBadge');
  const storyBadge = $('storyBadge');
  const upgradeBadge = $('upgradeBadge');
  const coinsBadge = $('coinsBadge');
  const hakawatiBadge = $('hakawatiBadge');
  const drinksSummary = $('drinksSummary');
  const aradahBanner = $('aradahBanner');
  const giftsList = $('giftsList');
  const supportersList = $('supportersList');
  const feedList = $('feedList');

  const envSelect = $('envSelect');
  const qualitySelect = $('qualitySelect');
  const ambientAudio = $('ambientAudio');
  const ambientFileInput = $('ambientFileInput');
  const ambientToggleBtn = $('ambientToggleBtn');

  const adminModal = $('adminModal');
  const adminLoginBox = $('adminLoginBox');
  const adminControlsBox = $('adminControlsBox');
  const adminPasswordInput = $('adminPasswordInput');

  function authHeaders() {
    const h = { 'Content-Type': 'application/json' };
    if (adminToken) h.Authorization = `Bearer ${adminToken}`;
    return h;
  }

  async function fetchInitial() {
    try {
      const gJson = await (await fetch('/api/gifts')).json();
      giftsCatalog = gJson.gifts || [];
      renderGifts();
    } catch (_) { /* سيُعاد التحميل عند فتح الدرج */ }
    try {
      const sJson = await (await fetch('/api/state')).json();
      if (sJson.state) applyState(sJson.state);
      if (sJson.live) applyLiveStatus(sJson.live);
    } catch (_) { /* تجاهل */ }
  }

  function applyLiveStatus(live) {
    const isLive = live.status === 'live';
    setTxt(liveBadge, isLive ? `مباشر: @${live.username}` : (live.username ? `أوفلاين: @${live.username}` : 'غير متصل'));
    liveBadge.className = `badge ${isLive ? 'live' : 'offline'}`;
  }

  function applyState(st) {
    gameState = st;
    stage.updateState(st);
    const wingObj = st[currentWing];
    const totalWait = (st.men?.waitingCount || 0) + (st.women?.waitingCount || 0);

    setTxt($('countBadge'), String(st.men.active.length + st.women.active.length));
    setTxt(queueBadge, `النشطون: ${wingObj.active.length}/25 | الانتظار: ${totalWait}/75`);
    setTxt(storyBadge, `الحكاية #${st.storyCount} | الانسحاب: ${st.withdrawalsUsedThisStory}/${st.maxWithdrawalsPerStory}`);
    upgradeBadge.textContent = `تطوير: ${st.upgradePercent}%`;
    coinsBadge.textContent = `${st.stats?.totalCoins || 0} عملة`;
    setTxt(hakawatiBadge, `الحكواتي: ${st.selectedHakawati}`);
    envSelect.value = st.environment?.id || 'damascus';

    setTxt($('wingMenBtn'), `الرجال (${st.men.active.length})`);
    setTxt($('wingWomenBtn'), `النساء (${st.women.active.length})`);

    if (currentWing === 'men') {
      drinksSummary.textContent = `المشروبات: ${st.drinks.join(' · ')} | البيئة: ${st.environment?.name}`;
    } else {
      const latest = st.women.hospitalityTable?.[0];
      drinksSummary.textContent = latest
        ? `مائدة أرض الديار: ${latest.item} (من ${latest.sender}) | المغنية: ${st.women.currentSinger || 'قريباً'}`
        : 'أرض الديار للنساء (عزل تام — استماع للحكواتي فقط)';
    }

    setTxt(aradahBanner, st.lastAradah || `الافتتاح المجدول: ${st.scheduledOpeningTime}`);
    $('chipBakhoor').hidden = !st.bakhoorActive;
    $('chipFountain').hidden = !st.fountainActive;
    $('chipStarry').hidden = !st.starryNight;

    supportersList.innerHTML = (st.topSupporters || []).length
      ? st.topSupporters
          .map((s, idx) => `<div class="supporter-row"><span>${idx + 1}. ${escapeHtml(s.username)}</span><strong>${escapeHtml(s.coins)} عملة</strong></div>`)
          .join('')
      : '<div class="supporter-row" style="color:var(--muted);">بانتظار أول داعم في البث</div>';

    feedList.innerHTML = (st.feed || [])
      .map((item) => {
        const icon = item.type === 'gift' && item.meta?.iconUrl
          ? `<img class="feed-ico" data-fallback src="${escapeHtml(safeImgUrl(item.meta.iconUrl))}" alt="" />`
          : '';
        return `<div class="feed-item">${icon}<span>${escapeHtml(item.text)}</span></div>`;
      })
      .join('');
    bindImgFallback(feedList);
    safe('seats', renderSeats);
  }

  // ===== شاشة المقاعد: ثلاثة مستويات دائرية، مع فصل تام بين القسمين =====
  function circle(cls, tag, name, iconSrc) {
    const inner = iconSrc ? `<img src="${iconSrc}" alt="" />` : '+';
    return `<div class="circle ${cls}"><div class="disc">${inner}</div><div class="tag">${escapeHtml(tag)}</div><div class="nm">${escapeHtml(name)}</div></div>`;
  }
  function renderSeats() {
    if (!gameState) return;
    const st = gameState;
    const men = currentWing === 'men';
    const icon = men ? '/assets/stickers/ui/05_mens_cafe.png' : '/assets/stickers/ui/06_womens_courtyard.png';
    const active = st[currentWing].active || [];
    $('seatsTitle').lastChild.textContent = men ? 'المقاعد والأدوار: مقهى الرجال' : 'المقاعد والأدوار: أرض الديار للنساء';
    $('seatsCount').textContent = `${active.length} / 25`;
    $('seatsLeft').textContent = `${25 - active.length} مقعداً متاحاً`;
    let html = '<div class="tier lead">';
    html += circle('', men ? 'صاحب المقهى' : 'صاحبة الديار', men ? 'العم أمين' : 'أم سليم', '/assets/stickers/interactive/30_leaderboard_crown.png');
    html += circle('', 'الحكواتي', st.selectedHakawati || 'متاح', '/assets/stickers/interactive/27_qanun_music.png');
    html += '</div><div class="tier mid">';
    const workers = men ? (st.workers || []).slice(0, 4) : [];
    for (let i = 0; i < 4; i += 1) {
      html += workers[i]
        ? circle('', 'نادل', workers[i], icon)
        : circle('empty', men ? 'نادل' : 'مضيفة', 'متاح');
    }
    html += '</div><div class="tier">';
    for (let i = 0; i < 25; i += 1) {
      html += active[i]
        ? circle('', `مقعد ${i + 1}`, active[i].username, icon)
        : circle('empty', `مقعد ${i + 1}`, 'متاح');
    }
    html += '</div>';
    $('seatsBody').innerHTML = html;
  }

  function renderGifts() {
    const filtered = giftsCatalog.filter((g) => g.category === currentCat);
    giftsList.innerHTML = filtered
      .map(
        (g) => `
        <div class="gift-card">
          <img data-fallback src="${escapeHtml(safeImgUrl(g.iconUrl))}" alt="${escapeHtml(g.name)}" loading="lazy" />
          <div class="gift-meta">
            <div class="gift-name">${escapeHtml(g.arabicName)} (${escapeHtml(g.name)})</div>
            <div class="gift-desc">${escapeHtml(g.description)}</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; align-items:flex-end;">
            <span class="gift-price">${escapeHtml(g.coins)} عملة</span>
            <button type="button" data-test-gift="${escapeHtml(g.name)}" style="font-size:10px; padding:2px 6px;">تجربة</button>
          </div>
        </div>
      `
      )
      .join('');
    bindImgFallback(giftsList);

    giftsList.querySelectorAll('[data-test-gift]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const giftName = btn.getAttribute('data-test-gift');
        const res = await fetch('/api/admin/test-gift', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ giftName, username: 'مختبر_الآيباد', wing: currentWing })
        });
        if (res.status === 401 || res.status === 403) {
          adminModal.classList.add('open');
          checkAdminSession();
        }
      });
    });
  }

  document.querySelectorAll('.tabs [data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tabs [data-cat]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentCat = btn.getAttribute('data-cat');
      renderGifts();
    });
  });

  $('wingMenBtn').addEventListener('click', () => {
    currentWing = 'men';
    $('wingMenBtn').classList.add('active');
    $('wingWomenBtn').classList.remove('active');
    stage.setWing('men');
    if (gameState) applyState(gameState);
  });

  $('wingWomenBtn').addEventListener('click', () => {
    currentWing = 'women';
    $('wingWomenBtn').classList.add('active');
    $('wingMenBtn').classList.remove('active');
    stage.setWing('women');
    if (gameState) applyState(gameState);
  });

  envSelect.addEventListener('change', async () => {
    const res = await fetch('/api/admin/environment', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ environmentId: envSelect.value })
    });
    if (res.status === 401 || res.status === 403) adminModal.classList.add('open');
  });

  qualitySelect.addEventListener('change', () => {
    stage.applyQuality(qualitySelect.value);
  });

  // ===== الصوت المحيطي المكرر للمقهى =====
  let ambientUrl = null;
  ambientFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (ambientUrl) URL.revokeObjectURL(ambientUrl);
    ambientUrl = URL.createObjectURL(file);
    ambientAudio.src = ambientUrl;
    ambientAudio.loop = true;
    ambientAudio.play().catch(() => {});
    ambientToggleBtn.textContent = 'إيقاف الصوت';
  });

  ambientToggleBtn.addEventListener('click', () => {
    if (!ambientAudio.src) {
      ambientFileInput.click();
      return;
    }
    if (ambientAudio.paused) {
      ambientAudio.play().catch(() => {});
      ambientToggleBtn.textContent = 'إيقاف الصوت';
    } else {
      ambientAudio.pause();
      ambientToggleBtn.textContent = 'تشغيل الصوت';
    }
  });

  // ===== الوسائط المحلية (صور / GIF / فيديو) عبر Object URL دون أي رفع =====
  const mediaModal = $('chatPanel');
  const mediaFileInput = $('mediaFileInput');
  const mediaPreview = $('mediaPreview');
  const videoControls = $('videoControls');
  const mediaApproveBtn = $('mediaApproveBtn');
  const mediaStage = $('mediaStage');
  let previewUrl = null;
  let previewKind = null;
  let approvedUrl = null;

  function mediaKindOf(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const kind = MEDIA_EXT[ext];
    if (!kind) return null;
    if (file.type && !file.type.startsWith(`${kind}/`)) return null;
    return kind;
  }

  function previewVideo() {
    return mediaPreview.querySelector('video');
  }

  function resetPreview() {
    if (previewUrl && previewUrl !== approvedUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    previewKind = null;
    mediaPreview.textContent = 'لم يتم اختيار ملف';
    videoControls.hidden = true;
    mediaApproveBtn.disabled = true;
    $('mediaEnvBtn').disabled = true;
  }

  function updateVideoButtons() {
    const v = previewVideo();
    if (!v) return;
    $('vidMuteBtn').textContent = v.muted ? 'إلغاء الكتم' : 'كتم';
    $('vidLoopBtn').textContent = `تكرار: ${v.loop ? 'نعم' : 'لا'}`;
  }

  mediaFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    resetPreview();
    if (!file) return;
    const kind = mediaKindOf(file);
    if (!kind) {
      mediaPreview.textContent = 'صيغة غير مدعومة. المسموح: PNG, JPG, JPEG, WEBP, GIF, MP4, WEBM';
      return;
    }
    previewUrl = URL.createObjectURL(file);
    previewKind = kind;
    mediaPreview.textContent = '';
    if (kind === 'image') {
      const img = document.createElement('img');
      img.src = previewUrl;
      img.alt = 'معاينة';
      mediaPreview.appendChild(img);
      $('mediaEnvBtn').disabled = false;
    } else {
      const v = document.createElement('video');
      v.src = previewUrl;
      v.playsInline = true;
      v.muted = true;
      v.loop = false;
      v.controls = false;
      mediaPreview.appendChild(v);
      videoControls.hidden = false;
      updateVideoButtons();
    }
    mediaApproveBtn.disabled = false;
  });

  $('vidPlayBtn').addEventListener('click', () => {
    const v = previewVideo();
    if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  });
  $('vidMuteBtn').addEventListener('click', () => {
    const v = previewVideo();
    if (!v) return;
    v.muted = !v.muted;
    updateVideoButtons();
  });
  $('vidLoopBtn').addEventListener('click', () => {
    const v = previewVideo();
    if (!v) return;
    v.loop = !v.loop;
    updateVideoButtons();
  });

  function clearStageMedia() {
    mediaStage.hidden = true;
    mediaStage.textContent = '';
    if (approvedUrl) URL.revokeObjectURL(approvedUrl);
    approvedUrl = null;
  }

  mediaApproveBtn.addEventListener('click', () => {
    if (!previewUrl) return;
    const pv = previewVideo();
    const settings = pv ? { muted: pv.muted, loop: pv.loop } : null;
    if (approvedUrl && approvedUrl !== previewUrl) URL.revokeObjectURL(approvedUrl);
    approvedUrl = previewUrl;
    mediaStage.textContent = '';
    if (previewKind === 'image') {
      const img = document.createElement('img');
      img.src = approvedUrl;
      img.alt = 'وسائط المسرح';
      mediaStage.appendChild(img);
    } else {
      const v = document.createElement('video');
      v.src = approvedUrl;
      v.playsInline = true;
      v.controls = true;
      v.muted = settings.muted;
      v.loop = settings.loop;
      v.autoplay = true;
      mediaStage.appendChild(v);
      v.play().catch(() => {});
    }
    mediaStage.hidden = false;
    mediaModal.classList.remove('open');
  });

  $('mediaClearBtn').addEventListener('click', () => {
    clearStageMedia();
    resetPreview();
    mediaFileInput.value = '';
  });
  // تحويل صورة محلية إلى بيئة ثلاثية الأبعاد (لوحة مقوّسة بعمق من سطوع الصورة)
  $('mediaEnvBtn').addEventListener('click', async () => {
    if (!previewUrl || previewKind !== 'image') return;
    $('mediaEnvStatus').textContent = 'جارٍ التحويل...';
    try {
      await stage.setPhotoEnvironment(previewUrl);
      $('mediaEnvStatus').textContent = 'تم: دوّر الكاميرا لترى العمق';
      mediaModal.classList.remove('open');
    } catch (err) {
      $('mediaEnvStatus').textContent = err.message || 'تعذر التحويل';
    }
  });
  $('mediaEnvClearBtn').addEventListener('click', () => {
    stage.clearPhotoEnvironment();
    $('mediaEnvStatus').textContent = 'أُزيلت البيئة 3D';
  });
  $('mediaOpenBtn').addEventListener('click', () => openOverlay('chatPanel'));

  // ===== الدردشة والتفاعلات =====
  const chatText = $('chatText');
  $('chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = $('chatUser').value.trim() || 'ضيف_المقهى';
    const comment = chatText.value.trim();
    if (!comment) return;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, comment, wing: currentWing })
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'تعذر إرسال الرسالة');
      return;
    }
    chatText.value = '';
  });

  $('mentionBtn').addEventListener('click', () => {
    chatText.value += (chatText.value && !chatText.value.endsWith(' ') ? ' ' : '') + '@';
    chatText.focus();
  });

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    const micBtn = $('micBtn');
    micBtn.hidden = false;
    micBtn.addEventListener('click', () => {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.interimResults = false;
      micBtn.classList.add('listening');
      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript || '';
        chatText.value = `${chatText.value} ${text}`.trim().slice(0, 240);
      };
      rec.onend = () => micBtn.classList.remove('listening');
      rec.onerror = () => micBtn.classList.remove('listening');
      try { rec.start(); } catch (_) { micBtn.classList.remove('listening'); }
    });
  }

  // تفاعلات الملصقات (PNG) تظهر على المسرح محلياً
  const reactionBar = $('reactionBar');
  const reactionLayer = $('reactionLayer');
  reactionBar.innerHTML = REACTIONS
    .map((r) => `<button type="button" class="icon-btn" data-react="${r.file}" title="${r.label}"><img class="stk" src="/assets/stickers/chat/${r.file}" alt="${r.label}" /></button>`)
    .join('');
  reactionBar.querySelectorAll('[data-react]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const img = document.createElement('img');
      img.className = 'float-reaction';
      img.src = `/assets/stickers/chat/${btn.getAttribute('data-react')}`;
      img.alt = '';
      img.style.left = `${10 + Math.random() * 70}%`;
      reactionLayer.appendChild(img);
      setTimeout(() => img.remove(), 2400);
    });
  });

  // ===== الكاميرا (تكبير / تصغير / إعادة ضبط) =====
  $('camZoomInBtn').addEventListener('click', () => stage.zoomIn());
  $('camZoomOutBtn').addEventListener('click', () => stage.zoomOut());
  $('camResetBtn').addEventListener('click', () => stage.resetCamera());

  // ===== مكتبة أصوات الخلفية (Web Audio) =====
  const ambience = safe('ambience', () => new window.HakawatiAmbience.Ambience())
    || { play: () => false, stop: noop, setVolume: noop, setLoop: noop };
  $('soundOpenBtn').addEventListener('click', () => {
    openOverlay('chatPanel');
    safe('scroll', () => $('soundSection').scrollIntoView({ block: 'center' }));
  });
  $('soundPlayBtn').addEventListener('click', () => {
    ambience.setVolume($('soundVolume').value);
    ambience.setLoop($('soundLoop').checked);
    const ok = ambience.play($('soundSelect').value);
    $('soundStatus').textContent = ok ? 'يعمل الآن' : 'المتصفح لا يدعم Web Audio';
  });
  $('soundStopBtn').addEventListener('click', () => {
    ambience.stop();
    $('soundStatus').textContent = 'متوقف';
  });
  $('soundVolume').addEventListener('input', (e) => ambience.setVolume(e.target.value));
  $('soundLoop').addEventListener('change', (e) => ambience.setLoop(e.target.checked));

  // ===== تصميم شخصيتي =====
  safe('designer', () => window.HakawatiAvatar.initDesigner({
    getUsername: () => $('chatUser').value.trim(),
    getWing: () => currentWing,
    onSaved: (name, cfg) => {
      avatarCache.set(normName(name), cfg);
      stage.bumpAvatars();
    }
  }));

  // أزرار الألوان والبطاقات تعكس القوائم المخفية (المصدر الوحيد للحقيقة)
  function buildSwatches(selId, boxId) {
    const sel = $(selId);
    const box = $(boxId);
    function paint() {
      box.innerHTML = '';
      Array.from(sel.options).forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `sw${o.value === sel.value ? ' on' : ''}`;
        b.style.background = o.value;
        b.setAttribute('aria-label', o.textContent);
        b.addEventListener('click', () => {
          sel.value = o.value;
          sel.dispatchEvent(new Event('change'));
        });
        box.appendChild(b);
      });
    }
    return paint;
  }
  function buildCards() {
    const sel = $('avOutfit');
    const box = $('outfitCards');
    box.innerHTML = '';
    Array.from(sel.options).forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `card${o.value === sel.value ? ' on' : ''}`;
      b.textContent = o.textContent;
      b.addEventListener('click', () => {
        sel.value = o.value;
        sel.dispatchEvent(new Event('change'));
      });
      box.appendChild(b);
    });
  }
  const paintSkin = buildSwatches('avSkin', 'skinSwatches');
  const paintColor = buildSwatches('avOutfitColor', 'outfitSwatches');
  document.addEventListener('avatar:synced', () => { paintSkin(); paintColor(); buildCards(); });
  document.querySelectorAll('.av-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.av-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.av-pane').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      $(tab.getAttribute('data-pane')).classList.add('active');
    });
  });

  // ===== اللوحات المطوية: لا تفتح إلا بالضغط وتُغلق بزر واضح =====
  function toggleDrawer(open) {
    const d = $('giftsDrawer');
    d.classList.toggle('open', open);
    d.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (open && !giftsCatalog.length) fetchInitial();
  }
  $('giftsToggle').addEventListener('click', () => toggleDrawer(!$('giftsDrawer').classList.contains('open')));
  $('giftsCloseBtn').addEventListener('click', () => toggleDrawer(false));
  $('chatToggle').addEventListener('click', () => openOverlay('chatPanel'));
  $('chatCloseBtn').addEventListener('click', () => closeOverlay('chatPanel'));
  $('seatsOpenBtn').addEventListener('click', () => { renderSeats(); openOverlay('seatsModal'); });
  $('seatsCloseBtn').addEventListener('click', () => closeOverlay('seatsModal'));
  $('seatConfirmBtn').addEventListener('click', () => closeOverlay('seatsModal'));
  $('settingsOpenBtn').addEventListener('click', () => openOverlay('settingsModal'));
  $('settingsCloseBtn').addEventListener('click', () => closeOverlay('settingsModal'));
  $('seatJoinBtn').addEventListener('click', async () => {
    const username = $('chatUser').value.trim();
    if (!username) { closeOverlay('seatsModal'); openOverlay('chatPanel'); $('chatUser').focus(); return; }
    await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, comment: 'السلام عليكم', wing: currentWing })
    }).catch(() => {});
  });

  // ===== الإدارة والمصادقة =====
  async function checkAdminSession() {
    const res = await fetch('/api/admin/verify', { headers: authHeaders() });
    if (res.ok) {
      adminLoginBox.style.display = 'none';
      adminControlsBox.style.display = 'flex';
    } else {
      adminLoginBox.style.display = 'flex';
      adminControlsBox.style.display = 'none';
    }
  }

  $('adminOpenBtn').addEventListener('click', () => {
    adminModal.classList.add('open');
    checkAdminSession();
  });

  $('adminCloseBtn').addEventListener('click', () => adminModal.classList.remove('open'));

  $('adminLoginBtn').addEventListener('click', async () => {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPasswordInput.value })
    });
    const data = await res.json();
    adminPasswordInput.value = '';
    if (data.ok && data.token) {
      adminToken = data.token;
      try { localStorage.setItem(TOKEN_KEY, adminToken); } catch (_) { /* تجاهل */ }
      checkAdminSession();
    } else {
      alert('كلمة المرور غير صحيحة');
    }
  });

  $('saveCfgBtn').addEventListener('click', async () => {
    await fetch('/api/admin/config', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        tiktokUsername: $('cfgTiktokInput').value.trim(),
        scheduledOpeningTime: $('cfgOpeningInput').value.trim(),
        selectedHakawati: $('cfgHakawatiInput').value.trim()
      })
    });
    adminModal.classList.remove('open');
  });

  $('nextStoryBtn').addEventListener('click', async () => {
    await fetch('/api/admin/rotate-story', {
      method: 'POST',
      headers: authHeaders()
    });
    adminModal.classList.remove('open');
  });

  if (socket) {
    socket.on('state:update', applyState);
    socket.on('live:status', applyLiveStatus);
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  fetchInitial();
})();
