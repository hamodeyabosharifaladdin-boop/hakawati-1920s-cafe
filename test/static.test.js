'use strict';

// فحوص ثابتة: الملصقات الـ30، منع الإيموجي وSVG، خلو الكود من الأسرار، وقيود الأداء.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const STICKERS = path.join(ROOT, 'public', 'assets', 'stickers');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

const EMOJI_RE = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2300}-\u{23FF}]/u;
const textFiles = walk(ROOT).filter((f) => /\.(js|json|html|css|md|example)$/.test(f) && !/package-lock\.json$/.test(f));

test('S1. 30 PNG stickers exist in ui(01-10) / chat(11-20) / interactive(21-30) with valid PNG signature', () => {
  const groups = { ui: [1, 10], chat: [11, 20], interactive: [21, 30] };
  for (const [dir, [from, to]] of Object.entries(groups)) {
    const files = fs.readdirSync(path.join(STICKERS, dir)).filter((f) => f.endsWith('.png')).sort();
    assert.strictEqual(files.length, 10, `${dir} must have 10 PNGs`);
    files.forEach((f, i) => {
      assert.ok(f.startsWith(String(from + i).padStart(2, '0') + '_'), `${f} numbering`);
      const buf = fs.readFileSync(path.join(STICKERS, dir, f));
      assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `${f} is a PNG`);
      assert.strictEqual(buf.readUInt8(25), 6, `${f} has alpha (RGBA)`);
    });
    assert.ok(to - from === 9);
  }
});

test('S2. stickers-index.json lists exactly the 30 existing files', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(STICKERS, 'stickers-index.json'), 'utf8'));
  const all = [...idx.ui, ...idx.chat, ...idx.interactive];
  assert.strictEqual(all.length, 30);
  all.forEach((u) => assert.ok(fs.existsSync(path.join(ROOT, 'public', u)), `${u} missing`));
});

test('S3. No emoji characters in any source/doc file', () => {
  const bad = textFiles.filter((f) => EMOJI_RE.test(fs.readFileSync(f, 'utf8')));
  assert.deepStrictEqual(bad, []);
});

test('S4. No SVG anywhere (files, inline markup, data URIs)', () => {
  const svgFiles = walk(ROOT).filter((f) => /\.svg$/i.test(f));
  assert.deepStrictEqual(svgFiles, []);
  const inline = textFiles.filter((f) => path.basename(f) !== 'static.test.js' && /<svg|image\/svg|\.svg\b/i.test(fs.readFileSync(f, 'utf8')));
  assert.deepStrictEqual(inline, []);
});

test('S5. Public code has no hard-coded secrets (.env.example values empty, no default secret)', () => {
  const env = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  ['TIKTOK_USERNAME', 'ADMIN_PASSWORD', 'EULER_API_KEY', 'SESSION_SECRET'].forEach((k) => {
    assert.ok(new RegExp(`^${k}=\\s*$`, 'm').test(env), `${k} must be empty`);
  });
  const server = fs.readFileSync(path.join(ROOT, 'server', 'index.js'), 'utf8');
  assert.ok(!/dev-secret/.test(server));
  const leaks = textFiles.filter((f) => /(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{12,})/.test(fs.readFileSync(f, 'utf8')));
  assert.deepStrictEqual(leaks, []);
});

test('S6. cafe3d.js performance profile: DPR<=1.25, no shadows, low poly, GLB hook', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public', 'cafe3d.js'), 'utf8');
  assert.ok(/maxDpr:\s*1\.25/.test(src));
  assert.ok(/shadows:\s*false/.test(src));
  assert.ok(/cylinderSegments:\s*8/.test(src));
  assert.ok(/loadGLB\(/.test(src));
  assert.ok(!/castShadow\s*=\s*true/.test(src));
});

test('S7. Media support is local-only (Object URL, no upload)', () => {
  const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(/URL\.createObjectURL/.test(app));
  const mediaPart = app.slice(app.indexOf('الوسائط المحلية'), app.indexOf('الدردشة والتفاعلات'));
  assert.ok(!/fetch\(/.test(mediaPart), 'media section must not call fetch');
});

test('S8. Camera: orbit/zoom/reset exist with floor limit; no automatic camera motion or auto tab switching', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public', 'cafe3d.js'), 'utf8');
  assert.ok(/class OrbitRig/.test(src) && /maxPhi:\s*1\.45/.test(src));
  assert.ok(/zoomIn\(\)/.test(src) && /zoomOut\(\)/.test(src) && /resetCamera\(\)/.test(src));
  assert.ok(!/camera\.position\.x\s*=\s*Math\.sin/.test(src), 'no automatic camera sweep');
  assert.ok(!/autoRotate/.test(src));
  const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(!/setInterval\(/.test(app), 'no timers that could switch tabs');
});

test('S9. Avatar designer, ambience library and photo-to-3D present', () => {
  ['avatar.js', 'ambience.js'].forEach((f) => assert.ok(fs.existsSync(path.join(ROOT, 'public', f))));
  const amb = fs.readFileSync(path.join(ROOT, 'public', 'ambience.js'), 'utf8');
  ['murmur', 'fountain', 'cups', 'oud', 'qanun'].forEach((k) => assert.ok(amb.includes(k)));
  const cafe = fs.readFileSync(path.join(ROOT, 'public', 'cafe3d.js'), 'utf8');
  assert.ok(/setPhotoEnvironment\(/.test(cafe) && /loadGLB\(/.test(cafe));
});

test('S10. Collapsed UI: panels hidden by default, init is crash-resilient (WebGL failure must not stop app.js)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const c3d = fs.readFileSync(path.join(ROOT, 'public', 'cafe3d.js'), 'utf8');
  assert.ok(/\.overlay\s*\{[^}]*display:\s*none/.test(css), 'overlays hidden by default');
  assert.ok(/\.drawer\s*\{[^}]*visibility:\s*hidden/.test(css), 'gifts drawer hidden by default');
  ['giftsToggle', 'chatToggle', 'giftsCloseBtn', 'chatCloseBtn', 'seatsCloseBtn', 'avatarCloseBtn'].forEach((id) => assert.ok(html.includes(`id="${id}"`), id));
  assert.ok(/try\s*\{\s*this\.initThree\(\)/.test(c3d), 'initThree guarded');
  assert.ok(app.includes("safe('stage'"), 'stage creation guarded');
  assert.ok(html.includes('nameBadge') === false && c3d.includes('nameBadge'), 'name badges in 3D');
});

console.log(`\nALL ${passed} STATIC TESTS PASSED.`);
