(function (global) {
  // مجسم شخصية كرتوني منخفض التفاصيل + أداة "تصميم شخصيتي" (حفظ محلي + خادم)
  const LS_PREFIX = 'hakawati_avatar_v1_';
  const SKINS = ['#f1c9a5', '#e0b48c', '#c68e63', '#a06a44', '#6f4529'];
  const OUTFIT_COLORS = ['#e9e0c8', '#c9b58a', '#8a6a3b', '#6b8e7a', '#3f5f8a', '#7a2f2f', '#2b2b2b', '#f5f5f5'];
  const LABELS = {
    outfit: { thobe: 'ثوب', jalabiya: 'جلابية', qumbaz: 'قنباز', shirwal: 'شروال وصدرية', abaya: 'عباءة' },
    headwear: { none: 'بدون', tarboosh: 'طربوش', turban: 'عمامة', ghutra: 'غترة وعقال', scarf: 'طرحة' }
  };
  const OPTIONS = {
    outfit: { men: ['thobe', 'jalabiya', 'qumbaz', 'shirwal'], women: ['abaya', 'thobe', 'jalabiya'] },
    headwear: { men: ['none', 'tarboosh', 'turban', 'ghutra'], women: ['none', 'scarf'] }
  };

  const DEFAULT_AVATAR = Object.freeze({
    section: 'men', age: 'adult', height: 1, build: 1, skin: '#e0b48c',
    outfit: 'thobe', outfitColor: '#c9b58a', headwear: 'none',
    features: { mustache: false, beard: false, glasses: false, headwear: true, face: true }
  });

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // شخصية افتراضية ثابتة لكل اسم حتى يصمم صاحبها شخصيته
  function defaultFor(username, section) {
    const h = hashStr(String(username || 'x'));
    const sec = section === 'women' ? 'women' : 'men';
    return {
      section: sec,
      age: ['young', 'adult', 'elder'][h % 3],
      height: 0.92 + ((h >>> 3) % 9) / 40,
      build: 0.9 + ((h >>> 6) % 7) / 20,
      skin: SKINS[(h >>> 9) % SKINS.length],
      outfit: OPTIONS.outfit[sec][(h >>> 12) % OPTIONS.outfit[sec].length],
      outfitColor: OUTFIT_COLORS[(h >>> 15) % OUTFIT_COLORS.length],
      headwear: sec === 'men' ? OPTIONS.headwear.men[(h >>> 18) % 4] : (h % 2 ? 'scarf' : 'none'),
      features: { mustache: sec === 'men' && (h >>> 4) % 2 === 0, beard: sec === 'men' && (h >>> 5) % 5 === 0, glasses: (h >>> 7) % 6 === 0, headwear: true, face: true }
    };
  }

  // ===== بناء المجسم (هندسة ومواد مشتركة) =====
  const cache = { geo: {}, mat: new Map() };

  function G(key, make) {
    if (!cache.geo[key]) cache.geo[key] = make();
    return cache.geo[key];
  }

  function M(color) {
    const THREE = global.THREE;
    if (!cache.mat.has(color)) cache.mat.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
    return cache.mat.get(color);
  }

  function build(cfgIn) {
    const THREE = global.THREE;
    const cfg = Object.assign({}, DEFAULT_AVATAR, cfgIn || {});
    const f = Object.assign({}, DEFAULT_AVATAR.features, (cfgIn && cfgIn.features) || {});
    const group = new THREE.Group();
    const add = (geo, mat, x, y, z, sx, sy, sz) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (sx) m.scale.set(sx, sy || sx, sz || sx);
      group.add(m);
      return m;
    };
    const hair = cfg.age === 'elder' ? '#e8e8e8' : (cfg.age === 'young' ? '#2b1d14' : '#3a2a1c');
    const skin = M(cfg.skin);
    const outfit = M(cfg.outfitColor);
    const dark = M('#1c1410');

    // الجسم حسب نوع الملابس
    const shapes = {
      thobe: [0.26, 0.34, 0.85], jalabiya: [0.28, 0.42, 0.85], qumbaz: [0.26, 0.36, 0.85],
      shirwal: [0.25, 0.3, 0.5], abaya: [0.27, 0.44, 0.88]
    };
    const sh = shapes[cfg.outfit] || shapes.thobe;
    const bodyY = cfg.outfit === 'shirwal' ? 0.6 : 0.43;
    add(G(`body_${cfg.outfit}`, () => new THREE.CylinderGeometry(sh[0], sh[1], sh[2], 8)), outfit, 0, bodyY, 0);
    if (cfg.outfit === 'shirwal') {
      add(G('legs', () => new THREE.CylinderGeometry(0.3, 0.34, 0.4, 8)), M('#3b3b46'), 0, 0.2, 0);
    }
    if (cfg.outfit === 'qumbaz') {
      add(G('sash', () => new THREE.TorusGeometry(0.3, 0.035, 5, 10)), M('#7a2f2f'), 0, 0.5, 0, 1, 1, 1).rotation.x = Math.PI / 2;
    }
    // اليدان
    add(G('hand', () => new THREE.SphereGeometry(0.06, 6, 5)), skin, -0.34, 0.5, 0.04);
    add(G('hand', () => new THREE.SphereGeometry(0.06, 6, 5)), skin, 0.34, 0.5, 0.04);
    // الرأس
    const headY = 1.05;
    add(G('head', () => new THREE.SphereGeometry(0.21, 10, 8)), skin, 0, headY, 0);

    const headwearOn = f.headwear && cfg.headwear !== 'none';
    if (!headwearOn) {
      add(G('hair', () => new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.46)), M(hair), 0, headY + 0.02, -0.01);
    }

    if (f.face) {
      const eye = G('eye', () => new THREE.SphereGeometry(0.026, 6, 5));
      add(eye, dark, -0.075, headY + 0.03, 0.185);
      add(eye, dark, 0.075, headY + 0.03, 0.185);
      const brow = G('brow', () => new THREE.BoxGeometry(0.07, 0.012, 0.01));
      add(brow, M(hair), -0.075, headY + 0.08, 0.195);
      add(brow, M(hair), 0.075, headY + 0.08, 0.195);
      add(G('nose', () => new THREE.SphereGeometry(0.032, 6, 5)), skin, 0, headY - 0.01, 0.205);
      add(G('mouth', () => new THREE.BoxGeometry(0.07, 0.012, 0.01)), M('#8a3b3b'), 0, headY - 0.085, 0.195);
    }
    if (f.mustache && cfg.section === 'men') {
      add(G('must', () => new THREE.BoxGeometry(0.14, 0.03, 0.035)), M(hair), 0, headY - 0.055, 0.2);
    }
    if (f.beard && cfg.section === 'men') {
      add(G('beard', () => new THREE.SphereGeometry(0.17, 8, 6)), M(hair), 0, headY - 0.12, 0.08, 1, 0.9, 0.85);
    }
    if (f.glasses) {
      const ring = G('glassRing', () => new THREE.TorusGeometry(0.055, 0.009, 5, 10));
      add(ring, dark, -0.085, headY + 0.03, 0.2);
      add(ring, dark, 0.085, headY + 0.03, 0.2);
      add(G('bridge', () => new THREE.BoxGeometry(0.05, 0.01, 0.01)), dark, 0, headY + 0.035, 0.205);
    }
    if (headwearOn) {
      if (cfg.headwear === 'tarboosh') {
        add(G('tarb', () => new THREE.CylinderGeometry(0.13, 0.17, 0.17, 8)), M('#a31d1d'), 0, headY + 0.26, 0);
        add(G('tassel', () => new THREE.SphereGeometry(0.03, 5, 4)), dark, 0.12, headY + 0.3, 0);
      } else if (cfg.headwear === 'turban') {
        add(G('turb', () => new THREE.SphereGeometry(0.25, 10, 7)), M('#f2ead6'), 0, headY + 0.17, 0, 1, 0.62, 1);
      } else if (cfg.headwear === 'ghutra') {
        add(G('ghut', () => new THREE.SphereGeometry(0.24, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.6)), M('#f7f7f7'), 0, headY + 0.05, -0.01);
        add(G('ghutSide', () => new THREE.BoxGeometry(0.06, 0.28, 0.2)), M('#f7f7f7'), -0.2, headY - 0.1, -0.02);
        add(G('ghutSide', () => new THREE.BoxGeometry(0.06, 0.28, 0.2)), M('#f7f7f7'), 0.2, headY - 0.1, -0.02);
        add(G('igal', () => new THREE.TorusGeometry(0.2, 0.016, 5, 12)), dark, 0, headY + 0.17, 0).rotation.x = Math.PI / 2;
      } else if (cfg.headwear === 'scarf') {
        add(G('scarf', () => new THREE.SphereGeometry(0.25, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.62)), outfit, 0, headY + 0.02, -0.01);
        add(G('scarfBack', () => new THREE.BoxGeometry(0.4, 0.36, 0.08)), outfit, 0, headY - 0.1, -0.15);
      }
    }
    const ageScale = cfg.age === 'young' ? 0.92 : (cfg.age === 'elder' ? 0.96 : 1);
    group.scale.set(cfg.build, cfg.height * ageScale, cfg.build);
    return group;
  }

  // ===== أداة التصميم =====
  function $(id) { return document.getElementById(id); }

  function fillSelect(sel, list, labels, value) {
    sel.innerHTML = '';
    list.forEach((k) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = labels[k] || k;
      sel.appendChild(o);
    });
    sel.value = list.includes(value) ? value : list[0];
  }

  function initDesigner(opts) {
    const modal = $('avatarModal');
    const ids = ['avName', 'avSection', 'avAge', 'avHeight', 'avBuild', 'avSkin', 'avOutfit', 'avOutfitColor', 'avHeadwear',
      'avMustache', 'avBeard', 'avGlasses', 'avHeadwearOn', 'avFaceOn', 'avRotate', 'avStatus', 'avPreview'];
    const el = {};
    ids.forEach((i) => { el[i] = $(i); });
    let renderer = null;
    let scene = null;
    let camera = null;
    let current = null;
    let figure = null;
    let failed = false;

    function swatchOptions(sel, colors) {
      sel.innerHTML = '';
      colors.forEach((c, i) => {
        const o = document.createElement('option');
        o.value = c;
        o.textContent = `لون ${i + 1}`;
        o.style.background = c;
        sel.appendChild(o);
      });
    }
    swatchOptions(el.avSkin, SKINS);
    swatchOptions(el.avOutfitColor, OUTFIT_COLORS);

    function readForm() {
      return {
        section: el.avSection.value,
        age: el.avAge.value,
        height: Number(el.avHeight.value),
        build: Number(el.avBuild.value),
        skin: el.avSkin.value,
        outfit: el.avOutfit.value,
        outfitColor: el.avOutfitColor.value,
        headwear: el.avHeadwear.value,
        features: {
          mustache: el.avMustache.checked, beard: el.avBeard.checked, glasses: el.avGlasses.checked,
          headwear: el.avHeadwearOn.checked, face: el.avFaceOn.checked
        }
      };
    }

    function applyToForm(cfgIn) {
      const cfg = Object.assign({}, DEFAULT_AVATAR, cfgIn || {});
      const f = Object.assign({}, DEFAULT_AVATAR.features, cfg.features || {});
      el.avSection.value = cfg.section;
      el.avAge.value = cfg.age;
      el.avHeight.value = cfg.height;
      el.avBuild.value = cfg.build;
      el.avSkin.value = SKINS.includes(cfg.skin) ? cfg.skin : SKINS[1];
      fillSelect(el.avOutfit, OPTIONS.outfit[cfg.section], LABELS.outfit, cfg.outfit);
      el.avOutfitColor.value = OUTFIT_COLORS.includes(cfg.outfitColor) ? cfg.outfitColor : OUTFIT_COLORS[1];
      fillSelect(el.avHeadwear, OPTIONS.headwear[cfg.section], LABELS.headwear, cfg.headwear);
      el.avMustache.checked = f.mustache; el.avBeard.checked = f.beard; el.avGlasses.checked = f.glasses;
      el.avHeadwearOn.checked = f.headwear; el.avFaceOn.checked = f.face;
      syncSectionRules();
    }

    // الفصل التام: خيارات الشارب واللحية والملابس تتبع القسم
    function syncSectionRules() {
      const men = el.avSection.value === 'men';
      el.avMustache.disabled = !men;
      el.avBeard.disabled = !men;
      if (!men) { el.avMustache.checked = false; el.avBeard.checked = false; }
    }

    function ensurePreview() {
      if (renderer || failed || !global.THREE) return;
      const THREE = global.THREE;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: el.avPreview, antialias: false, alpha: true });
      } catch (_) { renderer = null; failed = true; return; }
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.25));
      renderer.setSize(220, 260, false);
      scene = new THREE.Scene();
      scene.add(new THREE.AmbientLight(0xffdca8, 0.9));
      const key = new THREE.DirectionalLight(0xffffff, 0.8);
      key.position.set(2, 4, 5);
      scene.add(key);
      camera = new THREE.PerspectiveCamera(32, 220 / 260, 0.1, 20);
      camera.position.set(0, 0.85, 3.6);
      camera.lookAt(0, 0.7, 0);
    }

    function renderPreview() {
      ensurePreview();
      if (!renderer) return;
      if (figure) scene.remove(figure);
      figure = build(current);
      figure.rotation.y = Number(el.avRotate.value) * Math.PI / 180;
      scene.add(figure);
      renderer.render(scene, camera);
    }

    function refresh() {
      current = readForm();
      try { document.dispatchEvent(new Event('avatar:synced')); } catch (_) { /* تجاهل */ }
      renderPreview();
    }

    el.avSection.addEventListener('change', () => {
      const cfg = readForm();
      fillSelect(el.avOutfit, OPTIONS.outfit[cfg.section], LABELS.outfit, cfg.outfit);
      fillSelect(el.avHeadwear, OPTIONS.headwear[cfg.section], LABELS.headwear, cfg.headwear);
      syncSectionRules();
      refresh();
    });
    ['avAge', 'avHeight', 'avBuild', 'avSkin', 'avOutfit', 'avOutfitColor', 'avHeadwear', 'avMustache', 'avBeard', 'avGlasses',
      'avHeadwearOn', 'avFaceOn', 'avRotate'].forEach((i) => {
      el[i].addEventListener('input', refresh);
      el[i].addEventListener('change', refresh);
    });

    async function open() {
      modal.classList.add('open');
      const name = opts.getUsername();
      el.avName.value = name;
      el.avStatus.textContent = '';
      let cfg = null;
      try { cfg = JSON.parse(localStorage.getItem(LS_PREFIX + name.toLowerCase()) || 'null'); } catch (_) { cfg = null; }
      if (!cfg && name) {
        try {
          const r = await fetch(`/api/avatar/${encodeURIComponent(name)}`);
          const j = await r.json();
          cfg = j.avatar || null;
        } catch (_) { cfg = null; }
      }
      applyToForm(cfg || Object.assign({}, defaultFor(name, opts.getWing()), { section: opts.getWing() }));
      refresh();
    }

    async function save() {
      const name = el.avName.value.trim();
      if (!name) { el.avStatus.textContent = 'اكتب اسمك أولاً'; return; }
      const cfg = readForm();
      try { localStorage.setItem(LS_PREFIX + name.toLowerCase(), JSON.stringify(cfg)); } catch (_) { /* تجاهل */ }
      try {
        const r = await fetch('/api/avatar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: name, avatar: cfg })
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'error');
        opts.onSaved(name, j.avatar);
        el.avStatus.textContent = 'تم الحفظ بشكل دائم على الجهاز والخادم';
      } catch (_) {
        opts.onSaved(name, cfg);
        el.avStatus.textContent = 'حُفظ على الجهاز فقط (تعذر الاتصال بالخادم)';
      }
    }

    $('avatarOpenBtn').addEventListener('click', open);
    $('avatarCloseBtn').addEventListener('click', () => modal.classList.remove('open'));
    $('avSaveBtn').addEventListener('click', save);
  }

  global.HakawatiAvatar = { build, defaultFor, initDesigner, DEFAULT_AVATAR, OPTIONS, LS_PREFIX };
})(window);
