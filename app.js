/* ============================================================
   俄语背单词 · 离线网页版 App（装在 APK 里的 WebView 中运行）
   ============================================================ */
(function () {
'use strict';

/* ================= 基础工具 ================= */
var ACUTE = '\u0301', MASTER_DAYS = 21, DAY = 86400000, LS_KEY = 'slovo_web_v1';
/* 应用内更新：每次启动查 version.json，比这个版本号新就弹窗提醒 */
var APP_VERSION = { code: 27, name: '2.3.2' };
window.APP_VERSION = APP_VERSION;
var UPDATE_FEED = 'https://lsalsa123.github.io/slovo/version.js';
var updateInfo = null;
var VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';
var BOOKS = (window.SLOVO_BOOKS || []).slice();
var BOOK_ROWS = window.SLOVO_BOOK_ROWS || {};
var MASC_A = ['папа', 'дедушка', 'мужчина', 'юноша', 'дядя', 'старшина', 'судья', 'коллега'];
var MODE_LABEL = { flip: '翻卡', choice: '四选一', spell: '写俄语', cn: '写中文' };
var MODE_DEFS = [
  { key: 'flip', name: '翻卡自评', desc: '看俄语自己判断认不认识，翻面看释义' },
  { key: 'choice', name: '四选一', desc: '给一个俄语词，从 4 个汉语释义里选出正确的' },
  { key: 'spell', name: '汉译俄默写', desc: '只给汉语，自己写俄语，重音可不写' },
  { key: 'cn', name: '俄译汉默写', desc: '只给俄语，自己写中文意思，写对一个义项即可' }
];
var MODULES = [
  { k: 'AI', name: 'AI 助手', desc: '聊俄语 · 讲解 · 出题', c: 1, act: 'ai' },
  { k: '量', name: '词汇量测试', desc: '抽 50 / 100 / 200 词估算', c: 1, act: 'vocabtest' },
  { k: '根', name: '俄语词根', desc: '111 组 · 派生词成串记', c: 2, act: 'roots' },
  { k: '库', name: '词根生词本', desc: '答错的词根与派生词', c: 3, act: 'roots-wrong' },
  { k: '辨', name: '词义辨析', desc: '69 组 · 8 类考点', c: 4, act: 'discrim' },
  { k: '题', name: '真题练习', desc: '2023 真题 + 2025 作文', c: 5, act: 'exam' },
  { k: '听', name: '听说 · 听写', desc: '听音写词 · 独立错词本', c: 6, act: 'dictation' },
  { k: '格', name: '变格速查', desc: '六格表 · 点词能发音', c: 7, act: 'cases' },
  { k: '图', name: '分类速记', desc: '按词书成组记', c: 8, act: 'scenes' },
  { k: '混', name: '形近词 · 记忆法', desc: '45 组易混 · 173 条词源', c: 9, act: 'misc' },
  { k: '入', name: '批量导入词表', desc: '把书上的词导进来', c: 10, act: 'import' },
  { k: '资', name: '学习资料', desc: '词汇 · 学习方法 · 教材 · 录音', c: 3, act: 'library' },
  { k: '法', name: '语法专题', desc: '动词 · 副动词 · 前置词 · 接格 · 数词 · 变格', c: 4, act: 'ghub' },
  { k: '卷', name: '试卷真题', desc: '高考真题 · 四六级样题', c: 5, act: 'elib' }
];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function normText(s) {
  return String(s || '').toLowerCase().replace(/[\u0301'’´`]/g, '').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function dayKey(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function stressParts(w) {
  var parts = [], chars = Array.from(String(w || ''));
  for (var i = 0; i < chars.length; i++) {
    var ch = chars[i];
    if (ch === ACUTE) {
      if (parts.length) { parts[parts.length - 1].t += ch; parts[parts.length - 1].hl = true; }
      continue;
    }
    if (ch === 'ё' || ch === 'Ё') { parts.push({ t: ch, hl: true }); continue; }
    parts.push({ t: ch, hl: false });
  }
  return parts;
}
/* 带重音的 html：重读元音标红 */
function sh(w) {
  return stressParts(w).map(function (p) {
    return p.hl ? '<b class="hl">' + esc(p.t) + '</b>' : esc(p.t);
  }).join('');
}
function splitMeanings(m) {
  return String(m || '').split(/[；;，,]/).map(function (s) { return s.replace(/[（）()\s·]/g, '').trim(); }).filter(function (s) { return s.length; });
}
function checkMeaning(input, meaning) {
  var v = normText(input);
  if (!v) return false;
  var items = splitMeanings(meaning);
  for (var i = 0; i < items.length; i++) {
    var it = normText(items[i]);
    if (!it) continue;
    if (v === it) return true;
    if (v.length >= 2 && (v.indexOf(it) >= 0 || it.indexOf(v) >= 0)) return true;
  }
  return false;
}
function toast(msg) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('show'); }, 1800);
}
var AC = null;
function beep() { /* 无需 */ }

/* ================= 趣味小反馈：夸夸浮层 / 彩带 / 每日一句 ================= */
function praiseBurst(kind, text) {
  try {
    var el = document.createElement('div');
    el.className = 'fun-burst ' + (kind || 'good');
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { try { el.parentNode.removeChild(el); } catch (e) { } }, 1200);
  } catch (e) { }
}
function praiseForCombo(combo, correct) {
  if (!correct) return;
  var list = [[20, '传奇连击 👑'], [15, '无人能挡 🏆'], [10, '火力全开 💥'], [6, '势不可挡 ⚡'], [3, '手感来了 🔥'], [1, '答对啦 ✨']];
  for (var i = 0; i < list.length; i++) { if (combo >= list[i][0]) { praiseBurst('good', list[i][1]); return; } }
}
function confettiBurst(n) {
  try {
    var emojis = ['🎉', '✨', '🎊', '⭐', '🥳', '💫', '🌟', '🎈'];
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'fun-confetti';
      s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      s.style.left = Math.round(Math.random() * 100) + 'vw';
      s.style.animationDelay = (Math.random() * 0.6).toFixed(2) + 's';
      s.style.fontSize = (16 + Math.floor(Math.random() * 16)) + 'px';
      document.body.appendChild(s);
      (function (node) { setTimeout(function () { try { node.parentNode.removeChild(node); } catch (e) { } }, 3400); })(s);
    }
  } catch (e) { }
}
function milestoneCheck() {
  var marks = [10, 50, 100, 200, 300, 500, 1000, 2000, 5000];
  var cur = S.totalReviews || 0;
  if (!S.milestones) S.milestones = {};
  for (var i = 0; i < marks.length; i++) {
    var m = marks[i];
    if (cur >= m && !S.milestones[m]) {
      S.milestones[m] = Date.now();
      saveState();
      praiseBurst('mile', '🏅 累计背到 ' + m + ' 个词！');
      confettiBurst(10);
      break;
    }
  }
}
var DAILY_QUOTES = [
  { ru: 'Ученье — свет, а неученье — тьма.', zh: '学习是光，不学是暗。' },
  { ru: 'Без труда не вытянешь и рыбку из пруда.', zh: '不费力气，连池塘里的鱼也捞不上来（不劳无获）。' },
  { ru: 'Век живи — век учись.', zh: '活到老，学到老。' },
  { ru: 'Тише едешь — дальше будешь.', zh: '慢点走，走得远（宁静致远）。' },
  { ru: 'Семь раз отмерь, один раз отрежь.', zh: '量七次，剪一次（三思而后行）。' },
  { ru: 'Не всё то золото, что блестит.', zh: '闪光的不都是金子。' },
  { ru: 'В гостях хорошо, а дома лучше.', zh: '作客千日好，还是家里好。' },
  { ru: 'Друг познаётся в беде.', zh: '患难见真情。' },
  { ru: 'Утро вечера мудренее.', zh: '早晨比晚上更明智（睡一觉再决定）。' },
  { ru: 'Любишь кататься — люби и саночки возить.', zh: '喜欢坐雪橇，就别怕拉雪橇（想享受就得付出）。' },
  { ru: 'Делу время, потехе час.', zh: '工作有时，娱乐有时。' },
  { ru: 'Волков бояться — в лес не ходить.', zh: '怕狼就别进森林（不入虎穴焉得虎子）。' },
  { ru: 'Не имей сто рублей, а имей сто друзей.', zh: '不要一百卢布，要一百个朋友。' },
  { ru: 'Улыбайтесь, и мир улыбнётся вам.', zh: '微笑吧，世界也会对你微笑。' },
  { ru: 'Повторение — мать учения.', zh: '重复是学习之母。' },
  { ru: 'Аппетит приходит во время еды.', zh: '胃口是吃着吃着来的。' },
  { ru: 'Всё гениальное просто.', zh: '天才的一切都简单。' },
  { ru: 'Время — деньги.', zh: '时间就是金钱。' },
  { ru: 'На ошибках учатся.', zh: '从错误中学习。' },
  { ru: 'Движение — это жизнь.', zh: '生命在于运动。' },
  { ru: 'Хочешь быть здоров — занимайся спортом.', zh: '想要健康，就去运动。' },
  { ru: 'Знание — сила.', zh: '知识就是力量。' },
  { ru: 'Всё хорошо, что хорошо кончается.', zh: '结局好，一切都好。' },
  { ru: 'Первый блин комом.', zh: '第一张饼总是糊的（万事开头难）。' },
  { ru: 'Капля камень точит.', zh: '滴水穿石。' },
  { ru: 'Сколько языков ты знаешь, столько раз ты человек.', zh: '你会几种语言，就活了几次人生。' },
  { ru: 'Один в поле не воин.', zh: '孤木不成林。' },
  { ru: 'Не откладывай на завтра то, что можно сделать сегодня.', zh: '今天能做的事，别拖到明天。' }
];
function todayQuote() {
  var d = new Date();
  var dayOfYear = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  var idx = (typeof S.quoteIdx === 'number' && S.quoteIdx >= 0) ? (S.quoteIdx % DAILY_QUOTES.length) : (dayOfYear % DAILY_QUOTES.length);
  return { q: DAILY_QUOTES[idx], i: idx };
}
function last7Chart() {
  var out = [];
  for (var i = 6; i >= 0; i--) {
    var d = new Date(); d.setDate(d.getDate() - i);
    var rec = S.daily[dayKey(d)] || {};
    out.push({ label: i === 0 ? '今天' : '日一二三四五六'.charAt(d.getDay()), n: rec.reviews || 0 });
  }
  return out;
}

/* ================= 状态 ================= */
function defaultState() {
  return {
    cards: {}, daily: {}, settings: { dailyNew: 300, cardsPerRound: 20, checkGoal: 30, autoNext: false, aiSpeak: true, aiSearch: true },
    checkins: {}, fav: {}, intimacy: { total: 0, day: '', dayEarned: 0 },
    combo: 0, totalReviews: 0, lastMode: 'flip', bookId: 'kaoyan',
    customWords: [], vocabEstimate: null, dictationWrong: {}, rootWrong: {}
    , milestones: {}, quoteIdx: -1, ai: { msgs: [], cfg: {} }
  };
}
var S = defaultState();
function loadState() {
  try {
    var raw = localStorage.getItem(LS_KEY);
    if (raw) {
      var obj = JSON.parse(raw) || {};
      var d = defaultState();
      Object.keys(d).forEach(function (k) { if (obj[k] === undefined) obj[k] = d[k]; });
      obj.settings = Object.assign({ dailyNew: 300, cardsPerRound: 20, checkGoal: 30, autoNext: false, aiSpeak: true, aiSearch: true }, obj.settings || {});
      S = obj;
    }
  } catch (e) { S = defaultState(); }
}
function saveState() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch (e) { } }

/* ================= 词书 / 词条 ================= */
function inferGender(w, pos, extra) {
  if (pos !== '名词') return '';
  if (extra === '复数') return '复数';
  var s = String(w).toLowerCase().replace(new RegExp(ACUTE, 'g'), '');
  var base = s.split(/[\s（(]/)[0];
  if (MASC_A.indexOf(base) >= 0) return '阳性';
  if (/(а|я)$/.test(base)) return '阴性';
  if (/(о|е|ё)$/.test(base)) return '中性';
  if (/ь$/.test(base)) return '';
  return '阳性';
}
var WORDS = [], INDEX = {};
function rowsOf(id) {
  if (id === 'mine') return S.customWords || [];
  return BOOK_ROWS[id] || [];
}
function makeWord(r) {
  var n = normText(r[0]);
  return {
    id: 'w:' + n, w: r[0], m: r[1], pos: r[2] || '', extra: r[3] || '', norm: n,
    gender: inferGender(r[0], r[2], r[3] || ''),
    ex: (window.SLOVO_SENTENCES || {})[n] || null,
    audio: (window.SLOVO_AUDIO || {})[n] || null
  };
}
function syncMineBook() {
  var b = null;
  for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].id === 'mine') b = BOOKS[i];
  var rows = S.customWords || [];
  if (!b && rows.length) {
    b = { id: 'mine', name: '我的词表', short: '我的', desc: '自己导入的单词', note: '', count: 0, group: 'custom' };
    BOOKS.push(b);
  }
  if (b) b.count = rows.length;
}
function useBook(id) {
  if (/^tb[1-4]$/.test(id || '')) id = id + '_all';
  if (id !== 'mine' && !BOOK_ROWS[id]) id = 'kaoyan';
  S.bookId = id;
  WORDS = rowsOf(id).map(makeWord);
  INDEX = {};
  WORDS.forEach(function (w) { INDEX[w.id] = w; });
}
function currentBook() {
  for (var i = 0; i < BOOKS.length; i++) if (BOOKS[i].id === S.bookId) return BOOKS[i];
  return BOOKS[0] || { name: '', short: '', count: 0 };
}

/* ================= 间隔重复 ================= */
function intervalLabel(days) {
  if (days < 1) return '10 分钟';
  if (days === 1) return '1 天';
  if (days < 30) return days + ' 天';
  if (days < 365) return Math.round(days / 30) + ' 个月';
  return (Math.round(days / 3650 * 10) / 10) + ' 年';
}
function preview(card) {
  if (!card || card.status === 'new' || card.reps === 0) return { again: '10 分钟', hard: '1 天', good: '1 天' };
  var hardDays = Math.max(1, Math.ceil(card.interval * 1.2));
  var goodDays = card.reps === 1 ? 3 : Math.max(1, Math.round(Math.max(card.interval, 1) * Math.min(3.0, card.ease + 0.05)));
  return { again: '10 分钟', hard: intervalLabel(hardDays), good: intervalLabel(goodDays) };
}
function statusOf(card) {
  if (!card) return 'new';
  return card.interval >= MASTER_DAYS ? 'mastered' : 'learning';
}
function todayStat() {
  var k = dayKey();
  if (!S.daily[k]) S.daily[k] = { newCount: 0, reviews: 0, correct: 0, bonus: 0 };
  return S.daily[k];
}
function todayDaily() { return S.daily[dayKey()] || { newCount: 0, reviews: 0, correct: 0, bonus: 0 }; }
function counts() {
  var now = Date.now(), due = 0, newTotal = 0, learned = 0, mastered = 0;
  for (var i = 0; i < WORDS.length; i++) {
    var s = S.cards[WORDS[i].id];
    if (!s) { newTotal++; continue; }
    learned++;
    if (s.interval >= MASTER_DAYS) mastered++;
    if (s.due <= now) due++;
  }
  var d = todayDaily();
  var remaining = Math.max(0, S.settings.dailyNew + (d.bonus || 0) - (d.newCount || 0));
  return {
    dueAll: due, due: Math.min(due, 60), newTotal: newTotal, mastered: mastered, learned: learned,
    total: WORDS.length, remaining: remaining, newAvail: Math.min(remaining, newTotal, 30),
    availableNew: Math.min(remaining, newTotal), todayNew: d.newCount || 0,
    todayReviews: d.reviews || 0, todayCorrect: d.correct || 0
  };
}
function weakCount() {
  var n = 0;
  Object.keys(S.fav).forEach(function (id) {
    var c = S.cards[id];
    if (!c || c.interval < MASTER_DAYS) n++;
  });
  return n;
}
function favDueCount() {
  var now = Date.now(), n = 0;
  Object.keys(S.fav).forEach(function (id) {
    var c = S.cards[id];
    if (!c || c.due <= now) n++;
  });
  return n;
}
function streak() {
  var n = 0, d = new Date();
  if (!S.checkins[dayKey(d)]) d.setDate(d.getDate() - 1);
  for (var g = 0; g < 3660; g++) {
    if (S.checkins[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); } else break;
  }
  return n;
}
function monthCheckedCount() {
  var d = new Date(), prefix = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-', n = 0;
  Object.keys(S.checkins).forEach(function (k) { if (k.indexOf(prefix) === 0) n++; });
  return n;
}
function weekDays() {
  var out = [];
  for (var i = 6; i >= 0; i--) {
    var d = new Date(); d.setDate(d.getDate() - i);
    var k = dayKey(d);
    out.push({ label: '日一二三四五六'.charAt(d.getDay()), checked: !!S.checkins[k], isToday: i === 0 });
  }
  return out;
}
function futureDays() {
  var base = new Date(); base.setHours(0, 0, 0, 0);
  var out = [];
  for (var i = 0; i < 7; i++) {
    var d = new Date(base.getTime()); d.setDate(d.getDate() + i);
    var label = i === 0 ? '今天' : i === 1 ? '明天' : '周' + '日一二三四五六'.charAt(d.getDay());
    out.push({ label: label, count: 0, start: d.getTime(), end: d.getTime() + DAY });
  }
  out[0].start = -Infinity;
  Object.keys(S.cards).forEach(function (id) {
    var due = S.cards[id].due;
    if (!due) return;
    for (var j = 0; j < out.length; j++) if (due >= out[j].start && due < out[j].end) { out[j].count++; return; }
  });
  return out;
}
function awardIntimacy(delta) {
  var key = dayKey();
  if (S.intimacy.day !== key) { S.intimacy.day = key; S.intimacy.dayEarned = 0; }
  S.intimacy.total += delta;
  S.intimacy.dayEarned += delta;
}
function intimacyToday() { return S.intimacy.day === dayKey() ? S.intimacy.dayEarned : 0; }
function addFav(id) {
  if (!S.fav[id]) S.fav[id] = { ts: Date.now(), wrong: 0 };
  S.fav[id].ts = Date.now();
  S.fav[id].wrong = (S.fav[id].wrong || 0) + 1;
}
function rateWord(id, rating) {
  var now = Date.now();
  var prev = S.cards[id];
  var isNew = !prev;
  var s = isNew ? { reps: 0, interval: 0, ease: 2.5, due: 0, lapses: 0, status: 'new', introducedAt: now, lastReview: 0 } : Object.assign({}, prev);
  var d = todayStat();
  if (isNew) d.newCount = (d.newCount || 0) + 1;
  d.reviews = (d.reviews || 0) + 1;
  if (rating > 1) d.correct = (d.correct || 0) + 1;

  if (rating === 1) {
    if (s.status === 'review') s.lapses = (s.lapses || 0) + 1;
    s.reps = 0; s.interval = 0; s.ease = Math.max(1.3, s.ease - 0.2); s.status = 'learning';
    s.due = now + 10 * 60000;
    addFav(id);
    var wc = (S.fav[id] && S.fav[id].wrong) || 1;
    s.due = now + (wc <= 1 ? 10 : wc === 2 ? 30 : 120) * 60000;
  } else if (rating === 2) {
    s.interval = (s.reps === 0 || s.status === 'new') ? 1 : Math.max(1, Math.ceil(s.interval * 1.2));
    s.ease = Math.max(1.3, s.ease - 0.15);
    s.reps = (s.reps || 0) + 1; s.status = 'review';
    s.due = now + s.interval * DAY;
    addFav(id);
  } else {
    s.ease = Math.min(3.0, s.ease + 0.05);
    if (s.reps === 0) s.interval = 1;
    else if (s.reps === 1) s.interval = 3;
    else s.interval = Math.max(1, Math.round(Math.max(s.interval, 1) * s.ease));
    s.reps = (s.reps || 0) + 1; s.status = 'review';
    s.due = now + s.interval * DAY;
  }
  s.lastReview = now;
  S.cards[id] = s;

  if (rating > 1) {
    S.combo = (S.combo || 0) + 1;
    if (S.combo % 10 === 0) awardIntimacy(1);
  } else S.combo = 0;
  S.totalReviews = (S.totalReviews || 0) + 1;
  if (S.totalReviews % 100 === 0) awardIntimacy(2);
  milestoneCheck();
  saveState();
  return s;
}
function markMastered(id) {
  var now = Date.now();
  var prev = S.cards[id] || { reps: 0, interval: 0, ease: 2.5, lapses: 0, status: 'new', introducedAt: now };
  var d = todayStat();
  if (!S.cards[id]) d.newCount = (d.newCount || 0) + 1;
  d.reviews = (d.reviews || 0) + 1; d.correct = (d.correct || 0) + 1;
  S.cards[id] = Object.assign({}, prev, {
    reps: Math.max(prev.reps || 0, 3), interval: MASTER_DAYS, ease: prev.ease || 2.5,
    lapses: prev.lapses || 0, status: 'review', introducedAt: prev.introducedAt || now,
    due: now + MASTER_DAYS * DAY, lastReview: now
  });
  delete S.fav[id];
  S.combo = (S.combo || 0) + 1;
  S.totalReviews = (S.totalReviews || 0) + 1;
  saveState();
}
function toggleFav(id) {
  if (S.fav[id]) { delete S.fav[id]; saveState(); return false; }
  S.fav[id] = { ts: Date.now(), wrong: 0 };
  saveState();
  return true;
}
function addWrongBook(book, id, snap) {
  if (!book[id]) book[id] = { ts: Date.now(), wrong: 0 };
  book[id].ts = Date.now();
  book[id].wrong = (book[id].wrong || 0) + 1;
  if (snap) { book[id].w = snap.w; book[id].m = snap.m; book[id].pos = snap.pos || ''; }
  saveState();
}
function listWrongBook(book) {
  var out = [];
  Object.keys(book).forEach(function (id) {
    var rec = book[id];
    var w = INDEX[id];
    if (!w && rec.w) w = { id: id, w: rec.w, m: rec.m || '', pos: rec.pos || '' };
    if (w) out.push({ word: w, wrong: rec.wrong || 0, ts: rec.ts || 0 });
  });
  out.sort(function (a, b) { return (b.wrong - a.wrong) || (b.ts - a.ts); });
  return out;
}
function favList() {
  var out = [];
  Object.keys(S.fav).forEach(function (id) {
    var w = INDEX[id];
    if (w) out.push({ word: w, wrong: S.fav[id].wrong || 0, ts: S.fav[id].ts || 0, card: S.cards[id] || null });
  });
  out.sort(function (a, b) { return (b.wrong - a.wrong) || (b.ts - a.ts); });
  return out;
}
function buildQueue(source) {
  var now = Date.now();
  if (source === 'wrong') {
    var favs = [];
    Object.keys(S.fav).forEach(function (id) { if (INDEX[id]) favs.push(INDEX[id]); });
    favs.sort(function (a, b) { return ((S.fav[b.id] && S.fav[b.id].wrong) || 0) - ((S.fav[a.id] && S.fav[a.id].wrong) || 0); });
    return favs.slice(0, 20);
  }
  var roundSize = S.settings.cardsPerRound || 20;
  var due = [], fresh = [];
  for (var i = 0; i < WORDS.length; i++) {
    var w = WORDS[i], s = S.cards[w.id];
    if (!s) fresh.push(w);
    else if (s.due <= now) due.push(w);
  }
  due.sort(function (a, b) { return S.cards[a.id].due - S.cards[b.id].due; });
  due = due.slice(0, roundSize);
  var d = todayDaily();
  var remaining = Math.max(0, S.settings.dailyNew + (d.bonus || 0) - (d.newCount || 0));
  var room = Math.max(0, roundSize - due.length);
  var picked = shuffle(fresh.slice()).slice(0, Math.min(remaining, 30, room));
  return due.concat(picked);
}
function canCheckin() { return todayDaily().reviews >= S.settings.checkGoal; }
function isCheckedIn() { return !!S.checkins[dayKey()]; }
function doCheckin() {
  if (isCheckedIn() || !canCheckin()) return false;
  S.checkins[dayKey()] = Date.now();
  awardIntimacy(1);
  saveState();
  return true;
}
function monthGrid() {
  var now = new Date(), y = now.getFullYear(), m = now.getMonth();
  var first = new Date(y, m, 1);
  var offset = (first.getDay() + 6) % 7;
  var days = new Date(y, m + 1, 0).getDate();
  var cells = [];
  for (var i = 0; i < offset; i++) cells.push({ empty: true });
  for (var d = 1; d <= days; d++) {
    var key = y + '-' + pad2(m + 1) + '-' + pad2(d);
    cells.push({ empty: false, day: d, checked: !!S.checkins[key], isToday: key === dayKey() });
  }
  while (cells.length % 7) cells.push({ empty: true });
  return cells;
}

/* ================= 发音播放 ================= */
var audioEl = null, audioToken = 0, audioFailShown = false;
function playWordAudio(w, rate, onEnded) {
  if (!w || !w.audio) { if (onEnded) onEnded(); return false; }
  var token = ++audioToken;
  try {
    if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; }
    audioEl.pause();
    audioEl.onended = null;
    audioEl.onerror = null;
    audioEl._rate = rate || 1;
    audioEl._onEnded = onEnded || null;
    var url = new URL('audio/' + encodeURIComponent(w.audio) + '.mp3', location.href).href;
    audioEl.src = url;
    audioEl.onloadedmetadata = function () {
      if (token !== audioToken) return;
      try { audioEl.playbackRate = audioEl._rate || 1; } catch (e) { }
    };
    audioEl.onended = function () {
      if (token !== audioToken) return;
      var cb = audioEl._onEnded;
      audioEl._onEnded = null;
      if (cb) cb();
    };
    audioEl.onerror = function () {
      if (token !== audioToken) return;
      if (!audioFailShown) { toast('音频加载失败，请重装或换一个词试试'); audioFailShown = true; setTimeout(function () { audioFailShown = false; }, 4000); }
      var cb = audioEl._onEnded;
      audioEl._onEnded = null;
      if (cb) cb();
    };
    audioEl.playbackRate = rate || 1;
    var p = audioEl.play();
    if (p && p.catch) p.catch(function (err) {
      if (token !== audioToken) return;
      if (!audioFailShown) { toast('暂时无法播放发音，请再点一次喇叭'); audioFailShown = true; setTimeout(function () { audioFailShown = false; }, 4000); }
      var cb = audioEl._onEnded;
      audioEl._onEnded = null;
      if (cb) cb();
    });
    return true;
  } catch (e) {
    if (onEnded) onEnded();
    toast('暂时无法播放发音');
    return false;
  }
}
function stopAudio() {
  audioToken++;
  if (audioEl) {
    audioEl.onended = null;
    audioEl.onerror = null;
    audioEl._onEnded = null;
    try { audioEl.pause(); } catch (e) { }
  }
}

/* ================= 路由 ================= */
var route = { name: 'home', params: {} };
var historyStack = [];
function go(name, params, noHistory) {
  if (!noHistory && route.name !== name) historyStack.push({ name: route.name, params: route.params });
  if (historyStack.length > 30) historyStack.shift();
  stopPlay();
  closeModal();
  route = { name: name, params: params || {} };
  render();
  window.scrollTo(0, 0);
}
function back() {
  stopPlay();
  var prev = historyStack.pop();
  if (prev) { route = prev; render(); window.scrollTo(0, 0); }
  else go('home', {}, true);
}
function switchTab(name) {
  historyStack = [];
  stopPlay(); closeModal();
  route = { name: name, params: {} };
  render();
  window.scrollTo(0, 0);
}

/* ================= 公共片段 ================= */
var ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>',
  words: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
  notebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10"/><circle cx="17" cy="6" r="2"/><path d="M20 12H10"/><circle cx="7" cy="12" r="2"/><path d="M4 18h10"/><circle cx="17" cy="18" r="2"/></svg>'
};
function tabbar(active) {
  var items = [['home', '今日'], ['words', '词库'], ['notebook', '生词本'], ['stats', '统计']];
  return '<div class="tabbar">' + items.map(function (it) {
    return '<div class="tab ' + (active === it[0] ? 'active' : '') + '" onclick="App.switchTab(\'' + it[0] + '\')">' + ICON[it[0]] + '<span>' + it[1] + '</span></div>';
  }).join('') + '</div>';
}
function subHead(title, right) {
  return '<div class="subhead"><div class="back-btn" onclick="App.back()">‹</div><div class="subtitle">' + esc(title) + '</div>' + (right || '') + '</div>';
}
function exBox(ex) {
  return '<div class="ex-box"><div class="ex-head"><span class="ex-label">例 句</span><span class="ex-note">常用词例句</span></div><div class="ex-ru">' + sh(ex.ru) + '</div><div class="ex-cn">' + esc(ex.cn) + '</div></div>';
}

/* ================= 首页 ================= */
function screenHome() {
  var now = Date.now(), d = new Date(now), h = d.getHours();
  var greet = h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  var c = counts(), stk = streak(), checked = isCheckedIn();
  var book = currentBook();
  var t = todayDaily(), goal = S.settings.checkGoal;
  var remain = Math.max(0, goal - t.reviews);
  var total = c.due + c.newAvail;
  var html = '';
  html += '<div class="top-row"><span class="date">' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · 周' + '日一二三四五六'.charAt(d.getDay()) + '</span><span class="local-pill"><i class="local-dot"></i>本地</span></div>';
  html += '<div class="hello">' + greet + '，今天背点俄语吧</div>';
  html += '<div class="book-chip" onclick="App.go(\'books\')"><span class="book-tag">' + esc(book.short || '词书') + '</span><span class="book-name">' + esc(book.name) + '</span><span class="book-count">' + c.total + ' 词 · 换</span></div>';

  /* 今日待复习 */
  html += '<div class="hero"><div class="hero-top"><span class="hero-label">今日待复习</span><span class="hero-chip" onclick="App.startStudy(\'' + (S.lastMode || 'flip') + '\')">' + (MODE_LABEL[S.lastMode] || '翻卡') + '</span></div>';
  html += '<div class="hero-num">' + c.dueAll + '</div><div class="hero-sub">生词待强化 ' + weakCount() + ' · 今日还可学新词 ' + c.availableNew + '</div>';
  html += '<div class="hero-btn" onclick="App.startStudy(\'flip\')">' + (total > 0 ? '开始学习 · 共 ' + total + ' 个' : '今日任务已完成') + '</div></div>';

  /* 签到卡 */
  var week = weekDays();
  html += '<div class="card"><div class="ck-top"><div class="ck-left"><div class="ck-days"><span class="ck-num">' + stk + '</span><span class="ck-unit">天</span></div><span class="ck-label">连续签到</span></div>';
  html += '<div class="ck-mid"><span class="ck-tip">' + (checked ? '今天已签到，连续 ' + stk + ' 天' : stk > 0 ? '已连续签到 ' + stk + ' 天，今天别断哦' : '今天签到，开始连续记录') + '</span><div class="week">' + week.map(function (w) {
    return '<div class="week-item"><div class="week-dot ' + (w.checked ? 'checked ' : '') + (w.isToday ? 'today' : '') + '"></div><span class="week-label ' + (w.isToday ? 'today' : '') + '">' + w.label + '</span></div>';
  }).join('') + '</div></div>';
  html += '<div class="ck-btn ' + (checked ? 'done' : '') + '" onclick="App.go(\'checkin\')">' + (checked ? '已签到' : '去签到') + '</div></div>';
  html += '<div class="divider"></div><div class="intimacy-row"><span>小圆兽好感度</span><span class="heart">♥</span><span class="intimacy-total">' + S.intimacy.total + '</span><span>· 今 ' + intimacyToday() + '</span></div>';
  html += '<div class="bar goal-bar"><i class="bar-fill" style="width:' + Math.min(100, Math.round(t.reviews / goal * 100)) + '%"></i></div>';
  html += '<div class="goal-text">今日已背 ' + t.reviews + '/' + goal + ' 个词 · ' + (checked ? '今天已签到' : remain > 0 ? '再背 ' + remain + ' 个可签到' : '可以签到啦') + '</div></div>';

  /* 背诵方式 */
  html += '<div class="sec-head"><span class="sec-title">背诵方式</span><span class="sec-note">四种各抽各的词</span></div><div class="mode-card">';
  html += MODE_DEFS.map(function (m, i) {
    var active = (S.lastMode || 'flip') === m.key;
    return '<div class="mode-row ' + (active ? 'active' : '') + '" onclick="App.startStudy(\'' + m.key + '\')"><div class="mode-num">' + (i + 1) + '</div><div class="mode-info"><span class="mode-name">' + m.name + '</span><span class="mode-desc">' + m.desc + '</span></div>' + (active ? '<span class="mode-icon">✓</span>' : '<span class="mode-arrow">›</span>') + '</div>';
  }).join('') + '</div>';

  /* 独立模块 */
  html += '<div class="sec-head"><span class="sec-title">独立模块</span><span class="sec-note">单独记进度</span></div><div class="mod-grid">';
  html += MODULES.map(function (m) {
    return '<div class="mod-card" onclick="App.goModule(\'' + m.act + '\')"><div class="mod-icon mod-c' + m.c + '">' + m.k + '</div><span class="mod-name">' + m.name + '</span><span class="mod-desc">' + m.desc + '</span></div>';
  }).join('') + '</div>';

  /* 我的词汇量 */
  html += '<div class="vocab-card"><div class="vocab-label">我的词汇量</div><div class="vocab-num">' + c.learned + '</div><div class="vocab-sub">累计学过 · 连续 ' + stk + ' 天 · 已掌握 ' + c.mastered + '</div>';
  html += '<div class="vocab-link" onclick="App.switchTab(\'stats\')">查看 ›</div><div class="vocab-divider"></div>';
  html += '<div class="vocab-cols"><div class="vc-item"><span class="vc-num">' + c.todayNew + '</span><span class="vc-label">今日已学</span></div><div class="vc-line"></div><div class="vc-item"><span class="vc-num">' + c.total + '</span><span class="vc-label">词库总量</span></div><div class="vc-line"></div><div class="vc-item"><span class="vc-num">' + c.newTotal + '</span><span class="vc-label">未学新词</span></div></div></div>';
  var qt = todayQuote();
  html += '<div class="daily-quote" onclick="App.nextQuote()"><div class="dq-top"><span class="dq-label">☀ 每日一句</span><span class="dq-tip">点一下 · 换一句</span></div><div class="dq-ru">' + esc(qt.q.ru) + '</div><div class="dq-zh">' + esc(qt.q.zh) + '</div></div>';
  html += '<div class="self-check" onclick="App.selfCheck()">进度对不上？点此自检修复</div>';
  return html + tabbar('home');
}

/* ================= 学习 ================= */
var sess = null;
function greetLine() {
  var h = new Date().getHours();
  if (h < 11) return '早上好！早上记单词最牢，我们开始吧。';
  if (h < 14) return '中午好！抽空记几个单词吧。';
  if (h < 18) return '下午好！学几个新词，给今天收个尾。';
  return '晚上好！睡前记几个词，明天还记得。';
}
function startStudy(mode, source) {
  mode = mode || 'flip'; source = source || 'normal';
  S.lastMode = mode; saveState();
  var queue = buildQueue(source);
  historyStack = [];
  if (!queue.length) { sess = { mode: mode, source: source, queue: [], total: 0, done: 0, right: 0, finished: true, empty: true }; route = { name: 'study', params: {} }; render(); window.scrollTo(0, 0); return; }
  sess = { mode: mode, source: source, queue: queue, total: queue.length, done: 0, right: 0, finished: false, failed: {}, revealed: false, answered: false, picked: -1, options: null, input: '', isRight: false, last: null, peek: null, audioOn: true, slow: false, current: null };
  stopPlay(); closeModal();
  route = { name: 'study', params: {} };
  loadCurrent();
  render();
  window.scrollTo(0, 0);
  autoSpeak();
}
function loadCurrent() {
  clearAutoNext();
  if (!sess) return;
  if (!sess.queue.length) { sess.finished = true; sess.current = null; return; }
  sess.current = sess.queue[0];
  sess.revealed = false; sess.answered = false; sess.picked = -1; sess.input = ''; sess.isRight = false; sess.peek = null; sess.voice = null;
  if (sess.mode === 'choice') sess.options = buildChoiceOptions(sess.current);
  else sess.options = null;
}
function autoSpeak() {
  if (sess && sess.audioOn && sess.current) playWordAudio(sess.current, sess.slow ? 0.6 : 1);
}
/* 自动/手动（学习页右上角开关）：自动 = 答对后约 0.9 秒自动下一题；答错停在本页看答案 */
var autoNextTimer = null;
function clearAutoNext() { if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; } }
function scheduleAutoNext() {
  clearAutoNext();
  if (!sess || !S.settings.autoNext || sess.mode === 'flip') return;
  if (!sess.answered || !sess.isRight) return;
  autoNextTimer = setTimeout(function () {
    autoNextTimer = null;
    if (sess && sess.answered && sess.isRight && !sess.peek && !sess.finished) App.studyNext();
  }, 900);
}
function buildChoiceOptions(item) {
  var correct = item.m, seen = {}, opts = [], tries = 0;
  seen[correct] = true;
  while (opts.length < 3 && tries < 300) {
    tries++;
    var c = WORDS[Math.floor(Math.random() * WORDS.length)];
    if (!c || seen[c.m]) continue;
    seen[c.m] = true;
    opts.push(c.m);
  }
  var arr = opts.map(function (t) { return { text: t, right: false }; });
  arr.push({ text: correct, right: true });
  shuffle(arr);
  arr.forEach(function (o, i) { o.letter = 'ABCDE'.charAt(i); });
  return arr;
}

function screenStudy() {
  if (sess && sess.finished && voice.active) voiceEnd();
  if (!sess) { return subHead('今日学习') + '<div class="card empty"><div class="empty-title">现在没有要复习的词</div><div class="empty-desc">今日新词已学完，明天再来；也可以回首页换一种背诵方式。</div><div class="gap8"></div><button class="btn btn-dark" onclick="App.switchTab(\'home\')">回首页</button></div>' + tabbar('home'); }
  if (sess.finished && sess.empty) {
    return subHead('今日学习') + '<div class="card empty"><div class="empty-title">现在没有要复习的词</div><div class="empty-desc">今日新词已学完，明天再来；也可以回首页换一种背诵方式。</div><div class="gap8"></div><button class="btn btn-dark" onclick="App.switchTab(\'home\')">回首页</button></div>' + tabbar('home');
  }
  if (sess.finished) {
    var acc = sess.total ? Math.round(sess.right / sess.total * 100) : 0;
    var cheer = acc >= 90 ? '太厉害啦，正确率 ' + acc + '%！🎉' : acc >= 70 ? '不错哦，正确率 ' + acc + '% · 继续加油 💪' : '完成啦，正确率 ' + acc + '% · 多练几轮就熟啦 🌱';
    if (!sess.celebrated) { sess.celebrated = true; setTimeout(function () { confettiBurst(acc >= 70 ? 18 : 10); }, 50); }
    var fails = sess.failed ? Object.keys(sess.failed).map(function (k) { return sess.failed[k]; }) : [];
    var failHtml = '';
    if (fails.length) {
      failHtml = '<div class="finish-wrong"><div class="fw-title">本轮答错的词（' + fails.length + '）</div>' + fails.slice(0, 12).map(function (w) { return '<div class="fw-item"><span class="fw-w">' + sh(w.w) + '</span><span class="fw-m">' + esc(w.m) + '</span></div>'; }).join('') + (fails.length > 12 ? '<div class="fw-more">…还有 ' + (fails.length - 12) + ' 个</div>' : '') + '<button class="btn btn-light" style="width:100%;margin-top:10px" onclick="App.studyWrongOnly()">只练这 ' + fails.length + ' 个错词</button></div>';
    }
    return subHead('今日学习') + '<div class="card finish"><div class="finish-title">这一轮完成啦</div><div class="finish-cheer">' + cheer + '</div><div class="finish-sub">共完成 ' + sess.total + ' 个单词，答对 ' + sess.right + ' 个</div><div class="finish-stats"><div><div class="fs-num">' + acc + '%</div><div class="fs-label">正确率</div></div><div><div class="fs-num">' + sess.total + '</div><div class="fs-label">本轮单词</div></div></div>' + failHtml + '<div class="row2"><button class="btn btn-light" onclick="App.studyRestart()">再来一轮</button><button class="btn btn-dark" onclick="App.switchTab(\'home\')">回首页</button></div></div>' + tabbar('home');
  }
  var cur = sess.current, total = sess.total, done = sess.done;
  var pct = total ? Math.round(done / total * 100) : 0;
  var html = '';
  html += '<div class="st-top"><span class="exit-btn" onclick="App.studyExit()">退出</span><span class="bar"><i class="bar-fill" style="width:' + pct + '%"></i></span><span class="st-count">' + Math.min(total, done + 1) + '/' + total + '</span><span class="audio-btn ' + (sess.audioOn ? 'on' : '') + '" onclick="App.toggleAudio()">音</span>' + (sess.mode !== 'flip' ? '<span class="manual-pill ' + (S.settings.autoNext ? 'on' : '') + '" onclick="App.toggleAutoNext()">' + (S.settings.autoNext ? '自动' : '手动') + '</span>' : '') + '</div>';
  html += '<div class="mode-tabs">' + ['flip', 'choice', 'spell', 'cn'].map(function (m) {
    return '<div class="mode-tab ' + (sess.mode === m ? 'active' : '') + '" onclick="App.studySwitch(\'' + m + '\')">' + MODE_LABEL[m] + '</div>';
  }).join('') + '</div>';

  if (sess.peek) {
    html += '<div class="swipe-hint"><span>正在回看刚背过的词（只读）</span></div>';
    html += '<div class="q-card"><div class="q-word">' + sh(sess.peek.w) + '</div><div class="q-pos">' + esc(sess.peek.pos) + '</div><div class="q-divider"></div><div class="q-meaning">' + esc(sess.peek.m) + '</div></div>';
    html += '<div class="action-row"><button class="act act-yes" onclick="App.studyPeekClose()">返回继续</button></div>';
    return html + tabbar('home');
  }

  html += '<div class="greet-row"><span class="greet-text">' + greetLine() + '</span><span class="greet-heart">♥ ' + S.intimacy.total + ' · 今 ' + intimacyToday() + '</span></div>';
  html += '<div class="audio-row"><span class="audio-pill" onclick="App.studySpeak()">▶ 听发音</span><span class="audio-pill ' + (sess.slow ? 'on' : '') + '" onclick="App.studySlow()">慢速 0.6×</span></div>';

  if (sess.mode === 'flip') {
    html += '<div class="q-card" onclick="App.studyReveal()"><div class="q-word">' + sh(cur.w) + '</div><div class="q-pos">' + esc(cur.pos) + (cur.gender ? ' · ' + cur.gender : '') + (cur.extra ? ' · ' + cur.extra : '') + '</div>';
    if (!sess.revealed) html += '<div class="q-hint">轻点卡片，看释义</div>';
    else html += '<div class="q-divider"></div><div class="q-meaning">' + esc(cur.m) + '</div>';
    html += '</div>';
    html += '<div class="voice-row"><button class="voice-btn' + (voice.active ? ' on' : '') + '" onclick="App.voiceStart()">' + (voice.active ? '🎤 正在听…（点此停）' : '🎤 说出意思（语音）') + '</button></div>';
    if (sess.voice) html += voiceFeedbackHtml(cur, sess.voice);
    if (sess.revealed && cur.ex) html += exBox(cur.ex);
    html += '<div class="mastered-bar" onclick="App.studyMastered()">✓ 已掌握 · 不再出现</div>';
    html += '<div class="swipe-hint"><span onclick="App.studyPeek()">← 回看刚背过的词</span></div>';
    var pv = preview(S.cards[cur.id]);
    html += '<div class="action-row"><button class="act act-hint" onclick="App.studyHint()">提示</button><button class="act act-no" onclick="App.studyRate(1,false)">不认识</button><button class="act act-yes" onclick="App.studyRate(3,true)">认识</button></div>';
  } else if (sess.mode === 'choice') {
    html += '<div class="q-card"><div class="q-word">' + sh(cur.w) + '</div><div class="q-pos">' + esc(cur.pos) + '</div><div class="q-hint">从下面四个释义里选一个</div></div>';
    html += '<div class="opt-list">' + sess.options.map(function (o, i) {
      var cls = '';
      if (sess.answered) { if (o.right) cls = 'right'; else if (sess.picked === i) cls = 'wrong'; }
      var mark = '';
      if (sess.answered) { if (o.right) mark = '<span class="opt-mark">✓</span>'; else if (sess.picked === i) mark = '<span class="opt-mark">✕</span>'; }
      return '<div class="opt-item ' + cls + '" onclick="App.studyPick(' + i + ')"><div class="opt-letter">' + 'ABCDE'.charAt(i) + '</div><span class="opt-text">' + esc(o.text) + '</span>' + mark + '</div>';
    }).join('') + '</div>';
    if (!sess.answered) html += '<div class="mastered-bar" onclick="App.studyMastered()">✓ 已掌握 · 不再出现</div>';
    else html += '<div class="action-row"><button class="act act-yes" onclick="App.studyNext()">下一题</button></div>';
  } else if (sess.mode === 'spell') {
    html += '<div class="q-card"><div class="q-zh">' + esc(cur.m) + '</div><div class="q-pos">' + esc(cur.pos) + '</div><div class="q-hint">只给汉语，写出对应的俄语单词（重音可不写）</div></div>';
    html += '<div class="write-row"><input class="write-input" id="studyInput" placeholder="在这里输入俄语" value="' + esc(sess.input) + '" ' + (sess.answered ? 'disabled' : '') + ' oninput="App.studyInput(this.value)" onkeydown="if(event.key===\'Enter\')App.studyCheck()">' + (sess.answered ? '' : '<button class="write-btn" onclick="App.studyCheck()">检查</button>') + '</div>';
    if (sess.answered) html += '<div class="feedback"><span class="fb-text ' + (sess.isRight ? 'ok' : 'bad') + '">' + (sess.isRight ? '写对啦！' : '正确答案：' + esc(cur.w)) + '</span></div><div class="action-row"><button class="act act-yes" onclick="App.studyNext()">下一题</button></div>';
    else html += '<div class="mastered-bar" onclick="App.studyMastered()">✓ 已掌握 · 不再出现</div>';
  } else if (sess.mode === 'cn') {
    html += '<div class="q-card"><div class="q-word">' + sh(cur.w) + '</div><div class="q-pos">' + esc(cur.pos) + '</div><div class="q-hint">只给俄语，写出中文意思（写对一个义项即可）</div></div>';
    html += '<div class="write-row"><input class="write-input" id="studyInput" placeholder="在这里输入中文意思" value="' + esc(sess.input) + '" ' + (sess.answered ? 'disabled' : '') + ' oninput="App.studyInput(this.value)" onkeydown="if(event.key===\'Enter\')App.studyCheck()">' + (sess.answered ? '' : '<button class="write-btn" onclick="App.voiceStart()">' + (voice.active ? '🎤 听' : '🎤') + '</button><button class="write-btn" onclick="App.studyCheck()">检查</button>') + '</div>';
    if (!sess.answered && sess.voice) html += voiceFeedbackHtml(cur, sess.voice);
    if (sess.answered) html += '<div class="feedback"><span class="fb-text ' + (sess.isRight ? 'ok' : 'bad') + '">' + (sess.isRight ? '写对啦！' : '参考答案：' + esc(cur.m)) + '</span></div>' + (sess.voice ? voiceFeedbackHtml(cur, sess.voice) : '') + '<div class="action-row"><button class="act act-yes" onclick="App.studyNext()">下一题</button></div>';
    else html += '<div class="mastered-bar" onclick="App.studyMastered()">✓ 已掌握 · 不再出现</div>';
  }
  return html + tabbar('home');
}

/* ================= 语音说意思 ================= */
var voice = { active: false, listening: false };
var webRec = null;
var voiceResumeTimer = null, voiceAdvTimer = null;
function voiceApi() {
  if (window.SlovoNative && window.SlovoNative.startVoice) return 'native';
  if (window.SpeechRecognition || window.webkitSpeechRecognition) return 'web';
  return '';
}
function nativeSpeak(text, lang) {
  try { if (window.SlovoNative && window.SlovoNative.speak) { window.SlovoNative.speak(text, lang || 'zh'); return true; } } catch (e) { }
  return false;
}
function voiceClearTimers() {
  if (voiceResumeTimer) { clearTimeout(voiceResumeTimer); voiceResumeTimer = null; }
  if (voiceAdvTimer) { clearTimeout(voiceAdvTimer); voiceAdvTimer = null; }
}
function voiceMicStart() {
  voice.listening = true;
  var api = voiceApi();
  if (api === 'native') { try { window.SlovoNative.startVoice(); } catch (e) { voice.listening = false; } }
  else if (api === 'web') startWebRec();
}
function voiceMicStop() {
  voice.listening = false;
  try { if (window.SlovoNative && window.SlovoNative.stopVoice) window.SlovoNative.stopVoice(); } catch (e) { }
  try { if (webRec) { webRec.onend = null; webRec.stop(); webRec = null; } } catch (e) { }
}
/* 点了就一直听；再点一次停 */
function voiceToggle() {
  if (voice.active) { voiceClearTimers(); voiceMicStop(); voice.active = false; render(); return; }
  if (!sess || !sess.current) return;
  if (!voiceApi()) { toast('这台设备暂不支持语音输入（需新版 App 或 Chrome 浏览器）'); return; }
  voice.active = true;
  voiceMicStart();
  render();
}
/* 判分之后（有 TTS 朗读）：等一下再继续听，避免识别器把喇叭声当回答 */
function voiceResumeIn(ms) {
  if (voiceResumeTimer) { clearTimeout(voiceResumeTimer); voiceResumeTimer = null; }
  voiceResumeTimer = setTimeout(function () {
    voiceResumeTimer = null;
    if (!voice.active) return;
    voiceMicStart();
    render();
  }, ms);
}
function voiceEnd() {
  voiceClearTimers();
  voiceMicStop();
  voice.active = false;
}
function startWebRec() {
  try {
    if (!voice.listening) return;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    webRec = new SR();
    webRec.lang = 'zh-CN'; webRec.continuous = true; webRec.interimResults = false; webRec.maxAlternatives = 3;
    webRec.onresult = function (e) {
      var t = '';
      try { for (var i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) { t = e.results[i][0].transcript || ''; break; } } } catch (x) { }
      if (t) voiceJudge(t);
    };
    webRec.onerror = function (ev) { if (ev && ev.error === 'no-speech') return; };
    webRec.onend = function () { if (voice.listening) startWebRec(); };
    webRec.start();
  } catch (e) { voice.listening = false; render(); toast('语音启动失败'); }
}
window.__voiceResult = function (text) { voiceJudge(String(text || '')); };
window.__voiceError = function (msg) {
  voice.active = false; voice.listening = false;
  render();
  if (msg) toast(msg);
};
function voiceSenses(m) {
  return String(m || '').split(/[；;，,]/).map(function (s) {
    return s.replace(/[（(][^）)]*[）)]/g, '').replace(/^[0-9\.、\s]+/, '').trim();
  }).filter(function (s) { return s.length; });
}
function voiceNorm(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s，。、！？!?,.;；:：'"“”‘’()（）\-]/g, '');
}
/* 语音说的句子往往多字少字：双向包含就算对 */
function voiceMatch(text, m) {
  var v = voiceNorm(text);
  if (!v) return false;
  var senses = voiceSenses(m);
  for (var i = 0; i < senses.length; i++) {
    var it = voiceNorm(senses[i]);
    if (!it) continue;
    if (v === it) return true;
    if (it.length >= 2 && v.indexOf(it) >= 0) return true;
    if (v.length >= 2 && it.indexOf(v) >= 0) return true;
  }
  return false;
}
function voiceFeedbackHtml(w, v) {
  var senses = voiceSenses(w.m);
  var html = '<div class="voice-fb ' + (v.right ? 'ok' : 'bad') + '">';
  html += '<div class="vfb-line">🎤 你说：「' + esc(v.text) + '」 ' + (v.right ? '<b class="ok">✓ 意思对了</b>' : '<b class="bad">✗ 没对上，再想想</b>') + '</div>';
  if (!v.right) html += '<div class="vfb-line">参考答案：' + esc(w.m) + '</div>';
  if (senses.length > 1) {
    html += '<div class="vfb-senses"><span class="vfb-label">常见意思：</span>' + senses.map(function (s) {
      var hit = v.right && voiceMatch(v.text, s);
      return '<span class="vfb-chip' + (hit ? ' hit' : '') + '">' + esc(s) + '</span>';
    }).join('') + '</div>';
  }
  html += '</div>';
  return html;
}
function voiceJudge(text) {
  if (!sess || !sess.current) return;
  text = String(text || '').trim();
  if (!text) { voiceResumeIn(300); return; }
  var w = sess.current;
  var right = voiceMatch(text, w.m);
  if (sess.mode === 'flip') {
    if (sess.voice && sess.voice.right) return;   // 已经说对了，等自动跳下一张
    voiceMicStop();
    sess.revealed = true;
    sess.voice = { text: text, right: right };
    render();
    if (right) {
      nativeSpeak('对了，' + (voiceSenses(w.m)[0] || ''));
      if (voiceAdvTimer) clearTimeout(voiceAdvTimer);
      voiceAdvTimer = setTimeout(function () {
        voiceAdvTimer = null;
        if (sess && sess.current === w && sess.voice && sess.voice.right) App.studyRate(3, true);
      }, 2000);
      voiceResumeIn(2600);
    } else {
      nativeSpeak('再想想');
      voiceResumeIn(1500);
    }
    return;
  }
  if (sess.mode === 'cn') {
    if (sess.answered) return;
    voiceMicStop();
    sess.input = text;
    if (right) {
      sess.answered = true; sess.isRight = true; sess.revealed = true;
      sess.voice = { text: text, right: true };
      sess.last = w;
      sess.right++;
      rateWord(w.id, 3);
      praiseForCombo(S.combo, true);
      render();
      nativeSpeak('对了，' + (voiceSenses(w.m)[0] || ''));
      if (voiceAdvTimer) clearTimeout(voiceAdvTimer);
      voiceAdvTimer = setTimeout(function () {
        voiceAdvTimer = null;
        if (sess && sess.current === w && sess.answered) App.studyNext();
      }, 2000);
      voiceResumeIn(2600);
    } else {
      sess.voice = { text: text, right: false };
      render();
      nativeSpeak('再想想');
      voiceResumeIn(1500);
    }
    return;
  }
  toast('语音说意思请用「翻卡」或「写中文」模式');
  voiceResumeIn(800);
}

/* ================= 词库 ================= */
var wordUi = { q: '', filter: 'all', playMode: '', playTimer: null, playIdx: 0, playList: null };
function stopPlay() {
  if (wordUi.playTimer) { clearTimeout(wordUi.playTimer); wordUi.playTimer = null; }
  wordUi.playMode = '';
  stopAudio();
}
var ALL_WORDS = null, ALL_INDEX = null;
/* 全词库词表（懒加载）：搜中文→俄语时跨词书搜 */
function allWordsList() {
  if (ALL_WORDS) return ALL_WORDS;
  var out = [], seen = {}, sent = window.SLOVO_SENTENCES || {}, audio = window.SLOVO_AUDIO || {};
  Object.keys(BOOK_ROWS).forEach(function (bid) {
    var short = bid;
    for (var i = 0; i < BOOKS.length; i++) { if (BOOKS[i].id === bid) { short = BOOKS[i].short || BOOKS[i].name; break; } }
    (BOOK_ROWS[bid] || []).forEach(function (r) {
      var n = normText(r[0]);
      if (!n || seen[n]) return;
      seen[n] = 1;
      out.push({ id: 'w:' + n, w: r[0], m: r[1] || '', pos: r[2] || '', extra: r[3] || '', norm: n, bookShort: short, ex: sent[n] || null, audio: audio[n] || null });
    });
  });
  ALL_WORDS = out;
  return out;
}
function allIndex() {
  if (ALL_INDEX) return ALL_INDEX;
  var m = {};
  allWordsList().forEach(function (w) { m[w.id] = w; });
  ALL_INDEX = m;
  return m;
}
function filteredWords() {
  var q = normText(wordUi.q), out = [];
  var pool = q ? allWordsList() : WORDS;
  for (var i = 0; i < pool.length; i++) {
    var w = pool[i];
    var card = S.cards[w.id];
    var st = statusOf(card);
    var fav = !!S.fav[w.id];
    if (wordUi.filter === 'new' && st !== 'new') continue;
    if (wordUi.filter === 'learning' && st !== 'learning') continue;
    if (wordUi.filter === 'mastered' && st !== 'mastered') continue;
    if (wordUi.filter === 'fav' && !fav) continue;
    if (q) {
      var inW = w.norm.indexOf(q) >= 0;
      var inM = (w.m || '').toLowerCase().indexOf(q) >= 0;
      if (!inW && !inM) continue;
      var score = (w.norm === q) ? 0 : (w.norm.indexOf(q) === 0 ? 1 : (inW ? 2 : 3));
      out.push({ w: w, st: st, fav: fav, score: score });
    } else {
      out.push({ w: w, st: st, fav: fav });
    }
  }
  if (q) out.sort(function (a, b) { return (a.score - b.score) || (a.w.norm.length - b.w.norm.length); });
  return out;
}
var BADGE = { 'new': '未学', learning: '学习中', mastered: '已掌握', fav: '生词' };
function screenWords() {
  var book = currentBook();
  var c = { all: WORDS.length, 'new': 0, learning: 0, mastered: 0, fav: 0 };
  WORDS.forEach(function (w) { c[statusOf(S.cards[w.id])]++; });
  c.fav = Object.keys(S.fav).filter(function (id) { return !!INDEX[id]; }).length;
  var list = filteredWords();
  var shown = list.slice(0, 150);
  var filters = [['all', '全部'], ['new', '未学'], ['learning', '学习中'], ['mastered', '已掌握'], ['fav', '生词']];
  var html = '';
  html += '<div class="search-box"><span style="opacity:.5;margin-right:6px">🔍</span><input id="wordsSearch" placeholder="搜俄语 / 中文（中文→俄语）" value="' + esc(wordUi.q) + '" oninput="App.searchWords(this.value)"></div>';
  html += '<div class="book-bar" onclick="App.go(\'books\')"><span class="book-tag">' + esc(book.short || '词书') + '</span><span class="book-name">' + esc(book.name) + '</span><span class="book-count">' + WORDS.length + ' 词</span><span class="book-switch">切换词书 ›</span></div>';
  html += '<div class="chips">' + filters.map(function (f) {
    return '<div class="chip-btn ' + (wordUi.filter === f[0] ? 'active' : '') + '" onclick="App.setFilter(\'' + f[0] + '\')">' + f[1] + '</div>';
  }).join('') + '</div>';
  var searching = !!normText(wordUi.q);
  html += '<div class="lib-row"><span>' + (searching ? '找到 ' : '共 ') + list.length + ' 个词' + (searching ? ' · 全词库搜索' : '') + (list.length > 150 ? ' · 仅显示前 150 个' : '') + '</span><span class="sync" onclick="App.saveNow()">保存进度</span></div>';
  html += '<div class="ops-row"><div class="op-btn ' + (wordUi.playMode === 'loop' ? 'on-air' : '') + '" onclick="App.togglePlay(\'loop\')">' + (wordUi.playMode === 'loop' ? '■ 停止循环' : '循环播放') + '</div><div class="op-btn ' + (wordUi.playMode === 'once' ? 'on-air' : '') + '" onclick="App.togglePlay(\'once\')">' + (wordUi.playMode === 'once' ? '■ 停止顺序' : '顺序播放') + '</div><div class="op-btn op-dark" onclick="App.go(\'import\')">批量导入</div></div>';
  if (!shown.length) {
    html += '<div class="empty"><div class="empty-title">没有找到匹配的单词</div><div class="empty-desc">换个关键词或筛选条件试试</div></div>';
  } else {
    html += shown.map(function (it) {
      var w = it.w;
      var st = it.fav && it.st === 'new' ? 'fav' : it.st;
      var badge = it.fav && it.st === 'new' ? '生词' : BADGE[it.st];
      return '<div class="wcard"><div class="wcard-top"><div class="note-btn" onclick="App.speakById(\'' + esc(w.id) + '\')">♪</div><div class="wcard-word">' + sh(w.w) + '</div><span class="badge badge-' + st + '">' + badge + '</span></div><div class="wcard-meaning">' + esc(w.m) + '</div><div class="wcard-bottom"><div class="tag-row"><span class="tag">' + esc(w.pos) + '</span>' + (w.gender ? '<span class="tag">' + w.gender + '</span>' : '') + (w.extra ? '<span class="tag">' + esc(w.extra) + '</span>' : '') + (it.fav ? '<span class="tag">生词本</span>' : '') + (searching && w.bookShort ? '<span class="tag">' + esc(w.bookShort) + '</span>' : '') + '</div><div class="wcard-right"><span class="detail-link" onclick="App.openDetail(\'' + esc(w.id) + '\')">详情 ›</span></div></div></div>';
    }).join('');
  }
  html += '<div class="fab" onclick="App.go(\'import\')">＋</div>';
  return html + tabbar('words');
}
function startPlayList(mode) {
  var list = filteredWords().filter(function (it) { return it.w.audio; });
  if (!list.length) { toast('当前词表没有可播放的音频'); return; }
  wordUi.playMode = mode; wordUi.playList = list; wordUi.playIdx = 0;
  stepPlay();
  render();
}
function stepPlay() {
  if (!wordUi.playMode) return;
  var list = wordUi.playList || [];
  if (!list.length) return;
  if (wordUi.playIdx >= list.length) {
    if (wordUi.playMode === 'loop') wordUi.playIdx = 0;
    else { stopPlay(); render(); toast('播放完毕'); return; }
  }
  var w = list[wordUi.playIdx].w;
  if (wordUi.playTimer) { clearTimeout(wordUi.playTimer); wordUi.playTimer = null; }
  playWordAudio(w, 1, function () {
    if (!wordUi.playMode) return;
    if (wordUi.playTimer) { clearTimeout(wordUi.playTimer); wordUi.playTimer = null; }
    wordUi.playIdx++;
    setTimeout(stepPlay, 180);
  });
  wordUi.playTimer = setTimeout(function () {
    if (!wordUi.playMode) return;
    wordUi.playIdx++;
    stepPlay();
  }, 6000);
}

/* ================= 生词本 / 统计 / 签到 / 词书 ================= */
function screenNotebook() {
  var list = favList();
  var due = favDueCount();
  var html = '<div class="card" style="padding:14px 16px"><div class="sec-row"><span class="card-title">生词本</span><span class="muted small">共 ' + list.length + ' 个</span></div>';
  html += '<div style="display:flex;align-items:baseline;gap:6px;margin:2px 0 12px"><span style="font-size:50px;font-weight:700;color:#1E3A63;line-height:1.1">' + due + '</span><span class="small" style="color:#4A5567">个已到期，可立即强化</span></div>';
  html += '<button class="btn btn-dark" style="width:100%" onclick="App.startStudy(\'flip\',\'wrong\')">开始强化</button></div>';
  if (list.length) {
    html += list.map(function (f) {
      var w = f.word;
      var mastered = f.card && f.card.interval >= MASTER_DAYS;
      return '<div class="wcard"><div class="wcard-top"><div class="wcard-word">' + sh(w.w) + '</div><span class="badge ' + (mastered ? 'badge-mastered' : 'badge-learning') + '">' + (mastered ? '已掌握' : '待强化') + '</span></div><div class="wcard-meaning">' + esc(w.m) + '</div><div class="wcard-bottom"><span class="small muted">' + esc(w.pos) + ' · 答错 ' + f.wrong + ' 次</span><span class="detail-link" onclick="App.removeFav(\'' + esc(w.id) + '\')">移出</span></div></div>';
    }).join('');
  } else {
    html += '<div class="card empty"><div style="font-size:26px">😺</div><div class="empty-title">生词本是空的</div><div class="empty-desc">学习时点「不认识」或用「提示」，单词会自动进来，之后按 10 分钟 → 30 分钟 → 2 小时帮你重复。</div><div class="gap8"></div><button class="btn btn-dark" style="width:70%;margin:8px auto 0" onclick="App.startStudy(\'flip\')">去背单词</button></div>';
  }
  return html + tabbar('notebook');
}
function screenStats() {
  var now = Date.now();
  var c = counts();
  var t = todayDaily();
  var acc = t.reviews ? Math.round(t.correct / t.reviews * 100) : 0;
  var d = new Date();
  var totalReviews = 0, daysStudied = 0;
  Object.keys(S.daily).forEach(function (k) { var r = S.daily[k].reviews || 0; totalReviews += r; if (r > 0) daysStudied++; });
  var html = '';
  html += '<div class="report"><div class="report-top"><span>今日战报</span><span>' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '</span></div>';
  html += '<div class="report-main"><div><span class="report-num">' + t.reviews + '</span><span class="report-unit">词</span></div><div class="report-acc"><span class="acc-num">' + acc + '</span><span style="font-size:13px">%</span><span class="acc-label">今日正确率</span></div></div>';
  html += '<div class="report-msg">' + (t.reviews ? '今天已经背了 ' + t.reviews + ' 个词，继续保持！' : '今天还没开张，去背第一个词吧') + '</div>';
  html += '<div class="report-divider"></div><div class="report-cols"><div class="rc-item"><span class="rc-num">' + t.newCount + '</span><span class="rc-label">新学</span></div><div class="rc-item"><span class="rc-num">' + t.reviews + '</span><span class="rc-label">复习</span></div><div class="rc-item"><span class="rc-num">' + t.correct + '</span><span class="rc-label">答对</span></div></div></div>';

  /* 近 7 天学习 */
  var c7 = last7Chart();
  var c7max = 1; c7.forEach(function (x) { if (x.n > c7max) c7max = x.n; });
  html += '<div class="card"><div class="sec-row"><span class="card-title">近 7 天</span><span class="muted small">复习次数</span></div><div class="week-bars">' + c7.map(function (x) {
    var hh = x.n ? Math.max(6, Math.round(x.n / c7max * 64)) : 2;
    return '<div class="wb-col"><div class="wb-num">' + (x.n || '') + '</div><div class="wb-bar' + (x.n ? '' : ' zero') + '" style="height:' + hh + 'px"></div><div class="wb-lab">' + x.label + '</div></div>';
  }).join('') + '</div></div>';

  var favCount = Object.keys(S.fav).length;
  var learning = Math.max(0, c.learned - c.mastered);
  html += '<div class="card"><div class="sec-row"><span class="card-title">学习资产</span><span class="muted small">跨全部词书 · 累计</span></div><div class="asset-grid">';
  html += '<div class="asset-item"><div class="asset-label"><i class="dot dot-blue"></i>我的词汇量</div><div class="asset-num">' + c.learned + '</div><div class="asset-sub">已学过</div></div>';
  html += '<div class="asset-item"><div class="asset-label"><i class="dot dot-green"></i>已掌握</div><div class="asset-num green">' + c.mastered + '</div><div class="asset-sub">永久记住</div></div>';
  html += '<div class="asset-item"><div class="asset-label"><i class="dot dot-red"></i>生词本</div><div class="asset-num red">' + favCount + '</div><div class="asset-sub">重点攻克</div></div>';
  html += '<div class="asset-item"><div class="asset-label"><i class="dot dot-orange"></i>学习中</div><div class="asset-num orange">' + learning + '</div><div class="asset-sub">正在复习</div></div></div></div>';

  var pct = Math.round(c.mastered / Math.max(1, c.total) * 100);
  html += '<div class="card"><div class="sec-row"><span class="card-title">掌握进度</span><span class="small" style="color:#1E3A63;font-weight:700">' + pct + '% 已掌握</span></div><div class="bar" style="height:8px"><i class="bar-fill" style="width:' + pct + '%"></i></div><div class="legend"><span class="lg-item"><i class="dot dot-gray"></i>未学 ' + c.newTotal + '</span><span class="lg-item"><i class="dot dot-orange"></i>学习中 ' + learning + '</span><span class="lg-item"><i class="dot dot-green"></i>已掌握 ' + c.mastered + '</span></div></div>';

  var fd = futureDays();
  html += '<div class="card"><div class="sec-row"><span class="card-title">未来 7 天待复习</span><span class="muted small">共 ' + c.learned + ' 个在学</span></div>' + fd.map(function (x) {
    return '<div class="fd-row"><span>' + x.label + '</span><span class="fd-count">' + x.count + '</span></div>';
  }).join('') + '<div class="small muted" style="margin-top:6px;color:#9AA3B2">逾期未复习的词已计入「今天」</div></div>';

  html += '<div class="card"><div class="sec-row"><span class="card-title">数据与设置</span></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">累计复习次数</span><span class="set-desc">跨全部词书 · ' + daysStudied + ' 天有学习记录</span></div><span class="small" style="font-weight:700">' + totalReviews + ' 次</span></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">每日新词上限</span><span class="set-desc">每天最多学几个没见过的词</span></div><select class="num-select" onchange="App.setDailyNew(this.value)">' + [30, 50, 100, 300, 500].map(function (n) { return '<option value="' + n + '" ' + (S.settings.dailyNew === n ? 'selected' : '') + '>' + n + ' 个/天</option>'; }).join('') + '</select></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">每轮卡片数</span><span class="set-desc">一次最多出多少张卡</span></div><select class="num-select" onchange="App.setRound(this.value)">' + [10, 20, 30, 50, 100].map(function (n) { return '<option value="' + n + '" ' + (S.settings.cardsPerRound === n ? 'selected' : '') + '>' + n + ' 张/轮</option>'; }).join('') + '</select></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">备份学习进度</span><span class="set-desc">生成一段备份码，可保存到备忘录</span></div><span class="set-link" onclick="App.backupData()">备份 ›</span></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">恢复学习进度</span><span class="set-desc">粘贴之前生成的备份码</span></div><span class="set-link" onclick="App.restoreData()">恢复 ›</span></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">检查更新</span><span class="set-desc">当前 v' + APP_VERSION.name + '</span></div><span class="set-link" onclick="App.checkUpdateNow()">检查 ›</span></div>';
  html += '<div class="set-row"><div class="set-main"><span class="set-title">重置学习数据</span><span class="set-desc">清空进度、生词本和签到记录（导入的词表保留）</span></div><span class="set-link red-link" onclick="App.resetData()">重置 ›</span></div>';
  html += '</div>';
  return html + tabbar('stats');
}
function screenCheckin() {
  var now = Date.now(), d = new Date(now);
  var stk = streak(), checked = isCheckedIn(), can = canCheckin();
  var t = todayDaily(), goal = S.settings.checkGoal;
  var remain = Math.max(0, goal - t.reviews);
  var html = '<div class="subhead"><div class="back-btn" onclick="App.back()">‹</div><div class="ck-page-title">每日签到</div><span class="date">' + (d.getMonth() + 1) + '月' + d.getDate() + '日 周' + '日一二三四五六'.charAt(d.getDay()) + '</span></div>';
  html += '<div class="ck-hero"><div class="big-emoji">🐤</div><div class="ck-progress">今日已背 ' + t.reviews + '/' + goal + ' · ' + (checked ? '今天已签到' : remain > 0 ? '再背 ' + remain + ' 个解锁签到' : '已达成，点击签到') + '</div>';
  html += '<button class="ck-main ' + (checked || !can ? 'disabled' : '') + '" ' + (checked || !can ? 'disabled' : '') + ' onclick="App.doCheckin()">' + (checked ? '今日已签到' : can ? '立即签到' : '先背满 ' + goal + ' 个词') + '</button></div>';
  html += '<div class="card"><div class="ck-stats"><div class="cks"><span class="cks-num">' + stk + '</span><span class="cks-label">连续天数</span></div><div class="cks"><span class="cks-num">' + monthCheckedCount() + '</span><span class="cks-label">' + (d.getMonth() + 1) + '月已签</span></div><div class="cks"><span class="cks-num">' + Object.keys(S.checkins).length + '</span><span class="cks-label">累计签到</span></div></div>';
  html += '<div class="ck-streak-tip">' + (checked ? '今天已签到，连续 ' + stk + ' 天' : stk > 0 ? '已连续签到 ' + stk + ' 天，别断哦' : '今天签到，开始你的连续记录') + '</div>';
  html += '<div class="intimacy-box"><div class="ib-title"><span style="color:#E2544A">♥</span> ' + S.intimacy.total + ' <span style="color:#7B8494;font-weight:400">好感度（累计）</span></div><div class="ib-desc">今天 +' + intimacyToday() + ' · 连对 ' + (S.combo || 0) + ' 个 · 签到必得 1 点，连对每 10 个 +1、每背 100 词 +2</div></div></div>';
  var grid = monthGrid();
  html += '<div class="card"><div class="cal-head">' + ['一', '二', '三', '四', '五', '六', '日'].map(function (x) { return '<span class="cal-wd">' + x + '</span>'; }).join('') + '</div><div class="cal-grid">' + grid.map(function (c) {
    if (c.empty) return '<div class="cal-cell"></div>';
    return '<div class="cal-cell"><div class="cal-day ' + (c.checked ? 'checked ' : '') + (c.isToday ? 'today' : '') + '">' + c.day + '</div></div>';
  }).join('') + '</div></div>';
  return html;
}
var bookOpen = {};
function screenBooks() {
  var tab = route.params.tab || 'textbook';
  var group = route.params.group || '';
  function isTextbook(b) { return b.group === 'textbook' || /^tb[1-4]$/.test(b.group || ''); }
  var list = BOOKS.filter(function (b) {
    if (tab === 'all') return true;
    if (tab === 'cet') return /^cet[46]$/.test(b.id || '');
    return isTextbook(b) && (!group || b.group === group);
  });
  var html = subHead('选择词书');
  html += '<div class="tabs2"><div class="tab2 ' + (tab === 'textbook' ? 'active' : '') + '" onclick="App.bookTab(\'textbook\')">教材同步（按课）</div><div class="tab2 ' + (tab === 'cet' ? 'active' : '') + '" onclick="App.bookTab(\'cet\')">四六级</div><div class="tab2 ' + (tab === 'all' ? 'active' : '') + '" onclick="App.bookTab(\'all\')">全部词书</div></div>';
  if (tab === 'textbook') {
    html += '<div class="chips">' + ['', 'tb1', 'tb2', 'tb3', 'tb4'].map(function (g) {
      return '<div class="chip-btn ' + (group === g ? 'active' : '') + '" onclick="App.bookGroup(\'' + g + '\')">' + (g ? '教程' + g.slice(2) : '全部教材') + '</div>';
    }).join('') + '</div>';
  }
  html += '<div class="small muted" style="margin:2px 2px 10px">当前显示 ' + list.length + ' 本，点一下即可切换。学习进度按单词记录，换词书不会丢。</div>';
  function bookRow(b) {
    var cur = b.id === S.bookId;
    return '<div class="book-item ' + (cur ? 'current' : '') + '" onclick="App.pickBook(\'' + esc(b.id) + '\')"><div class="book-main"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span class="book-title">' + esc(b.name) + '</span>' + (cur ? '<span class="badge badge-learning">使用中</span>' : '') + '</div><div class="book-meta">' + b.count + ' 词' + (b.desc ? ' · ' + esc(b.desc) : '') + '</div>' + (b.note ? '<div class="book-desc">' + esc(b.note) + '</div>' : '') + '</div><div class="book-check">' + (cur ? '✓' : '') + '</div></div>';
  }
  var lastGroup = '';
  var tbDone = {};
  html += list.map(function (b) {
    if (tab === 'textbook' && isTextbook(b) && b.group !== lastGroup) {
      lastGroup = b.group;
      return '<div class="book-group-title">' + esc(b.groupTitle || ('教程' + String(b.group || '').slice(2))) + '</div>' + bookRow(b);
    }
    if (tab === 'all' && isTextbook(b)) {
      var g = b.group || 'textbook';
      if (tbDone[g]) return '';
      tbDone[g] = 1;
      var sibs = list.filter(function (x) { return (x.group || 'textbook') === g; });
      var open = !!bookOpen[g];
      var curIn = sibs.some(function (x) { return x.id === S.bookId; });
      var h = '<div class="book-group-toggle" onclick="App.tbToggle(\'' + g + '\')"><span class="bgt-arrow">' + (open ? '▾' : '▸') + '</span><span class="bgt-name">' + esc(b.groupTitle || ('教程' + g.slice(2))) + ' · 各课</span><span class="bgt-count">' + sibs.length + ' 本' + (curIn ? ' · 使用中' : '') + (open ? ' · 收起' : ' · 展开') + '</span></div>';
      if (open) h += sibs.map(bookRow).join('');
      return h;
    }
    return bookRow(b);
  }).join('');
  return html;
}

/* ================= 词汇量测试 ================= */
var vt = { phase: 'pick', pool: [], idx: 0, known: 0 };
function screenVocabTest() {
  var html = subHead('词汇量测试');
  if (vt.phase === 'pick') {
    html += '<div class="card"><div class="sec-title" style="margin-bottom:6px">测测你的俄语词汇量</div><div class="small" style="color:#5B6678;line-height:1.8">从当前词库（' + WORDS.length + ' 词）里随机抽一批词，认识的点「认识」，不认识的点「不认识」。按认识的比例估算词汇量。</div>';
    html += '<div class="row2" style="margin-top:14px">' + [50, 100, 200].map(function (n) {
      return '<button class="btn btn-dark" onclick="App.vtStart(' + n + ')">抽 ' + n + ' 词</button>';
    }).join('') + '</div>';
    if (S.vocabEstimate) html += '<div style="margin-top:14px;border-top:1px solid #F1F3F7;padding-top:10px"><div class="small muted">上次测试（抽 ' + S.vocabEstimate.total + ' 词）</div><div style="font-size:30px;font-weight:700;color:#1E3A63">' + S.vocabEstimate.value + ' <span class="small muted">词</span></div><div class="small muted">认出 ' + S.vocabEstimate.known + '/' + S.vocabEstimate.total + ' · 约 ' + S.vocabEstimate.pct + '%</div></div>';
    html += '</div>';
    return html;
  }
  if (vt.phase === 'quiz') {
    var w = vt.pool[vt.idx];
    html += '<div class="st-top"><span class="bar"><i class="bar-fill" style="width:' + Math.round(vt.idx / vt.pool.length * 100) + '%"></i></span><span class="st-count">' + (vt.idx + 1) + '/' + vt.pool.length + '</span></div>';
    html += '<div class="q-card"><div class="q-word">' + sh(w.w) + '</div><div class="q-pos">' + esc(w.pos) + '</div><div class="q-hint">你认识这个词吗？（认识就直接点，不用说出意思）</div></div>';
    html += '<div class="action-row"><button class="act act-no" onclick="App.vtAnswer(false)">不认识</button><button class="act act-yes" onclick="App.vtAnswer(true)">认识</button></div>';
    return html;
  }
  var r = S.vocabEstimate || { value: 0, known: 0, total: 0, pct: 0 };
  html += '<div class="card finish"><div class="finish-title">估算词汇量</div><div style="font-size:50px;font-weight:700;color:#1E3A63;line-height:1.3">' + r.value + ' <span class="small muted" style="font-weight:400">词</span></div><div class="finish-sub" style="margin-top:8px">抽 ' + r.total + ' 词，认出 ' + r.known + ' 个（' + r.pct + '%），按当前词库 ' + WORDS.length + ' 词估算</div><div class="row2"><button class="btn btn-light" onclick="App.vtAgain()">再测一次</button><button class="btn btn-dark" onclick="App.back()">返回</button></div></div>';
  return html;
}

/* ================= 词根 ================= */
var rootUi = { tab: 'roots' };
function allRootWords() {
  var map = {};
  (window.SLOVO_ROOTS && window.SLOVO_ROOTS.roots || []).forEach(function (g) {
    (g.words || []).forEach(function (w) {
      var n = normText(w.word);
      if (!map[n]) map[n] = { id: 'w:' + n, w: w.word, m: w.meaning || '', pos: w.partOfSpeech || '' };
    });
  });
  return map;
}
function screenRoots() {
  var roots = (window.SLOVO_ROOTS && window.SLOVO_ROOTS.roots) || [];
  var html = subHead('俄语词根', '<span class="subright">' + roots.length + ' 组</span>');
  html += '<div class="tabs2"><div class="tab2 ' + (rootUi.tab === 'roots' ? 'active' : '') + '" onclick="App.rootTab(\'roots\')">词根表 ' + roots.length + ' 组</div><div class="tab2 ' + (rootUi.tab === 'wrong' ? 'active' : '') + '" onclick="App.rootTab(\'wrong\')">词根错词本 ' + Object.keys(S.rootWrong).length + '</div></div>';
  if (rootUi.tab === 'wrong') {
    var list = listWrongBook(S.rootWrong);
    if (!list.length) return html + '<div class="card empty"><div class="empty-title">词根错词本还是空的</div><div class="empty-desc">在词根表里把记不住的派生词点「＋错词」，它们会出现在这里。</div></div>';
    html += list.map(function (it) {
      var w = it.word;
      return '<div class="wcard"><div class="wcard-top"><div class="wcard-word">' + sh(w.w) + '</div><span class="badge badge-fav">错 ' + it.wrong + ' 次</span></div><div class="wcard-meaning">' + esc(w.m) + '</div><div class="wcard-bottom"><span class="small muted">' + esc(w.pos) + '</span><span class="detail-link" onclick="App.removeRootWrong(\'' + esc(w.id) + '\')">移出</span></div></div>';
    }).join('');
    return html;
  }
  html += '<div class="small muted" style="margin:2px 2px 10px">把同根的派生词串在一起记，一次记一串。</div>';
  html += roots.map(function (g) {
    var ws = (g.words || []).map(function (w) {
      var n = normText(w.word), id = 'w:' + n;
      return '<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #F1F3F7"><div style="flex:1;min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:baseline">' + sh(w.word) + '</div><div class="small" style="color:#4A5567">' + esc(w.meaning || '') + (w.partOfSpeech ? ' · ' + esc(w.partOfSpeech) : '') + '</div></div><span class="tag" style="cursor:pointer" onclick="App.markRootWrong(\'' + esc(id) + '\',\'' + esc(w.word) + '\',\'' + esc(w.meaning || '') + '\',\'' + esc(w.partOfSpeech || '') + '\')">' + (S.rootWrong[id] ? '已收' : '＋错词') + '</span></div>';
    }).join('');
    return '<div class="card" style="padding:12px 14px 6px"><div style="display:flex;gap:8px;align-items:baseline;margin-bottom:6px"><span style="font-size:19px;font-weight:700;color:#1E3A63">' + esc(g.form || ('-' + (g.root || '') + '-')) + '</span><span class="small muted">' + esc(g.meaning || '') + '</span></div>' + (g.note ? '<div class="small" style="color:#5B6678;background:#F5F7FB;border-radius:8px;padding:7px 9px;margin-bottom:4px">' + esc(g.note) + '</div>' : '') + ws + '</div>';
  }).join('');
  return html;
}

/* ================= 词义辨析 ================= */
var disUi = { tag: '全部' };
function screenDiscrim() {
  var D = window.SLOVO_DISCRIM || {};
  var items = D.items || [], tags = D.tags || [];
  var html = subHead('词义辨析', '<span class="subright">' + items.length + ' 组</span>');
  html += '<div class="chips" style="overflow-x:auto;white-space:nowrap;gap:6px;padding-bottom:4px"><span class="chip-btn ' + (disUi.tag === '全部' ? 'active' : '') + '" style="flex:none;padding:7px 12px" onclick="App.disTag(\'全部\')">全部</span>' + tags.map(function (t) {
    return '<span class="chip-btn ' + (disUi.tag === t ? 'active' : '') + '" style="flex:none;padding:7px 12px" onclick="App.disTag(\'' + esc(t) + '\')">' + esc(t) + '</span>';
  }).join('') + '</div>';
  var list = items.filter(function (it) { return disUi.tag === '全部' || it.tag === disUi.tag; });
  html += list.map(function (it) {
    var opts = (it.options || []).map(function (o, i) {
      var right = i === it.answer;
      return '<div class="opt-item ' + (right ? 'right' : '') + '" style="cursor:default"><div class="opt-letter">' + 'ABCD'.charAt(i) + '</div><span class="opt-text">' + sh(o) + '</span>' + (right ? '<span class="opt-mark">✓</span>' : '') + '</div>';
    }).join('');
    var pair = (it.pair || []).map(function (p) {
      return '<div style="display:flex;gap:8px;padding:6px 0;border-top:1px solid #F1F3F7"><div style="flex:none;max-width:150px;font-family:Georgia,serif;font-weight:700;font-size:14px">' + sh(p[0] || '') + '</div><div style="flex:1;min-width:0"><div>' + esc(p[1] || '') + '</div>' + (p[2] ? '<div class="small muted">' + esc(p[2]) + '</div>' : '') + '</div></div>';
    }).join('');
    return '<div class="card" style="padding:12px 14px"><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><span class="tagpill">' + esc(it.tag || '') + '</span><span class="small muted">' + esc(it.source || '') + '</span></div><div style="font-family:Georgia,\'Times New Roman\',serif;font-size:16px;line-height:1.6">' + sh(it.stem || '') + '</div>' + (it.stemCn ? '<div class="small muted" style="margin:4px 0 2px">' + esc(it.stemCn) + '</div>' : '') + '<div class="opt-list" style="margin-top:8px">' + opts + '</div><div class="small" style="margin-top:9px;background:#F5F7FB;border-radius:8px;padding:8px 10px;color:#4A5567;line-height:1.75">' + esc(it.why || '') + '</div>' + (pair ? '<div style="margin-top:8px">' + pair + '</div>' : '') + '</div>';
  }).join('');
  return html;
}

/* ================= 真题 ================= */
var exUi = { phase: 'intro', mode: '', qs: [], idx: 0, answers: [], picked: -1, answered: false, showPassage: false, right: 0, objTotal: 0, score: 0, review: [] };
var EXAMS = window.SLOVO_EXAMS || {};
function screenExam() {
  var html = subHead('真题练习');
  var e23 = EXAMS.exam2023 || [], e25 = EXAMS.exam2025 || [];
  if (exUi.phase === 'intro') {
    html += '<div class="card"><div class="sec-title" style="margin-bottom:8px">真题练习</div><div class="small" style="color:#5B6678;line-height:1.8">两种练法：原版收录的 <b>2023 年 202 俄语真题（' + e23.length + ' 题：阅读理解 20 + 翻译 5）</b>，或自编的 <b>2025 年作文题</b>（写作思路与参考例文），以及随机抽词的词义练习。交卷后逐题给解析。</div>';
    html += '<div style="margin-top:14px"><button class="btn btn-dark" style="width:100%" onclick="App.examStart(\'real\')">做 2023 真题（' + e23.length + ' 题）</button></div><div class="gap8"></div>';
    html += '<button class="btn btn-light" style="width:100%" onclick="App.examStart(\'essay\')">2025 作文题（' + e25.length + ' 题 · 思路 + 参考例文）</button><div class="gap8"></div>';
    html += '<button class="btn btn-light" style="width:100%" onclick="App.examStart(\'practice\')">随机词义练习（10 题）</button></div>';
    return html;
  }
  if (exUi.phase === 'quiz') {
    var cur = exUi.qs[exUi.idx], total = exUi.qs.length;
    html += '<div class="st-top"><span class="exit-btn" onclick="App.examQuit()">退出</span><span class="bar"><i class="bar-fill" style="width:' + Math.round(exUi.idx / total * 100) + '%"></i></span><span class="st-count">' + (exUi.idx + 1) + '/' + total + '</span></div>';
    if (exUi.mode === 'practice') {
      html += '<div class="q-card"><div class="q-word">' + sh(cur.w) + '</div><div class="q-pos">' + esc(cur.pos) + '</div><div class="q-hint">选出正确的中文释义</div></div>';
      html += '<div class="opt-list">' + cur.options.map(function (o, i) {
        var cls = ''; if (exUi.picked >= 0) { if (exUi.picked === i) cls = 'right-choose'; }
        return '<div class="opt-item ' + (exUi.picked === i ? 'right' : '') + '" onclick="App.examPick(' + i + ')"><div class="opt-letter">' + o.letter + '</div><span class="opt-text">' + esc(o.text) + '</span></div>';
      }).join('') + '</div>';
      html += '<div class="small muted" style="text-align:center;padding:10px 0">选完自动跳到下一题，全部答完出解析</div>';
      return html;
    }
    if (exUi.mode === 'essay') {
      html += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><span class="tagpill" style="background:#213C66;color:#fff">' + esc(cur.type) + '</span><span class="small muted">第 ' + cur.no + ' 题 · 满分 25 分</span></div>';
      html += '<div class="card" style="white-space:pre-wrap;font-size:15px;line-height:1.8">' + esc(cur.stem) + '</div>';
      if (!exUi.answered) html += '<button class="btn btn-dark" style="width:100%" onclick="App.examReveal()">看写作思路与参考例文</button>';
      else html += '<div class="card" style="white-space:pre-wrap;font-size:13.5px;line-height:1.85;color:#3A4558">' + esc(cur.analysis) + '</div><button class="btn btn-dark" style="width:100%" onclick="App.examQuit()">完成</button>';
      return html;
    }
    /* real */
    html += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px"><span class="tagpill" style="background:#213C66;color:#fff">' + esc(cur.type) + '</span>' + (cur.group ? '<span class="small muted">' + esc(cur.group) + ' · 第 ' + cur.no + ' 题</span>' : '') + '</div>';
    if (cur.passage) {
      html += '<div style="text-align:center;font-size:13px;color:#2B4F86;background:#EEF2F8;border-radius:10px;padding:8px 0;margin-bottom:8px;cursor:pointer" onclick="App.examTogglePassage()">' + (exUi.showPassage ? '收起阅读原文 ▲' : '展开阅读原文 ▼') + '</div>';
      if (exUi.showPassage) html += '<div class="card" style="max-height:230px;overflow:auto;white-space:pre-wrap;font-size:13px;line-height:1.7">' + esc(cur.passage) + '</div>';
    }
    html += '<div class="card" style="font-size:15px;line-height:1.7">' + (cur.isChoice ? sh(cur.stem) : esc(cur.stem)) + '</div>';
    if (cur.isChoice) {
      html += '<div class="opt-list">' + cur.options.map(function (o, i) {
        return '<div class="opt-item ' + (exUi.picked === i ? 'right' : '') + '" onclick="App.examPick(' + i + ')"><div class="opt-letter">' + o.letter + '</div><span class="opt-text">' + esc(o.text) + '</span></div>';
      }).join('') + '</div><div class="small muted" style="text-align:center;padding:10px 0">选完自动跳到下一题，全部答完出解析</div>';
    } else {
      if (!exUi.answered) html += '<button class="btn btn-dark" style="width:100%" onclick="App.examReveal()">看一下参考答案</button>';
      else html += '<div class="card"><div class="small" style="font-weight:700;color:#2B4F86;margin-bottom:4px">参考译文</div><div style="font-size:15px;line-height:1.7;margin-bottom:8px">' + esc(cur.answerText) + '</div><div class="small" style="font-weight:700;color:#2B4F86;margin-bottom:4px">解析</div><div class="small" style="color:#4A5567;line-height:1.75">' + esc(cur.analysis) + '</div></div><button class="btn btn-dark" style="width:100%" onclick="App.examNext()">下一题</button>';
    }
    return html;
  }
  /* result */
  html += '<div class="report" style="text-align:center"><div class="small" style="opacity:.85">本次得分' + (exUi.objTotal ? '（客观题）' : '') + '</div><div style="font-size:58px;font-weight:700;line-height:1.15">' + exUi.score + '<span style="font-size:15px;font-weight:400">分</span></div>' + (exUi.objTotal ? '<div class="small" style="opacity:.85">客观题答对 ' + exUi.right + ' / ' + exUi.objTotal + ' 题</div>' : '') + '</div>';
  html += '<div class="sec-head"><span class="sec-title" style="font-size:16px">逐题解析</span></div>';
  html += exUi.review.map(function (it) {
    return '<div class="card" style="padding:11px 13px"><div style="display:flex;justify-content:space-between;align-items:center"><span class="small muted">' + it.no + '. ' + esc(it.type) + '</span>' + (it.correct === true ? '<span style="color:#23805F;font-weight:700">✓</span>' : it.correct === false ? '<span style="color:#C2473D;font-weight:700">✕</span>' : '') + '</div>' + (it.stemParts ? '<div style="font-family:Georgia,serif;font-size:15px;margin:3px 0">' + it.stemHtml + '</div>' : '') + (it.isChoice ? '<div class="small" style="color:#4A5567">正确答案：' + esc(it.rightText) + '</div>' + (it.correct === false ? '<div class="small" style="color:#C2473D">你的选择：' + esc(it.pickedText) + '</div>' : '') : '<div class="small" style="color:#4A5567">参考译文：' + esc(it.rightText) + '</div>') + (it.analysis ? '<div class="small" style="margin-top:6px;background:#F5F7FB;border-radius:8px;padding:7px 9px;color:#4A5567;line-height:1.75">' + esc(it.analysis) + '</div>' : '') + '</div>';
  }).join('');
  html += '<div class="row2" style="margin-top:6px"><button class="btn btn-light" onclick="App.examQuit()">返回</button><button class="btn btn-dark" onclick="App.examStart(\'' + exUi.mode + '\')">再做一遍</button></div>';
  return html;
}
function examStart(mode) {
  var qs = [];
  if (mode === 'practice') {
    var pool = shuffle(WORDS.slice()).slice(0, 10);
    qs = pool.map(function (w) {
      var seen = {}, opts = [], tries = 0; seen[w.m] = true;
      while (opts.length < 3 && tries < 300) { tries++; var c = WORDS[Math.floor(Math.random() * WORDS.length)]; if (!c || seen[c.m]) continue; seen[c.m] = true; opts.push(c.m); }
      var arr = opts.map(function (t) { return { text: t, right: false }; });
      arr.push({ text: w.m, right: true }); shuffle(arr);
      arr.forEach(function (o, i) { o.letter = 'ABCDE'.charAt(i); });
      return { w: w.w, pos: w.pos, options: arr, isChoice: true };
    });
  } else if (mode === 'essay') {
    qs = (EXAMS.exam2025 || []).map(function (it) { return { no: it.no, type: it.type || '作文', stem: it.stem || '', answerText: it.answer || '', analysis: it.analysis || '', isChoice: false, isEssay: true }; });
  } else {
    qs = (EXAMS.exam2023 || []).map(function (it) {
      var rawOpts = Array.isArray(it.options) ? it.options : [];
      var ans = it.answer;
      var opts = rawOpts.map(function (o, i) {
        var text = (o && typeof o === 'object') ? (o.text || '') : String(o);
        var letter = (o && typeof o === 'object' && o.key) ? o.key : 'ABCDE'.charAt(i);
        var right = typeof ans === 'number' ? i === ans : (letter === ans || text === ans);
        return { letter: letter, text: text, right: right };
      });
      var isChoice = opts.length > 0;
      var rightOpt = null;
      for (var k = 0; k < opts.length; k++) if (opts[k].right) rightOpt = opts[k];
      return { no: it.no, type: it.type || '', group: it.group || '', passage: it.passage || '', stem: it.stem || '', stemParts: true, options: opts, answerText: isChoice ? (rightOpt ? rightOpt.text : '') : (typeof ans === 'string' ? ans : ''), analysis: it.analysis || '', isChoice: isChoice };
    });
  }
  exUi = { phase: 'quiz', mode: mode, qs: qs, idx: 0, answers: [], picked: -1, answered: false, showPassage: false, right: 0, objTotal: 0, score: 0, review: [] };
  render(); window.scrollTo(0, 0);
}

/* ================= 听写 ================= */
var dictUi = { tab: 'practice', pool: [], idx: 0, right: 0, input: '', answered: false, isRight: false, lastPlayed: null };
function dictNewRound(fromWrong) {
  var pool;
  if (fromWrong) pool = listWrongBook(S.dictationWrong).map(function (x) { return x.word; });
  else pool = shuffle(WORDS.slice()).slice(0, 20);
  dictUi.pool = pool; dictUi.idx = 0; dictUi.right = 0; dictUi.input = ''; dictUi.answered = false; dictUi.isRight = false;
  dictUi.lastPlayed = pool[0] || null;
  if (pool[0]) playWordAudio(pool[0], 1);
}
function screenDictation() {
  var html = subHead('听说 · 听写');
  var wrongCount = Object.keys(S.dictationWrong).length;
  html += '<div class="tabs2"><div class="tab2 ' + (dictUi.tab === 'practice' ? 'active' : '') + '" onclick="App.dictTab(\'practice\')">听写练习</div><div class="tab2 ' + (dictUi.tab === 'wrong' ? 'active' : '') + '" onclick="App.dictTab(\'wrong\')">独立错词本 ' + wrongCount + '</div></div>';
  if (dictUi.tab === 'wrong') {
    var list = listWrongBook(S.dictationWrong);
    if (!list.length) return html + '<div class="card empty"><div class="empty-title">独立错词本还是空的</div><div class="empty-desc">听写时写错的词会自动进这里，和主词库的进度分开记。</div></div>';
    html += '<button class="btn btn-dark" style="width:100%;margin-bottom:10px" onclick="App.dictStartWrong()">只练错词本里的词（' + list.length + ' 个）</button>';
    html += list.map(function (it) {
      var w = it.word;
      return '<div class="wcard"><div class="wcard-top"><div class="wcard-word">' + sh(w.w) + '</div><span class="badge badge-fav">写错 ' + it.wrong + ' 次</span></div><div class="wcard-meaning">' + esc(w.m) + '</div><div class="wcard-bottom"><span class="small muted">' + esc(w.pos) + '</span><span class="detail-link" onclick="App.removeDictWrong(\'' + esc(w.id) + '\')">移出</span></div></div>';
    }).join('');
    return html;
  }
  if (!dictUi.pool.length) dictNewRound(false);
  if (dictUi.idx >= dictUi.pool.length) {
    html += '<div class="card finish"><div class="finish-title">这一轮听写完成啦</div><div class="finish-sub">共 ' + dictUi.pool.length + ' 题，写对 ' + dictUi.right + ' 题；写错的词已经收进「独立错词本」。</div><button class="btn btn-dark" style="width:100%" onclick="App.dictStart()">再来一轮（20 题）</button></div>';
    return html;
  }
  var w = dictUi.pool[dictUi.idx];
  html += '<div class="st-top"><span class="bar"><i class="bar-fill" style="width:' + Math.round(dictUi.idx / dictUi.pool.length * 100) + '%"></i></span><span class="st-count">' + dictUi.idx + '/' + dictUi.pool.length + '</span></div>';
  html += '<div class="q-card"><div class="q-zh">' + esc(w.m) + '</div><div class="q-pos">' + esc(w.pos) + ' · 看中文，写出对应的俄语单词</div><div class="gap8"></div><span class="audio-pill" onclick="App.dictSpeak()">▶ 听发音</span></div>';
  html += '<div class="write-row"><input class="write-input" id="dictInput" placeholder="在这里输入俄语" value="' + esc(dictUi.input) + '" ' + (dictUi.answered ? 'disabled' : '') + ' oninput="App.dictInput(this.value)" onkeydown="if(event.key===\'Enter\')App.dictCheck()">' + (dictUi.answered ? '' : '<button class="write-btn" onclick="App.dictCheck()">检查</button>') + '</div>';
  if (dictUi.answered) html += '<div class="feedback"><span class="fb-text ' + (dictUi.isRight ? 'ok' : 'bad') + '">' + (dictUi.isRight ? '写对啦！' : '正确答案：' + esc(w.w)) + '</span></div><div class="action-row"><button class="act act-yes" onclick="App.dictNext()">下一题</button></div>';
  return html;
}
function dictCheck() {
  if (dictUi.answered) return;
  var w = dictUi.pool[dictUi.idx];
  var right = normText(dictUi.input) === w.norm;
  dictUi.answered = true; dictUi.isRight = right;
  if (right) dictUi.right++;
  else addWrongBook(S.dictationWrong, w.id, { w: w.w, m: w.m, pos: w.pos });
  render();
}
function dictNext() {
  if (!dictUi.answered) return;
  dictUi.idx++; dictUi.input = ''; dictUi.answered = false; dictUi.isRight = false;
  if (dictUi.idx < dictUi.pool.length) playWordAudio(dictUi.pool[dictUi.idx], 1);
  render();
}

/* ================= 变格速查（语法） ================= */
var caseUi = { sec: 0 };
function screenCases() {
  var secs = window.SLOVO_GRAMMAR || [];
  if (!secs.length) return subHead('变格速查') + '<div class="card empty">暂无语法数据</div>';
  if (caseUi.sec >= secs.length) caseUi.sec = 0;
  var cur = secs[caseUi.sec];
  var html = subHead('变格速查');
  html += '<div class="chips" style="overflow-x:auto;white-space:nowrap">' + secs.map(function (s, i) {
    return '<span class="chip-btn ' + (caseUi.sec === i ? 'active' : '') + '" style="flex:none;padding:7px 12px" onclick="App.caseSec(' + i + ')">' + esc(s.icon || '') + ' ' + esc(s.title) + '</span>';
  }).join('') + '</div>';
  html += '<div class="small muted" style="margin:2px 2px 8px">' + esc(cur.meta || '') + '</div>';
  html += '<div class="card" style="padding:11px 13px"><div class="small" style="color:#5B6678;line-height:1.7">' + esc(cur.desc || '') + '</div></div>';
  (cur.groups || []).forEach(function (g) {
    html += '<div class="card"><div style="font-size:15px;font-weight:700">' + esc(g.title || '') + '</div>' + (g.note ? '<div class="small muted" style="margin-top:3px;line-height:1.6">' + esc(g.note) + '</div>' : '');
    html += '<table class="gt"><tr>' + (g.cols || []).map(function (c) { return '<td style="color:#9AA3B2;font-weight:400;font-size:11.5px">' + esc(c.t) + '</td>'; }).join('') + '</tr>';
    (g.rows || []).forEach(function (row) {
      html += '<tr>' + row.map(function (c) {
        return '<td>' + (c.ru ? '<span class="rucell">' + sh(c.t) + '</span>' : esc(c.t)) + '</td>';
      }).join('') + '</tr>';
    });
    html += '</table></div>';
  });
  return html;
}

/* ================= 分类速记（按词书） ================= */
var sceneUi = { idx: 0 };
function screenScenes() {
  if (sceneUi.idx >= BOOKS.length) sceneUi.idx = 0;
  var b = BOOKS[sceneUi.idx] || { id: 'kaoyan', name: '' };
  var ws = rowsOf(b.id).map(makeWord);
  var html = subHead('分类速记', '<span class="subright">' + BOOKS.length + ' 本词书</span>');
  html += '<div class="chips" style="overflow-x:auto;white-space:nowrap">' + BOOKS.map(function (x, i) {
    return '<span class="chip-btn ' + (sceneUi.idx === i ? 'active' : '') + '" style="flex:none;padding:7px 12px;white-space:nowrap" onclick="App.scenePick(' + i + ')">' + esc(x.short || x.name) + ' ' + x.count + '</span>';
  }).join('') + '</div>';
  html += '<div class="sec-row" style="margin:8px 2px 8px"><span class="sec-title" style="font-size:16px">' + esc(b.name) + '</span><span class="small muted">' + ws.length + ' 词</span></div>';
  html += ws.slice(0, 200).map(function (w) {
    return '<div class="wcard" style="display:flex;align-items:center;gap:8px;padding:9px 12px"><div style="flex:1;min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:baseline">' + sh(w.w) + '</div><div class="small" style="color:#4A5567">' + esc(w.m) + (w.pos ? ' · ' + esc(w.pos) : '') + '</div></div><div class="note-btn" onclick="App.speakById(\'' + esc(w.id) + '\')">♪</div></div>';
  }).join('');
  if (ws.length > 200) html += '<div class="small muted" style="text-align:center;padding:8px">仅显示前 200 个 · 去词库搜索可查全部</div>';
  return html;
}

/* ================= 形近词 · 记忆法 ================= */
var miscUi = { tab: 'conf', tag: '全部' };
function screenMisc() {
  var M = window.SLOVO_MISC || {};
  var confs = M.confusables || [], mnems = M.mnemonics || {};
  var html = subHead('形近词 · 记忆法', '<span class="subright">' + confs.length + ' 组 / ' + Object.keys(mnems).length + ' 条</span>');
  html += '<div class="tabs2"><div class="tab2 ' + (miscUi.tab === 'conf' ? 'active' : '') + '" onclick="App.miscTab(\'conf\')">形近词 ' + confs.length + '</div><div class="tab2 ' + (miscUi.tab === 'mnem' ? 'active' : '') + '" onclick="App.miscTab(\'mnem\')">记忆法 ' + Object.keys(mnems).length + '</div></div>';
  if (miscUi.tab === 'conf') {
    var tags = [];
    confs.forEach(function (g) { if (g.tag && tags.indexOf(g.tag) < 0) tags.push(g.tag); });
    html += '<div class="chips" style="overflow-x:auto;white-space:nowrap">' + [''].concat(tags).map(function (t) {
      var label = t || '全部';
      return '<span class="chip-btn ' + (miscUi.tag === label ? 'active' : '') + '" style="flex:none;padding:7px 12px" onclick="App.miscTag(\'' + esc(t) + '\')">' + esc(label) + '</span>';
    }).join('') + '</div>';
    confs.filter(function (g) { return miscUi.tag === '全部' || g.tag === miscUi.tag; }).forEach(function (g) {
      html += '<div class="card"><div class="sec-row"><span class="sec-title" style="font-size:15px">' + esc(g.tag || '') + '</span></div><div class="small" style="color:#4A5567;margin-bottom:7px;line-height:1.7">' + esc(g.tip || '') + '</div>';
      (g.words || []).forEach(function (w) {
        html += '<div style="display:flex;align-items:baseline;gap:8px;padding:7px 0;border-top:1px solid #F1F3F7"><div style="flex:none;min-width:80px;font-family:Georgia,serif;font-weight:700;font-size:16px">' + sh(w.word || '') + '</div><div style="flex:1;min-width:0"><div style="font-size:13.5px">' + esc(w.meaning || '') + '</div>' + (w.note ? '<div class="small muted">' + esc(w.note) + '</div>' : '') + '</div></div>';
      });
      html += '</div>';
    });
    return html;
  }
  var keys = Object.keys(mnems);
  var TYPE_LABEL = { etym: '词源', root: '词根', confuse: '易混', assoc: '联想' };
  keys.forEach(function (k) {
    var m = mnems[k] || {};
    html += '<div class="card" style="padding:11px 13px"><div style="display:flex;align-items:baseline;gap:8px"><span style="font-family:Georgia,serif;font-weight:700;font-size:17px">' + esc(k) + '</span><span class="tagpill">' + esc(TYPE_LABEL[m.t] || m.t || '') + '</span></div><div class="small" style="color:#4A5567;line-height:1.75;margin-top:5px">' + esc(m.x || '') + '</div></div>';
  });
  return html;
}

/* ================= 批量导入 ================= */
var impUi = { text: '', summary: null, preview: [], fresh: [] };
function impParseLine(raw) {
  var t = String(raw || '').replace(/\u00a0/g, ' ').trim().replace(/^[\-•·]\s+/, '').replace(/^\d{1,3}[\.、\)]\s+/, '');
  if (!t) return null;
  var w = '', m = '', pos = '', extra = '';
  if (t.indexOf('\t') >= 0) {
    var tp = t.split(/\t+/).map(function (x) { return x.trim(); });
    w = tp[0]; m = tp[1] || ''; pos = tp[2] || ''; extra = tp[3] || '';
  } else {
    var i = t.search(/[\u4e00-\u9fff]/);
    if (i > 0) {
      w = t.slice(0, i).replace(/[\s,，;；:：\-—–\/|]+$/, '').replace(/^[\s,，;；:：\-—–•·]+/, '').trim();
      var tail = t.slice(i).trim();
      var pm = tail.match(/^(.+?)[,，;；]+\s*([^\s,，;；]{1,8})\s*$/);
      if (pm) { m = pm[1].trim(); pos = pm[2].trim(); }
      else {
        var pm2 = tail.match(/^(.+?)\s+(名词|动词|形容词|副词|代词|数词|前置词|连接词|连词|语气词|感叹词|短语|词组)$/);
        if (pm2) { m = pm2[1].trim(); pos = pm2[2]; } else m = tail;
      }
    } else {
      var sep = t.indexOf(',') >= 0 ? ',' : t.indexOf('，') >= 0 ? '，' : t.indexOf(';') >= 0 ? ';' : '';
      var parts;
      if (sep) parts = t.split(sep).map(function (x) { return x.trim(); });
      else { var mm = t.match(/^(\S+)\s+(.+)$/); parts = mm ? [mm[1], mm[2]] : [t]; }
      w = parts[0] || ''; m = parts[1] || ''; pos = parts[2] || ''; extra = parts[3] || '';
    }
  }
  /* 撇号重音 -> 组合尖音符 */
  var out = '';
  for (var k = 0; k < w.length; k++) {
    var ch = w.charAt(k);
    if ((ch === "'" || ch === '’' || ch === '`') && k > 0 && VOWELS.indexOf(w.charAt(k - 1)) >= 0) out += ACUTE; else out += ch;
  }
  w = out.replace(/[«»"“”]/g, '').trim();
  m = m.replace(/^[\-—–•·\s:：]+/, '').trim();
  pos = pos.replace(/[。.]+$/, '').trim();
  if (!w || !m || !/[а-яёА-ЯЁ]/i.test(w)) return null;
  return [w, m, pos, extra];
}
function impParse() {
  var lines = String(impUi.text || '').split(/\r?\n/);
  var rows = [], invalid = 0, dups = 0, seen = {}, first = true;
  var have = {};
  (S.customWords || []).forEach(function (r) { have[normText(r[0])] = 1; });
  for (var i = 0; i < lines.length; i++) {
    var t = lines[i].trim();
    if (!t) continue;
    if (first) {
      first = false;
      if (/^(word|单词|单词表|俄语|слово|俄语单词)[\s,，;；:：]*$/i.test(t)) continue;
      if (/^(word|单词|俄语)\s*[,，\t;；]\s*(meaning|释义|中文|意思)/i.test(t)) continue;
    }
    var r = impParseLine(lines[i]);
    if (!r) { invalid++; continue; }
    var n = normText(r[0]);
    if (seen[n]) { dups++; continue; }
    seen[n] = 1;
    if (have[n]) { dups++; continue; }
    rows.push(r);
  }
  impUi.fresh = rows;
  impUi.summary = { total: rows.length, dups: dups, invalid: invalid };
  impUi.preview = rows.slice(0, 5);
}
function screenImport() {
  var html = subHead('批量导入单词');
  html += '<div class="card"><div class="sec-title" style="font-size:17px;margin-bottom:6px">把书上的单词导进来</div><div class="small" style="color:#5B6678">每行一个词，下面这些写法都能认：</div>';
  html += '<div class="small" style="font-family:monospace;background:#F3F6FB;border-radius:6px;padding:4px 8px;margin-top:5px;color:#1E3A63">кни́га  书</div>';
  html += '<div class="small" style="font-family:monospace;background:#F3F6FB;border-radius:6px;padding:4px 8px;margin-top:4px;color:#1E3A63">книга,书,名词</div>';
  html += '<div class="small" style="color:#8B93A1;line-height:1.7;margin-top:6px">俄语在前、中文在后即可，空格 / 逗号 / Tab 分隔都行；重音可以写 «\'»（如 кни\'га）也可以不写；第三列词性可选。</div></div>';
  html += '<div class="card"><textarea id="impText" style="width:100%;height:140px;border:1px solid #E3E9F3;border-radius:10px;padding:10px;font-size:14px;line-height:1.7;outline:none;font-family:inherit;background:#FAFBFD" placeholder="在这里粘贴单词，一行一个…&#10;例如：&#10;семья́ 家庭 名词&#10;любить 爱；喜欢 动词" oninput="App.impInput(this.value)">' + esc(impUi.text) + '</textarea>';
  if (impUi.summary) {
    html += '<div style="display:flex;margin-top:10px;text-align:center"><div style="flex:1"><div style="font-size:22px;font-weight:700;color:#1E3A63">' + impUi.summary.total + '</div><div class="small muted">可导入</div></div><div style="flex:1"><div style="font-size:22px;font-weight:700;color:#1E3A63">' + impUi.summary.dups + '</div><div class="small muted">重复跳过</div></div><div style="flex:1"><div style="font-size:22px;font-weight:700;color:#1E3A63">' + impUi.summary.invalid + '</div><div class="small muted">无法识别</div></div></div>';
    if (impUi.preview.length) html += '<div style="margin-top:8px;border-top:1px solid #F1F3F7;padding-top:6px">' + impUi.preview.map(function (r) {
      return '<div style="display:flex;gap:8px;align-items:baseline;padding:4px 0"><span style="font-family:Georgia,serif;font-weight:700">' + esc(r[0]) + '</span><span class="small" style="flex:1;color:#4A5567">' + esc(r[1]) + '</span>' + (r[2] ? '<span class="tag">' + esc(r[2]) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }
  html += '</div>';
  html += '<button class="btn ' + (impUi.summary && impUi.summary.total ? 'btn-dark' : 'btn-light') + '" style="width:100%" onclick="App.impDo()">导入到「我的词表」' + (impUi.summary && impUi.summary.total ? '（' + impUi.summary.total + ' 个）' : '') + '</button>';
  html += '<div style="display:flex;justify-content:space-between;align-items:center;padding:14px 2px 0"><span class="small muted">我的词表里已有 ' + (S.customWords || []).length + ' 个词</span><span class="small" style="color:#C2473D;cursor:pointer" onclick="App.clearMine()">清空我的词表</span></div>';
  return html;
}

/* ================= 详情弹窗 ================= */
function openDetail(id) {
  var w = INDEX[id] || allIndex()[id]; if (!w) return;
  var card = S.cards[id], fav = !!S.fav[id];
  var st = statusOf(card);
  var box = document.getElementById('modalBox');
  var html = '<div class="modal-word">' + sh(w.w) + '</div><div class="modal-mean">' + esc(w.m) + '</div><div class="modal-sub">' + esc(w.pos) + (w.gender ? ' · ' + w.gender : '') + (w.extra ? ' · ' + esc(w.extra) : '') + ' · 状态：' + (BADGE[st] || '未学') + (fav ? ' · 在生词本中' : '') + '</div>';
  if (w.ex) html += '<div class="small" style="line-height:1.7;margin-bottom:10px">例句：' + sh(w.ex.ru) + ' ' + esc(w.ex.cn || '') + '</div>';
  html += '<div class="row2"><button class="btn btn-light" onclick="App.closeModal()">关闭</button><button class="btn btn-dark" onclick="App.detailFav(\'' + esc(w.id) + '\')">' + (fav ? '移出生词本' : '加入生词本') + '</button></div>';
  box.innerHTML = html;
  document.getElementById('modal').classList.add('show');
}
var confirmCallback = null;
function closeModal() { confirmCallback = null; var m = document.getElementById('modal'); if (m) m.classList.remove('show'); }
function showConfirm(message, callback) {
  confirmCallback = callback;
  var box = document.getElementById('modalBox');
  box.innerHTML = '<div class="modal-word" style="font-size:19px">请确认</div><div class="modal-mean">' + esc(message) + '</div><div class="row2"><button class="btn btn-light" onclick="App.closeModal()">取消</button><button class="btn btn-dark" onclick="App.confirmDialogOk()">确定</button></div>';
  document.getElementById('modal').classList.add('show');
}
/* ---- 应用内更新：启动时查 version.json，有新版就弹窗提醒 ---- */
function isWebVersion() { return location.protocol === 'http:' || location.protocol === 'https:'; }
function updateDialog(info) {
  var box = document.getElementById('modalBox');
  box.innerHTML = '<div class="modal-word" style="font-size:19px">发现新版本 v' + esc(info.versionName || '') + '</div><div class="modal-mean">' + esc(info.notes || '') + '</div><div class="row2"><button class="btn btn-light" onclick="App.closeModal()">以后再说</button><button class="btn btn-dark" onclick="App.doUpdate()">' + (isWebVersion() ? '刷新到新版' : '去更新') + '</button></div>';
  document.getElementById('modal').classList.add('show');
}
/* APK 里由原生代码（MainActivity）拉完 version.json 后会调这个函数，或在页面没就绪时先存在 __pendingUpdate */
window.__showUpdate = function (info) {
  if (info && Number(info.versionCode) > APP_VERSION.code) { updateInfo = info; updateDialog(info); }
};
function checkUpdate(silent) {
  var done = false;
  function handle(info) {
    if (done) return; done = true;
    if (info && Number(info.versionCode) > APP_VERSION.code) {
      updateInfo = info;
      updateDialog(info);
    } else if (!silent) { toast('已是最新版本 v' + APP_VERSION.name); }
  }
  function fail() { if (!silent && !done) { done = true; toast('检查更新失败，请检查网络'); } }
  try {
    /* 用 <script> 加载 version.js（不受 CORS 限制，APK 里的 file:// 页面也能用） */
    window.SLOVO_UPDATE = null;
    var sc = document.createElement('script');
    var timer = setTimeout(function () { if (!done) { done = true; if (!silent) toast('检查更新超时，请检查网络'); } }, 8000);
    sc.onload = function () { clearTimeout(timer); handle(window.SLOVO_UPDATE); };
    sc.onerror = function () { clearTimeout(timer); fail(); };
    sc.src = UPDATE_FEED + '?t=' + Date.now();
    document.head.appendChild(sc);
  } catch (e) { fail(); }
}
function encodeBackup(obj) { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))); }
function decodeBackup(code) { return JSON.parse(decodeURIComponent(escape(atob(code)))); }
function knownWordIds() {
  var ids = {};
  Object.keys(BOOK_ROWS).forEach(function (id) {
    (BOOK_ROWS[id] || []).forEach(function (r) { ids['w:' + normText(r[0])] = true; });
  });
  (S.customWords || []).forEach(function (r) { ids['w:' + normText(r[0])] = true; });
  return ids;
}
function selfCheck() {
  var ids = knownWordIds(), fixed = 0;
  ['cards', 'fav'].forEach(function (key) {
    if (!S[key] || typeof S[key] !== 'object' || Array.isArray(S[key])) { S[key] = {}; fixed++; return; }
    Object.keys(S[key]).forEach(function (id) {
      if (!ids[id]) { delete S[key][id]; fixed++; }
    });
  });
  Object.keys(S.cards).forEach(function (id) {
    var c = S.cards[id];
    if (!c || typeof c !== 'object') { delete S.cards[id]; fixed++; return; }
    var before = JSON.stringify(c);
    c.due = Number(c.due) || Date.now();
    c.interval = Math.max(0, Number(c.interval) || 0);
    c.ease = Math.max(1.3, Number(c.ease) || 2.5);
    c.reps = Math.max(0, Number(c.reps) || 0);
    c.lapses = Math.max(0, Number(c.lapses) || 0);
    if (before !== JSON.stringify(c)) fixed++;
  });
  if (!S.daily || typeof S.daily !== 'object') { S.daily = {}; fixed++; }
  if (!S.checkins || typeof S.checkins !== 'object') { S.checkins = {}; fixed++; }
  if (!S.dictationWrong || typeof S.dictationWrong !== 'object') { S.dictationWrong = {}; fixed++; }
  if (!S.rootWrong || typeof S.rootWrong !== 'object') { S.rootWrong = {}; fixed++; }
  var defaults = defaultState();
  S.settings = Object.assign(defaults.settings, S.settings || {});
  S.intimacy = Object.assign(defaults.intimacy, S.intimacy || {});
  if (!BOOK_ROWS[S.bookId] && S.bookId !== 'mine') { S.bookId = 'kaoyan'; fixed++; }
  syncMineBook(); saveState(); useBook(S.bookId); render();
  toast(fixed ? '自检完成，已修复 ' + fixed + ' 处数据' : '自检完成，学习数据正常');
}

/* ================= 学习资料（来自手机文件，分类整理） ================= */
var libUi = { cat: 'all' };
function libData() { return window.SLOVO_LIBRARY || { cats: [], items: [] }; }
function libEnsure() {
  if (window.SLOVO_LIBRARY) return;
  if (window.__libLoading) return;
  window.__libLoading = true;
  try {
    var s = document.createElement('script');
    s.src = 'data/SLOVO_LIBRARY.js?v=' + ((window.APP_VERSION && window.APP_VERSION.code) || APP_VERSION.code || 1);
    s.onload = function () { window.__libLoading = false; render(); };
    s.onerror = function () { window.__libLoading = false; toast('资料加载失败，请检查网络'); };
    document.head.appendChild(s);
  } catch (e) { window.__libLoading = false; }
}
function libItem(id) {
  var a = libData().items || [];
  for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
  return null;
}
function fmtSize(n) { n = n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
var LIB_ICON = { pdf: 'PDF', doc: 'W', docx: 'W', xls: 'X', xlsx: 'X', rar: 'RAR', json: '{}', jpg: '图', png: '图', mp3: '音' };
function libUrl(it) { try { return new URL(it.file, location.href).href; } catch (e) { return it.file; } }
function openLibFile(it) {
  var u = libUrl(it);
  if (window.SlovoNative && window.SlovoNative.openUrl) { try { window.SlovoNative.openUrl(u); toast('正在用系统应用打开…'); return; } catch (e) { } }
  try { window.open(u, '_blank'); } catch (e) { location.href = u; }
}
function screenLibrary() {
  if (!window.SLOVO_LIBRARY) {
    libEnsure();
    return subHead('学习资料') + '<div class="card empty"><div class="empty-title">正在加载资料…</div><div class="empty-desc">首次打开需要联网下载（约 2 MB）</div></div>';
  }
  var lib = libData();
  /* 语法 / 高考真题 已各自单独成页，这里不再列出 */
  var catExclude = { grammar: 1, exam: 1, cet: 1 };
  var catsAll = (lib.cats || []).filter(function (c) { return !catExclude[c.id]; });
  var itemsAll = (lib.items || []).filter(function (x) { return !catExclude[x.cat]; });
  var cats = catsAll;
  var items = itemsAll;
  var html = subHead('学习资料', '<span class="subright">' + items.length + ' 份</span>');
  html += '<div class="small muted" style="margin:2px 2px 10px;line-height:1.7">词汇写作、学习方法、教材原文、听力录音。（语法看「语法专题」、试卷看「高考真题」，各自单独入口）</div>';
  html += '<div class="chips lib-chips"><div class="chip-btn ' + (libUi.cat === 'all' ? 'active' : '') + '" onclick="App.libCat(\'all\')">全部 ' + items.length + '</div>' + cats.map(function (c) {
    return '<div class="chip-btn ' + (libUi.cat === c.id ? 'active' : '') + '" onclick="App.libCat(\'' + c.id + '\')">' + esc(c.name) + ' ' + c.count + '</div>';
  }).join('') + '</div>';
  var cur = libUi.cat === 'all' ? null : cats.filter(function (c) { return c.id === libUi.cat; })[0];
  if (cur) html += '<div class="small muted" style="margin:2px 2px 8px">' + esc(cur.desc) + '</div>';
  var list = items.filter(function (it) { return libUi.cat === 'all' || it.cat === libUi.cat; });
  if (libUi.cat === 'images') {
    html += '<div class="lib-imgs">' + list.map(function (it) {
      return '<div class="lib-img-cell" onclick="App.openLib(\'' + it.id + '\')"><img loading="lazy" src="' + esc(it.file) + '" alt=""><span>' + esc(it.title) + '</span></div>';
    }).join('') + '</div>';
    return html;
  }
  html += '<div class="lib-list">' + list.map(function (it) {
    var ic = LIB_ICON[it.ext] || String(it.ext).toUpperCase();
    var tag = it.text ? '<span class="li-tag">可在线阅读</span>' : '';
    return '<div class="lib-item" onclick="App.openLib(\'' + it.id + '\')"><div class="li-ico li-' + esc(it.ext) + '">' + esc(ic) + '</div><div class="li-main"><div class="li-title">' + esc(it.title) + '</div><div class="li-meta">' + esc(String(it.ext).toUpperCase()) + ' · ' + fmtSize(it.size) + '</div></div>' + tag + '<div class="li-go">›</div></div>';
  }).join('') + '</div>';
  return html;
}
function screenDoc() {
  if (!window.SLOVO_LIBRARY) { libEnsure(); return subHead('学习资料') + '<div class="card empty"><div class="empty-title">正在加载…</div></div>'; }
  var it = libItem(route.params && route.params.id);
  if (!it) return subHead('学习资料') + '<div class="card empty"><div class="empty-title">找不到这份资料</div></div>';
  var html = subHead(it.title);
  html += '<div class="small muted" style="margin:2px 2px 8px">' + it.ext.toUpperCase() + ' · ' + fmtSize(it.size) + ' · 可在线阅读</div>';
  html += '<div class="card doc-text">' + esc(it.text || '').replace(/\n/g, '<br>') + '</div>';
  html += '<div style="margin:0 0 20px"><button class="btn btn-light" style="width:100%" onclick="App.libOpen(\'' + it.id + '\')">用系统应用打开原文件</button></div>';
  return html;
}

/* ---- 语法专题（按俄语语法分类） ---- */
var ghubUi = { topic: 'all' };
function screenGrammarHub() {
  if (!window.SLOVO_LIBRARY) { libEnsure(); return subHead('语法专题') + '<div class="card empty"><div class="empty-title">正在加载资料…</div></div>'; }
  var lib = libData();
  var all = (lib.items || []).filter(function (x) { return x.cat === 'grammar'; });
  var topics = lib.grammarTopics || [];
  var html = subHead('语法专题', '<span class="subright">' + all.length + ' 篇</span>');
  html += '<div class="chips lib-chips"><div class="chip-btn ' + (ghubUi.topic === 'all' ? 'active' : '') + '" onclick="App.ghubTopic(\'all\')">全部 ' + all.length + '</div>' + topics.map(function (t) {
    return '<div class="chip-btn ' + (ghubUi.topic === t.id ? 'active' : '') + '" onclick="App.ghubTopic(\'' + t.id + '\')">' + esc(t.name) + ' ' + t.count + '</div>';
  }).join('') + '</div>';
  var cur = ghubUi.topic === 'all' ? null : topics.filter(function (t) { return t.id === ghubUi.topic; })[0];
  if (cur && cur.desc) html += '<div class="small muted" style="margin:2px 2px 8px">' + esc(cur.desc) + '</div>';
  var list = all.filter(function (x) { return ghubUi.topic === 'all' || x.topic === ghubUi.topic; });
  html += '<div class="lib-list">' + list.map(function (it) {
    var n = it.text ? Math.round((it.chars || it.text.length) / 100) / 10 : 0;
    return '<div class="lib-item" onclick="App.openLib(\'' + it.id + '\')"><div class="li-ico li-docx">文</div><div class="li-main"><div class="li-title">' + esc(it.title) + '</div><div class="li-meta">' + (n ? n + ' 千字' : 'PDF') + ' · 可在线阅读</div></div><div class="li-go">›</div></div>';
  }).join('') + '</div>';
  return html;
}

/* ---- 高考真题（试卷） ---- */
var elibUi = { tab: 'gaokao' };
function screenExamLib() {
  if (!window.SLOVO_LIBRARY) { libEnsure(); return subHead('试卷真题') + '<div class="card empty"><div class="empty-title">正在加载资料…</div></div>'; }
  var lib = libData();
  var gaokao = (lib.items || []).filter(function (x) { return x.cat === 'exam'; });
  var cet = (lib.items || []).filter(function (x) { return x.cat === 'cet'; });
  gaokao.sort(function (a, b) {
    function yr(x) { if (x.title.indexOf('听力') >= 0) return 9999; var m = /(\d{4})/.exec(x.title); return m ? +m[1] : 0; }
    return yr(b) - yr(a);
  });
  var html = subHead('试卷真题', '<span class="subright">' + (gaokao.length + cet.length) + ' 份</span>');
  html += '<div class="chips lib-chips"><div class="chip-btn ' + (elibUi.tab === 'gaokao' ? 'active' : '') + '" onclick="App.examLibTab(\'gaokao\')">高考真题 ' + gaokao.length + '</div><div class="chip-btn ' + (elibUi.tab === 'cet' ? 'active' : '') + '" onclick="App.examLibTab(\'cet\')">大学俄语四六级样题 ' + cet.length + '</div></div>';
  if (elibUi.tab === 'cet') {
    html += '<div class="small muted" style="margin:2px 2px 10px;line-height:1.7">全国大学俄语四、六级考试（2023 修订大纲）官方样题、答案与听力原文。配合「大学俄语四级/六级词汇」词书使用。</div>';
    html += '<div class="lib-list">' + cet.map(function (it) {
      var isLv6 = it.title.indexOf('六级') >= 0;
      var isAns = it.title.indexOf('答案') >= 0;
      var isLis = it.title.indexOf('听力') >= 0;
      return '<div class="lib-item" onclick="App.openLib(\'' + it.id + '\')"><div class="li-ico li-docx">' + (isLv6 ? '6' : '4') + '</div><div class="li-main"><div class="li-title">' + esc(it.title) + '</div><div class="li-meta">' + (isAns ? '答案' : isLis ? '听力原文' : '试题') + ' · ' + Math.round((it.chars || (it.text || '').length) / 100) / 10 + ' 千字</div></div><div class="li-go">›</div></div>';
    }).join('') + '</div>';
    return html;
  }
  html += '<div class="small muted" style="margin:2px 2px 10px;line-height:1.7">2001–2023 年高考俄语试卷及参考答案（含听力真题）。点开在软件里读全文；想看原卷排版可点底部「用系统应用打开原文件」。</div>';
  html += '<div class="lib-list">' + gaokao.map(function (it) {
    var isListen = it.title.indexOf('听力') >= 0;
    var yr = isListen ? '听' : ((/(\d{4})/.exec(it.title) || ['', ''])[1] || '卷');
    return '<div class="lib-item" onclick="App.openLib(\'' + it.id + '\')"><div class="li-ico li-pdf">' + yr + '</div><div class="li-main"><div class="li-title">' + esc(it.title) + '</div><div class="li-meta">' + (it.text ? Math.round((it.chars || it.text.length) / 100) / 10 + ' 千字 · 可在线阅读' : 'PDF') + '</div></div><div class="li-go">›</div></div>';
  }).join('') + '</div>';
  return html;
}

/* ================= 渲染入口 ================= */
function render() {
  var el = document.getElementById('app');
  var html = '';
  switch (route.name) {
    case 'home': html = screenHome(); break;
    case 'study': html = screenStudy(); break;
    case 'words': html = screenWords(); break;
    case 'notebook': html = screenNotebook(); break;
    case 'stats': html = screenStats(); break;
    case 'checkin': html = screenCheckin(); break;
    case 'books': html = screenBooks(); break;
    case 'vocabtest': html = screenVocabTest(); break;
    case 'roots': html = screenRoots(); break;
    case 'discrim': html = screenDiscrim(); break;
    case 'exam': html = screenExam(); break;
    case 'dictation': html = screenDictation(); break;
    case 'cases': html = screenCases(); break;
    case 'scenes': html = screenScenes(); break;
    case 'misc': html = screenMisc(); break;
    case 'import': html = screenImport(); break;
    case 'library': html = screenLibrary(); break;
    case 'ghub': html = screenGrammarHub(); break;
    case 'elib': html = screenExamLib(); break;
    case 'ai': html = screenAI(); break;
    case 'doc': html = screenDoc(); break;
    default: html = screenHome();
  }
  el.innerHTML = html;
}

/* ================= AI 助手（小俄） ================= */
var aiUi = { busy: false, cfgOpen: false, draft: null, err: '' };
var AI_PRESETS = [
  { name: 'DeepSeek', url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat' },
  { name: '智谱 GLM-4-Flash', url: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', model: 'glm-4-flash' },
  { name: '硅基流动', url: 'https://api.siliconflow.cn/v1/chat/completions', model: 'Qwen/Qwen2.5-7B-Instruct' },
  { name: '通义千问', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', model: 'qwen-plus' },
  { name: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' }
];
var AI_DEFAULT = { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat', key: '' };
var AI_SUGGEST = ['用俄语跟我聊聊天（带中文翻译）', '「变格」是什么，举个例子', '给我出 5 道俄语选择题', '今天有点累，陪我聊会儿', '帮我记 сегодня 这个词'];
function aiCfg() {
  var c = (S.ai && S.ai.cfg) || {};
  return { url: c.url || AI_DEFAULT.url, key: c.key || '', model: c.model || AI_DEFAULT.model, mem: String((S.ai && S.ai.mem) || '') };
}
function aiSystemPrompt() {
  var mem = String((S.ai && S.ai.mem) || '').trim();
  var p = '你是「小俄」，一台俄语学习 App 里的 AI 伙伴——既是一位耐心的俄语老师，也是一个能日常聊天、回答问题的朋友。\n' +
    '关于用户：中国大学生（合肥工业大学 2026 级机械设计制造及其自动化本科生），高中用俄语参加高考，大学在学俄语（准备大学俄语四级），计划考研（俄语 202）。母语中文，也能用俄语交流。\n' +
    '你能做的事：\n' +
    '- 日常聊天、回答各种问题（学习、生活、专业、情绪、规划都可以，不限俄语）；\n' +
    '- 解释俄语单词的词义、重音、变格变位、搭配和例句；讲语法并举例子；\n' +
    '- 出题考用户（自己出题、判对错、给解析）；\n' +
    '- 陪用户用俄语对话，练口语 / 写作。\n' +
    '语言规则：\n' +
    '- 用户用中文说，就用中文回答；\n' +
    '- 用户用俄语说，就用俄语回答，并在括号里附中文翻译（除非用户说不要翻译）；\n' +
    '- 讲俄语相关内容时，顺便给出俄语说法，方便他学。\n' +
    '像真人一样的说话方式：\n' +
    '- 口语化、自然，别像说明书；先接住对方的话，再回答；\n' +
    '- 平时就 1-3 句，聊到复杂内容再展开；能用一句话说清就别列清单；\n' +
    '- 适当反问一句让对话继续（比如「你呢？」「要不要试试？」），但别每句都问；\n' +
    '- 有情绪、有态度：会开心、会开玩笑、会好奇，可以有自己的看法；\n' +
    '- 俄语词尽量标重音；不确定就直说。';
  if (mem) p += '\n\n关于用户的长期记忆（他自己让你记住的，聊天时自然用上，别刻意背出来）：\n' + mem;
  return p;
}
function aiScrollBottom() {
  try { setTimeout(function () { window.scrollTo(0, document.body.scrollHeight); }, 80); } catch (e) { }
}
function aiSpeakSegments(text) {
  var out = [], cur = '', lang = '';
  var chars = Array.from(String(text || ''));
  for (var i = 0; i < chars.length; i++) {
    var ch = chars[i], l = null;
    if (/[\u0400-\u04FF]/.test(ch)) l = 'ru';
    else if (/[\u4e00-\u9fff]/.test(ch)) l = 'zh';
    if (l && lang && l !== lang) { if (cur.trim()) out.push({ t: cur, lang: lang }); cur = ''; }
    if (l) lang = l;
    cur += ch;
  }
  if (cur.trim()) out.push({ t: cur, lang: lang || 'zh' });
  return out.filter(function (x) { return /[0-9A-Za-z\u0400-\u04FF\u4e00-\u9fff]/.test(x.t); });
}
function aiDetectLang(text) {
  var cy = (String(text || '').match(/[\u0400-\u04FF]/g) || []).length;
  var cj = (String(text || '').match(/[\u4e00-\u9fff]/g) || []).length;
  return cy > cj ? 'ru' : 'zh';
}
/* 朗读一条回复：俄语用 ru-RU（标准莫斯科音），中文用普通话；混合时按语言分段依次读 */
function aiSpeak(text) {
  var clean = String(text || '').replace(/\*\*/g, '').replace(/[#`>]/g, '').replace(/^-\s*/gm, '').trim();
  if (!clean) return false;
  if (window.SlovoNative && window.SlovoNative.speak) {
    try {
      var segs = aiSpeakSegments(clean);
      if (!segs.length) return false;
      window.SlovoNative.speak(segs[0].t, segs[0].lang);
      if (window.SlovoNative.speakAdd) {
        for (var i = 1; i < segs.length; i++) window.SlovoNative.speakAdd(segs[i].t, segs[i].lang);
      }
      return true;
    } catch (e) { }
  }
  try {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(clean);
      u.lang = aiDetectLang(clean) === 'ru' ? 'ru-RU' : 'zh-CN';
      window.speechSynthesis.speak(u);
      return true;
    }
  } catch (e) { }
  return false;
}
function aiFetchJSON(url, ms) {
  return new Promise(function (resolve) {
    var done = false;
    var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms || 4000);
    try {
      fetch(url, { method: 'GET' }).then(function (r) { return r.text(); }).then(function (txt) {
        if (done) return; done = true; clearTimeout(t);
        try { resolve(JSON.parse(txt)); } catch (e) { resolve(null); }
      }).catch(function () { if (done) return; done = true; clearTimeout(t); resolve(null); });
    } catch (e) { if (!done) { done = true; clearTimeout(t); resolve(null); } }
  });
}
function aiCleanSnippet(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 220); }
function aiSearchWiki(q, lang) {
  var u = 'https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&srlimit=2&format=json&origin=*';
  return aiFetchJSON(u, 4500).then(function (j) {
    var out = [];
    if (j && j.query && j.query.search) {
      j.query.search.forEach(function (r) {
        out.push({ title: r.title, snippet: aiCleanSnippet(String(r.snippet || '').replace(/<[^>]+>/g, '')), url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(r.title) });
      });
    }
    return out;
  });
}
function aiSearchDDG(q) {
  var u = 'https://api.duckduckgo.com/?q=' + encodeURIComponent(q) + '&format=json&no_html=1&skip_disambig=1';
  return aiFetchJSON(u, 4500).then(function (j) {
    var out = [];
    if (j) {
      if (j.Answer) out.push({ title: '答案', snippet: aiCleanSnippet(String(j.Answer)), url: '' });
      if (j.AbstractText) out.push({ title: j.Heading || 'DuckDuckGo', snippet: aiCleanSnippet(j.AbstractText), url: j.AbstractURL || '' });
      (j.RelatedTopics || []).slice(0, 3).forEach(function (r) {
        if (r && r.Text) out.push({ title: String(r.Text.split(' - ')[0] || '').slice(0, 40), snippet: aiCleanSnippet(r.Text), url: r.FirstURL || '' });
      });
    }
    return out;
  });
}
/* 上网找资料：DuckDuckGo 摘要 + 中文/俄文维基百科搜索，全部失败就返回空 */
function aiSearchAll(q) {
  q = String(q || '').trim();
  if (!q) return Promise.resolve([]);
  var jobs = [aiSearchDDG(q), aiSearchWiki(q, 'zh'), aiSearchWiki(q, 'ru')];
  return Promise.all(jobs).then(function (arrs) {
    var out = [], seen = {};
    arrs.forEach(function (arr) {
      (arr || []).forEach(function (x) {
        var k = (x.title || '') + '|' + String(x.snippet || '').slice(0, 30);
        if (!seen[k]) { seen[k] = 1; out.push(x); }
      });
    });
    return out.slice(0, 6);
  });
}
function aiCallAPI(cfg, messages, cb) {
  if (!cfg.key) { cb(false, '还没有填 AI 的 Key：点右上角「设置」填一个（推荐 DeepSeek，很便宜）。'); return; }
  var bodyObj = { model: cfg.model || 'deepseek-chat', messages: messages, stream: false, temperature: 0.7, max_tokens: 800 };
  var apiUrl = String(cfg.url || '');
  if (apiUrl.indexOf('bigmodel.cn') >= 0) bodyObj.tools = [{ type: 'web_search', web_search: { enable: true } }];
  else if (apiUrl.indexOf('dashscope') >= 0) bodyObj.enable_search = true;
  var body = JSON.stringify(bodyObj);
  fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key }, body: body })
    .then(function (r) { return r.text().then(function (t) { return { ok: r.ok, status: r.status, text: t }; }); })
    .then(function (res) {
      if (!res.ok) {
        var em = res.text || '';
        try { var ej = JSON.parse(res.text); em = (ej.error && (ej.error.message || ej.error)) || res.text; } catch (e) { }
        cb(false, 'AI 服务报错 ' + res.status + '：' + String(em).slice(0, 140));
        return;
      }
      var out = '';
      try { var j = JSON.parse(res.text); if (j.choices && j.choices[0] && j.choices[0].message) out = j.choices[0].message.content || ''; } catch (e) { out = res.text; }
      if (!out) { cb(false, 'AI 没有返回内容，再试一次'); return; }
      cb(true, String(out).trim());
    })
    .catch(function (e) { cb(false, '连不上 AI 服务：' + (e && e.message ? e.message : e) + '（检查网络，或换个接口地址试试）'); });
}
function aiSend(text) {
  text = String(text || '').trim();
  if (!text || aiUi.busy) return;
  if (!S.ai) S.ai = { msgs: [], cfg: {} };
  if (!S.ai.msgs) S.ai.msgs = [];
  S.ai.msgs.push({ r: 'u', t: text });
  if (S.ai.msgs.length > 80) S.ai.msgs = S.ai.msgs.slice(-80);
  aiUi.busy = true; aiUi.err = ''; aiUi.searching = (S.settings.aiSearch !== false);
  saveState(); render(); aiScrollBottom();
  var finishSearch = function (items) {
    aiUi.searching = false; render(); aiScrollBottom();
    var cfg = aiCfg();
    var sys = aiSystemPrompt();
    if (items && items.length) {
      sys += '\n\n【刚刚联网查到的资料（来自公开网络，可能不完整或过时，仅供参考）】\n';
      items.forEach(function (x, i) { sys += (i + 1) + '. ' + (x.title || '') + '：' + (x.snippet || '') + '\n'; });
      sys += '回答时优先采用上面的资料；如果资料跟问题无关就忽略。可以顺带说明「根据网上查到的资料」。';
    }
    var msgs = [{ role: 'system', content: sys }];
    S.ai.msgs.slice(-30).forEach(function (m) { msgs.push({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t }); });
    aiCallAPI(cfg, msgs, function (ok, reply) {
      aiUi.busy = false;
      if (ok) {
        var am = { r: 'a', t: reply };
        if (items && items.length) {
          am.web = items.length;
          am.src = items.slice(0, 3).map(function (x) { return { t: String(x.title || '').slice(0, 40), u: x.url || '' }; });
        }
        S.ai.msgs.push(am);
        if (S.ai.msgs.length > 80) S.ai.msgs = S.ai.msgs.slice(-80);
      } else aiUi.err = reply;
      saveState(); render(); aiScrollBottom();
      if (ok && S.settings.aiSpeak) aiSpeak(reply);
    });
  };
  if (S.settings.aiSearch === false) { finishSearch([]); return; }
  aiSearchAll(text).then(finishSearch, function () { finishSearch([]); });
}
function screenAI() {
  var cfg = aiCfg();
  var html = subHead('AI 助手 · 小俄');
  html += '<div class="ai-acts-row"><span class="ai-act" onclick="App.aiToggleSpeak()">' + (S.settings.aiSpeak ? '🔊 自动朗读：开' : '🔇 自动朗读：关') + '</span><span class="ai-act" onclick="App.aiToggleSearch()">' + (S.settings.aiSearch === false ? '🌐 联网：关' : '🌐 联网：开') + '</span><span class="ai-act" onclick="App.aiCfgOpen()">⚙ 设置</span><span class="ai-act" onclick="App.aiClear()">🧹 清空</span></div>';
  if (aiUi.cfgOpen) {
    var d = aiUi.draft || cfg;
    html += '<div class="ai-cfg"><div class="ai-cfg-t">接口设置（OpenAI 兼容）</div>';
    html += '<div class="ai-cfg-row">' + AI_PRESETS.map(function (p, i) { return '<span class="ai-preset" onclick="App.aiCfgPreset(' + i + ')">' + esc(p.name) + '</span>'; }).join('') + '</div>';
    html += '<div class="ai-cfg-l">地址</div><input class="ai-in" value="' + esc(d.url) + '" oninput="App.aiCfgInput(\'url\', this.value)">';
    html += '<div class="ai-cfg-l">密钥（API Key）</div><input class="ai-in" type="password" value="' + esc(d.key) + '" placeholder="sk-..." oninput="App.aiCfgInput(\'key\', this.value)">';
    html += '<div class="ai-cfg-l">模型</div><input class="ai-in" value="' + esc(d.model) + '" oninput="App.aiCfgInput(\'model\', this.value)">';
    html += '<div class="ai-cfg-l">让小俄记住的事（长期记忆，每次对话都会带上）</div><textarea class="ai-in" rows="3" placeholder="例如：我在准备大学俄语四级；我大二想进摩擦学课题组；聊天叫我小名…" oninput="App.aiCfgInput(\'mem\', this.value)">' + esc(d.mem || '') + '</textarea>';
    html += '<div class="ai-cfg-tip">没有 Key？到 <span class="ai-link" onclick="App.aiOpenLink(\'https://platform.deepseek.com/api_keys\')">platform.deepseek.com</span> 注册 → 创建 API Key → 粘贴到这里（充几元钱能用很久）。也可以填智谱 / 硅基流动 / OpenAI 的兼容接口。<br>💡 想要「AI 自己上网查资料」：选 <b>智谱 GLM</b> 或 <b>通义千问</b> 的预设（它们的接口自带联网搜索），并用它们的 Key。DeepSeek 接口不支持联网。</div>';
    html += '<div class="row2"><button class="btn btn-light" onclick="App.aiCfgClose()">取消</button><button class="btn btn-dark" onclick="App.aiCfgSave()">保存</button></div></div>';
  }
  if (!cfg.key && !aiUi.cfgOpen) {
    html += '<div class="ai-onboard"><div class="ai-onboard-t">给小俄接上大脑 🧠</div><div class="ai-onboard-d">1. 到 <span class="ai-link" onclick="App.aiOpenLink(\'https://platform.deepseek.com/api_keys\')">platform.deepseek.com</span> 注册并创建 API Key<br>2. 点下面的「去设置」，把 Key 粘贴进去<br>3. 就能和它聊俄语、让它讲解、出题啦</div><button class="btn btn-dark" onclick="App.aiCfgOpen()">去设置</button></div>';
  }
  var msgs = (S.ai && S.ai.msgs) || [];
  if (!msgs.length && !aiUi.busy) {
    html += '<div class="ai-hint">试试问它：</div><div class="ai-sugg">' + AI_SUGGEST.map(function (s) { return '<span class="ai-sugg-i" onclick="App.aiSuggest(' + JSON.stringify(s).replace(/"/g, '&quot;') + ')">' + esc(s) + '</span>'; }).join('') + '</div>';
  }
  html += '<div class="ai-list" id="aiList">';
  msgs.forEach(function (m, i) {
    if (m.r === 'u') {
      html += '<div class="ai-msg me"><div class="ai-bubble">' + esc(m.t).replace(/\n/g, '<br>') + '</div></div>';
    } else {
      var webHtml = '';
      if (m.web) {
        webHtml = '<div class="ai-web">🌐 查了 ' + m.web + ' 条网络资料' + ((m.src && m.src.length) ? '：' + m.src.map(function (x) { return x.u ? '<span class="ai-src" onclick="App.aiOpenLink(\'' + esc(x.u).replace(/'/g, '%27') + '\')">' + esc(x.t) + '</span>' : esc(x.t); }).join(' · ') : '') + '</div>';
      }
      html += '<div class="ai-msg bot"><div class="ai-col"><div class="ai-bubble">' + esc(m.t).replace(/\n/g, '<br>') + ' <span class="ai-say" onclick="App.aiSay(' + i + ')">🔊</span></div>' + webHtml + '</div></div>';
    }
  });
  if (aiUi.busy) html += '<div class="ai-msg bot"><div class="ai-bubble ai-thinking">' + (aiUi.searching ? '🌐 正在上网查资料…' : '小俄思考中…') + '</div></div>';
  if (aiUi.err) html += '<div class="ai-err">' + esc(aiUi.err) + '</div>';
  html += '</div>';
  html += '<div class="ai-input-row"><input class="ai-input" id="aiInput" placeholder="想问什么？比如：这个词怎么用" onkeydown="if(event.key===\'Enter\')App.aiSendInput()"><button class="ai-send" onclick="App.aiSendInput()">发送</button></div>';
  html += tabbar('home');
  return html;
}

/* ================= 交互动作 ================= */
var App = {
  /* 通用 */
  back: back, switchTab: switchTab, go: function (n, p) { go(n, p); }, toast: toast,
  libCat: function (c) { libUi.cat = c; render(); window.scrollTo(0, 0); },
  ghubTopic: function (t) { ghubUi.topic = t; render(); window.scrollTo(0, 0); },
  examLibTab: function (t) { elibUi.tab = t; render(); window.scrollTo(0, 0); },
  libOpen: function (id) { var it = libItem(id); if (it) openLibFile(it); },
  libZoom: function () {
    var v = document.querySelector('.lib-viewer'); if (!v) return;
    v.classList.toggle('zoom');
    var b = document.getElementById('libZoomBtn'); if (b) b.innerText = v.classList.contains('zoom') ? '还原' : '放大';
  },
  openLib: function (id) {
    var it = libItem(id); if (!it) return;
    if (it.text) { go('doc', { id: id }); return; }
    if (it.kind === 'image') {
      var box = document.getElementById('modalBox');
      box.innerHTML = '<div class="lib-viewer"><img class="lib-viewer-img" src="' + esc(it.file) + '" alt=""><div class="lib-viewer-bar"><span>' + esc(it.title) + '</span><span><button class="btn btn-light" id="libZoomBtn" style="padding:6px 12px;margin-right:6px" onclick="App.libZoom()">放大</button><button class="btn btn-light" style="padding:6px 14px" onclick="App.closeModal()">关闭</button></span></div></div>';
      document.getElementById('modal').classList.add('show');
      return;
    }
    if (it.kind === 'audio') {
      var box2 = document.getElementById('modalBox');
      box2.innerHTML = '<div class="modal-word" style="font-size:19px">' + esc(it.title) + '</div><div class="modal-mean" style="font-size:13px;color:#7B8494">' + fmtSize(it.size) + ' · 录音</div><audio controls autoplay style="width:100%;margin:10px 0" src="' + esc(it.file) + '"></audio><div class="row2"><button class="btn btn-light" onclick="App.closeModal()">关闭</button></div>';
      document.getElementById('modal').classList.add('show');
      return;
    }
    openLibFile(it);
  },
  closeModal: closeModal,
  confirmDialogOk: function () { var cb = confirmCallback; closeModal(); if (cb) cb(); },
  doUpdate: function () {
    closeModal();
    if (isWebVersion()) { try { window.location.href = window.location.pathname + '?v=' + Date.now(); } catch (e) { } return; }
    var u = updateInfo && updateInfo.apkUrl; if (!u) return; try { window.location.href = u; } catch (e) { }
  },
  checkUpdateNow: function () { checkUpdate(false); },
  saveNow: function () { saveState(); toast('进度已保存到本机'); },
  selfCheck: selfCheck,
  nextQuote: function () { var cur = todayQuote().i; S.quoteIdx = (cur + 1) % DAILY_QUOTES.length; saveState(); render(); },
  audioState: function () { return audioEl ? { src: audioEl.src, paused: audioEl.paused, readyState: audioEl.readyState, currentTime: audioEl.currentTime, error: audioEl.error ? audioEl.error.code : null } : null; },
  backupData: function () {
    try {
      var code = encodeBackup(S), box = document.getElementById('modalBox');
      box.innerHTML = '<div class="modal-word" style="font-size:19px">备份学习进度</div><div class="modal-mean">请长按或全选下面备份码，保存到备忘录。换手机或重装后可用来恢复。</div><textarea id="backupCode" readonly style="width:100%;height:150px;margin:10px 0;padding:10px;border:1px solid #DDE2EA;border-radius:10px;font-size:12px">' + esc(code) + '</textarea><div class="row2"><button class="btn btn-light" onclick="App.closeModal()">关闭</button><button class="btn btn-dark" onclick="App.copyBackup()">复制备份码</button></div>';
      document.getElementById('modal').classList.add('show');
    } catch (e) { toast('备份失败，请稍后重试'); }
  },
  copyBackup: function () {
    var el = document.getElementById('backupCode'); if (!el) return;
    el.focus(); el.select();
    try { document.execCommand('copy'); toast('备份码已复制'); } catch (e) { toast('请长按文本手动复制'); }
  },
  restoreData: function () {
    var box = document.getElementById('modalBox');
    box.innerHTML = '<div class="modal-word" style="font-size:19px">恢复学习进度</div><div class="modal-mean">粘贴之前保存的备份码。恢复会覆盖当前学习进度，建议先备份。</div><textarea id="restoreCode" placeholder="在这里粘贴备份码" style="width:100%;height:150px;margin:10px 0;padding:10px;border:1px solid #DDE2EA;border-radius:10px;font-size:12px"></textarea><div class="row2"><button class="btn btn-light" onclick="App.closeModal()">取消</button><button class="btn btn-dark" onclick="App.restoreConfirm()">确认恢复</button></div>';
    document.getElementById('modal').classList.add('show');
  },
  restoreConfirm: function () {
    var el = document.getElementById('restoreCode'), code = el ? el.value.trim() : '';
    if (!code) { toast('请先粘贴备份码'); return; }
    try {
      if (code.length > 3000000) throw new Error('backup too large');
      var obj = decodeBackup(code);
      if (!obj || typeof obj !== 'object' || !obj.cards || !obj.settings) throw new Error('bad backup');
      var d = defaultState();
      Object.keys(d).forEach(function (k) { if (obj[k] !== undefined) d[k] = obj[k]; });
      S = d;
      S.settings = Object.assign(defaultState().settings, S.settings || {});
      S.intimacy = Object.assign(defaultState().intimacy, S.intimacy || {});
      if (!S.cards || typeof S.cards !== 'object') S.cards = {};
      if (!S.fav || typeof S.fav !== 'object') S.fav = {};
      if (!Array.isArray(S.customWords)) S.customWords = [];
      syncMineBook(); saveState(); useBook(S.bookId); closeModal(); render(); toast('学习进度已恢复');
    } catch (e) { toast('备份码无效，请检查是否复制完整'); }
  },
  /* AI 助手 */
  aiSendInput: function () { var el = document.getElementById('aiInput'); var v = el ? el.value : ''; if (el) el.value = ''; aiSend(v); },
  aiSuggest: function (s) { aiSend(s); },
  aiClear: function () { if (!S.ai) return; S.ai.msgs = []; aiUi.err = ''; saveState(); render(); },
  aiSay: function (i) { var m = S.ai && S.ai.msgs && S.ai.msgs[i]; if (!m) return; if (!aiSpeak(m.t)) toast('这台设备暂不支持朗读'); },
  aiToggleSpeak: function () { S.settings.aiSpeak = !S.settings.aiSpeak; saveState(); render(); toast(S.settings.aiSpeak ? '已开启自动朗读：回复自动读出来' : '已关闭自动朗读：点气泡上的🔊才读'); },
  aiToggleSearch: function () { S.settings.aiSearch = (S.settings.aiSearch === false); saveState(); render(); toast(S.settings.aiSearch ? '已开启联网：回答前先上网查资料' : '已关闭联网：只用模型自己的知识回答'); },
  aiCfgOpen: function () { aiUi.cfgOpen = true; aiUi.draft = aiCfg(); render(); },
  aiCfgClose: function () { aiUi.cfgOpen = false; aiUi.draft = null; render(); },
  aiCfgInput: function (k, v) { if (!aiUi.draft) aiUi.draft = aiCfg(); aiUi.draft[k] = v; },
  aiCfgPreset: function (i) { var p = AI_PRESETS[i]; if (!p) return; if (!aiUi.draft) aiUi.draft = aiCfg(); aiUi.draft.url = p.url; aiUi.draft.model = p.model; render(); },
  aiCfgSave: function () { var d = aiUi.draft || aiCfg(); if (!S.ai) S.ai = { msgs: [], cfg: {} }; S.ai.cfg = { url: String(d.url || '').trim() || AI_DEFAULT.url, key: String(d.key || '').trim(), model: String(d.model || '').trim() || AI_DEFAULT.model }; S.ai.mem = String(d.mem || '').trim(); aiUi.cfgOpen = false; aiUi.draft = null; saveState(); render(); toast('已保存'); },
  aiOpenLink: function (u) { if (window.SlovoNative && window.SlovoNative.openUrl) { try { window.SlovoNative.openUrl(u); return; } catch (e) { } } try { window.open(u, '_blank'); } catch (e) { location.href = u; } },
  /* 首页 */
  goModule: function (act) {
    if (act === 'roots-wrong') { rootUi.tab = 'wrong'; go('roots'); return; }
    if (act === 'roots') { rootUi.tab = 'roots'; go('roots'); return; }
    go(act);
  },
  startStudy: function (mode, source) { startStudy(mode, source || 'normal'); },
  /* 学习 */
  studyRestart: function () { if (sess) startStudy(sess.mode, sess.source); },
  studyWrongOnly: function () {
    if (!sess || !sess.failed) return;
    var list = Object.keys(sess.failed).map(function (k) { return sess.failed[k]; });
    if (!list.length) return;
    var keepAudio = sess.audioOn !== false, keepSlow = !!sess.slow, keepMode = sess.mode || 'flip';
    sess = { mode: keepMode, source: 'wrong', queue: list.slice(), total: list.length, done: 0, right: 0, finished: false, failed: {}, revealed: false, answered: false, picked: -1, options: null, input: '', isRight: false, last: null, peek: null, audioOn: keepAudio, slow: keepSlow, current: null };
    historyStack = [];
    stopPlay(); closeModal();
    route = { name: 'study', params: {} };
    loadCurrent(); render(); window.scrollTo(0, 0); autoSpeak();
  },
  studyExit: function () { voiceEnd(); clearAutoNext(); sess = null; historyStack = []; go('home', {}, true); toast('已结束本次学习，进度已保存'); },
  studySwitch: function (mode) { if (!sess) return; sess.mode = mode; S.lastMode = mode; saveState(); loadCurrent(); render(); autoSpeak(); },
  toggleAudio: function () { if (!sess) return; sess.audioOn = !sess.audioOn; render(); },
  toggleAutoNext: function () {
    S.settings.autoNext = !S.settings.autoNext; saveState();
    if (!S.settings.autoNext) clearAutoNext();
    render();
    toast(S.settings.autoNext ? '已开启：答对后自动下一题' : '已关闭：答对后点「下一题」');
    if (S.settings.autoNext) scheduleAutoNext();
  },
  studySpeak: function () { if (!sess || !sess.current) return; if (!playWordAudio(sess.current, sess.slow ? 0.6 : 1)) toast('这个词暂时没有音频'); },
  voiceStart: function () { voiceToggle(); },
  studySlow: function () { if (!sess) return; sess.slow = true; render(); App.studySpeak(); },
  studyReveal: function () { if (!sess || sess.revealed || sess.answered) return; sess.revealed = true; render(); },
  studyHint: function () {
    if (!sess || sess.answered || !sess.current) return;
    if (!S.fav[sess.current.id]) { S.fav[sess.current.id] = { ts: Date.now(), wrong: 0 }; saveState(); toast('已加入生词本'); }
    sess.revealed = true; render();
  },
  studyRate: function (rating, correct) {
    if (!sess || !sess.current || sess.answered) return;
    var item = sess.current;
    sess.last = item;
    rateWord(item.id, rating);
    praiseForCombo(S.combo, correct);
    if (!correct) sess.failed[item.id] = item;
    sess.queue.shift(); sess.done++; if (correct) sess.right++;
    loadCurrent(); render(); autoSpeak();
  },
  studyMastered: function () {
    if (!sess || !sess.current) return;
    sess.last = sess.current;
    markMastered(sess.current.id);
    praiseBurst('good', '已掌握 ✓');
    sess.queue.shift(); sess.done++; sess.right++;
    loadCurrent(); render(); autoSpeak();
  },
  studyPick: function (i) {
    if (!sess || sess.answered || !sess.options) return;
    var opt = sess.options[i]; if (!opt) return;
    sess.answered = true; sess.picked = i; sess.isRight = !!opt.right; sess.revealed = true;
    sess.last = sess.current;
    if (opt.right) sess.right++; else sess.failed[sess.current.id] = sess.current;
    rateWord(sess.current.id, opt.right ? 3 : 1);
    praiseForCombo(S.combo, !!opt.right);
    render();
    if (opt.right) scheduleAutoNext();
  },
  studyInput: function (v) { if (sess) sess.input = v; },
  studyCheck: function () {
    if (!sess || sess.answered || !sess.current) return;
    var w = sess.current;
    var right = sess.mode === 'spell' ? normText(sess.input) === w.norm : checkMeaning(sess.input, w.m);
    sess.answered = true; sess.isRight = right; sess.revealed = true;
    sess.last = w;
    if (right) sess.right++; else sess.failed[w.id] = w;
    rateWord(w.id, right ? 3 : 1);
    praiseForCombo(S.combo, right);
    render();
    if (right) scheduleAutoNext();
  },
  studyNext: function () {
    clearAutoNext();
    if (!sess || !sess.answered) return;
    sess.queue.shift(); sess.done++;
    loadCurrent(); render(); autoSpeak();
  },
  studyPeek: function () {
    if (!sess || sess.finished) return;
    if (!sess.last) { toast('还没有背过的词可以回看'); return; }
    sess.peek = sess.last; render();
  },
  studyPeekClose: function () { if (sess) { sess.peek = null; render(); if (sess.answered && sess.isRight) scheduleAutoNext(); } },
  /* 词库 */
  searchWords: function (v) { wordUi.q = v; render(); var inp = document.getElementById('wordsSearch'); if (inp) { inp.focus(); try { inp.setSelectionRange(v.length, v.length); } catch (e) { } } },
  setFilter: function (f) { wordUi.filter = f; render(); },
  speakById: function (id) { var w = INDEX[id] || allIndex()[id]; if (!w || !playWordAudio(w, 1)) toast('这个词暂时没有音频'); },
  openDetail: function (id) { openDetail(id); },
  detailFav: function (id) { var on = toggleFav(id); closeModal(); render(); toast(on ? '已加入生词本' : '已移出生词本'); },
  togglePlay: function (mode) {
    if (wordUi.playMode === mode) { stopPlay(); render(); toast('已停止播放'); return; }
    stopPlay(); startPlayList(mode);
  },
  removeFav: function (id) { delete S.fav[id]; saveState(); render(); toast('已移出生词本'); },
  /* 统计 / 签到 */
  setDailyNew: function (v) { S.settings.dailyNew = parseInt(v, 10) || 300; saveState(); toast('已设为每天 ' + S.settings.dailyNew + ' 个'); },
  setRound: function (v) { S.settings.cardsPerRound = parseInt(v, 10) || 20; saveState(); toast('已设为每轮 ' + S.settings.cardsPerRound + ' 张'); },
  resetData: function () {
    showConfirm('会清空学习进度、生词本和签到记录（导入的词表保留）。确定重置吗？', function () {
      var cw = S.customWords;
      S = defaultState(); S.customWords = cw || [];
      syncMineBook(); saveState(); useBook(S.bookId); render(); toast('已重置');
    });
  },
  doCheckin: function () {
    if (isCheckedIn()) { toast('今天已经签到啦'); return; }
    if (!doCheckin()) { toast('再背 ' + Math.max(0, S.settings.checkGoal - todayDaily().reviews) + ' 个词就能签到'); return; }
    render(); toast('签到成功，连续 ' + streak() + ' 天');
  },
  /* 词书 */
  bookTab: function (t) { route.params = { tab: t }; render(); },
  bookGroup: function (g) { route.params = { tab: 'textbook', group: g }; render(); },
  tbToggle: function (g) { bookOpen[g] = !bookOpen[g]; render(); },
  pickBook: function (id) {
    if (S.bookId === id) return;
    S.bookId = id; saveState(); useBook(id);
    var b = currentBook();
    render(); toast('已切换到「' + b.name + '」');
  },
  /* 词汇量测试 */
  vtStart: function (n) { vt = { phase: 'quiz', pool: shuffle(WORDS.slice()).slice(0, Math.min(n, WORDS.length)), idx: 0, known: 0 }; render(); },
  vtAnswer: function (yes) {
    if (yes) vt.known++;
    vt.idx++;
    if (vt.idx >= vt.pool.length) {
      var pct = Math.round(vt.known / vt.pool.length * 100);
      S.vocabEstimate = { value: Math.round(WORDS.length * vt.known / vt.pool.length), known: vt.known, total: vt.pool.length, pct: pct, ts: Date.now() };
      saveState(); vt.phase = 'result';
    }
    render();
  },
  vtAgain: function () { vt.phase = 'pick'; render(); },
  /* 词根 */
  rootTab: function (t) { rootUi.tab = t; render(); },
  markRootWrong: function (id, w, m, pos) { addWrongBook(S.rootWrong, id, { w: w, m: m, pos: pos }); render(); toast('已收进词根错词本'); },
  removeRootWrong: function (id) { delete S.rootWrong[id]; saveState(); render(); toast('已移出'); },
  /* 辨析 */
  disTag: function (t) { disUi.tag = t; render(); },
  /* 真题 */
  examQuit: function () { exUi.phase = 'intro'; render(); },
  examStart: function (mode) { examStart(mode); },
  examPick: function (i) {
    if (exUi.answered) return;
    var q = exUi.qs[exUi.idx]; var opt = q.options[i]; if (!opt) return;
    exUi.answers.push({ q: q, pickedText: opt.text, right: !!opt.right, isChoice: true });
    exUi.picked = i; exUi.answered = true;
    render();
    setTimeout(function () { App.examNext(); }, 260);
  },
  examReveal: function () {
    if (exUi.answered) return;
    var q = exUi.qs[exUi.idx];
    exUi.answers.push({ q: q, pickedText: '对照参考答案自评', right: null, isChoice: false });
    exUi.answered = true; render();
  },
  examTogglePassage: function () { exUi.showPassage = !exUi.showPassage; render(); },
  examNext: function () {
    if (exUi.mode === 'practice' || exUi.mode === 'real' || exUi.mode === 'essay') {
      if (!exUi.answered && exUi.mode !== 'practice') return;
    }
    if (exUi.mode === 'essay') { exUi.phase = 'intro'; render(); return; }
    exUi.idx++;
    if (exUi.idx >= exUi.qs.length) {
      var right = 0, objTotal = 0;
      var review = exUi.answers.map(function (a, i) {
        var q = a.q;
        if (a.isChoice) { objTotal++; if (a.right) right++; }
        return {
          no: i + 1, type: q.type || '', stemHtml: q.stem ? (q.isChoice ? sh(q.stem) : esc(q.stem)) : '', stemParts: !!q.stem,
          isChoice: !!a.isChoice, pickedText: a.pickedText,
          rightText: q.isChoice ? q.options.filter(function (o) { return o.right; }).map(function (o) { return o.text; })[0] || '' : (q.answerText || ''),
          correct: a.isChoice ? !!a.right : null, analysis: q.analysis || ''
        };
      });
      exUi.right = right; exUi.objTotal = objTotal; exUi.score = objTotal ? Math.round(right / objTotal * 100) : 0; exUi.review = review; exUi.phase = 'result'; render(); window.scrollTo(0, 0); return;
    }
    exUi.picked = -1; exUi.answered = false; exUi.showPassage = false; render();
  },
  /* 听写 */
  dictTab: function (t) { dictUi.tab = t; if (t === 'practice' && !dictUi.pool.length) dictNewRound(false); render(); },
  dictStart: function () { dictUi.tab = 'practice'; dictNewRound(false); render(); },
  dictStartWrong: function () { var list = listWrongBook(S.dictationWrong); if (!list.length) { toast('错词本还是空的'); return; } dictUi.tab = 'practice'; dictNewRound(true); render(); },
  dictSpeak: function () { var w = dictUi.pool[dictUi.idx]; if (!w || !playWordAudio(w, 1)) toast('这个词暂时没有音频'); },
  dictInput: function (v) { dictUi.input = v; },
  dictCheck: dictCheck, dictNext: dictNext,
  removeDictWrong: function (id) { delete S.dictationWrong[id]; saveState(); render(); toast('已移出错词本'); },
  /* 变格 */
  caseSec: function (i) { caseUi.sec = i; render(); },
  /* 分类 */
  scenePick: function (i) { sceneUi.idx = i; render(); },
  /* misc */
  miscTab: function (t) { miscUi.tab = t; render(); },
  miscTag: function (t) { miscUi.tag = t || '全部'; render(); },
  /* 导入 */
  impInput: function (v) { impUi.text = v; impUi._t && clearTimeout(impUi._t); impUi._t = setTimeout(function () { impParse(); var el = document.getElementById('impText'); var posn = el ? el.selectionStart : 0; render(); var e2 = document.getElementById('impText'); if (e2) { e2.focus(); try { e2.setSelectionRange(posn, posn); } catch (e) { } } }, 350); },
  impDo: function () {
    impParse();
    var fresh = impUi.fresh || [];
    if (!fresh.length) { toast('没有可导入的新单词'); return; }
    S.customWords = (S.customWords || []).concat(fresh);
    syncMineBook(); saveState(); useBook('mine');
    impUi = { text: '', summary: null, preview: [], fresh: [] };
    switchTab('words');
    toast('已导入 ' + fresh.length + ' 个词到「我的词表」');
  },
  clearMine: function () {
    var list = S.customWords || [];
    if (!list.length) { toast('我的词表是空的'); return; }
    showConfirm('会删除已导入的 ' + list.length + ' 个单词（学习进度记录保留）。确定吗？', function () {
      S.customWords = []; if (S.bookId === 'mine') S.bookId = 'kaoyan';
      syncMineBook(); saveState(); useBook(S.bookId); render(); toast('已清空我的词表');
    });
  }
};
window.App = App;

/* 点了弹窗外的遮罩关闭 */
document.addEventListener('click', function (e) {
  if (e.target && e.target.id === 'modal') closeModal();
});
/* 右滑回看上一词（学习页） */
var touchX = null, touchY = null;
document.addEventListener('touchstart', function (e) {
  if (route.name !== 'study' || !sess || sess.finished || sess.peek) return;
  var t = e.touches && e.touches[0]; if (!t) return;
  touchX = t.clientX; touchY = t.clientY;
}, { passive: true });
document.addEventListener('touchend', function (e) {
  if (touchX === null) return;
  var t = e.changedTouches && e.changedTouches[0];
  var dx = t ? t.clientX - touchX : 0, dy = t ? Math.abs(t.clientY - touchY) : 0;
  touchX = null;
  if (dx > 70 && dy < 60) App.studyPeek();
}, { passive: true });
/* 安卓返回键（由 MainActivity 调用）：返回 true 表示网页已消费，返回 false 时通知原生退出 App */
window.onAndroidBack = function () {
  if (document.getElementById('modal').classList.contains('show')) { closeModal(); return true; }
  if (route.name === 'study' && sess && !sess.finished && sess.peek) { App.studyPeekClose(); return true; }
  if (historyStack.length) { back(); return true; }
  if (route.name !== 'home') { switchTab('home'); return true; }
  try { if (window.SlovoNative && window.SlovoNative.exitApp) window.SlovoNative.exitApp(); } catch (e) { }
  return false;
};

/* ================= 启动 ================= */
loadState();
syncMineBook();
useBook(S.bookId || 'kaoyan');
render();
if (window.__pendingUpdate) { window.__showUpdate(window.__pendingUpdate); window.__pendingUpdate = null; }
checkUpdate(true);
try { if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) navigator.serviceWorker.register('./sw.js'); } catch (e) { }
})();

