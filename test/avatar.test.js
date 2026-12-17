'use strict';

// اختبارات واجهة حفظ الشخصيات (GET /api/avatar/:username و POST /api/avatar) وفحص القيم.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakawati-avatars-'));
process.env.DATA_DIR = dataDir;
const { createApp } = require('../server/index');
const { sanitizeAvatar } = require('../server/avatars');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

(async () => {
  const { server } = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(`${base}/api/avatar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  await test('A1. POST then GET returns the saved avatar (case-insensitive, @ ignored)', async () => {
    const r = await post({ username: '@Abu_Salim', avatar: { section: 'men', age: 'elder', headwear: 'turban', features: { beard: true, mustache: true } } });
    assert.strictEqual(r.status, 200);
    const g = await (await fetch(`${base}/api/avatar/abu_salim`)).json();
    assert.strictEqual(g.avatar.age, 'elder');
    assert.strictEqual(g.avatar.headwear, 'turban');
    assert.strictEqual(g.avatar.features.beard, true);
  });

  await test('A2. Persisted to DATA_DIR/avatars.json (survives restart)', async () => {
    const file = path.join(dataDir, 'avatars.json');
    assert.ok(fs.existsSync(file));
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(saved.abu_salim);
    const { AvatarStore } = require('../server/avatars');
    assert.strictEqual(new AvatarStore(dataDir).get('Abu_Salim').age, 'elder');
  });

  await test('A3. Unknown user returns null avatar; empty name rejected', async () => {
    const g = await (await fetch(`${base}/api/avatar/nobody_here`)).json();
    assert.strictEqual(g.avatar, null);
    const r = await post({ username: '   ', avatar: {} });
    assert.strictEqual(r.status, 400);
  });

  await test('A4. Women section: no mustache/beard, no men headwear or men outfits', () => {
    const a = sanitizeAvatar({ section: 'women', outfit: 'qumbaz', headwear: 'ghutra', features: { mustache: true, beard: true } });
    assert.strictEqual(a.features.mustache, false);
    assert.strictEqual(a.features.beard, false);
    assert.strictEqual(a.headwear, 'none');
    assert.strictEqual(a.outfit, 'abaya');
  });

  await test('A5. Values are whitelisted/clamped; unknown fields and bad colors dropped', () => {
    const a = sanitizeAvatar({ section: 'x', age: '<script>', height: 99, build: -5, skin: 'red', outfitColor: '#zzzzzz', evil: 'x' });
    assert.strictEqual(a.section, 'men');
    assert.strictEqual(a.age, 'adult');
    assert.strictEqual(a.height, 1.2);
    assert.strictEqual(a.build, 0.8);
    assert.strictEqual(a.skin, '#e0b48c');
    assert.strictEqual(a.outfitColor, '#c9b58a');
    assert.strictEqual(a.evil, undefined);
  });

  await test('A6. Hide/show feature toggles are stored per user', async () => {
    await post({ username: 'sara', avatar: { section: 'women', features: { glasses: true, headwear: false, face: false } } });
    const g = await (await fetch(`${base}/api/avatar/sara`)).json();
    assert.strictEqual(g.avatar.features.glasses, true);
    assert.strictEqual(g.avatar.features.headwear, false);
    assert.strictEqual(g.avatar.features.face, false);
  });

  await test('A7. POST is rate-limited (429 after 30 requests per minute)', async () => {
    let last = 200;
    for (let i = 0; i < 40; i++) last = (await post({ username: `u${i}`, avatar: {} })).status;
    assert.strictEqual(last, 429);
  });

  server.close();
  console.log(`\nALL ${passed} AVATAR TESTS PASSED.`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
