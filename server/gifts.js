'use strict';

const CDN_BASE = 'https://cdn.tikplaygames.com/gifts/';

function slugifyGiftName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/['’!?.+]/g, '')
    .replace(/\s+/g, '_');
}

const GIFTS = [
  // 1. الهدايا الأساسية (6 هدايا)
  {
    id: 'rose',
    name: 'Rose',
    arabicName: 'وردة',
    coins: 1,
    category: 'base',
    wing: 'both',
    iconUrl: `${CDN_BASE}rose.png`,
    effect: 'tea_and_join',
    tag: '#شاي_وانضمام',
    description: 'تقديم كأس شاي دافئ وانضمام الزبون لطابور المقهى.'
  },
  {
    id: 'orange_heart',
    name: 'Orange Heart',
    arabicName: 'قلب برتقالي',
    coins: 1,
    category: 'base',
    wing: 'both',
    iconUrl: `${CDN_BASE}heart.png`,
    effect: 'story_applause',
    tag: '#تصفيق_الحكاية',
    description: 'تصفيق وتشجيع للحكواتي أثناء سرد الحكاية.'
  },
  {
    id: 'gg',
    name: 'GG',
    arabicName: 'جي جي',
    coins: 1,
    category: 'base',
    wing: 'both',
    iconUrl: `${CDN_BASE}gg.png`,
    effect: 'enter_one',
    tag: '#دخول_زبون',
    description: 'دخول زبون واحد من قائمة الانتظار إلى المقهى.'
  },
  {
    id: 'ice_cream_cone',
    name: 'Ice Cream Cone',
    arabicName: 'آيس كريم',
    coins: 1,
    category: 'base',
    wing: 'both',
    iconUrl: `${CDN_BASE}ice_cream_cone.png`,
    effect: 'enter_two',
    tag: '#دخول_زبونين',
    description: 'دخول زبونين من قائمة الانتظار معاً إلى المقهى.'
  },
  {
    id: 'doughnut',
    name: 'Doughnut',
    arabicName: 'دونات',
    coins: 30,
    category: 'base',
    wing: 'men',
    iconUrl: `${CDN_BASE}doughnut.png`,
    effect: 'upgrade_50',
    tag: '#تطوير_%50',
    description: 'تطوير ديكور وإضاءة المقهى بنسبة 50%.'
  },
  {
    id: 'cap',
    name: 'Cap',
    arabicName: 'قبعة',
    coins: 99,
    category: 'base',
    wing: 'men',
    iconUrl: `${CDN_BASE}cap.png`,
    effect: 'upgrade_75',
    tag: '#تطوير_%75',
    description: 'تطوير ديكور المقهى بنسبة 75% وإضافة تفاصيل فاخرة.'
  },

  // 2. الهدايا الرائجة بأفكار خارج الصندوق (16 هدية)
  {
    id: 'tiktok',
    name: 'TikTok',
    arabicName: 'تيك توك',
    coins: 1,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}tiktok.png`,
    effect: 'brass_bell_priority',
    description: 'رنة الجرس النحاسي العتيق وتقديم اسم الداعم درجة في الطابور.'
  },
  {
    id: 'heart_me',
    name: 'Heart Me',
    arabicName: 'أحبني',
    coins: 1,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}heart_me.png`,
    effect: 'personal_lantern',
    description: 'إشعال فانوس الطاولة الشخصي ومنح لقب صديق القهوجي.'
  },
  {
    id: 'finger_heart',
    name: 'Finger Heart',
    arabicName: 'قلب بالإصبع',
    coins: 5,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}finger_heart.png`,
    effect: 'rosewater_mist',
    description: 'رشة ماء الورد والهيل مع تقديم راحة حلقوم رمزية.'
  },
  {
    id: 'rosa',
    name: 'Rosa',
    arabicName: 'روزا',
    coins: 10,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}rosa.png`,
    effect: 'story_request_token',
    description: 'بطاقة طلب الحكاية ورفع تصويت نوع القصة القادمة.'
  },
  {
    id: 'perfume',
    name: 'Perfume',
    arabicName: 'عطر',
    coins: 20,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}perfume.png`,
    effect: 'bakhoor_incense',
    description: 'إشعال مبخرة العود والمستكة بدخان ثلاثي الأبعاد وإضاءة ذهبية.'
  },
  {
    id: 'paper_crane',
    name: 'Paper Crane',
    arabicName: 'طائر ورقي',
    coins: 99,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}paper_crane.png`,
    effect: 'pigeon_post',
    description: 'رسالة حمام الزاجل التراثية وتثبيت تعليق الداعم.'
  },
  {
    id: 'hat_and_mustache',
    name: 'Hat and Mustache',
    arabicName: 'قبعة وشارب',
    coins: 99,
    category: 'trending',
    wing: 'men',
    iconUrl: `${CDN_BASE}hat_and_mustache.png`,
    effect: 'effendi_front_row',
    description: 'طلة الأفندي 1920 والجلوس في الصف الأول أمام الحكواتي.'
  },
  {
    id: 'confetti',
    name: 'Confetti',
    arabicName: 'قصاصات احتفال',
    coins: 100,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}confetti.png`,
    effect: 'vintage_applause',
    description: 'قصاصات صحف عشرينيات قديمة مع تصفيق جماعي طبيعي.'
  },
  {
    id: 'hand_heart',
    name: 'Hand Heart',
    arabicName: 'قلب باليد',
    coins: 100,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}hand_heart_5660.png`,
    effect: 'treat_table',
    description: 'عزومة طاولة كاملة (4 أشخاص) على المشروبات السبعة.'
  },
  {
    id: 'sunglasses',
    name: 'Sunglasses',
    arabicName: 'نظارات شمسية',
    coins: 199,
    category: 'trending',
    wing: 'men',
    iconUrl: `${CDN_BASE}sunglasses.png`,
    effect: 'environment_shift',
    description: 'المسافر الغامض: تبديل ديكور المقهى لحظياً لإحدى البيئات السبع.'
  },
  {
    id: 'love_you',
    name: 'Love You',
    arabicName: 'أحبك',
    coins: 199,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}love_you_6671.png`,
    effect: 'dedication_plaque',
    description: 'تعليق لوحة إهداء خشبية محفورة على جدار المقهى.'
  },
  {
    id: 'corgi',
    name: 'Corgi',
    arabicName: 'كورجي',
    coins: 299,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}corgi.png`,
    effect: 'cafe_mascot',
    description: 'ظهور رفيق المقهى الأليف وتفاعله بين الطاولات.'
  },
  {
    id: 'money_gun',
    name: 'Money Gun',
    arabicName: 'مدفع النقود',
    coins: 500,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}money_gun.png`,
    effect: 'grand_expansion',
    description: 'نفحة التوسيع الذهبية: ترقية المقهى 100% وتسريع دخول المنتظرين.'
  },
  {
    id: 'swan',
    name: 'Swan',
    arabicName: 'بجعة',
    coins: 699,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}swan.png`,
    effect: 'fountain_serenade',
    description: 'تفعيل نافورة البحرة الدمشقية بصوت خرير ماء طبيعي هادئ.'
  },
  {
    id: 'train',
    name: 'Train',
    arabicName: 'قطار',
    coins: 899,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}train.png`,
    effect: 'orient_express',
    description: 'قطار الشرق السريع 1920 ودخول فوري لـ 3 منتظرين.'
  },
  {
    id: 'galaxy',
    name: 'Galaxy',
    arabicName: 'مجرة',
    coins: 1000,
    category: 'trending',
    wing: 'both',
    iconUrl: `${CDN_BASE}galaxy.png`,
    effect: 'starry_night',
    description: 'ليلة السمر تحت النجوم وفتح السقف على سماء مرصعة بالنجوم.'
  },

  // 3. الهدايا المخصصة الجديدة (16 هدية)
  {
    id: 'celebration_time',
    name: 'Celebration Time',
    arabicName: 'وقت الاحتفال',
    coins: 6999,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}celebration_time.png`,
    effect: 'grand_aradah',
    description: 'العراضة الكبرى حسب البيئة عند انتهاء الحكواتي من قصته.'
  },
  {
    id: 'journey_pass',
    name: 'Journey Pass',
    arabicName: 'تذكرة الرحلة',
    coins: 10,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}journey_pass.png`,
    effect: 'bazaar_tea',
    description: 'شراء شاي طازج من سوق البزورية أو سوق البيئة المختارة.'
  },
  {
    id: 'courage_potion',
    name: 'Courage potion',
    arabicName: 'خلطة الأعشاب',
    coins: 10,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}courage_potion.png`,
    effect: 'bazaar_zhourat',
    description: 'شراء زهورات عطرية من السوق المحلي للبيئة.'
  },
  {
    id: 'balloon_gift_box',
    name: 'Balloon Gift Box',
    arabicName: 'صندوق المشروبات',
    coins: 100,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}balloon_gift_box_12316.png`,
    effect: 'buy_all_drinks',
    description: 'شراء جميع أنواع المشروبات السبعة كاملة للمقهى.'
  },
  {
    id: 'choc_chip_cookie',
    name: 'Choc Chip Cookie',
    arabicName: 'حلاوة حمصية',
    coins: 5,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}choc_chip_cookie.png`,
    effect: 'women_halawa',
    description: 'للنساء (أرض الديار): تقديم حلاوة حمصية على مائدة الضيافة.'
  },
  {
    id: 'friendship_necklace',
    name: 'Friendship Necklace',
    arabicName: 'كنافة',
    coins: 10,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}friendship_necklace.png`,
    effect: 'women_kunafa',
    description: 'للنساء (أرض الديار): تقديم كنافة ساخنة.'
  },
  {
    id: 'bravo',
    name: 'Bravo!',
    arabicName: 'تفاح وأجاص',
    coins: 15,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}bravo.png`,
    effect: 'women_fruits',
    description: 'للنساء (أرض الديار): سلة تفاح وأجاص طازجة.'
  },
  {
    id: 'warm_cocoa',
    name: 'Warm Cocoa',
    arabicName: 'كنافة وهريسة',
    coins: 30,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}warm_cocoa.png`,
    effect: 'women_kunafa_harisa',
    description: 'للنساء (أرض الديار): ضيافة كنافة وهريسة فاخرة.'
  },
  {
    id: 'galaxys_bestest',
    name: "Galaxy's Bestest",
    arabicName: 'صدر منسف جماعي',
    coins: 300,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}galaxys_bestest.png`,
    effect: 'women_mansaf',
    description: 'للنساء (أرض الديار): صدر منسف جماعي لجميع الحاضرات.'
  },
  {
    id: 'palace_qanun',
    name: 'Palace Qanun',
    arabicName: 'قانون القصر',
    coins: 99,
    category: 'custom',
    wing: 'women',
    iconUrl: `${CDN_BASE}palace_qanun.png`,
    effect: 'women_random_singing',
    description: 'للنساء: اختيار عشوائي للغناء ومشاركة الأفراح في أرض الديار.'
  },
  {
    id: 'chatting_popcorn',
    name: 'Chatting Popcorn',
    arabicName: 'تعليق كوميدي',
    coins: 149,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}chatting_popcorn.png`,
    effect: 'men_comedy_comment',
    description: 'للرجال: مداخلة كوميدية كتابية أو صوتية مشفرة ومفلترة (مع عزل تام عن قسم النساء).'
  },
  {
    id: 'banana_peel',
    name: 'Banana Peel',
    arabicName: 'انسحاب زبون',
    coins: 10,
    category: 'custom',
    wing: 'both',
    iconUrl: `${CDN_BASE}banana_peel.png`,
    effect: 'withdraw_1',
    withdrawCount: 1,
    requiresMention: true,
    description: 'انسحاب شخص واحد عبر ذكر اسمه بـ @ (حد أقصى 5 مرات في القصة).'
  },
  {
    id: 'danger_door',
    name: 'Danger Door',
    arabicName: 'انسحاب 3 أشخاص',
    coins: 100,
    category: 'custom',
    wing: 'both',
    iconUrl: `${CDN_BASE}danger_door.png`,
    effect: 'withdraw_3',
    withdrawCount: 3,
    requiresMention: true,
    description: 'انسحاب 3 أشخاص عبر ذكر أسمائهم بـ @ (ضمن حد الـ 5 مرات).'
  },
  {
    id: 'cruiser',
    name: 'Cruiser',
    arabicName: 'انسحاب 6 أشخاص',
    coins: 150,
    category: 'custom',
    wing: 'both',
    iconUrl: `${CDN_BASE}cruiser.png`,
    effect: 'withdraw_6',
    withdrawCount: 6,
    requiresMention: true,
    description: 'انسحاب 6 أشخاص عبر ذكر أسمائهم بـ @ (ضمن حد الـ 5 مرات).'
  },
  {
    id: 'big_shout_out',
    name: 'Big Shout Out',
    arabicName: 'مداخلة أبو غالب',
    coins: 149,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}big_shout_out.png`,
    effect: 'comedic_heckler_mild',
    description: 'دخول مزعج كوميدي مهذب على طريقة أبو غالب دون شتائم أو تحريض.'
  },
  {
    id: 'boxing_gloves',
    name: 'Boxing Gloves',
    arabicName: 'خناقة كوميدية',
    coins: 299,
    category: 'custom',
    wing: 'men',
    iconUrl: `${CDN_BASE}boxing_gloves.png`,
    effect: 'comedic_scuffle',
    description: 'خناقة تمثيلية كوميدية على طريقة المسلسلات دون أي أذى أو عنف.'
  }
];

function findGiftByName(name) {
  if (!name) return null;
  const q = String(name).trim().toLowerCase();
  return (
    GIFTS.find(
      (g) =>
        g.name.toLowerCase() === q ||
        g.id.toLowerCase() === q ||
        g.arabicName.toLowerCase() === q
    ) || null
  );
}

function getFallbackGiftIcon(name) {
  return `${CDN_BASE}${slugifyGiftName(name)}.png`;
}

module.exports = {
  CDN_BASE,
  GIFTS,
  findGiftByName,
  getFallbackGiftIcon,
  slugifyGiftName
};
