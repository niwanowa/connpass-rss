import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  emptyState, mergeEvents, loadState, saveState, excerpt, slimEvent, RETENTION_DAYS, MAX_STATE_EVENTS,
} from '../src/state.js';
import { makeEvent } from './fixtures/make-event.js';

const NOW = new Date('2026-12-02T03:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

test('実行をまたいでイベントが蓄積される', () => {
  const run1 = mergeEvents(emptyState(), [makeEvent(1), makeEvent(2)], NOW);
  assert.equal(run1.added, 2);
  const run2 = mergeEvents(run1.state, [makeEvent(3), makeEvent(2, { title: '更新後' })], new Date(NOW.getTime() + 3 * 3600_000));
  assert.equal(run2.added, 1);
  assert.deepEqual(run2.state.events.map((e) => e.id).sort(), [1, 2, 3]);
  const e2 = run2.state.events.find((e) => e.id === 2);
  assert.equal(e2.title, '更新後');
  assert.equal(e2.first_seen_at, NOW.toISOString(), 'first_seen_at は維持');
});

test(`${RETENTION_DAYS} 日より前に公開されたイベントは捨てる`, () => {
  const old = makeEvent(1, { published_at: new Date(NOW.getTime() - (RETENTION_DAYS + 1) * DAY).toISOString() });
  const recent = makeEvent(2, { published_at: new Date(NOW.getTime() - (RETENTION_DAYS - 1) * DAY).toISOString() });
  const { state } = mergeEvents(emptyState(), [old, recent], NOW);
  assert.deepEqual(state.events.map((e) => e.id), [2]);
});

test('published_at が無ければ updated_at、それも無ければ初回取得日時で保持期間を判定する', () => {
  const noPub = makeEvent(1, { published_at: null, updated_at: '2026-12-01T00:00:00Z' });
  const nothing = makeEvent(2, { published_at: undefined, updated_at: 'garbage' });
  const { state } = mergeEvents(emptyState(), [noPub, nothing], NOW);
  assert.deepEqual(state.events.map((e) => e.id).sort(), [1, 2]);
});

test('状態のイベント数には上限がある', () => {
  const events = Array.from({ length: MAX_STATE_EVENTS + 10 }, (_, i) => makeEvent(i + 1));
  const { state } = mergeEvents(emptyState(), events, NOW);
  assert.equal(state.events.length, MAX_STATE_EVENTS);
});

test('id が無い・不正な要素は無視する', () => {
  const { state } = mergeEvents(emptyState(), [null, {}, { id: 'x' }, makeEvent(5)], NOW);
  assert.deepEqual(state.events.map((e) => e.id), [5]);
});

test('slimEvent は必要なフィールドだけを残す (lat/lon の文字列は数値化)', () => {
  const s = slimEvent(makeEvent(1, { lat: '35.6', lon: '139.7', description: '<p>hello <b>world</b></p>' }), NOW.toISOString());
  assert.equal(s.lat, 35.6);
  assert.equal(s.lon, 139.7);
  assert.equal(s.summary, 'hello world');
  assert.ok(!('owner_nickname' in s));
  assert.ok(!('description' in s));
});

test('excerpt は長い説明を切り詰める', () => {
  const long = `<p>${'あ'.repeat(500)}</p>`;
  const e = excerpt(long);
  assert.equal(e.length, 201);
  assert.ok(e.endsWith('…'));
  assert.equal(excerpt(null), '');
});

test('loadState: ファイルが無ければ空、壊れていれば例外 (空で上書きしない)', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'connpass-rss-'));
  try {
    assert.deepEqual(await loadState(join(dir, 'missing.json')), emptyState());
    await writeFile(join(dir, 'broken.json'), '{ not json');
    await assert.rejects(loadState(join(dir, 'broken.json')));
    await writeFile(join(dir, 'wrong.json'), JSON.stringify({ version: 999, events: [] }));
    await assert.rejects(loadState(join(dir, 'wrong.json')), /unexpected format/);

    const { state } = mergeEvents(emptyState(), [makeEvent(1)], NOW);
    await saveState(join(dir, 'sub', 'state.json'), state);
    assert.deepEqual(await loadState(join(dir, 'sub', 'state.json')), state);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
