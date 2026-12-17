(function (global) {
  // ملف تعريف الأداء المتوازن (~35%): كرتون مبسّط Mid-Low Poly، بدون ظلال، DPR محدود، إضاءة دافئة خفيفة.
  const PERF = Object.freeze({
    level: 0.35,
    maxDpr: 1.25,
    targetFps: 30,
    cylinderSegments: 8,
    fountainSegments: 12,
    starCount: 90,
    shadows: false
  });

  const DPR_BY_QUALITY = { weak: 1, medium: 1.15, strong: PERF.maxDpr };
  const CAMERA = Object.freeze({
    minRadius: 5, maxRadius: 30, defaultRadius: 15,
    minPhi: 0.2, maxPhi: 1.45, defaultPhi: 1.0, defaultTheta: 0
  });

  // تحكم مداري خفيف (لمس + ماوس): تدوير 360 درجة، تكبير بالقرص، وحد يمنع النزول تحت الأرضية. لا حركة تلقائية إطلاقاً.
  class OrbitRig {
    constructor(camera, dom, onChange) {
      this.camera = camera;
      this.dom = dom;
      this.onChange = onChange;
      this.target = { x: 0, y: 1.2, z: 1 };
      this.theta = CAMERA.defaultTheta;
      this.phi = CAMERA.defaultPhi;
      this.radius = CAMERA.defaultRadius;
      this.pointers = new Map();
      this.pinchDist = 0;
      dom.style.touchAction = 'none';
      dom.addEventListener('pointerdown', (e) => this.down(e));
      dom.addEventListener('pointermove', (e) => this.move(e));
      dom.addEventListener('pointerup', (e) => this.up(e));
      dom.addEventListener('pointercancel', (e) => this.up(e));
      dom.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY > 0 ? 1.1 : 0.9);
      }, { passive: false });
      this.apply();
    }

    down(e) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { this.dom.setPointerCapture(e.pointerId); } catch (_) { /* تجاهل */ }
      if (this.pointers.size === 2) this.pinchDist = this.pinchDistance();
    }

    pinchDistance() {
      const [a, b] = [...this.pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    move(e) {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 1) {
        this.theta -= dx * 0.006;
        this.phi = Math.min(CAMERA.maxPhi, Math.max(CAMERA.minPhi, this.phi - dy * 0.005));
        this.apply();
      } else if (this.pointers.size === 2) {
        const d = this.pinchDistance();
        if (this.pinchDist > 0 && d > 0) this.zoomBy(this.pinchDist / d);
        this.pinchDist = d;
      }
    }

    up(e) {
      this.pointers.delete(e.pointerId);
      this.pinchDist = this.pointers.size === 2 ? this.pinchDistance() : 0;
    }

    zoomBy(factor) {
      this.radius = Math.min(CAMERA.maxRadius, Math.max(CAMERA.minRadius, this.radius * factor));
      this.apply();
    }

    reset() {
      this.theta = CAMERA.defaultTheta;
      this.phi = CAMERA.defaultPhi;
      this.radius = CAMERA.defaultRadius;
      this.apply();
    }

    apply() {
      const sp = Math.sin(this.phi);
      this.camera.position.set(
        this.target.x + this.radius * sp * Math.sin(this.theta),
        Math.max(0.6, this.target.y + this.radius * Math.cos(this.phi)),
        this.target.z + this.radius * sp * Math.cos(this.theta)
      );
      this.camera.lookAt(this.target.x, this.target.y, this.target.z);
      if (this.onChange) this.onChange();
    }
  }

  class Cafe3DStage {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.resolveAvatar = options.resolveAvatar || null;
      this.quality = 'medium';
      this.activeWing = 'men';
      this.state = null;
      this.models = [];
      this.lastFrame = 0;
      this.patronSignature = '';
      this.avatarVersion = 0;
      this.hasThree = typeof global.THREE !== 'undefined';
      this.running = true;

      this.failed = false;
      if (this.hasThree) {
        try {
          this.initThree();
        } catch (err) {
          // فشل WebGL أو أي خطأ في بناء المشهد: لا نوقف بقية التطبيق
          this.failed = true;
          this.hasThree = false;
          this.renderer = null;
          if (global.console) console.warn('3D disabled:', err && err.message);
        }
      }
      if (!this.hasThree) this.init2DFallback();
      document.addEventListener('visibilitychange', () => {
        this.running = !document.hidden;
        if (this.running) this.animate();
      });
      this.animate();
    }

    // ===== أدوات بناء =====
    canvasTexture(w, h, paint, repeatX, repeatY) {
      const THREE = global.THREE;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      paint(c.getContext('2d'), w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
      return tex;
    }

    initThree() {
      const THREE = global.THREE;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#140d08');

      this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 90);
      this.orbit = new OrbitRig(this.camera, this.canvas, null);

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        powerPreference: 'low-power'
      });
      this.renderer.shadowMap.enabled = PERF.shadows;
      this.applyQuality(this.quality);

      // إضاءة دافئة بدون ظلال: محيطية + نقطتان فقط
      this.scene.add(new THREE.AmbientLight(0xffdca8, 0.9));
      this.keyLight = new THREE.PointLight(0xffb347, 1.5, 36);
      this.keyLight.position.set(0, 6.5, 2);
      this.scene.add(this.keyLight);
      this.stageLight = new THREE.PointLight(0xffd9a0, 0.9, 16);
      this.stageLight.position.set(0, 3.5, -4);
      this.scene.add(this.stageLight);

      this.geo = {
        fountain: new THREE.CylinderGeometry(1.1, 1.3, 0.5, PERF.fountainSegments)
      };

      this.buildCommon();
      this.menGroup = new THREE.Group();
      this.womenGroup = new THREE.Group();
      this.scene.add(this.menGroup, this.womenGroup);
      this.buildMenCafe();
      this.buildWomenCourtyard();
      this.menPatrons = new THREE.Group();
      this.womenPatrons = new THREE.Group();
      this.menGroup.add(this.menPatrons);
      this.womenGroup.add(this.womenPatrons);

      this.stars = this.createStars();
      this.stars.visible = false;
      this.scene.add(this.stars);

      this.photoGroup = new THREE.Group();
      this.scene.add(this.photoGroup);

      this.setWing('men');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    buildCommon() {
      const THREE = global.THREE;
      const floorTex = this.canvasTexture(64, 64, (g, w, h) => {
        g.fillStyle = '#6a513a';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#3f2e1f';
        g.lineWidth = 3;
        g.strokeRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,0.05)';
        g.fillRect(6, 6, w / 2 - 8, h / 2 - 8);
      }, 10, 10);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), new THREE.MeshLambertMaterial({ map: floorTex }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, 0, 0);
      this.scene.add(floor);
      this.mat = {
        stone: new THREE.MeshLambertMaterial({ color: 0xcdb58d, flatShading: true }),
        stoneDark: new THREE.MeshLambertMaterial({ color: 0x9c7f58, flatShading: true }),
        door: new THREE.MeshLambertMaterial({ color: 0x3a2616 }),
        wood: new THREE.MeshLambertMaterial({ color: 0x6b4423, flatShading: true }),
        glass: new THREE.MeshBasicMaterial({ color: 0xf0a63c }),
        lantern: new THREE.MeshBasicMaterial({ color: 0xffbf5a })
      };
    }

    // جدار حجري بأقواس (يُستخدم للمقهى وللحوش بارتفاعات مختلفة)
    addArchedWall(group, { x, z, rotY, width, height, arches, color }) {
      const THREE = global.THREE;
      const wallMat = color || this.mat.stone;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.5), wallMat);
      wall.position.set(x, height / 2, z);
      wall.rotation.y = rotY;
      group.add(wall);
      const holder = new THREE.Group();
      holder.position.set(x, 0, z);
      holder.rotation.y = rotY;
      group.add(holder);
      const step = width / arches;
      for (let i = 0; i < arches; i++) {
        const ax = -width / 2 + step * (i + 0.5);
        const door = new THREE.Mesh(new THREE.BoxGeometry(step * 0.55, height * 0.62, 0.1), this.mat.door);
        door.position.set(ax, height * 0.31, 0.28);
        holder.add(door);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(step * 0.275, 0.12, 5, 10, Math.PI), this.mat.stoneDark);
        arch.position.set(ax, height * 0.62, 0.3);
        holder.add(arch);
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, height * 0.62, PERF.cylinderSegments), this.mat.stoneDark);
        pl.position.set(ax - step * 0.275, height * 0.31, 0.3);
        holder.add(pl);
        const pr = pl.clone();
        pr.position.x = ax + step * 0.275;
        holder.add(pr);
      }
    }

    // طاولات الشاي وكؤوسها بنسخ مجمّعة (InstancedMesh) لتقليل استدعاءات الرسم
    addTables(group, positions) {
      const THREE = global.THREE;
      const n = positions.length;
      const top = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, PERF.cylinderSegments), this.mat.wood, n);
      const leg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 5), this.mat.wood, n);
      const cup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.038, 0.1, 6), this.mat.glass, n);
      const m = new THREE.Matrix4();
      positions.forEach((p, i) => {
        m.makeTranslation(p.x, 0.53, p.z); top.setMatrixAt(i, m);
        m.makeTranslation(p.x, 0.25, p.z); leg.setMatrixAt(i, m);
        m.makeTranslation(p.x + 0.1, 0.61, p.z); cup.setMatrixAt(i, m);
      });
      group.add(top, leg, cup);
    }

    addLanterns(group, positions) {
      const THREE = global.THREE;
      const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 6), this.mat.lantern, positions.length);
      const m = new THREE.Matrix4();
      positions.forEach((p, i) => { m.makeTranslation(p.x, p.y, p.z); mesh.setMatrixAt(i, m); });
      group.add(mesh);
      if (!this.lanternMeshes) this.lanternMeshes = [];
      this.lanternMeshes.push(mesh);
    }

    buildMenCafe() {
      const THREE = global.THREE;
      const g = this.menGroup;
      this.menWalls = new THREE.Group();
      g.add(this.menWalls);
      const h = 3.6;
      this.addArchedWall(this.menWalls, { x: 0, z: -9, rotY: 0, width: 24, height: h, arches: 4 });
      this.addArchedWall(this.menWalls, { x: 0, z: 9, rotY: Math.PI, width: 24, height: h, arches: 4 });
      this.addArchedWall(this.menWalls, { x: -12, z: 0, rotY: Math.PI / 2, width: 18, height: h, arches: 3 });
      this.addArchedWall(this.menWalls, { x: 12, z: 0, rotY: -Math.PI / 2, width: 18, height: h, arches: 3 });

      // سجادة
      const rug = this.canvasTexture(128, 128, (c, w, hh) => {
        c.fillStyle = '#7a2f2f'; c.fillRect(0, 0, w, hh);
        c.strokeStyle = '#d4a353'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, hh - 12);
        c.fillStyle = '#d4a353';
        c.beginPath(); c.moveTo(w / 2, 24); c.lineTo(w - 24, hh / 2); c.lineTo(w / 2, hh - 24); c.lineTo(24, hh / 2); c.closePath(); c.fill();
        c.fillStyle = '#7a2f2f';
        c.beginPath(); c.moveTo(w / 2, 46); c.lineTo(w - 46, hh / 2); c.lineTo(w / 2, hh - 46); c.lineTo(46, hh / 2); c.closePath(); c.fill();
      }, 3, 2);
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(15, 10.5), new THREE.MeshLambertMaterial({ map: rug }));
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(0, 0.015, 1.3);
      g.add(carpet);

      // منبر الحكواتي
      const pulpit = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.6, 2.4), this.mat.wood);
      pulpit.position.set(0, 0.3, -6);
      g.add(pulpit);
      const chair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.3), this.mat.wood);
      chair.position.set(0, 1.35, -6.9);
      g.add(chair);
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.38), new THREE.MeshLambertMaterial({ color: 0x7a2f2f }));
      book.position.set(0.8, 0.65, -5.6);
      g.add(book);
      if (global.HakawatiAvatar) {
        const hk = global.HakawatiAvatar.build({
          section: 'men', age: 'elder', height: 1.12, build: 1.1, skin: '#c68e63', outfit: 'qumbaz',
          outfitColor: '#6b4a2b', headwear: 'turban', features: { mustache: true, beard: true, glasses: false, headwear: true, face: true }
        });
        hk.position.set(0, 0.6, -6);
        g.add(hk);
      }

      // طاولات (25) أمام مقاعد الزبائن
      this.menSeats = [];
      for (let i = 0; i < 25; i++) {
        const col = i % 5;
        const row = Math.floor(i / 5);
        this.menSeats.push({ x: (col - 2) * 2.6, z: -2.4 + row * 1.9, rot: Math.PI });
      }
      this.addTables(g, this.menSeats.map((s) => ({ x: s.x, z: s.z - 0.8 })));

      // فوانيس متوهجة
      const lp = [];
      for (let x = -9; x <= 9; x += 3) lp.push({ x, y: 3.2, z: -8.4 });
      for (let z = -6; z <= 6; z += 4) { lp.push({ x: -11.4, y: 3.2, z }); lp.push({ x: 11.4, y: 3.2, z }); }
      this.addLanterns(g, lp);
    }

    buildWomenCourtyard() {
      const THREE = global.THREE;
      const g = this.womenGroup;
      this.womenWalls = new THREE.Group();
      g.add(this.womenWalls);
      const sand = new THREE.MeshLambertMaterial({ color: 0xe0c89a, flatShading: true });
      const h = 2.6;
      this.addArchedWall(this.womenWalls, { x: 0, z: -10, rotY: 0, width: 26, height: h, arches: 5, color: sand });
      this.addArchedWall(this.womenWalls, { x: 0, z: 10, rotY: Math.PI, width: 26, height: h, arches: 5, color: sand });
      this.addArchedWall(this.womenWalls, { x: -13, z: 0, rotY: Math.PI / 2, width: 20, height: h, arches: 4, color: sand });
      this.addArchedWall(this.womenWalls, { x: 13, z: 0, rotY: -Math.PI / 2, width: 20, height: h, arches: 4, color: sand });

      // بحرة (نافورة) ثمانية الأضلاع
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.5, 8), this.mat.stone);
      basin.position.set(0, 0.25, 0);
      g.add(basin);
      this.water = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.06, PERF.fountainSegments), new THREE.MeshLambertMaterial({ color: 0x5ec6e8, emissive: 0x0b3a52 }));
      this.water.position.set(0, 0.5, 0);
      g.add(this.water);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.9, 6), this.mat.stoneDark);
      spout.position.set(0, 0.95, 0);
      g.add(spout);
      this.jet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.22, 1.3, 6), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.7 }));
      this.jet.position.set(0, 1.9, 0);
      g.add(this.jet);

      // أشجار نارنج في الزوايا
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6);
      const leafGeo = new THREE.IcosahedronGeometry(1.05, 0);
      const orangeGeo = new THREE.SphereGeometry(0.11, 6, 5);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a3b21, flatShading: true });
      const leafMat = new THREE.MeshLambertMaterial({ color: 0x3f8a3a, flatShading: true });
      const orangeMat = new THREE.MeshLambertMaterial({ color: 0xf28c1b });
      [[-9, -6.5], [9, -6.5], [-9, 6.5], [9, 6.5]].forEach(([x, z]) => {
        const t = new THREE.Mesh(trunkGeo, trunkMat);
        t.position.set(x, 0.8, z);
        g.add(t);
        const l1 = new THREE.Mesh(leafGeo, leafMat);
        l1.position.set(x, 2.3, z);
        g.add(l1);
        const l2 = new THREE.Mesh(leafGeo, leafMat);
        l2.position.set(x + 0.4, 3.0, z - 0.2);
        l2.scale.setScalar(0.75);
        g.add(l2);
        [[0.9, 2.2, 0.3], [-0.7, 2.5, 0.6], [0.2, 2.0, -0.95], [-0.3, 3.1, 0.5]].forEach(([dx, dy, dz]) => {
          const o = new THREE.Mesh(orangeGeo, orangeMat);
          o.position.set(x + dx, dy, z + dz);
          g.add(o);
        });
      });

      // 25 مقعداً على حلقتين حول البحرة (وجوههم نحو المركز) وطاولات أمامهم
      this.womenSeats = [];
      for (let i = 0; i < 25; i++) {
        const inner = i < 10;
        const idx = inner ? i : i - 10;
        const count = inner ? 10 : 15;
        const radius = inner ? 4.3 : 7.2;
        const a = (idx / count) * Math.PI * 2 + (inner ? 0 : 0.2);
        const x = Math.sin(a) * radius;
        const z = Math.cos(a) * radius * 0.85;
        this.womenSeats.push({ x, z, rot: Math.atan2(-x, -z) });
      }
      this.addTables(g, this.womenSeats.map((s) => ({ x: s.x + Math.sin(s.rot) * 0.8, z: s.z + Math.cos(s.rot) * 0.8 })));
      const lp = [];
      for (let x = -10; x <= 10; x += 4) { lp.push({ x, y: 2.4, z: -9.4 }); lp.push({ x, y: 2.4, z: 9.4 }); }
      this.addLanterns(g, lp);
    }

    createStars() {
      const THREE = global.THREE;
      const geo = new THREE.BufferGeometry();
      const count = PERF.starCount;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 40;
        pos[i * 3 + 1] = 7 + Math.random() * 8;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff3b0, size: 0.16 }));
    }

    init2DFallback() {
      this.ctx = this.canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    applyQuality(q) {
      this.quality = DPR_BY_QUALITY[q] ? q : 'medium';
      if (!this.hasThree || !this.renderer) return;
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_BY_QUALITY[this.quality], PERF.maxDpr);
      this.renderer.setPixelRatio(dpr);
      this.resize();
    }

    // ===== أزرار الكاميرا =====
    zoomIn() { if (this.orbit) this.orbit.zoomBy(0.8); }
    zoomOut() { if (this.orbit) this.orbit.zoomBy(1.25); }
    resetCamera() { if (this.orbit) this.orbit.reset(); }

    // ===== تحويل صورة إلى بيئة 3D: لوحة بانورامية مقوّسة تُزاح رؤوسها بحسب سطوع الصورة =====
    setPhotoEnvironment(url) {
      if (!this.hasThree) return Promise.reject(new Error('Three.js غير متوفر'));
      const THREE = global.THREE;
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          this.clearPhotoEnvironment();
          const maxW = 1024;
          const scale = Math.min(1, maxW / img.naturalWidth);
          const cw = Math.max(16, Math.round(img.naturalWidth * scale));
          const ch = Math.max(16, Math.round(img.naturalHeight * scale));
          const tex = document.createElement('canvas');
          tex.width = cw;
          tex.height = ch;
          tex.getContext('2d').drawImage(img, 0, 0, cw, ch);
          const depthCanvas = document.createElement('canvas');
          const SX = 64;
          const SY = 36;
          depthCanvas.width = SX + 1;
          depthCanvas.height = SY + 1;
          const dctx = depthCanvas.getContext('2d');
          dctx.drawImage(img, 0, 0, SX + 1, SY + 1);
          const px = dctx.getImageData(0, 0, SX + 1, SY + 1).data;

          const geo = new THREE.PlaneGeometry(2, 2, SX, SY);
          const pos = geo.attributes.position;
          const R = 24;
          const span = Math.PI * 0.75;
          for (let iy = 0; iy <= SY; iy++) {
            for (let ix = 0; ix <= SX; ix++) {
              const vi = iy * (SX + 1) + ix;
              const lum = (px[vi * 4] * 0.299 + px[vi * 4 + 1] * 0.587 + px[vi * 4 + 2] * 0.114) / 255;
              const u = pos.getX(vi);
              const v = pos.getY(vi);
              const ang = u * span / 2;
              const r = R - (lum - 0.5) * 7;
              pos.setXYZ(vi, Math.sin(ang) * r, 9 + v * 9, -Math.cos(ang) * r + 4);
            }
          }
          geo.computeVertexNormals();
          const map = new THREE.CanvasTexture(tex);
          map.minFilter = THREE.LinearFilter;
          map.generateMipmaps = false;
          const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
          this.photoGroup.add(mesh);
          this.photoMesh = mesh;
          this.menWalls.visible = false;
          this.womenWalls.visible = false;
          resolve(mesh);
        };
        img.onerror = () => reject(new Error('تعذر تحميل الصورة'));
        img.src = url;
      });
    }

    clearPhotoEnvironment() {
      if (!this.photoMesh) return;
      this.photoGroup.remove(this.photoMesh);
      this.photoMesh.geometry.dispose();
      if (this.photoMesh.material.map) this.photoMesh.material.map.dispose();
      this.photoMesh.material.dispose();
      this.photoMesh = null;
      this.menWalls.visible = true;
      this.womenWalls.visible = true;
    }

    // دعم تحميل نماذج .glb مستقبلاً: يمرَّر رابط (أو Object URL) ويُضاف النموذج للمشهد.
    // يتطلب توفر THREE.GLTFLoader (يُحمَّل عند الحاجة) أو تمرير الصنف عبر setGLTFLoader.
    setGLTFLoader(LoaderClass) {
      this.GLTFLoader = LoaderClass;
    }

    loadGLB(url, { position = [0, 0, 0], scale = 1 } = {}) {
      const Loader = this.GLTFLoader || (global.THREE && global.THREE.GLTFLoader);
      if (!this.hasThree || !Loader) {
        return Promise.reject(new Error('GLTFLoader غير متوفر بعد'));
      }
      return new Promise((resolve, reject) => {
        new Loader().load(
          url,
          (gltf) => {
            const model = gltf.scene;
            model.position.set(position[0], position[1], position[2]);
            model.scale.setScalar(scale);
            model.traverse((o) => {
              if (o.isMesh) {
                o.castShadow = false;
                o.receiveShadow = false;
              }
            });
            this.scene.add(model);
            this.models.push(model);
            resolve(model);
          },
          undefined,
          reject
        );
      });
    }

    setWing(wing) {
      this.activeWing = wing === 'women' ? 'women' : 'men';
      if (this.hasThree) {
        // الفصل التام: مشهد واحد فقط ظاهر في كل مرة
        this.menGroup.visible = this.activeWing === 'men';
        this.womenGroup.visible = this.activeWing === 'women';
      }
      this.syncScene();
    }

    updateState(state) {
      this.state = state;
      this.syncScene();
    }

    bumpAvatars() {
      this.avatarVersion += 1;
      this.syncScene();
    }

    syncScene() {
      if (!this.state || !this.hasThree) return;
      const THREE = global.THREE;

      const env = this.state.environment || { sky: '#140d08', accent: '#d4a353' };
      this.scene.background = new THREE.Color(this.state.starryNight ? '#070b19' : env.sky);
      this.keyLight.color = new THREE.Color(this.state.bakhoorActive ? '#ffcf70' : env.accent);
      this.jet.visible = Boolean(this.state.fountainActive || this.activeWing === 'women');
      this.stars.visible = Boolean(this.state.starryNight);

      const wing = this.activeWing;
      const patrons = (this.state[wing]?.active || []).slice(0, 25);
      const signature = `${wing}|${this.avatarVersion}|${patrons.map((p) => p.username).join(',')}`;
      if (signature === this.patronSignature) return;
      this.patronSignature = signature;

      const holder = wing === 'women' ? this.womenPatrons : this.menPatrons;
      while (holder.children.length) holder.remove(holder.children[0]);
      const seats = wing === 'women' ? this.womenSeats : this.menSeats;
      const Avatar = global.HakawatiAvatar;
      patrons.forEach((p, i) => {
        let cfg = this.resolveAvatar ? this.resolveAvatar(p.username, wing) : null;
        if (!cfg || cfg.section !== wing) cfg = Avatar.defaultFor(p.username, wing);
        const fig = Avatar.build(cfg);
        fig.position.set(seats[i].x, 0, seats[i].z);
        fig.rotation.y = seats[i].rot;
        holder.add(fig);
        const badge = this.nameBadge(p.username);
        const topY = 1.95 * ((cfg && cfg.height) || 1) + 0.45;
        badge.position.set(seats[i].x, topY, seats[i].z);
        holder.add(badge);
      });
    }

    // شارة اسم شفافة فوق الرأس: دائرة ملف شخصي + اسم المستخدم
    nameBadge(username) {
      const THREE = global.THREE;
      if (!this.badgeCache) this.badgeCache = new Map();
      const name = String(username || '').slice(0, 18);
      let mat = this.badgeCache.get(name);
      if (!mat) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 64;
        const g = c.getContext('2d');
        g.font = 'bold 26px sans-serif';
        const tw = Math.min(180, g.measureText(name).width);
        const w = tw + 68;
        const x0 = (256 - w) / 2;
        g.fillStyle = 'rgba(30,20,12,0.62)';
        g.strokeStyle = 'rgba(242,201,125,0.8)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x0 + 32, 32, 28, Math.PI / 2, Math.PI * 1.5);
        g.arc(x0 + w - 32, 32, 28, Math.PI * 1.5, Math.PI / 2);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#d4a353';
        g.beginPath();
        g.arc(x0 + 32, 32, 20, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#2a1a0e';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(name.charAt(0).toUpperCase(), x0 + 32, 33);
        g.fillStyle = '#fff4de';
        g.textAlign = 'left';
        g.fillText(name, x0 + 60, 33, 180);
        const tex = new THREE.CanvasTexture(c);
        mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
        this.badgeCache.set(name, mat);
      }
      const sp = new THREE.Sprite(mat);
      sp.scale.set(1.9, 0.475, 1);
      return sp;
    }

    resize() {
      const w = Math.max(320, Math.floor(window.innerWidth));
      const h = Math.max(200, Math.floor(window.innerHeight));
      if (this.hasThree && this.renderer) {
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
      } else {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    animate() {
      if (!this.running || this.rafPending) return;
      this.rafPending = true;
      requestAnimationFrame((now) => {
        this.rafPending = false;
        this.animate();
        // تحديد الإطارات (~30fps) لتوفير الطاقة على الأجهزة الضعيفة
        if (now - this.lastFrame < 1000 / PERF.targetFps - 2) return;
        this.lastFrame = now;
        this.draw(now);
      });
    }

    draw(now) {
      if (this.hasThree && this.renderer) {
        // حركات خفيفة للديكور فقط (لا حركة للكاميرا إطلاقاً)
        const flicker = 1.4 + Math.sin(now * 0.004) * 0.08 + Math.sin(now * 0.011) * 0.04;
        this.keyLight.intensity = flicker;
        if (this.water && this.activeWing === 'women') {
          this.water.scale.setScalar(1 + Math.sin(now * 0.003) * 0.012);
          this.jet.scale.y = 1 + Math.sin(now * 0.008) * 0.08;
        }
        this.renderer.render(this.scene, this.camera);
      } else if (this.ctx) {
        const { width, height } = this.canvas;
        this.ctx.fillStyle = '#140d08';
        this.ctx.fillRect(0, 0, width, height);
        this.ctx.fillStyle = '#d4a353';
        this.ctx.font = 'bold 20px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('تعذر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح', width / 2, height / 2);
      }
    }
  }

  Cafe3DStage.PERF = PERF;
  Cafe3DStage.CAMERA = CAMERA;
  global.Cafe3DStage = Cafe3DStage;
})(window);
