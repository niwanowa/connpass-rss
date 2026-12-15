// 実行をまたいでイベントを蓄積するための状態 (state.json)。
// GitHub Actions では `data` ブランチにコミットして持ち回る (README 参照)。

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

export const STATE_VERSION = 1;
export const RETENTION_DAYS = 30;
export const MAX_STATE_EVENTS = 5000;
const DESCRIPTION_EXCERPT_LENGTH = 200;

export function emptyState() {
  return { version: STATE_VERSION, lastFetchedAt: null, events: [] };
}

/**
 * ファイルが無ければ空の状態を返す。壊れている場合は例外 (空で上書きして公開しないため)。
 * @param {string} path
 */
export async function loadState(path) {
  let text;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return emptyState();
    throw err;
  }
  const data = JSON.parse(text);
  if (!data || data.version !== STATE_VERSION || !Array.isArray(data.events)) {
    throw new Error(`state file ${path} has an unexpected format`);
  }
  return data;
}

export async function saveState(path, state) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(state, null, 1)}\n`, 'utf8');
}

/** HTML の説明文から短いプレーンテキストの抜粋を作る。 */
export function excerpt(html, length = DESCRIPTION_EXCERPT_LENGTH) {
  if (typeof html !== 'string' || !html) return '';
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function str(v) {
  return typeof v === 'string' ? v : null;
}

function num(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/**
 * API のイベントから、フィード生成に必要なフィールドだけを取り出す。
 * @param {any} e API レスポンスの events[] の要素
 * @param {string} seenAt ISO 文字列
 */
export function slimEvent(e, seenAt) {
  return {
    id: e.id,
    title: str(e.title) ?? '(無題)',
    catch: str(e.catch) ?? '',
    summary: excerpt(e.description),
    url: str(e.url) ?? `https://connpass.com/event/${e.id}/`,
    started_at: str(e.started_at),
    ended_at: str(e.ended_at),
    published_at: str(e.published_at),
    updated_at: str(e.updated_at),
    place: str(e.place) ?? '',
    address: str(e.address) ?? '',
    lat: num(e.lat),
    lon: num(e.lon),
    accepted: num(e.accepted),
    waiting: num(e.waiting),
    limit: num(e.limit),
    hash_tag: str(e.hash_tag) ?? '',
    group: e.group && typeof e.group === 'object' ? { title: str(e.group.title) ?? '', url: str(e.group.url) ?? '' } : null,
    first_seen_at: seenAt,
  };
}

/** フィードの pubDate / 保持期間に使う日時 (公開日時 → 更新日時 → 初回取得日時)。 */
export function eventDate(ev) {
  for (const v of [ev.published_at, ev.updated_at, ev.first_seen_at]) {
    const t = v ? Date.parse(v) : NaN;
    if (Number.isFinite(t)) return t;
  }
  return 0;
}

/**
 * 取得したイベントを状態にマージし、古いものを捨てる。
 * 既知のイベントは内容を更新し、first_seen_at は維持する。
 * @param {ReturnType<typeof emptyState>} state
 * @param {any[]} fetched
 * @param {Date} now
 */
export function mergeEvents(state, fetched, now) {
  const seenAt = now.toISOString();
  const byId = new Map(state.events.map((e) => [e.id, e]));
  let added = 0;
  for (const raw of fetched) {
    if (!raw || !Number.isInteger(raw.id)) continue;
    const prev = byId.get(raw.id);
    const next = slimEvent(raw, prev?.first_seen_at ?? seenAt);
    if (!prev) added++;
    byId.set(raw.id, next);
  }

  const cutoff = now.getTime() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const events = [...byId.values()]
    .filter((e) => eventDate(e) >= cutoff)
    .sort((a, b) => eventDate(b) - eventDate(a) || b.id - a.id)
    .slice(0, MAX_STATE_EVENTS);

  return {
    state: { version: STATE_VERSION, lastFetchedAt: seenAt, events },
    added,
  };
}
