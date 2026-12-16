'use strict';

const assert = require('assert');
const { GIFTS, findGiftByName } = require('../server/gifts');
const { CafeGameEngine, ENVIRONMENTS, DRINKS } = require('../server/state');
const { moderateText, extractMentions } = require('../server/moderation');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('1. 38 unique gifts across 3 categories (6 base, 16 trending, 16 custom)', () => {
  assert.strictEqual(GIFTS.length, 38);
  const ids = new Set(GIFTS.map((g) => g.id));
  assert.strictEqual(ids.size, 38);
  assert.strictEqual(GIFTS.filter((g) => g.category === 'base').length, 6);
  assert.strictEqual(GIFTS.filter((g) => g.category === 'trending').length, 16);
  assert.strictEqual(GIFTS.filter((g) => g.category === 'custom').length, 16);
});

test('2. 7 cultural environments and 7 drinks exist', () => {
  assert.strictEqual(ENVIRONMENTS.length, 7);
  assert.strictEqual(DRINKS.length, 7);
});

test('3. Strict moderation blocks insults/incitement and extracts @mentions', () => {
  const bad = moderateText('يا غبي انت');
  assert.strictEqual(bad.allowed, false);
  const good = moderateText('حكاية جميلة @أبو_أحمد @خالد_الشام');
  assert.strictEqual(good.allowed, true);
  assert.deepStrictEqual(extractMentions('اسحب @أبو_أحمد و @خالد_الشام'), ['أبو_أحمد', 'خالد_الشام']);
});

test('4. Withdrawal gift requires @mention, enforces 5-per-story cap, and resets on story rotation', () => {
  const engine = new CafeGameEngine();
  assert.ok(engine.state.men.active.some((p) => p.username === 'خالد_الشام'));

  // 1st withdrawal using Banana Peel + @mention
  engine.handleGift({ giftName: 'Banana Peel', username: 'الداعم1', wing: 'men' });
  const chatRes = engine.handleChatMessage({ username: 'الداعم1', comment: 'اطلع @خالد_الشام', wing: 'men' });
  assert.deepStrictEqual(chatRes.withdrawn, ['خالد_الشام']);
  assert.strictEqual(engine.state.withdrawalsUsedThisStory, 1);

  // Exhaust remaining 4 withdrawals
  engine.state.withdrawalsUsedThisStory = 5;
  const capped = engine.handleGift({ giftName: 'Danger Door', username: 'الداعم2', wing: 'men' });
  assert.ok(capped.actionMessage.includes('5/5'));

  // Rotate story resets cap to 0
  engine.rotateNextStory();
  assert.strictEqual(engine.state.withdrawalsUsedThisStory, 0);
});

test('5. Women courtyard (Ard Al-Diyar) stays isolated from Men Cafe gifts', () => {
  const engine = new CafeGameEngine();
  engine.handleGift({ giftName: "Galaxy's Bestest", username: 'أم_خالد', wing: 'women' });
  assert.strictEqual(engine.state.women.hospitalityTable[0].item, 'صدر منسف جماعي');
  assert.strictEqual(engine.state.men.chatFeed.length, 0);
});

test('6. Gift lookup by name works case-insensitively', () => {
  const g = findGiftByName('palace qanun');
  assert.ok(g && g.coins === 99);
});

test('7. Queue capacity: 25 active per wing, 75 waiting total, wings stay separate', () => {
  const engine = new CafeGameEngine();
  for (let i = 0; i < 100; i++) engine.joinPatron(`m${i}`, 'men');
  assert.strictEqual(engine.state.men.active.length, 25);
  assert.strictEqual(engine.state.women.active.length, 5);
  const waiting = engine.state.men.waiting.length + engine.state.women.waiting.length;
  assert.ok(waiting <= 75);
  const full = engine.joinPatron('extra_user', 'men');
  assert.strictEqual(full.joined, false);
  assert.ok(!engine.state.women.active.some((p) => p.username.startsWith('m')));
});

test('8. Withdrawal cap (5/story) is enforced at execution, not only at gift time', () => {
  const engine = new CafeGameEngine();
  engine.handleGift({ giftName: 'Banana Peel', username: 'الداعم1', wing: 'men' });
  engine.state.withdrawalsUsedThisStory = 5;
  const res = engine.handleChatMessage({ username: 'الداعم1', comment: 'اطلع @خالد_الشام', wing: 'men' });
  assert.deepStrictEqual(res.withdrawn, []);
  assert.strictEqual(engine.state.withdrawalsUsedThisStory, 5);
  assert.ok(engine.state.men.active.some((p) => p.username === 'خالد_الشام'));
});

test('9. Chat filter blocks abusive text and escapes HTML', () => {
  assert.strictEqual(moderateText('you are stupid').allowed, false);
  const ok = moderateText('<b>مرحبا</b>');
  assert.strictEqual(ok.allowed, true);
  assert.ok(!ok.cleanText.includes('<'));
});

console.log(`\nALL ${passed} TESTS PASSED.`);
