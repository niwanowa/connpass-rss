// テスト用の簡易 XML 整形式チェッカーと RSS パーサー (依存パッケージを増やさないため自前)。
// 対象は本ツールが出力する範囲の XML (宣言・要素・属性・テキスト・実体参照) に限る。

const NAME = '[A-Za-z_][\\w.:-]*';
const TOKEN = new RegExp(
  `<\\?xml[^?]*\\?>|<(/?)(${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*(/?)>|([^<]+)|(<)`,
  'gy',
);
const ENTITY = /&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g;

/** 整形式でなければ例外を投げる。ルート要素名を返す。 */
export function assertWellFormedXml(xml) {
  if (!xml.startsWith('<?xml')) throw new Error('missing XML declaration');
  const stack = [];
  let root = null;
  let pos = 0;
  while (pos < xml.length) {
    TOKEN.lastIndex = pos;
    const m = TOKEN.exec(xml);
    if (!m) throw new Error(`could not tokenize at ${pos}`);
    pos = TOKEN.lastIndex;
    const [, close, name, attrs, selfClose, text, stray] = m;
    if (stray) throw new Error(`unexpected "<" at ${m.index}: ${xml.slice(m.index, m.index + 40)}`);
    if (text !== undefined) {
      if (text.replace(ENTITY, '').includes('&')) throw new Error(`bad entity in text near: ${text.slice(0, 60)}`);
      if (stack.length === 0 && text.trim()) throw new Error('text outside root element');
      continue;
    }
    if (!name) continue; // XML 宣言
    if (attrs && attrs.replace(ENTITY, '').includes('&')) throw new Error(`bad entity in attributes of <${name}>`);
    if (close) {
      const open = stack.pop();
      if (open !== name) throw new Error(`mismatched </${name}> (open: ${open})`);
    } else {
      if (stack.length === 0) {
        if (root) throw new Error('multiple root elements');
        root = name;
      }
      if (!selfClose) stack.push(name);
    }
  }
  if (stack.length) throw new Error(`unclosed elements: ${stack.join(', ')}`);
  if (!root) throw new Error('no root element');
  return root;
}

export function unescapeXml(s) {
  return s
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

function child(block, tag) {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(block);
  return m ? unescapeXml(m[1]) : null;
}

/** 出力した RSS からチャンネル情報とアイテムを取り出す。 */
export function parseRss(xml) {
  const channelHead = xml.split('<item>')[0];
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, b]) => ({
    title: child(b, 'title'),
    link: child(b, 'link'),
    guid: child(b, 'guid'),
    guidIsPermaLink: /<guid isPermaLink="true">/.test(b),
    pubDate: child(b, 'pubDate'),
    description: child(b, 'description'),
    categories: [...b.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(([, c]) => unescapeXml(c)),
  }));
  return {
    title: child(channelHead, 'title'),
    link: child(channelHead, 'link'),
    description: child(channelHead, 'description'),
    lastBuildDate: child(channelHead, 'lastBuildDate'),
    items,
  };
}
