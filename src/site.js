// フィードを書き出し、一覧ページ (index.html) を生成する。

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PREFECTURES, REGIONS } from './prefectures.js';
import { feedDefinitions, groupEvents, renderFeed, escapeXml, formatJst } from './rss.js';

const esc = escapeXml;

/**
 * @param {Map<string, any[]>} groups
 * @param {{ siteUrl: string, lastFetchedAt: string|null }} opts
 */
export function renderIndex(groups, opts) {
  const siteUrl = opts.siteUrl.endsWith('/') ? opts.siteUrl : `${opts.siteUrl}/`;
  const feedUrl = (slug) => `${siteUrl}feeds/${slug}.xml`;
  const row = (slug, name) => {
    const n = groups.get(slug)?.length ?? 0;
    return `<li><a href="feeds/${esc(slug)}.xml">${esc(name)}</a> <span class="count">${n} 件</span><br><code>${esc(feedUrl(slug))}</code></li>`;
  };
  const updated = opts.lastFetchedAt ? formatJst(opts.lastFetchedAt) : null;

  const regions = REGIONS.map((region) => {
    const prefs = PREFECTURES.filter((p) => p.region === region);
    return `<section>\n<h3>${esc(region)}</h3>\n<ul>\n${prefs.map((p) => row(p.slug, p.name)).join('\n')}\n</ul>\n</section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>connpass 都道府県別 新着 RSS</title>
<link rel="alternate" type="application/rss+xml" title="connpass 新着イベント (全国)" href="feeds/all.xml">
<style>
:root { color-scheme: light dark; --fg: #1d1d1f; --bg: #fff; --muted: #666; --accent: #d33a2c; --code: #f3f3f3; }
@media (prefers-color-scheme: dark) { :root { --fg: #e8e8e8; --bg: #161616; --muted: #9a9a9a; --accent: #ff7a6b; --code: #262626; } }
body { font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; color: var(--fg); background: var(--bg); max-width: 960px; margin: 0 auto; padding: 16px; line-height: 1.6; }
h1 { font-size: 1.5rem; }
a { color: var(--accent); font-weight: 600; }
ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 16px; }
li { padding: 4px 0; min-width: 0; }
code { font-size: 0.75rem; background: var(--code); padding: 1px 4px; border-radius: 3px; word-break: break-all; }
.count, .note { color: var(--muted); font-size: 0.85rem; }
</style>
</head>
<body>
<h1>connpass 都道府県別 新着イベント RSS</h1>
<p class="note">connpass に新しく公開されたイベントを開催地の都道府県ごとに配信する RSS 2.0 フィードです。${updated ? `最終取得: ${esc(updated)} (日本時間)` : ''}</p>
<h2>全国・オンライン</h2>
<ul>
${row('all', '全国 (すべてのイベント)')}
${row('online', 'オンライン')}
</ul>
<h2>都道府県別</h2>
${regions}
<p class="note">データ提供: <a href="https://connpass.com/">connpass</a>。開催地は住所から自動判定しているため、誤りがある場合があります。 / <a href="https://github.com/niwanowa/connpass-rss">ソースコード</a></p>
</body>
</html>
`;
}

/**
 * state から _site/ (index.html と feeds/*.xml) を書き出す。
 * @param {{ events: any[], lastFetchedAt: string|null }} state
 * @param {{ outDir: string, siteUrl: string }} opts
 * @returns {Promise<Map<string, number>>} slug → 件数
 */
export async function buildSite(state, opts) {
  const groups = groupEvents(state);
  const feedsDir = join(opts.outDir, 'feeds');
  await mkdir(feedsDir, { recursive: true });
  const counts = new Map();
  for (const def of feedDefinitions()) {
    const items = groups.get(def.slug);
    counts.set(def.slug, items.length);
    const xml = renderFeed(def, items, { siteUrl: opts.siteUrl, lastBuildDate: state.lastFetchedAt });
    await writeFile(join(feedsDir, `${def.slug}.xml`), xml, 'utf8');
  }
  await writeFile(join(opts.outDir, 'index.html'), renderIndex(groups, { siteUrl: opts.siteUrl, lastFetchedAt: state.lastFetchedAt }), 'utf8');
  return counts;
}
