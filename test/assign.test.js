import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignEvent, detectPrefecture, normalizeAddress } from '../src/assign.js';
import { PREFECTURES, CITY_HINTS } from '../src/prefectures.js';

const slugOf = (s) => detectPrefecture(s)?.slug ?? null;

test('47 都道府県が揃っていて slug が一意', () => {
  assert.equal(PREFECTURES.length, 47);
  assert.equal(new Set(PREFECTURES.map((p) => p.slug)).size, 47);
  assert.equal(new Set(PREFECTURES.map((p) => p.name)).size, 47);
  for (const p of PREFECTURES) assert.match(p.slug, /^[a-z]+$/);
  assert.ok(!PREFECTURES.some((p) => p.slug === 'all' || p.slug === 'online'));
});

test('全都道府県: フル表記で始まる住所はその都道府県になる', () => {
  for (const p of PREFECTURES) {
    assert.equal(slugOf(`${p.name}某市1-2-3`), p.slug, p.name);
    assert.equal(slugOf(`〒100-0001 ${p.name}某市1-2-3`), p.slug, `郵便番号付き ${p.name}`);
  }
});

test('全都道府県: 「県庁所在地 + 市」形式の略称でも判定できる', () => {
  for (const p of PREFECTURES) {
    if (p.slug === 'hokkaido') continue;
    assert.equal(slugOf(`${p.short} 某所`), p.slug, `${p.short} + 空白`);
  }
});

test('東京都と京都府を取り違えない', () => {
  assert.equal(slugOf('東京都府中市宮西町2-24'), 'tokyo'); // 「京都府」を含む
  assert.equal(slugOf('東京都港区'), 'tokyo');
  assert.equal(slugOf('京都府京都市中京区'), 'kyoto');
  assert.equal(slugOf('京都市下京区烏丸通'), 'kyoto');
  assert.equal(slugOf('東京 渋谷'), 'tokyo');
  assert.equal(slugOf('京都 四条烏丸'), 'kyoto');
});

test('都道府県名を省いた住所は主要な市区名から判定する', () => {
  assert.equal(slugOf('渋谷区道玄坂1-2-3'), 'tokyo');
  assert.equal(slugOf('千代田区丸の内1-1'), 'tokyo');
  assert.equal(slugOf('横浜市西区みなとみらい2-2-1'), 'kanagawa');
  assert.equal(slugOf('大阪市北区梅田3-1-3'), 'osaka');
  assert.equal(slugOf('名古屋市中村区名駅1-1-4'), 'aichi');
  assert.equal(slugOf('福岡市博多区博多駅中央街'), 'fukuoka');
  assert.equal(slugOf('札幌市中央区北1条西2丁目'), 'hokkaido');
  assert.equal(slugOf('仙台市青葉区'), 'miyagi');
  assert.equal(slugOf('さいたま市大宮区'), 'saitama');
  assert.equal(slugOf('神戸市中央区'), 'hyogo');
});

test('他県と紛らわしい地名で誤判定しない', () => {
  // 大阪市福島区 (福島県ではない)
  assert.equal(slugOf('福島区福島1-1-1'), null);
  assert.equal(slugOf('大阪府大阪市福島区福島1-1-1'), 'osaka');
  // 仙台市宮城野区 (宮城県で正しいが、略称一致ではなく「宮城野」で止まらないこと)
  assert.equal(slugOf('宮城野区榴岡'), null);
  assert.equal(slugOf('宮城県仙台市宮城野区榴岡'), 'miyagi');
  // 都道府県名が無く、複数県にある区名 (中央区・港区・北区) は判定しない
  assert.equal(slugOf('中央区銀座1-1'), null);
  assert.equal(slugOf('港区六本木'), null);
  // 埼玉県東松山市 (愛媛県松山市ではない)
  assert.equal(slugOf('東松山市'), null);
  assert.equal(slugOf('埼玉県東松山市'), 'saitama');
  // 建物名・大学名に別の都道府県名が含まれる
  assert.equal(slugOf('神奈川県横浜市都筑区 東京都市大学'), 'kanagawa');
  assert.equal(slugOf('横浜市都筑区牛久保西3-3-1 東京都市大学'), 'kanagawa');
  assert.equal(slugOf('大阪府大阪市北区 東京建物梅田ビル'), 'osaka');
});

test('住所の途中に都道府県名がある場合は最初に現れたものを使う', () => {
  assert.equal(slugOf('会場: 愛知県名古屋市中区'), 'aichi');
  assert.equal(slugOf('日本、〒150-0002 東京都渋谷区渋谷2-21-1'), 'tokyo');
  assert.equal(slugOf('Japan, 〒530-0011 大阪府大阪市北区'), 'osaka');
});

test('全角英数字・全角スペースを正規化する', () => {
  assert.equal(normalizeAddress('〒１５０－０００２　東京都渋谷区'), '東京都渋谷区');
  assert.equal(slugOf('〒１５０－０００２　東京都渋谷区'), 'tokyo');
});

test('英語表記の住所', () => {
  assert.equal(slugOf('2-21-1 Shibuya, Shibuya-ku, Tokyo 150-0002, Japan'), 'tokyo');
  assert.equal(slugOf('Umeda, Kita-ku, Osaka-shi, Osaka'), 'osaka');
  assert.equal(slugOf('Kobe, Hyōgo'), 'hyogo');
  assert.equal(slugOf('Sagamihara'), null); // "Saga" の部分一致はしない
  assert.equal(slugOf('Narashino'), null); // "Nara" の部分一致はしない
  assert.equal(slugOf('No. 7, Section 5, Xinyi Rd, Taipei, Taiwan'), null);
});

test('判定できない・空の入力は null', () => {
  assert.equal(slugOf(''), null);
  assert.equal(slugOf(null), null);
  assert.equal(slugOf(undefined), null);
  assert.equal(slugOf('未定'), null);
  assert.equal(slugOf('調整中'), null);
});

test('CITY_HINTS の市区名はすべて一意', () => {
  const names = CITY_HINTS.map(([c]) => c);
  assert.equal(new Set(names).size, names.length);
  for (const [, slug] of CITY_HINTS) assert.ok(PREFECTURES.some((p) => p.slug === slug), slug);
});

test('assignEvent: 物理会場', () => {
  assert.deepEqual(assignEvent({ address: '東京都渋谷区渋谷2-21-1', place: '渋谷ヒカリエ' }), {
    prefecture: 'tokyo', online: false, kind: 'physical',
  });
});

test('assignEvent: オンライン', () => {
  assert.deepEqual(assignEvent({ address: '', place: 'オンライン' }), { prefecture: null, online: true, kind: 'online' });
  assert.deepEqual(assignEvent({ address: '', place: '' }), { prefecture: null, online: true, kind: 'online' });
  assert.deepEqual(assignEvent({ address: null, place: null }), { prefecture: null, online: true, kind: 'online' });
  assert.deepEqual(assignEvent({}), { prefecture: null, online: true, kind: 'online' });
  assert.equal(assignEvent({ address: 'Zoom', place: '' }).kind, 'online');
  assert.equal(assignEvent({ address: '', place: 'Online (Google Meet)' }).kind, 'online');
  assert.equal(assignEvent({ address: '', place: 'ＯＮＬＩＮＥ' }).kind, 'online'); // 全角
  assert.equal(assignEvent({ address: 'https://discord.gg/xxxx', place: 'Discord' }).kind, 'online');
  assert.equal(assignEvent({ address: '', place: 'Microsoft Teams' }).kind, 'online');
});

test('assignEvent: ハイブリッドは都道府県とオンラインの両方', () => {
  assert.deepEqual(assignEvent({ address: '〒150-0002 東京都渋谷区渋谷2-21-1', place: '渋谷ヒカリエ (YouTube 配信あり)' }), {
    prefecture: 'tokyo', online: true, kind: 'hybrid',
  });
  assert.equal(assignEvent({ address: '大阪府大阪市北区', place: '会議室 + オンライン' }).kind, 'hybrid');
});

test('assignEvent: 住所が空なら会場名から判定する', () => {
  assert.deepEqual(assignEvent({ address: '', place: '福岡県福岡市 天神会議室' }), {
    prefecture: 'fukuoka', online: false, kind: 'physical',
  });
});

test('assignEvent: 判定できない住所は unknown (全国フィードのみ)', () => {
  assert.deepEqual(assignEvent({ address: 'No. 7, Xinyi Rd, Taipei, Taiwan', place: 'Taipei 101' }), {
    prefecture: null, online: false, kind: 'unknown',
  });
  assert.equal(assignEvent({ address: '', place: '未定' }).kind, 'unknown');
});

test('assignEvent: 文字列以外が来ても落ちない', () => {
  assert.doesNotThrow(() => assignEvent({ address: 123, place: { a: 1 } }));
  assert.equal(assignEvent({ address: 123, place: { a: 1 } }).kind, 'online');
});
