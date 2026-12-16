'use strict';

// فلتر صارم لمنع الشتائم، السب، التحريض، أو أي عبارات مسيئة في الدردشة والمداخلات الصوتية/النصية
const BLOCKED_TERMS = [
  'كلب',
  'حمار',
  'تافه',
  'حقير',
  'غبي',
  'احمق',
  'أحمق',
  'لعنة',
  'يلعن',
  'انقلع',
  'اخرس',
  'وقح',
  'سافل',
  'منحط',
  'شاذ',
  'قتل',
  'اقتل',
  'فجر',
  'ارهاب',
  'إرهاب',
  'عنف',
  'دمار',
  'تحريض',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'idiot',
  'stupid',
  'kill',
  'hate'
];

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeForCheck(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function moderateText(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    return { allowed: false, reason: 'النص فارغ', cleanText: '' };
  }
  if (raw.length > 240) {
    return {
      allowed: false,
      reason: 'النص يتجاوز الحد المسموح (240 حرفاً)',
      cleanText: ''
    };
  }
  const normalized = normalizeForCheck(raw);
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      return {
        allowed: false,
        reason: 'تم حجب الرسالة لاحتوائها على عبارات غير لائقة أو تحريضية',
        cleanText: ''
      };
    }
  }
  return {
    allowed: true,
    reason: null,
    cleanText: escapeHtml(raw)
  };
}

function extractMentions(text) {
  const matches = String(text || '').match(/@([a-zA-Z0-9_.\u0600-\u06FF]+)/g) || [];
  return [...new Set(matches.map((m) => m.slice(1).trim()).filter(Boolean))];
}

module.exports = {
  moderateText,
  extractMentions,
  escapeHtml
};
