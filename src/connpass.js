// connpass API v2 クライアント。
//
// 無料プランの制限: 12 秒に 1 リクエスト、1 日 100 リクエストまで (キー単位)。
//  - 都道府県ごとには呼ばない。全国の新着 (order=3) を count=100 でページングし、
//    既知のイベントに到達したらその時点で打ち切る。1 回の実行で最大 MAX_PAGES_HARD_LIMIT ページ。
//  - リクエスト間は必ず MIN_INTERVAL_MS 以上空ける。
//  - 429 を含むエラー時はリトライせず即座に打ち切る (取得済みのページだけ使う)。
//
// API キーはヘッダーにだけ載せ、ログ・エラーメッセージ・戻り値には決して含めない。

export const API_ENDPOINT = 'https://connpass.com/api/v2/events/';
export const PAGE_SIZE = 100;
export const MIN_INTERVAL_MS = 12_500; // 12 秒 + 余裕
export const MAX_PAGES_HARD_LIMIT = 3;
export const REQUEST_TIMEOUT_MS = 30_000;
const USER_AGENT = 'connpass-rss (+https://github.com/niwanowa/connpass-rss)';

export class ConnpassError extends Error {
  /** @param {string} message @param {{ status?: number, rateLimited?: boolean }} [info] */
  constructor(message, info = {}) {
    super(message);
    this.name = 'ConnpassError';
    this.status = info.status;
    this.rateLimited = Boolean(info.rateLimited);
  }
}

/** 文字列から API キーを取り除く (多重防御。通常はそもそもキーを含むメッセージを作らない)。 */
export function redact(text, apiKey) {
  let s = String(text);
  if (apiKey && apiKey.length >= 4) s = s.split(apiKey).join('[REDACTED]');
  return s;
}

/**
 * リクエスト間隔を MIN_INTERVAL_MS 以上に保つ。
 * @param {{ now?: () => number, sleep?: (ms: number) => Promise<void>, intervalMs?: number }} [opts]
 */
export function createRateLimiter(opts = {}) {
  const now = opts.now ?? (() => performance.now());
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const interval = opts.intervalMs ?? MIN_INTERVAL_MS;
  let last = null;
  return {
    async wait() {
      if (last !== null) {
        const elapsed = now() - last;
        if (elapsed < interval) await sleep(interval - elapsed);
      }
      last = now();
    },
  };
}

/** @param {number} start 1 始まりのオフセット */
export function buildUrl(start) {
  const url = new URL(API_ENDPOINT);
  url.searchParams.set('order', '3'); // 新着順
  url.searchParams.set('count', String(PAGE_SIZE));
  url.searchParams.set('start', String(start));
  return url.toString();
}

/**
 * 1 ページ取得する。失敗時は ConnpassError を投げる (メッセージにキーやヘッダーを含めない)。
 * @param {string} apiKey
 * @param {number} start
 * @param {typeof fetch} fetchImpl
 */
async function fetchPage(apiKey, start, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(buildUrl(start), {
      method: 'GET',
      headers: { 'X-API-Key': apiKey, Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      redirect: 'error',
    });
  } catch (err) {
    // 例外オブジェクトはそのまま出さず、種類だけを伝える
    const kind = err?.name === 'TimeoutError' ? 'timeout' : 'network error';
    const code = err?.cause?.code ? ` (${String(err.cause.code)})` : '';
    throw new ConnpassError(redact(`request failed: ${kind}${code}`, apiKey));
  }
  if (res.status === 429) {
    throw new ConnpassError('rate limited by connpass (HTTP 429)', { status: 429, rateLimited: true });
  }
  if (!res.ok) {
    throw new ConnpassError(`unexpected HTTP status ${res.status}`, { status: res.status });
  }
  let body;
  try {
    body = await res.json();
  } catch {
    throw new ConnpassError('response is not valid JSON', { status: res.status });
  }
  if (!body || !Array.isArray(body.events)) {
    throw new ConnpassError('response has no events array', { status: res.status });
  }
  return body;
}

/**
 * 新着イベントを取得する。既知の ID を含むページに到達したら打ち切る。
 *
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {Set<number>} [opts.knownIds] 前回までに取得済みのイベント ID
 * @param {number} [opts.maxPages]
 * @param {typeof fetch} [opts.fetchImpl]
 * @param {{ wait: () => Promise<void> }} [opts.rateLimiter]
 * @param {(msg: string) => void} [opts.log]
 * @returns {Promise<{ events: any[], pages: number, stopReason: string, error: ConnpassError|null }>}
 */
export async function fetchNewEvents(opts) {
  const {
    apiKey,
    knownIds = new Set(),
    fetchImpl = globalThis.fetch,
    rateLimiter = createRateLimiter(),
    log = () => {},
  } = opts;
  if (!apiKey) throw new ConnpassError('CONNPASS_API_KEY is not set');
  const maxPages = Math.max(1, Math.min(opts.maxPages ?? MAX_PAGES_HARD_LIMIT, MAX_PAGES_HARD_LIMIT));

  const events = [];
  let pages = 0;
  let stopReason = 'max pages reached';
  let error = null;

  for (let page = 0; page < maxPages; page++) {
    const start = 1 + page * PAGE_SIZE;
    await rateLimiter.wait();
    log(`GET events order=3 count=${PAGE_SIZE} start=${start}`);
    let body;
    try {
      body = await fetchPage(apiKey, start, fetchImpl);
    } catch (err) {
      error = err instanceof ConnpassError ? err : new ConnpassError(redact(`unexpected error: ${err?.name ?? 'Error'}`, apiKey));
      stopReason = `error: ${error.message}`;
      break; // リトライしない
    }
    pages++;
    events.push(...body.events);
    log(`  -> ${body.events.length} events (results_available=${body.results_available ?? '?'})`);

    if (body.events.length < PAGE_SIZE) {
      stopReason = 'no more results';
      break;
    }
    if (body.events.some((e) => knownIds.has(e.id))) {
      stopReason = 'reached already-known events';
      break;
    }
  }
  return { events, pages, stopReason, error };
}
