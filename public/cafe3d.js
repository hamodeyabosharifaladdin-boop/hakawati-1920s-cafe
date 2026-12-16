(function (global) {
  // ملف تعريف الأداء المتوازن (~35%): Mid-Low Poly، بدون ظلال، DPR محدود، إضاءة دافئة خفيفة.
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

  class Cafe3DStage {
    constructor(canvas) {
      this.canvas = canvas;
      this.quality = 'medium';
      this.activeWing = 'men';
      this.state = null;
      this.models = [];
      this.lastFrame = 0;
      this.hasThree = typeof global.THREE !== 'undefined';
      this.running = true;

      if (this.hasThree) {
        this.initThree();
      } else {
        this.init2DFallback();
      }
      document.addEventListener('visibilitychange', () => {
        this.running = !document.hidden;
        if (this.running) this.animate();
      });
      this.animate();
    }

    initThree() {
      const THREE = global.THREE;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#140d08');

      this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 60);
      this.camera.position.set(0, 8.5, 13.5);
      this.camera.lookAt(0, 1.2, 0);

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: false,
        powerPreference: 'low-power'
      });
      this.renderer.shadowMap.enabled = PERF.shadows;
      this.applyQuality(this.quality);

      // إضاءة دافئة بدون ظلال ثقيلة: محيطية + نقطية واحدة
      this.scene.add(new THREE.AmbientLight(0xffdca8, 0.85));
      this.keyLight = new THREE.PointLight(0xffb347, 1.6, 32);
      this.keyLight.position.set(0, 6.5, 2);
      this.keyLight.castShadow = false;
      this.scene.add(this.keyLight);

      // مواد وهندسة مشتركة (إعادة استخدام لتقليل الذاكرة)
      this.geo = {
        patron: new THREE.CylinderGeometry(0.32, 0.36, 0.9, PERF.cylinderSegments),
        fountain: new THREE.CylinderGeometry(1.1, 1.3, 0.5, PERF.fountainSegments)
      };
      this.mat = {
        men: new THREE.MeshLambertMaterial({ color: 0x38bdf8 }),
        women: new THREE.MeshLambertMaterial({ color: 0xe879f9 })
      };

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 16),
        new THREE.MeshLambertMaterial({ color: 0x3b281a })
      );
      floor.rotation.x = -Math.PI / 2;
      this.scene.add(floor);

      const stage = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.6, 2.6),
        new THREE.MeshLambertMaterial({ color: 0x6b4423 })
      );
      stage.position.set(0, 0.3, -4.5);
      this.scene.add(stage);

      const chair = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.4, 0.9),
        new THREE.MeshLambertMaterial({ color: 0xd4a353 })
      );
      chair.position.set(0, 1.3, -4.5);
      this.scene.add(chair);

      this.seatGroup = new THREE.Group();
      this.scene.add(this.seatGroup);

      this.fountain = new THREE.Mesh(this.geo.fountain, new THREE.MeshLambertMaterial({ color: 0x7dd3fc }));
      this.fountain.position.set(0, 0.25, 0);
      this.fountain.visible = false;
      this.scene.add(this.fountain);

      this.stars = this.createStars();
      this.stars.visible = false;
      this.scene.add(this.stars);

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    createStars() {
      const THREE = global.THREE;
      const geo = new THREE.BufferGeometry();
      const count = PERF.starCount;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 26;
        pos[i * 3 + 1] = 6 + Math.random() * 6;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff3b0, size: 0.14 }));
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
      this.syncScene();
    }

    updateState(state) {
      this.state = state;
      this.syncScene();
    }

    syncScene() {
      if (!this.state || !this.hasThree) return;
      const THREE = global.THREE;

      const env = this.state.environment || { sky: '#140d08', accent: '#d4a353' };
      this.scene.background = new THREE.Color(this.state.starryNight ? '#070b19' : env.sky);
      this.keyLight.color = new THREE.Color(this.state.bakhoorActive ? '#ffcf70' : env.accent);
      this.fountain.visible = Boolean(this.state.fountainActive || this.activeWing === 'women');
      this.stars.visible = Boolean(this.state.starryNight);

      // هندسة ومواد مشتركة: لا حاجة لـ dispose لكل زبون
      while (this.seatGroup.children.length) {
        this.seatGroup.remove(this.seatGroup.children[0]);
      }

      const patrons = (this.state[this.activeWing]?.active || []).slice(0, 25);
      const mat = this.activeWing === 'women' ? this.mat.women : this.mat.men;
      patrons.forEach((_p, i) => {
        const col = i % 5;
        const row = Math.floor(i / 5);
        const mesh = new THREE.Mesh(this.geo.patron, mat);
        mesh.position.set((col - 2) * 2.4, 0.45, (row - 1) * 1.9 + 1.2);
        this.seatGroup.add(mesh);
      });
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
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
        this.draw();
      });
    }

    draw() {
      if (this.hasThree && this.renderer) {
        const t = Date.now() * 0.0004;
        this.camera.position.x = Math.sin(t) * 1.1;
        this.camera.lookAt(0, 1.1, 0);
        this.renderer.render(this.scene, this.camera);
      } else if (this.ctx) {
        const { width, height } = this.canvas;
        this.ctx.fillStyle = '#140d08';
        this.ctx.fillRect(0, 0, width, height);
        this.ctx.fillStyle = '#d4a353';
        this.ctx.font = 'bold 20px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('مقهى الحكواتي 1920 — العرض المباشر', width / 2, height / 2);
      }
    }
  }

  Cafe3DStage.PERF = PERF;
  global.Cafe3DStage = Cafe3DStage;
})(window);
