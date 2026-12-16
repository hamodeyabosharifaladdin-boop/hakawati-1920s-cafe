'use strict';

const { findGiftByName, getFallbackGiftIcon } = require('./gifts');
const { extractMentions, moderateText } = require('./moderation');

const ENVIRONMENTS = [
  { id: 'damascus', name: 'الدمشقي', market: 'سوق البزورية', aradah: 'العراضة الشامية', accent: '#d4a353', sky: '#1a120b' },
  { id: 'aleppo', name: 'الحلبي', market: 'سوق المدينة', aradah: 'القدود والعراضة الحلبية', accent: '#c98a4b', sky: '#1d140e' },
  { id: 'egypt', name: 'المصري', market: 'خان الخليلي', aradah: 'الليلة المصرية', accent: '#e09f3e', sky: '#19130c' },
  { id: 'saudi', name: 'السعودي', market: 'سوق الزل', aradah: 'العرضة السعودية', accent: '#4f9d69', sky: '#141914' },
  { id: 'iraq', name: 'العراقي', market: 'سوق الصفافير', aradah: 'المقام والهوسة العراقية', accent: '#3d85c6', sky: '#11161d' },
  { id: 'lebanon', name: 'اللبناني', market: 'سوق الطويلة', aradah: 'الدبكة والزجل اللبناني', accent: '#b85042', sky: '#1c1211' },
  { id: 'palestine', name: 'الفلسطيني', market: 'سوق خان الزيت', aradah: 'الدبكة والأهازيج الفلسطينية', accent: '#6b9080', sky: '#131917' }
];

const DRINKS = [
  'شاي',
  'بابونج',
  'يانسون',
  'مليسة',
  'تمر هندي',
  'عرق سوس',
  'عصير ليموناضة'
];

const MAX_ACTIVE_PER_WING = 25;
const MAX_WAITING_TOTAL = 75;
const MAX_WITHDRAWALS_PER_STORY = 5;

function createInitialState() {
  return {
    environmentId: 'damascus',
    upgradePercent: 0,
    starryNight: false,
    fountainActive: false,
    bakhoorActive: false,
    mascotActive: false,
    scheduledOpeningTime: '23:15',
    selectedHakawati: 'الحكواتي أبو سليم (متطوع)',
    workers: ['أبو عبده', 'أبو صياح', 'أبو قاسم'],
    storyActive: true,
    storyCount: 1,
    withdrawalsUsedThisStory: 0,
    lastAradah: null,
    men: {
      active: [],
      waiting: [],
      drinksStock: { 'شاي': 10, 'بابونج': 5, 'يانسون': 5, 'مليسة': 5, 'تمر هندي': 5, 'عرق سوس': 5, 'عصير ليموناضة': 5 },
      comedicEvents: [],
      chatFeed: []
    },
    women: {
      active: [],
      waiting: [],
      hospitalityTable: [],
      singingQueue: [],
      currentSinger: null
    },
    pendingWithdrawals: [],
    supporters: {},
    feed: [],
    stats: {
      totalCoins: 0,
      totalGifts: 0,
      likes: 0
    }
  };
}

class CafeGameEngine {
  constructor() {
    this.state = createInitialState();
    this.seedInitialSamplePatrons();
  }

  seedInitialSamplePatrons() {
    const menNames = ['أبو أحمد', 'خالد_الشام', 'عمر_البغدادي', 'طارق_الحلبي', 'سالم_النجدي'];
    menNames.forEach((u, idx) => {
      this.state.men.active.push({
        username: u,
        drink: DRINKS[idx % DRINKS.length],
        role: idx === 0 ? 'ضيف الشرف' : 'زبون',
        hasLantern: false,
        effendiLook: false,
        joinedAt: Date.now()
      });
    });

    const womenNames = ['أم_سارة', 'نور_الهدى', 'ريم_الشام', 'ليلى_بغداد', 'هدى_بيروت'];
    womenNames.forEach((u) => {
      this.state.women.active.push({
        username: u,
        role: 'ضيفة',
        hasLantern: false,
        joinedAt: Date.now()
      });
    });
  }

  getEnvironment() {
    return ENVIRONMENTS.find((e) => e.id === this.state.environmentId) || ENVIRONMENTS[0];
  }

  setEnvironment(envId) {
    const found = ENVIRONMENTS.find((e) => e.id === envId);
    if (!found) return null;
    this.state.environmentId = found.id;
    this.pushFeed(`تم تغيير البيئة إلى المقهى ${found.name} (${found.market})`, 'system');
    return found;
  }

  rotateNextStory() {
    this.state.storyCount += 1;
    this.state.withdrawalsUsedThisStory = 0;
    this.state.pendingWithdrawals = [];
    this.state.starryNight = false;
    this.state.bakhoorActive = false;

    ['men', 'women'].forEach((wingKey) => {
      const wing = this.state[wingKey];
      while (wing.active.length < MAX_ACTIVE_PER_WING && wing.waiting.length > 0) {
        const nextUser = wing.waiting.shift();
        wing.active.push({
          username: nextUser.username,
          drink: wingKey === 'men' ? DRINKS[Math.floor(Math.random() * DRINKS.length)] : null,
          role: wingKey === 'men' ? 'زبون' : 'ضيفة',
          hasLantern: false,
          effendiLook: false,
          joinedAt: Date.now()
        });
      }
    });

    this.pushFeed(`بدأت الحكاية رقم #${this.state.storyCount} — تم تجديد رصيد الانسحاب (0/5) وتدوير طابور الانتظار`, 'story');
    return this.getSnapshot();
  }

  joinPatron(username, wing = 'men') {
    const clean = String(username || '').trim().replace(/^@/, '');
    if (!clean) return { joined: false, reason: 'اسم غير صالح' };
    const wingKey = wing === 'women' ? 'women' : 'men';
    const targetWing = this.state[wingKey];

    if (targetWing.active.some((p) => p.username.toLowerCase() === clean.toLowerCase())) {
      return { joined: true, status: 'already_active', wing: wingKey };
    }
    if (targetWing.waiting.some((p) => p.username.toLowerCase() === clean.toLowerCase())) {
      return { joined: true, status: 'already_waiting', wing: wingKey };
    }

    if (targetWing.active.length < MAX_ACTIVE_PER_WING) {
      targetWing.active.push({
        username: clean,
        drink: wingKey === 'men' ? DRINKS[0] : null,
        role: wingKey === 'men' ? 'زبون' : 'ضيفة',
        hasLantern: false,
        effendiLook: false,
        joinedAt: Date.now()
      });
      return { joined: true, status: 'seated', wing: wingKey };
    }

    const totalWaiting = this.state.men.waiting.length + this.state.women.waiting.length;
    if (totalWaiting < MAX_WAITING_TOTAL) {
      targetWing.waiting.push({ username: clean, joinedAt: Date.now() });
      return { joined: true, status: 'queued', wing: wingKey };
    }

    return { joined: false, reason: 'طابور الانتظار (75) ممتلئ حالياً' };
  }

  addSupporterCoins(username, coins, profilePictureUrl) {
    const clean = String(username || 'ضيف').trim();
    if (!this.state.supporters[clean]) {
      this.state.supporters[clean] = {
        username: clean,
        coins: 0,
        profilePictureUrl: profilePictureUrl || ''
      };
    }
    this.state.supporters[clean].coins += Number(coins || 0);
    if (profilePictureUrl) {
      this.state.supporters[clean].profilePictureUrl = profilePictureUrl;
    }
  }

  handleGift({ giftName, username, repeatCount = 1, profilePictureUrl = '', wing = 'men', giftPictureUrl = '' }) {
    const sender = String(username || 'متابع').trim();
    const gift = findGiftByName(giftName);
    const coins = (gift ? gift.coins : 1) * Math.max(1, Number(repeatCount || 1));
    const iconUrl = giftPictureUrl || (gift ? gift.iconUrl : getFallbackGiftIcon(giftName));

    this.state.stats.totalCoins += coins;
    this.state.stats.totalGifts += Number(repeatCount || 1);
    this.addSupporterCoins(sender, coins, profilePictureUrl);

    const targetWing = gift && gift.wing !== 'both' ? gift.wing : (wing === 'women' ? 'women' : 'men');
    const env = this.getEnvironment();
    let actionMessage = `${sender} أرسل ${gift ? gift.arabicName : giftName}`;

    if (gift) {
      switch (gift.effect) {
        case 'tea_and_join':
          this.joinPatron(sender, targetWing);
          actionMessage = `${sender} قدّم شاياً وانضم للمقهى (${gift.tag})`;
          break;
        case 'story_applause':
          actionMessage = `${sender} صفّق للحكواتي بحماس (${gift.tag})`;
          break;
        case 'enter_one':
          this.joinPatron(sender, targetWing);
          actionMessage = `${sender} أدخل زبوناً إلى المقهى`;
          break;
        case 'enter_two':
          this.joinPatron(sender, targetWing);
          this.joinPatron(`${sender}_ضيف`, targetWing);
          actionMessage = `${sender} أدخل زبونين إلى المقهى`;
          break;
        case 'upgrade_50':
          this.state.upgradePercent = Math.max(this.state.upgradePercent, 50);
          actionMessage = `${sender} طوّر المقهى إلى 50%`;
          break;
        case 'upgrade_75':
          this.state.upgradePercent = Math.max(this.state.upgradePercent, 75);
          actionMessage = `${sender} طوّر المقهى إلى 75%`;
          break;
        case 'grand_expansion':
          this.state.upgradePercent = 100;
          actionMessage = `${sender} طوّر المقهى 100% بتوسيع ذهبي!`;
          break;
        case 'bakhoor_incense':
          this.state.bakhoorActive = true;
          actionMessage = `${sender} أشعل مبخرة العود والمستكة في المقهى`;
          break;
        case 'fountain_serenade':
          this.state.fountainActive = true;
          actionMessage = `${sender} نشّط نافورة البحرة الدمشقية`;
          break;
        case 'starry_night':
          this.state.starryNight = true;
          actionMessage = `${sender} فتح السقف على ليلة السمر تحت النجوم`;
          break;
        case 'cafe_mascot':
          this.state.mascotActive = true;
          actionMessage = `${sender} أحضر رفيق المقهى الأليف بين الطاولات`;
          break;
        case 'environment_shift': {
          const nextIdx = (ENVIRONMENTS.findIndex((e) => e.id === this.state.environmentId) + 1) % ENVIRONMENTS.length;
          const nextEnv = this.setEnvironment(ENVIRONMENTS[nextIdx].id);
          actionMessage = `${sender} (المسافر الغامض) نقل المقهى إلى البيئة ${nextEnv.name}`;
          break;
        }
        case 'grand_aradah':
          this.state.lastAradah = `${env.aradah} بأمر ${sender}`;
          actionMessage = `${sender} أطلق ${env.aradah} الكبرى!`;
          break;
        case 'bazaar_tea':
          this.state.men.drinksStock['شاي'] += 5;
          actionMessage = `${sender} اشترى شاياً من ${env.market}`;
          break;
        case 'bazaar_zhourat':
          this.state.men.drinksStock['بابونج'] += 3;
          this.state.men.drinksStock['مليسة'] += 3;
          actionMessage = `${sender} اشترى زهورات طازجة من ${env.market}`;
          break;
        case 'buy_all_drinks':
          DRINKS.forEach((d) => { this.state.men.drinksStock[d] += 5; });
          actionMessage = `${sender} اشترى جميع المشروبات السبعة للمقهى!`;
          break;
        case 'women_halawa':
        case 'women_kunafa':
        case 'women_fruits':
        case 'women_kunafa_harisa':
        case 'women_mansaf':
          this.state.women.hospitalityTable.unshift({
            item: gift.arabicName,
            sender,
            coins: gift.coins,
            at: Date.now()
          });
          this.state.women.hospitalityTable = this.state.women.hospitalityTable.slice(0, 15);
          actionMessage = `${sender} أرسل لأرض الديار (النساء): ${gift.arabicName}`;
          break;
        case 'women_random_singing': {
          const activeWomen = this.state.women.active;
          const chosen = activeWomen.length
            ? activeWomen[Math.floor(Math.random() * activeWomen.length)].username
            : sender;
          this.state.women.currentSinger = chosen;
          actionMessage = `اختيار عشوائي للغناء في أرض الديار: ${chosen}`;
          break;
        }
        case 'men_comedy_comment':
          this.state.men.comedicEvents.unshift({ type: 'comedy_mic', sender, text: 'جاهز للمداخلة الكوميدية المفلترة', at: Date.now() });
          this.state.men.comedicEvents = this.state.men.comedicEvents.slice(0, 10);
          actionMessage = `${sender} حصل على مداخلة كوميدية آمنة في مقهى الرجال`;
          break;
        case 'comedic_heckler_mild':
          this.state.men.comedicEvents.unshift({ type: 'abu_ghaleb', sender, text: 'دخول مزعج كوميدي مهذب (على طريقة أبو غالب)', at: Date.now() });
          this.state.men.comedicEvents = this.state.men.comedicEvents.slice(0, 10);
          actionMessage = `${sender} دخل بدور مزعج كوميدي مهذب في مقهى الرجال!`;
          break;
        case 'comedic_scuffle':
          this.state.men.comedicEvents.unshift({ type: 'scuffle', sender, text: 'خناقة تمثيلية كوميدية دون أي عنف', at: Date.now() });
          this.state.men.comedicEvents = this.state.men.comedicEvents.slice(0, 10);
          actionMessage = `${sender} أشعل خناقة تمثيلية كوميدية على طريقة المسلسلات!`;
          break;
        case 'withdraw_1':
        case 'withdraw_3':
        case 'withdraw_6': {
          if (this.state.withdrawalsUsedThisStory >= MAX_WITHDRAWALS_PER_STORY) {
            actionMessage = `${sender} أرسل ${gift.arabicName} لكن تم استنفاد الحد الأقصى (5/5) لهذه الحكاية حتى ينتهي الحكواتي`;
          } else {
            this.state.pendingWithdrawals.push({
              id: `wd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              sender,
              wing: targetWing,
              allowedCount: gift.withdrawCount || 1,
              expiresAt: Date.now() + 90000
            });
            actionMessage = `${sender} فعّل سحب (${gift.withdrawCount}) زبون! اكتب @اسم_الشخص في الدردشة للتنفيذ`;
          }
          break;
        }
        default:
          break;
      }
    }

    this.pushFeed(actionMessage, 'gift', { iconUrl, coins, sender });
    return {
      ok: true,
      gift: gift || { name: giftName, arabicName: giftName, coins, iconUrl },
      actionMessage,
      wing: targetWing
    };
  }

  handleChatMessage({ username, comment, wing = 'men' }) {
    const sender = String(username || 'متابع').trim();
    const mod = moderateText(comment);
    if (!mod.allowed) {
      return { allowed: false, reason: mod.reason };
    }

    const wingKey = wing === 'women' ? 'women' : 'men';
    const now = Date.now();
    this.state.pendingWithdrawals = this.state.pendingWithdrawals.filter((p) => p.expiresAt > now);
    const pendingIdx = this.state.pendingWithdrawals.findIndex(
      (p) => p.sender.toLowerCase() === sender.toLowerCase()
    );

    let withdrawn = [];
    if (pendingIdx !== -1) {
      const mentions = extractMentions(comment);
      if (this.state.withdrawalsUsedThisStory >= MAX_WITHDRAWALS_PER_STORY) {
        // الحد الأقصى (5) لكل حكاية يُفرض عند التنفيذ أيضاً وليس عند إرسال الهدية فقط
        this.state.pendingWithdrawals.splice(pendingIdx, 1);
      } else if (mentions.length > 0) {
        const pending = this.state.pendingWithdrawals[pendingIdx];
        const targetWingObj = this.state[pending.wing];
        const toRemove = mentions.slice(0, pending.allowedCount);

        toRemove.forEach((targetName) => {
          const idx = targetWingObj.active.findIndex(
            (p) => p.username.toLowerCase() === targetName.toLowerCase()
          );
          if (idx !== -1) {
            const [removed] = targetWingObj.active.splice(idx, 1);
            withdrawn.push(removed.username);
          }
        });

        if (withdrawn.length > 0) {
          this.state.withdrawalsUsedThisStory += 1;
          this.state.pendingWithdrawals.splice(pendingIdx, 1);
          this.pushFeed(
            `انسحب (${withdrawn.join('، ')}) بطلب من ${sender} (${this.state.withdrawalsUsedThisStory}/${MAX_WITHDRAWALS_PER_STORY})`,
            'withdrawal'
          );
        }
      }
    }

    if (wingKey === 'men') {
      this.state.men.chatFeed.unshift({
        sender,
        text: mod.cleanText,
        at: now
      });
      this.state.men.chatFeed = this.state.men.chatFeed.slice(0, 30);
    }

    return {
      allowed: true,
      cleanText: mod.cleanText,
      withdrawn,
      wing: wingKey
    };
  }

  pushFeed(text, type = 'info', meta = {}) {
    this.state.feed.unshift({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      type,
      meta,
      at: Date.now()
    });
    this.state.feed = this.state.feed.slice(0, 40);
  }

  getTopSupporters(limit = 5) {
    return Object.values(this.state.supporters)
      .sort((a, b) => b.coins - a.coins)
      .slice(0, limit);
  }

  getSnapshot() {
    return {
      environment: this.getEnvironment(),
      environments: ENVIRONMENTS,
      drinks: DRINKS,
      upgradePercent: this.state.upgradePercent,
      starryNight: this.state.starryNight,
      fountainActive: this.state.fountainActive,
      bakhoorActive: this.state.bakhoorActive,
      mascotActive: this.state.mascotActive,
      scheduledOpeningTime: this.state.scheduledOpeningTime,
      selectedHakawati: this.state.selectedHakawati,
      workers: this.state.workers,
      storyCount: this.state.storyCount,
      withdrawalsUsedThisStory: this.state.withdrawalsUsedThisStory,
      maxWithdrawalsPerStory: MAX_WITHDRAWALS_PER_STORY,
      lastAradah: this.state.lastAradah,
      men: {
        active: this.state.men.active,
        waitingCount: this.state.men.waiting.length,
        drinksStock: this.state.men.drinksStock,
        comedicEvents: this.state.men.comedicEvents,
        chatFeed: this.state.men.chatFeed
      },
      women: {
        active: this.state.women.active,
        waitingCount: this.state.women.waiting.length,
        hospitalityTable: this.state.women.hospitalityTable,
        currentSinger: this.state.women.currentSinger
      },
      pendingWithdrawals: this.state.pendingWithdrawals,
      topSupporters: this.getTopSupporters(5),
      feed: this.state.feed,
      stats: this.state.stats
    };
  }
}

module.exports = {
  CafeGameEngine,
  ENVIRONMENTS,
  DRINKS,
  MAX_ACTIVE_PER_WING,
  MAX_WAITING_TOTAL,
  MAX_WITHDRAWALS_PER_STORY
};
