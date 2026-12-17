(function (global) {
  // مكتبة أصوات خلفية مولَّدة بالكامل عبر Web Audio API (بدون ملفات صوتية): تعمل دون إنترنت.
  const SOUNDS = {
    murmur: 'همس المقهى العتيق',
    fountain: 'خرير البحرة',
    cups: 'رنة فناجين الشاي',
    oud: 'نغم عود هادئ',
    qanun: 'نغم قانون هادئ'
  };
  // سلم مقام حجاز تقريبي (ترددات بالهرتز) للنغم الهادئ
  const SCALE = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 293.66, 311.13];

  class Ambience {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.volume = 0.5;
      this.loop = true;
      this.current = null;
      this.timers = [];
      this.nodes = [];
    }

    ensure() {
      if (this.ctx) return this.ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    }

    noiseBuffer(seconds) {
      const ctx = this.ctx;
      const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    noiseSource() {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(2);
      src.loop = true;
      src.start();
      this.nodes.push(src);
      return src;
    }

    setVolume(v) {
      this.volume = Math.min(1, Math.max(0, Number(v)));
      if (this.master) this.master.gain.value = this.volume;
    }

    setLoop(on) {
      this.loop = Boolean(on);
    }

    stop() {
      this.timers.forEach((t) => clearTimeout(t));
      this.timers = [];
      this.nodes.forEach((n) => { try { n.stop(); } catch (_) { /* تجاهل */ } try { n.disconnect(); } catch (_) { /* تجاهل */ } });
      this.nodes = [];
      this.current = null;
    }

    play(name) {
      if (!SOUNDS[name]) return false;
      const ctx = this.ensure();
      if (!ctx) return false;
      if (ctx.state === 'suspended') ctx.resume();
      this.stop();
      this.current = name;
      if (name === 'murmur') this.murmur();
      if (name === 'fountain') this.fountain();
      if (name === 'cups') this.schedule(() => this.clink(), 1200, 3200);
      if (name === 'oud') this.schedule(() => this.pluck('oud'), 900, 2200);
      if (name === 'qanun') this.schedule(() => this.pluck('qanun'), 500, 1500);
      return true;
    }

    // نغمات متقطعة تتكرر ما دام خيار التكرار مفعلاً
    schedule(fn, minMs, maxMs) {
      const tick = () => {
        fn();
        if (!this.loop) { this.current = null; return; }
        this.timers.push(setTimeout(tick, minMs + Math.random() * (maxMs - minMs)));
      };
      tick();
    }

    murmur() {
      const ctx = this.ctx;
      const src = this.noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.value = 0.18;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.23;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.07;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      lfo.start();
      this.nodes.push(lfo);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      this.nodes.push(g);
    }

    fountain() {
      const ctx = this.ctx;
      const src = this.noiseSource();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1500;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 6500;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 3.1;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      lfo.start();
      this.nodes.push(lfo);
      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      this.nodes.push(g);
    }

    clink() {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const base = 2200 + Math.random() * 1400;
      [1, 2.4].forEach((mult, i) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = base * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25 / (i + 1), t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 + i * 0.1);
        o.connect(g);
        g.connect(this.master);
        o.start(t);
        o.stop(t + 0.6);
      });
    }

    // نقرة وترية: العود بطابع دافئ (مثلثي)، والقانون أكثر لمعاناً (منشاري مع مرشح)
    pluck(kind) {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const f = SCALE[Math.floor(Math.random() * SCALE.length)] * (kind === 'qanun' ? 2 : 1);
      const o = ctx.createOscillator();
      o.type = kind === 'qanun' ? 'sawtooth' : 'triangle';
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(kind === 'qanun' ? 3200 : 1400, t);
      lp.frequency.exponentialRampToValueAtTime(400, t + 1.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'qanun' ? 1.8 : 2.4));
      o.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 2.6);
    }
  }

  global.HakawatiAmbience = { Ambience, SOUNDS };
})(window);
