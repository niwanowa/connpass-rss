import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  renderFeed, groupEvents, feedDefinitions, escapeXml, toRfc822, formatJst, itemDescriptionHtml,
  MAX_ITEMS_PER_FEED, MAX_ITEMS_ALL_FEED,
} from '../src/rss.js';
import { mergeEvents, emptyState } from '../src/state.js';
import { renderIndex } from '../src/site.js';
import { PREFECTURES } from '../src/prefectures.js';
import { assertWellFormedXml, parseRss } from './helpers.js';
import { makeEvent } from './fixtures/make-event.js';

const NOW = new Date('2026-12-02T03:00:00Z');
const SITE = 'https://example.github.io/connpass-rss/';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/events-page1.json', import.meta.url), 'utf8'));

function stateFromFixture() {
  return mergeEvents(emptyState(), fixture.events, NOW).state;
}

function render(slug, state = stateFromFixture()) {
  const def = feedDefinitions().find((d) => d.slug === slug);
  const groups = groupEvents(state);
  return renderFeed(def, groups.get(slug), { siteUrl: SITE, lastBuildDate: state.lastFetchedAt });
}

test('フィード定義: 全国 + オンライン + 47 都道府県', () => {
  const defs = feedDefinitions();
  assert.equal(defs.length, 49);
  assert.deepEqual(defs.slice(0, 2).map((d) => d.slug), ['all', 'online']);
  assert.equal(new Set(defs.map((d) => d.slug)).size, 49);
});

test('フィクスチャの振り分け', () => {
  const g = groupEvents(stateFromFixture());
  const idsOf = (slug) => g.get(slug).map((e) => e.id);
  assert.deepEqual(idsOf('all'), [300008, 300007, 300006, 300005, 300004, 300003, 300002, 300001]);
  assert.deepEqual(idsOf('tokyo'), [300008]); // ハイブリッド
  assert.deepEqual(idsOf('online'), [300008, 300007]);
  assert.deepEqual(idsOf('osaka'), [300006]);
  assert.deepEqual(idsOf('kanagawa'), [300005]); // 東京都市大学 横浜キャンパス
  assert.deepEqual(idsOf('kyoto'), [300004]);
  assert.deepEqual(idsOf('hokkaido'), [300002]);
  assert.deepEqual(idsOf('okinawa'), [300001]);
  // 台北のイベントはどの都道府県にも入らず、全国フィードのみ
  for (const p of PREFECTURES) assert.ok(!idsOf(p.slug).includes(300003), p.slug);
  assert.ok(!idsOf('online').includes(300003));
});

test('全 49 フィードが整形式の RSS 2.0', () => {
  const state = stateFromFixture();
  for (const def of feedDefinitions()) {
    const xml = render(def.slug, state);
    assert.equal(assertWellFormedXml(xml), 'rss', def.slug);
    assert.match(xml, /<rss version="2.0" xmlns:atom="http:\/\/www.w3.org\/2005\/Atom">/);
    assert.ok(xml.includes(`<atom:link href="${SITE}feeds/${def.slug}.xml" rel="self" type="application/rss+xml"/>`));
    const rss = parseRss(xml);
    assert.ok(rss.title.includes(def.name), def.slug);
    assert.equal(rss.link, SITE);
    assert.ok(rss.description);
  }
});

test('アイテムの title / link / guid / pubDate / description', () => {
  const rss = parseRss(render('tokyo'));
  assert.equal(rss.title, 'connpass 新着イベント (東京都)');
  assert.equal(rss.lastBuildDate, 'Wed, 02 Dec 2026 03:00:00 GMT');
  assert.equal(rss.items.length, 1);
  const [item] = rss.items;
  assert.equal(item.title, 'Tokyo Engineers Meetup #42 <LT大会> & 懇親会');
  assert.equal(item.link, 'https://tokyo-eng.connpass.com/event/300008/');
  assert.equal(item.guid, 'https://tokyo-eng.connpass.com/event/300008/');
  assert.ok(item.guidIsPermaLink);
  // published_at 2026-12-02T09:30+09:00 = 00:30 UTC
  assert.equal(item.pubDate, 'Wed, 02 Dec 2026 00:30:00 GMT');
  assert.deepEqual(item.categories, ['東京都', 'オンライン']);

  const d = item.description; // RSS リーダーが解釈する HTML
  assert.ok(d.includes('<li>開催日時: 2026/12/15(火) 19:00 〜 21:30 (日本時間)</li>'), d);
  assert.ok(d.includes('<li>会場: 渋谷ヒカリエ 8F (YouTube 配信あり)</li>'));
  assert.ok(d.includes('<li>住所: 〒150-0002 東京都渋谷区渋谷2-21-1</li>'));
  assert.ok(d.includes('<li>開催地: 東京都 / オンライン</li>'));
  assert.ok(d.includes('<li>参加者: 12 / 50 人</li>'));
  assert.ok(d.includes('<li>グループ: Tokyo Engineers</li>'));
  assert.ok(d.includes('<p>渋谷で LT しませんか</p>'));
  // 説明文の HTML タグ・script はプレーンテキスト化されている
  assert.ok(!d.includes('<script'));
  assert.ok(!d.includes('alert(1)'));
  assert.ok(d.includes('概要 LT 大会です。&amp; 懇親会あり。'));
});

test('description: 複数日・終了日時なし・開始日時なし', () => {
  const multi = itemDescriptionHtml({ ...makeEvent(1, { started_at: '2026-12-12T10:00:00+09:00', ended_at: '2026-12-13T17:00:00+09:00' }), group: null });
  assert.ok(multi.includes('開催日時: 2026/12/12(土) 10:00 〜 2026/12/13(日) 17:00 (日本時間)'), multi);
  const noEnd = itemDescriptionHtml(makeEvent(2, { ended_at: null }));
  assert.ok(noEnd.includes('開催日時: 2026/12/15(火) 19:00 〜 (日本時間)'), noEnd);
  const noStart = itemDescriptionHtml(makeEvent(3, { started_at: null }));
  assert.ok(noStart.includes('開催日時: 未定'));
  const unknown = itemDescriptionHtml(makeEvent(4, { address: 'Taipei, Taiwan', place: 'Taipei 101' }));
  assert.ok(unknown.includes('開催地: 開催地不明'));
});

test('UTC 表記の日時も日本時間で表示する', () => {
  assert.equal(formatJst('2026-12-31T15:30:00Z'), '2027/01/01(金) 00:30');
  assert.equal(formatJst('not a date'), null);
  assert.equal(toRfc822('2026-12-02T09:30:00+09:00'), 'Wed, 02 Dec 2026 00:30:00 GMT');
  assert.equal(toRfc822(null), null);
});

test('XML エスケープと不正な制御文字の除去', () => {
  assert.equal(escapeXml('a&b<c>"d\'e'), 'a&amp;b&lt;c&gt;&quot;d&apos;e');
  assert.equal(escapeXml('bad\u0000\u0008\u001Fchars￾'), 'badchars');
  const state = mergeEvents(emptyState(), [makeEvent(1, { title: 'ctrl\u0003 & <b>', address: '東京都千代田区', catch: ']]> <![CDATA[' })], NOW).state;
  const xml = render('tokyo', state);
  assertWellFormedXml(xml);
  assert.equal(parseRss(xml).items[0].title, 'ctrl & <b>');
});

test('URL が無いイベントは connpass のイベント URL を guid にする', () => {
  const state = mergeEvents(emptyState(), [makeEvent(42, { url: null, address: '東京都新宿区' })], NOW).state;
  const [item] = parseRss(render('tokyo', state)).items;
  assert.equal(item.guid, 'https://connpass.com/event/42/');
});

test('アイテムは新しい順で、件数の上限を守る', () => {
  const events = [];
  for (let i = 0; i < 400; i++) {
    const published = new Date(NOW.getTime() - i * 60_000).toISOString();
    events.push(makeEvent(10_000 + i, { address: '東京都渋谷区', published_at: published, updated_at: published }));
  }
  const state = mergeEvents(emptyState(), events, NOW).state;
  const g = groupEvents(state);
  assert.equal(g.get('tokyo').length, MAX_ITEMS_PER_FEED);
  assert.equal(g.get('all').length, MAX_ITEMS_ALL_FEED);
  assert.equal(g.get('tokyo')[0].id, 10_000);
  const items = parseRss(render('tokyo', state)).items;
  const dates = items.map((i) => Date.parse(i.pubDate));
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
});

test('該当イベントが無い都道府県でも有効な空フィードになる', () => {
  const xml = render('tottori');
  assertWellFormedXml(xml);
  assert.equal(parseRss(xml).items.length, 0);
});

test('index.html に全フィードの URL と都道府県名が載る', () => {
  const html = renderIndex(groupEvents(stateFromFixture()), { siteUrl: SITE, lastFetchedAt: NOW.toISOString() });
  for (const p of PREFECTURES) {
    assert.ok(html.includes(`href="feeds/${p.slug}.xml">${p.name}</a>`), p.slug);
    assert.ok(html.includes(`${SITE}feeds/${p.slug}.xml`));
  }
  assert.ok(html.includes(`${SITE}feeds/all.xml`));
  assert.ok(html.includes(`${SITE}feeds/online.xml`));
  assert.ok(html.includes('<html lang="ja">'));
  assert.ok(html.includes('最終取得: 2026/12/02(水) 12:00 (日本時間)'));
});
