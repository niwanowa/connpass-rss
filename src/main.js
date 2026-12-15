#!/usr/bin/env node
// 使い方:
//   CONNPASS_API_KEY=... node src/main.js --state state-branch/state.json --out _site --site-url https://<user>.github.io/connpass-rss/
//
// オプション:
//   --state <path>      状態ファイル (既定: .local/state.json)
//   --out <dir>         サイトの出力先 (既定: _site)
//   --site-url <url>    公開 URL (既定: 環境変数 SITE_URL)
//   --max-pages <n>     1 回の実行で取得する最大ページ数 (1〜3、既定 3)
//   --no-fetch          API を呼ばず、状態ファイルからサイトだけ再生成する
//   --fixture <file>    API の代わりに JSON ファイルを 1 ページ分のレスポンスとして使う (オフライン確認用)
//
// GITHUB_OUTPUT があれば result=updated | fetch_failed を書き出す。
//   updated      : 状態とサイトを更新した (状態をコミットしてデプロイしてよい)
//   fetch_failed : API から 1 ページも取得できなかった。状態もサイトも書き換えない
//                  (デプロイしないので、前回公開したフィードがそのまま残る)

import { appendFile, readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fetchNewEvents, redact, MAX_PAGES_HARD_LIMIT } from './connpass.js';
import { loadState, saveState, mergeEvents } from './state.js';
import { buildSite } from './site.js';

const DEFAULT_SITE_URL = 'https://niwanowa.github.io/connpass-rss/';

async function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function fixtureFetch(path) {
  return async () => {
    const text = await readFile(path, 'utf8');
    return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      state: { type: 'string', default: '.local/state.json' },
      out: { type: 'string', default: '_site' },
      'site-url': { type: 'string' },
      'max-pages': { type: 'string', default: String(MAX_PAGES_HARD_LIMIT) },
      'no-fetch': { type: 'boolean', default: false },
      fixture: { type: 'string' },
    },
  });
  const siteUrl = values['site-url'] || process.env.SITE_URL || DEFAULT_SITE_URL;
  const now = new Date();

  const state = await loadState(values.state);
  console.log(`state: ${state.events.length} events (last fetched: ${state.lastFetchedAt ?? 'never'})`);

  let next = state;
  if (!values['no-fetch']) {
    const apiKey = values.fixture ? 'fixture-dummy-key' : process.env.CONNPASS_API_KEY;
    if (!apiKey) {
      console.error('CONNPASS_API_KEY is not set');
      process.exitCode = 1;
      return;
    }
    const result = await fetchNewEvents({
      apiKey,
      knownIds: new Set(state.events.map((e) => e.id)),
      maxPages: Number(values['max-pages']) || MAX_PAGES_HARD_LIMIT,
      fetchImpl: values.fixture ? fixtureFetch(values.fixture) : undefined,
      rateLimiter: values.fixture ? { wait: async () => {} } : undefined,
      log: (m) => console.log(m),
    });
    console.log(`fetched ${result.events.length} events in ${result.pages} request(s); stopped: ${result.stopReason}`);

    if (result.pages === 0) {
      // 1 ページも取れなかった: 何も書き換えずに終了。デプロイもしない。
      console.log(`::warning::connpass API request failed (${redact(result.error?.message ?? 'unknown', apiKey)}). Keeping the previously published feeds.`);
      await setOutput('result', 'fetch_failed');
      return;
    }
    if (result.error) {
      console.log(`::warning::connpass API failed after ${result.pages} page(s) (${redact(result.error.message, apiKey)}). Using the pages fetched so far.`);
    }
    const merged = mergeEvents(state, result.events, now);
    console.log(`new events: ${merged.added}, events in state: ${merged.state.events.length}`);
    next = merged.state;
  }

  if (next.events.length === 0) {
    // 空のフィードを公開しない
    console.error('no events at all; refusing to build empty feeds');
    process.exitCode = 1;
    return;
  }

  if (!values['no-fetch']) await saveState(values.state, next);
  const counts = await buildSite(next, { outDir: values.out, siteUrl });
  console.log(`wrote ${counts.size} feeds to ${values.out}/feeds (all=${counts.get('all')}, online=${counts.get('online')}, tokyo=${counts.get('tokyo')})`);
  await setOutput('result', 'updated');
}

main().catch((err) => {
  // スタックトレースやオブジェクトのダンプは出さない (念のためキーも伏せる)
  console.error(`error: ${redact(err?.message ?? String(err), process.env.CONNPASS_API_KEY)}`);
  process.exitCode = 1;
});
