import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchNewEvents, createRateLimiter, buildUrl, redact, MIN_INTERVAL_MS, MAX_PAGES_HARD_LIMIT, PAGE_SIZE,
} from '../src/connpass.js';
import { makeEvent, makePage } from './fixtures/make-event.js';

const API_KEY = 'test-secret-key-0123456789';

/** 偽の fetch。呼び出しを記録し、用意したレスポンスを順に返す。 */
function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    const r = responses[calls.length - 1];
    if (!r) throw new Error('unexpected extra request');
    if (r instanceof Error) throw r;
    if (r.status && r.status !== 200) return new Response(r.body ?? 'error', { status: r.status });
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { impl, calls };
}

/** 仮想時計。sleep は時計を進めるだけ。 */
function fakeClock() {
  let t = 1000;
  const sleeps = [];
  return {
    now: () => t,
    sleep: async (ms) => { sleeps.push(ms); t += ms; },
    advance: (ms) => { t += ms; },
    sleeps,
  };
}

const ids = (from, n) => Array.from({ length: n }, (_, i) => from - i);
const fullPage = (from) => makePage(ids(from, PAGE_SIZE).map((id) => makeEvent(id)), { available: 1000 });

function collectLogs() {
  const lines = [];
  return { log: (m) => lines.push(m), lines };
}

test('buildUrl: 新着順・100 件・1 始まりのオフセット', () => {
  const u = new URL(buildUrl(101));
  assert.equal(u.origin + u.pathname, 'https://connpass.com/api/v2/events/');
  assert.equal(u.searchParams.get('order'), '3');
  assert.equal(u.searchParams.get('count'), '100');
  assert.equal(u.searchParams.get('start'), '101');
  assert.ok(!u.search.toLowerCase().includes('key'), 'API キーを URL に載せない');
});

test('API キーは X-API-Key ヘッダーで送り、URL やログには出さない', async () => {
  const { impl, calls } = fakeFetch([makePage([makeEvent(1)])]);
  const { log, lines } = collectLogs();
  const clock = fakeClock();
  await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(clock), log });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers['X-API-Key'], API_KEY);
  assert.ok(!calls[0].url.includes(API_KEY));
  assert.equal(calls[0].init.redirect, 'error', 'リダイレクト先にヘッダーを送らない');
  assert.ok(!lines.join('\n').includes(API_KEY));
});

test('リクエスト間隔は 12 秒以上空ける', async () => {
  const { impl } = fakeFetch([fullPage(1000), fullPage(900), fullPage(800)]);
  const clock = fakeClock();
  const times = [];
  const fetchImpl = async (...args) => { times.push(clock.now()); return impl(...args); };
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl, rateLimiter: createRateLimiter(clock) });
  assert.equal(res.pages, 3);
  assert.ok(MIN_INTERVAL_MS >= 12_000);
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i] - times[i - 1] >= 12_000, `gap ${times[i] - times[i - 1]}ms`);
  }
});

test('レートリミッター: 既に時間が経っていれば待たない', async () => {
  const clock = fakeClock();
  const rl = createRateLimiter(clock);
  await rl.wait();
  clock.advance(20_000);
  await rl.wait();
  assert.deepEqual(clock.sleeps, []);
  clock.advance(5_000);
  await rl.wait();
  assert.deepEqual(clock.sleeps, [MIN_INTERVAL_MS - 5_000]);
});

test('1 回の実行のページ数は上限 3 (maxPages に大きな値を渡しても)', async () => {
  const { impl, calls } = fakeFetch([fullPage(1000), fullPage(900), fullPage(800), fullPage(700), fullPage(600)]);
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, maxPages: 50, rateLimiter: createRateLimiter(fakeClock()) });
  assert.equal(MAX_PAGES_HARD_LIMIT, 3);
  assert.equal(calls.length, 3);
  assert.equal(res.events.length, 300);
  assert.equal(res.stopReason, 'max pages reached');
  assert.deepEqual(calls.map((c) => new URL(c.url).searchParams.get('start')), ['1', '101', '201']);
});

test('既知のイベントに到達したらページングを止める', async () => {
  const { impl, calls } = fakeFetch([fullPage(1000), fullPage(900), fullPage(800)]);
  const res = await fetchNewEvents({
    apiKey: API_KEY, fetchImpl: impl, knownIds: new Set([850]), rateLimiter: createRateLimiter(fakeClock()),
  });
  assert.equal(calls.length, 2);
  assert.equal(res.stopReason, 'reached already-known events');
});

test('最初のページで既知のイベントがあれば 1 リクエストで終わる', async () => {
  const { impl, calls } = fakeFetch([fullPage(1000)]);
  const res = await fetchNewEvents({
    apiKey: API_KEY, fetchImpl: impl, knownIds: new Set([999]), rateLimiter: createRateLimiter(fakeClock()),
  });
  assert.equal(calls.length, 1);
  assert.equal(res.pages, 1);
});

test('結果が 100 件未満なら次のページを取りに行かない', async () => {
  const { impl, calls } = fakeFetch([makePage([makeEvent(1), makeEvent(2)])]);
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(fakeClock()) });
  assert.equal(calls.length, 1);
  assert.equal(res.stopReason, 'no more results');
});

test('429 ではリトライせず即座に止め、取得済みのページは返す', async () => {
  const { impl, calls } = fakeFetch([fullPage(1000), { status: 429 }, fullPage(800)]);
  const clock = fakeClock();
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(clock) });
  assert.equal(calls.length, 2);
  assert.equal(res.pages, 1);
  assert.equal(res.events.length, 100);
  assert.equal(res.error.status, 429);
  assert.equal(res.error.rateLimited, true);
  // 429 の後に追加の待機・リクエストをしていない
  assert.equal(clock.sleeps.length, 1);
});

test('最初のリクエストが 429 なら 0 ページ (呼び出し側は公開済みフィードを維持する)', async () => {
  const { impl, calls } = fakeFetch([{ status: 429 }]);
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(fakeClock()) });
  assert.equal(calls.length, 1);
  assert.equal(res.pages, 0);
  assert.deepEqual(res.events, []);
  assert.ok(res.error);
});

test('401 / 500 / 不正な JSON / events が無いレスポンスはエラーとして止める', async () => {
  for (const bad of [{ status: 401 }, { status: 500 }, { status: 503 }]) {
    const { impl, calls } = fakeFetch([bad]);
    const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(fakeClock()) });
    assert.equal(calls.length, 1);
    assert.equal(res.pages, 0);
    assert.match(res.error.message, new RegExp(`HTTP status ${bad.status}`));
  }
  const notJson = async () => new Response('<html>maintenance</html>', { status: 200 });
  let res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: notJson, rateLimiter: createRateLimiter(fakeClock()) });
  assert.equal(res.pages, 0);
  assert.match(res.error.message, /not valid JSON/);

  const { impl } = fakeFetch([{ message: 'unexpected' }]);
  res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(fakeClock()) });
  assert.equal(res.pages, 0);
  assert.match(res.error.message, /no events array/);
});

test('ネットワークエラーのメッセージにキーやヘッダーを含めない', async () => {
  // 最悪ケース: 例外メッセージにリクエスト内容が丸ごと入っている
  const leaky = new Error(`connect failed; headers={"X-API-Key":"${API_KEY}"}`);
  leaky.cause = { code: 'ECONNRESET' };
  const { impl } = fakeFetch([leaky]);
  const { log, lines } = collectLogs();
  const res = await fetchNewEvents({ apiKey: API_KEY, fetchImpl: impl, rateLimiter: createRateLimiter(fakeClock()), log });
  assert.equal(res.pages, 0);
  assert.match(res.error.message, /network error \(ECONNRESET\)/);
  assert.ok(!res.error.message.includes(API_KEY));
  assert.ok(!JSON.stringify(res).includes(API_KEY));
  assert.ok(!lines.join('\n').includes(API_KEY));
});

test('キー未設定なら API を呼ばない', async () => {
  const { impl, calls } = fakeFetch([]);
  await assert.rejects(fetchNewEvents({ apiKey: '', fetchImpl: impl }), /CONNPASS_API_KEY is not set/);
  assert.equal(calls.length, 0);
});

test('redact はキーを伏せる', () => {
  assert.equal(redact(`a ${API_KEY} b ${API_KEY}`, API_KEY), 'a [REDACTED] b [REDACTED]');
  assert.equal(redact('nothing', undefined), 'nothing');
});
