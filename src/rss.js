// RSS 2.0 の生成。

import { PREFECTURES, BY_SLUG } from './prefectures.js';
import { assignEvent } from './assign.js';
import { eventDate } from './state.js';

export const MAX_ITEMS_PER_FEED = 100;
export const MAX_ITEMS_ALL_FEED = 300;

// XML 1.0 で使えない制御文字など
const INVALID_XML_CHARS = /[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu;

export function escapeXml(value) {
  return String(value ?? '')
    .replace(INVALID_XML_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** RFC 822 形式 (RSS 2.0 の pubDate)。不正な日時なら null。 */
export function toRfc822(value) {
  const t = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(t) && t > 0 ? new Date(t).toUTCString() : null;
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** "2026/12/15(火) 19:00" (日本時間)。不正な日時なら null。 */
export function formatJst(value) {
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + JST_OFFSET_MS);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}(${WEEKDAYS[d.getUTCDay()]}) ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function formatPeriod(start, end) {
  const s = formatJst(start);
  if (!s) return null;
  const e = formatJst(end);
  if (!e) return `${s} 〜`;
  // 同日なら終了は時刻だけ
  // "2026/12/15(火)" が 13 文字、続いて空白と "HH:MM"
  return e.slice(0, 13) === s.slice(0, 13) ? `${s} 〜 ${e.slice(14)}` : `${s} 〜 ${e}`;
}

/** フィードの種類ごとのメタデータ。 */
export function feedDefinitions() {
  return [
    { slug: 'all', name: '全国', title: 'connpass 新着イベント (全国)', maxItems: MAX_ITEMS_ALL_FEED },
    { slug: 'online', name: 'オンライン', title: 'connpass 新着イベント (オンライン)', maxItems: MAX_ITEMS_PER_FEED },
    ...PREFECTURES.map((p) => ({
      slug: p.slug,
      name: p.name,
      title: `connpass 新着イベント (${p.name})`,
      maxItems: MAX_ITEMS_PER_FEED,
    })),
  ];
}

/**
 * 状態に含まれるイベントを各フィードに振り分ける。
 * @param {{ events: any[] }} state
 * @returns {Map<string, any[]>} slug → 新しい順のイベント
 */
export function groupEvents(state) {
  const defs = feedDefinitions();
  const groups = new Map(defs.map((d) => [d.slug, []]));
  const sorted = [...state.events].sort((a, b) => eventDate(b) - eventDate(a) || b.id - a.id);
  for (const ev of sorted) {
    const a = assignEvent(ev);
    const tagged = { ...ev, assignment: a };
    groups.get('all').push(tagged);
    if (a.online) groups.get('online').push(tagged);
    if (a.prefecture) groups.get(a.prefecture).push(tagged);
  }
  for (const d of defs) groups.set(d.slug, groups.get(d.slug).slice(0, d.maxItems));
  return groups;
}

function locationLabel(a) {
  const names = [];
  if (a.prefecture) names.push(BY_SLUG.get(a.prefecture).name);
  if (a.online) names.push('オンライン');
  return names.length ? names.join(' / ') : '開催地不明';
}

/** item の description (HTML を XML エスケープしたもの) の中身を作る。 */
export function itemDescriptionHtml(ev) {
  const h = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const rows = [];
  const period = formatPeriod(ev.started_at, ev.ended_at);
  rows.push(['開催日時', period ? `${period} (日本時間)` : '未定']);
  rows.push(['開催地', locationLabel(ev.assignment ?? assignEvent(ev))]);
  if (ev.place) rows.push(['会場', ev.place]);
  if (ev.address) rows.push(['住所', ev.address]);
  if (ev.accepted !== null && ev.accepted !== undefined) {
    rows.push(['参加者', ev.limit ? `${ev.accepted} / ${ev.limit} 人` : `${ev.accepted} 人`]);
  }
  if (ev.group?.title) rows.push(['グループ', ev.group.title]);

  let html = '';
  if (ev.catch) html += `<p>${h(ev.catch)}</p>`;
  html += `<ul>${rows.map(([k, v]) => `<li>${h(k)}: ${h(v)}</li>`).join('')}</ul>`;
  if (ev.summary) html += `<p>${h(ev.summary)}</p>`;
  return html;
}

function renderItem(ev) {
  const lines = [
    '    <item>',
    `      <title>${escapeXml(ev.title)}</title>`,
    `      <link>${escapeXml(ev.url)}</link>`,
    `      <guid isPermaLink="true">${escapeXml(ev.url)}</guid>`,
  ];
  const pub = toRfc822(eventDate(ev));
  if (pub) lines.push(`      <pubDate>${pub}</pubDate>`);
  const a = ev.assignment ?? assignEvent(ev);
  if (a.prefecture) lines.push(`      <category>${escapeXml(BY_SLUG.get(a.prefecture).name)}</category>`);
  if (a.online) lines.push('      <category>オンライン</category>');
  lines.push(`      <description>${escapeXml(itemDescriptionHtml(ev))}</description>`);
  lines.push('    </item>');
  return lines.join('\n');
}

/**
 * @param {{ slug: string, name: string, title: string }} def
 * @param {any[]} items
 * @param {{ siteUrl: string, lastBuildDate: string|null }} opts
 */
export function renderFeed(def, items, opts) {
  const siteUrl = opts.siteUrl.endsWith('/') ? opts.siteUrl : `${opts.siteUrl}/`;
  const selfUrl = `${siteUrl}feeds/${def.slug}.xml`;
  const description = def.slug === 'all'
    ? 'connpass に新しく公開されたイベント (全国)'
    : def.slug === 'online'
      ? 'connpass に新しく公開されたオンライン開催のイベント'
      : `connpass に新しく公開された${def.name}で開催されるイベント`;
  const lastBuild = toRfc822(opts.lastBuildDate);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(def.title)}</title>`,
    `    <link>${escapeXml(siteUrl)}</link>`,
    `    <description>${escapeXml(description)}</description>`,
    '    <language>ja</language>',
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml"/>`,
    ...(lastBuild ? [`    <lastBuildDate>${lastBuild}</lastBuildDate>`] : []),
    '    <generator>connpass-rss</generator>',
    '    <ttl>180</ttl>',
    ...items.map(renderItem),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
