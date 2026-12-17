'use strict';

require('dotenv').config();
const crypto = require('crypto');
const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const { GIFTS } = require('./gifts');
const { CafeGameEngine } = require('./state');
const { TikTokLiveBridge } = require('./live');
const { AvatarStore, normalizeName } = require('./avatars');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || '').trim();
// لا توجد أي قيمة سرية مكتوبة في الكود: إن لم يُضبط SESSION_SECRET يُولَّد مفتاح عشوائي عند كل تشغيل.
const SESSION_SECRET =
  String(process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function isLoopback(req) {
  const ip = String(req.socket?.remoteAddress || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function createAdminToken() {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', iat: Date.now(), exp: Date.now() + 7 * 24 * 3600 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token) {
  if (!ADMIN_PASSWORD) return false;
  if (!token || !String(token).includes('.')) return false;
  const [payload, sig] = String(token).split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Boolean(data && data.role === 'admin' && data.exp > Date.now());
  } catch (_) {
    return false;
  }
}

function createApp() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: false }
  });

  app.use(express.json({ limit: '32kb' }));

  // رؤوس حماية أساسية
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));
  // Three.js يُخدَّم محلياً من الحزمة (بدون CDN خارجي)
  app.use('/vendor/three', express.static(path.join(__dirname, '..', 'node_modules', 'three', 'build')));

  const engine = new CafeGameEngine();
  const liveBridge = new TikTokLiveBridge({
    engine,
    io,
    dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data')
  });

  const avatars = new AvatarStore(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
  const avatarHits = new Map();
  function avatarRateLimited(req) {
    const ip = String(req.socket?.remoteAddress || 'x');
    const now = Date.now();
    const recent = (avatarHits.get(ip) || []).filter((t) => now - t < 60000);
    recent.push(now);
    avatarHits.set(ip, recent);
    return recent.length > 30;
  }

  function requireAdmin(req, res, next) {
    // دون ADMIN_PASSWORD: الإدارة متاحة للجهاز المحلي فقط (تطوير)، ومغلقة على أي استضافة عامة.
    if (!ADMIN_PASSWORD) {
      if (isLoopback(req)) return next();
      return res.status(403).json({ error: 'admin_disabled', message: 'عيّن ADMIN_PASSWORD لتفعيل الإدارة' });
    }
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!verifyAdminToken(token)) {
      return res.status(401).json({ error: 'unauthorized', message: 'كلمة مرور الإدارة مطلوبة' });
    }
    return next();
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'hakawati-1920s-cafe',
      giftsCount: GIFTS.length,
      adminProtected: Boolean(ADMIN_PASSWORD),
      live: liveBridge.getStatus()
    });
  });

  app.get('/api/gifts', (_req, res) => {
    res.json({
      total: GIFTS.length,
      gifts: GIFTS
    });
  });

  app.get('/api/state', (_req, res) => {
    res.json({
      state: engine.getSnapshot(),
      live: liveBridge.getStatus()
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = String(req.body?.password || '').trim();
    if (!ADMIN_PASSWORD) {
      return res.status(403).json({ ok: false, error: 'admin_disabled' });
    }
    if (safeEqual(password, ADMIN_PASSWORD)) {
      return res.json({ ok: true, token: createAdminToken() });
    }
    return res.status(403).json({ ok: false, error: 'invalid_password' });
  });

  app.get('/api/admin/verify', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/admin/environment', requireAdmin, (req, res) => {
    const env = engine.setEnvironment(req.body?.environmentId);
    if (!env) return res.status(400).json({ error: 'invalid_environment' });
    io.emit('state:update', engine.getSnapshot());
    return res.json({ ok: true, environment: env });
  });

  app.post('/api/admin/rotate-story', requireAdmin, (_req, res) => {
    const snapshot = engine.rotateNextStory();
    io.emit('state:update', snapshot);
    res.json({ ok: true, state: snapshot });
  });

  app.post('/api/admin/config', requireAdmin, (req, res) => {
    const { tiktokUsername, scheduledOpeningTime, selectedHakawati, workers } = req.body || {};
    if (typeof scheduledOpeningTime === 'string' && scheduledOpeningTime.trim()) {
      engine.state.scheduledOpeningTime = scheduledOpeningTime.trim();
    }
    if (typeof selectedHakawati === 'string' && selectedHakawati.trim()) {
      engine.state.selectedHakawati = selectedHakawati.trim();
    }
    if (Array.isArray(workers) && workers.length > 0) {
      engine.state.workers = workers.slice(0, 3).map((w) => String(w).trim()).filter(Boolean);
    }
    if (typeof tiktokUsername === 'string') {
      liveBridge.setUsername(tiktokUsername);
    }
    const snapshot = engine.getSnapshot();
    io.emit('state:update', snapshot);
    res.json({ ok: true, state: snapshot, live: liveBridge.getStatus() });
  });

  app.post('/api/admin/test-gift', requireAdmin, (req, res) => {
    const { giftName, username, wing } = req.body || {};
    const result = engine.handleGift({
      giftName: giftName || 'Rose',
      username: username || 'مختبر_البث',
      wing: wing || 'men'
    });
    io.emit('gift:received', result);
    io.emit('state:update', engine.getSnapshot());
    res.json({ ok: true, result, state: engine.getSnapshot() });
  });

  // تصاميم الشخصيات: محفوظة بشكل دائم في DATA_DIR/avatars.json وتظهر تلقائياً في كل بث
  app.get('/api/avatar/:username', (req, res) => {
    const username = normalizeName(req.params.username);
    if (!username) return res.status(400).json({ ok: false, error: 'invalid_username' });
    return res.json({ ok: true, username, avatar: avatars.get(username) });
  });

  app.post('/api/avatar', (req, res) => {
    if (avatarRateLimited(req)) return res.status(429).json({ ok: false, error: 'too_many_requests' });
    const username = normalizeName(req.body?.username);
    if (!username) return res.status(400).json({ ok: false, error: 'invalid_username' });
    const saved = avatars.set(username, req.body?.avatar);
    if (!saved) return res.status(507).json({ ok: false, error: 'storage_full' });
    return res.json({ ok: true, username, avatar: saved });
  });

  app.post('/api/chat', (req, res) => {
    const { username, comment, wing } = req.body || {};
    const result = engine.handleChatMessage({
      username: username || 'ضيف',
      comment: comment || '',
      wing: wing || 'men'
    });
    if (!result.allowed) {
      return res.status(400).json({ ok: false, error: result.reason });
    }
    io.emit('chat:message', {
      sender: username || 'ضيف',
      text: result.cleanText,
      withdrawn: result.withdrawn,
      wing: result.wing
    });
    io.emit('state:update', engine.getSnapshot());
    return res.json({ ok: true, result, state: engine.getSnapshot() });
  });

  io.on('connection', (socket) => {
    socket.emit('state:update', engine.getSnapshot());
    socket.emit('live:status', liveBridge.getStatus());
  });

  return { app, server, io, engine, liveBridge };
}

if (require.main === module) {
  const { server, liveBridge } = createApp();
  server.listen(PORT, () => {
    console.log(`[hakawati-1920s-cafe] running on port ${PORT}`);
    if (process.env.TIKTOK_USERNAME) {
      liveBridge.connect();
    }
  });
}

module.exports = { createApp, createAdminToken, verifyAdminToken };
