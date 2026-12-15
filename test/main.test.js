// src/main.js をオフライン (--fixture) で実行するエンドツーエンドのテスト。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertWellFormedXml, parseRss } from './helpers.js';

const run = promisify(execFile);
const MAIN = fileURLToPath(new URL('../src/main.js', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/events-page1.json', import.meta.url));
const SECRET = 'do-not-print-this-secret-123';

async function withTmp(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'connpass-rss-main-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function runMain(dir, args) {
  const output = join(dir, 'github_output');
  await writeFile(output, '');
  const res = await run(process.execPath, [MAIN, ...args], {
    env: { ...process.env, GITHUB_OUTPUT: output, CONNPASS_API_KEY: SECRET },
  });
  return { ...res, githubOutput: await readFile(output, 'utf8') };
}

const exists = (p) => stat(p).then(() => true, () => false);

test('フィクスチャから 49 フィードと index.html を生成し、状態を保存する', () => withTmp(async (dir) => {
  const state = join(dir, 'state.json');
  const out = join(dir, 'site');
  const res = await runMain(dir, ['--fixture', FIXTURE, '--state', state, '--out', out, '--site-url', 'https://example.test/x/']);
  assert.equal(res.githubOutput, 'result=updated\n');
  assert.ok(!(res.stdout + res.stderr).includes(SECRET));

  const feeds = (await readdir(join(out, 'feeds'))).sort();
  assert.equal(feeds.length, 49);
  assert.ok(feeds.includes('all.xml') && feeds.includes('online.xml') && feeds.includes('tokyo.xml'));
  for (const f of feeds) assertWellFormedXml(await readFile(join(out, 'feeds', f), 'utf8'));
  assert.equal(parseRss(await readFile(join(out, 'feeds', 'all.xml'), 'utf8')).items.length, 8);
  assert.ok(await exists(join(out, 'index.html')));

  const saved = JSON.parse(await readFile(state, 'utf8'));
  assert.equal(saved.events.length, 8);
  assert.ok(!JSON.stringify(saved).includes(SECRET));
}));

test('API 取得に失敗したら状態もサイトも書き換えず result=fetch_failed', () => withTmp(async (dir) => {
  const state = join(dir, 'state.json');
  const out = join(dir, 'site');
  // 1 回目: 正常に生成
  await runMain(dir, ['--fixture', FIXTURE, '--state', state, '--out', out]);
  const before = await readFile(state, 'utf8');
  await rm(out, { recursive: true });

  // 2 回目: 存在しないフィクスチャ = 取得失敗
  const res = await runMain(dir, ['--fixture', join(dir, 'nope.json'), '--state', state, '--out', out]);
  assert.equal(res.githubOutput, 'result=fetch_failed\n');
  assert.match(res.stdout, /::warning::/);
  assert.ok(!(res.stdout + res.stderr).includes(SECRET));
  assert.equal(await readFile(state, 'utf8'), before, '状態は変わらない');
  assert.ok(!(await exists(out)), 'サイトを生成しない (= デプロイされない)');
}));

test('状態が空で取得結果も空なら空フィードを作らずに失敗する', () => withTmp(async (dir) => {
  const empty = join(dir, 'empty.json');
  await writeFile(empty, JSON.stringify({ results_returned: 0, results_available: 0, results_start: 1, events: [] }));
  const out = join(dir, 'site');
  await assert.rejects(
    runMain(dir, ['--fixture', empty, '--state', join(dir, 'state.json'), '--out', out]),
    (err) => err.code === 1 && /refusing to build empty feeds/.test(err.stderr),
  );
  assert.ok(!(await exists(out)));
}));

test('壊れた状態ファイルでは何も生成せずに失敗する', () => withTmp(async (dir) => {
  const state = join(dir, 'state.json');
  await writeFile(state, '{ broken');
  const out = join(dir, 'site');
  await assert.rejects(
    runMain(dir, ['--fixture', FIXTURE, '--state', state, '--out', out]),
    (err) => err.code === 1 && !err.stderr.includes(SECRET),
  );
  assert.ok(!(await exists(out)));
  assert.equal(await readFile(state, 'utf8'), '{ broken');
}));
