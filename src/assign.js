// イベントの address / place から都道府県とオンライン開催かどうかを判定する。
// API を都道府県ごとに呼ばず、全国の新着をまとめて取得してここで振り分ける。

import { PREFECTURES, CITY_HINTS } from './prefectures.js';

// 住所・会場名にこれらが含まれていればオンライン開催とみなす。
const ONLINE_PATTERN = new RegExp(
  [
    'オンライン', 'online', 'on-line', 'リモート開催', 'ウェビナー', 'webinar', 'ライブ配信',
    'zoom', 'youtube', 'discord', '\\bteams\\b', 'google ?meet', 'meet\\.google',
    'webex', 'gather\\.town', 'ovice', 'twitch', 'ニコニコ生放送', 'spatial ?chat',
    'twitter ?spaces', 'x ?spaces', 'vrchat',
  ].join('|'),
  'i',
);

/**
 * NFKC 正規化 (全角英数・全角スペースを半角に) し、先頭の郵便番号や「日本」を落とす。
 * @param {unknown} text
 */
export function normalizeAddress(text) {
  if (typeof text !== 'string') return '';
  let s = text.normalize('NFKC').replace(/\s+/g, ' ').trim();
  // 先頭の郵便番号・「日本」「Japan」などを繰り返し除去
  for (;;) {
    const before = s;
    s = s
      .replace(/^〒\s*/, '')
      .replace(/^\d{3}-?\d{4}\s*/, '')
      .replace(/^(日本国?|japan)[\s,、]*/i, '')
      .replace(/^[\s,、。・()（）[\]「」]+/, '');
    if (s === before) break;
  }
  return s;
}

/** 都道府県のフル表記 (東京都 / 京都府 / 北海道 …) が最初に現れる位置で判定する。 */
function findFullName(s) {
  let best = null;
  let bestIndex = Infinity;
  for (const p of PREFECTURES) {
    const i = s.indexOf(p.name);
    // 「東京都府中市」には「京都府」も含まれるが、最も手前に現れたもの (東京都) を採用する
    if (i !== -1 && i < bestIndex) {
      best = p;
      bestIndex = i;
    }
  }
  return best ? { pref: best, index: bestIndex } : null;
}

/**
 * 先頭が「東京 渋谷区…」「大阪市北区…」のように都道府県の略称で始まるか。
 * 直後が空白・区切り記号・「市」・文字列末尾の場合だけ一致とする
 * (「福島区」(大阪市)・「宮城野区」(仙台市) などの誤判定を防ぐ)。
 */
function findShortNameAtStart(s) {
  for (const p of PREFECTURES) {
    if (!s.startsWith(p.short)) continue;
    const next = s.charAt(p.short.length);
    if (next === '' || next === '市' || /[\s,、・/()]/.test(next)) return p;
  }
  return null;
}

function findCityAtStart(s) {
  for (const [city, slug] of CITY_HINTS) {
    if (s.startsWith(city)) return PREFECTURES.find((p) => p.slug === slug) ?? null;
  }
  return null;
}

const EN_PATTERNS = PREFECTURES.map((p) => ({ pref: p, re: new RegExp(`\\b${p.en}(?:[- ](?:to|ken|fu|prefecture))?\\b`, 'i') }));

/** 英語表記の住所 ("Shibuya-ku, Tokyo 150-0002") 用。日本語で判定できなかったときだけ使う。 */
function findEnglishName(s) {
  // Hyōgo / Kōchi / Ōita のような長音記号を外す
  const ascii = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  let best = null;
  let bestIndex = -1;
  for (const { pref, re } of EN_PATTERNS) {
    const m = re.exec(ascii);
    // 英語表記では都道府県名は後ろに来るので、最も後ろに現れたものを採用する
    if (m && m.index > bestIndex) {
      best = pref;
      bestIndex = m.index;
    }
  }
  return best;
}

/**
 * 1 つの文字列 (住所または会場名) から都道府県を推定する。判定できなければ null。
 * @param {string} raw
 */
export function detectPrefecture(raw) {
  const s = normalizeAddress(raw);
  if (!s) return null;

  const full = findFullName(s);
  // 1. 先頭が都道府県のフル表記
  if (full && full.index === 0) return full.pref;
  // 2. 先頭が略称 (東京 / 大阪市 …) または都道府県名を省いた主要な市区名 (渋谷区 / 横浜市 …)
  const head = findShortNameAtStart(s) ?? findCityAtStart(s);
  if (head) return head;
  // 3. 文中に現れた最初のフル表記 (「〒150-0002 東京都…」「会場: 大阪府…」など)
  if (full) return full.pref;
  // 4. 英語表記
  return findEnglishName(s);
}

/**
 * @typedef {object} Assignment
 * @property {string|null} prefecture 都道府県 slug。不明なら null
 * @property {boolean} online オンライン配信があるか
 * @property {'physical'|'online'|'hybrid'|'unknown'} kind
 */

/**
 * イベントをフィードに振り分ける。
 *  - 住所 (address) を優先し、判定できなければ会場名 (place) も見る
 *  - address / place が両方空、またはオンラインを示す語を含む → オンライン
 *  - 物理的な住所とオンラインの両方 → ハイブリッド (都道府県フィードとオンラインフィードの両方)
 *  - どちらも判定できない (海外・記載が曖昧) → unknown (全国フィードのみ)
 * @param {{ address?: string|null, place?: string|null }} event
 * @returns {Assignment}
 */
export function assignEvent(event) {
  const address = typeof event.address === 'string' ? event.address.trim() : '';
  const place = typeof event.place === 'string' ? event.place.trim() : '';

  const pref = detectPrefecture(address) ?? detectPrefecture(place);
  const text = `${address} ${place}`.normalize('NFKC');
  const empty = !address && !place;
  const online = empty || ONLINE_PATTERN.test(text);

  /** @type {Assignment['kind']} */
  let kind;
  if (pref && online) kind = 'hybrid';
  else if (pref) kind = 'physical';
  else if (online) kind = 'online';
  else kind = 'unknown';

  return { prefecture: pref ? pref.slug : null, online, kind };
}
