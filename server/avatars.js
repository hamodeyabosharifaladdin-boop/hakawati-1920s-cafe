'use strict';

const fs = require('fs');
const path = require('path');

// تصميم الشخصية: كل القيم تُفحص بقوائم بيضاء، فلا يُقبل أي نص حر من العميل.
const SECTIONS = ['men', 'women'];
const AGES = ['young', 'adult', 'elder'];
const OUTFITS = { men: ['thobe', 'jalabiya', 'qumbaz', 'shirwal'], women: ['abaya', 'thobe', 'jalabiya'] };
const HEADWEAR = { men: ['none', 'tarboosh', 'turban', 'ghutra'], women: ['none', 'scarf'] };
const MAX_AVATARS = 5000;
const HEX = /^#[0-9a-fA-F]{6}$/;

function normalizeName(username) {
  return String(username || '').trim().toLowerCase().replace(/^@/, '').slice(0, 30);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function pick(list, v, fallback) {
  return list.includes(v) ? v : fallback;
}

function hex(v, fallback) {
  return HEX.test(String(v || '')) ? String(v).toLowerCase() : fallback;
}

function sanitizeAvatar(input) {
  const src = input && typeof input === 'object' ? input : {};
  const section = pick(SECTIONS, src.section, 'men');
  const f = src.features && typeof src.features === 'object' ? src.features : {};
  const isMen = section === 'men';
  return {
    section,
    age: pick(AGES, src.age, 'adult'),
    height: clampNum(src.height, 0.85, 1.2, 1),
    build: clampNum(src.build, 0.8, 1.3, 1),
    skin: hex(src.skin, '#e0b48c'),
    outfit: pick(OUTFITS[section], src.outfit, OUTFITS[section][0]),
    outfitColor: hex(src.outfitColor, '#c9b58a'),
    headwear: pick(HEADWEAR[section], src.headwear, 'none'),
    features: {
      // الفصل التام: خيارات الشارب واللحية للرجال فقط
      mustache: isMen && Boolean(f.mustache),
      beard: isMen && Boolean(f.beard),
      glasses: Boolean(f.glasses),
      headwear: f.headwear !== false,
      face: f.face !== false
    }
  };
}

class AvatarStore {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'avatars.json');
    this.items = {};
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && typeof parsed === 'object') this.items = parsed;
      }
    } catch (_) {
      this.items = {};
    }
  }

  get(username) {
    const key = normalizeName(username);
    return key && this.items[key] ? this.items[key] : null;
  }

  set(username, avatar) {
    const key = normalizeName(username);
    if (!key) return null;
    if (!this.items[key] && Object.keys(this.items).length >= MAX_AVATARS) return null;
    const clean = sanitizeAvatar(avatar);
    this.items[key] = clean;
    this.persist();
    return clean;
  }

  persist() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.items, null, 2));
      fs.renameSync(tmp, this.file);
    } catch (_) {
      // الحفظ على القرص اختياري: تبقى النسخة في الذاكرة إن تعذر الكتابة
    }
  }
}

module.exports = { AvatarStore, sanitizeAvatar, normalizeName };
