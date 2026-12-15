// 47 都道府県のマスタデータ。
// slug はフィード名 (feeds/<slug>.xml) に使うローマ字表記。
// short は「都・道・府・県」を除いた表記 (北海道はそのまま)。

/** @typedef {{ code: number, slug: string, name: string, short: string, en: string, region: string }} Prefecture */

/** @type {Prefecture[]} */
export const PREFECTURES = [
  { code: 1, slug: 'hokkaido', name: '北海道', short: '北海道', en: 'Hokkaido', region: '北海道・東北' },
  { code: 2, slug: 'aomori', name: '青森県', short: '青森', en: 'Aomori', region: '北海道・東北' },
  { code: 3, slug: 'iwate', name: '岩手県', short: '岩手', en: 'Iwate', region: '北海道・東北' },
  { code: 4, slug: 'miyagi', name: '宮城県', short: '宮城', en: 'Miyagi', region: '北海道・東北' },
  { code: 5, slug: 'akita', name: '秋田県', short: '秋田', en: 'Akita', region: '北海道・東北' },
  { code: 6, slug: 'yamagata', name: '山形県', short: '山形', en: 'Yamagata', region: '北海道・東北' },
  { code: 7, slug: 'fukushima', name: '福島県', short: '福島', en: 'Fukushima', region: '北海道・東北' },
  { code: 8, slug: 'ibaraki', name: '茨城県', short: '茨城', en: 'Ibaraki', region: '関東' },
  { code: 9, slug: 'tochigi', name: '栃木県', short: '栃木', en: 'Tochigi', region: '関東' },
  { code: 10, slug: 'gunma', name: '群馬県', short: '群馬', en: 'Gunma', region: '関東' },
  { code: 11, slug: 'saitama', name: '埼玉県', short: '埼玉', en: 'Saitama', region: '関東' },
  { code: 12, slug: 'chiba', name: '千葉県', short: '千葉', en: 'Chiba', region: '関東' },
  { code: 13, slug: 'tokyo', name: '東京都', short: '東京', en: 'Tokyo', region: '関東' },
  { code: 14, slug: 'kanagawa', name: '神奈川県', short: '神奈川', en: 'Kanagawa', region: '関東' },
  { code: 15, slug: 'niigata', name: '新潟県', short: '新潟', en: 'Niigata', region: '中部' },
  { code: 16, slug: 'toyama', name: '富山県', short: '富山', en: 'Toyama', region: '中部' },
  { code: 17, slug: 'ishikawa', name: '石川県', short: '石川', en: 'Ishikawa', region: '中部' },
  { code: 18, slug: 'fukui', name: '福井県', short: '福井', en: 'Fukui', region: '中部' },
  { code: 19, slug: 'yamanashi', name: '山梨県', short: '山梨', en: 'Yamanashi', region: '中部' },
  { code: 20, slug: 'nagano', name: '長野県', short: '長野', en: 'Nagano', region: '中部' },
  { code: 21, slug: 'gifu', name: '岐阜県', short: '岐阜', en: 'Gifu', region: '中部' },
  { code: 22, slug: 'shizuoka', name: '静岡県', short: '静岡', en: 'Shizuoka', region: '中部' },
  { code: 23, slug: 'aichi', name: '愛知県', short: '愛知', en: 'Aichi', region: '中部' },
  { code: 24, slug: 'mie', name: '三重県', short: '三重', en: 'Mie', region: '近畿' },
  { code: 25, slug: 'shiga', name: '滋賀県', short: '滋賀', en: 'Shiga', region: '近畿' },
  { code: 26, slug: 'kyoto', name: '京都府', short: '京都', en: 'Kyoto', region: '近畿' },
  { code: 27, slug: 'osaka', name: '大阪府', short: '大阪', en: 'Osaka', region: '近畿' },
  { code: 28, slug: 'hyogo', name: '兵庫県', short: '兵庫', en: 'Hyogo', region: '近畿' },
  { code: 29, slug: 'nara', name: '奈良県', short: '奈良', en: 'Nara', region: '近畿' },
  { code: 30, slug: 'wakayama', name: '和歌山県', short: '和歌山', en: 'Wakayama', region: '近畿' },
  { code: 31, slug: 'tottori', name: '鳥取県', short: '鳥取', en: 'Tottori', region: '中国' },
  { code: 32, slug: 'shimane', name: '島根県', short: '島根', en: 'Shimane', region: '中国' },
  { code: 33, slug: 'okayama', name: '岡山県', short: '岡山', en: 'Okayama', region: '中国' },
  { code: 34, slug: 'hiroshima', name: '広島県', short: '広島', en: 'Hiroshima', region: '中国' },
  { code: 35, slug: 'yamaguchi', name: '山口県', short: '山口', en: 'Yamaguchi', region: '中国' },
  { code: 36, slug: 'tokushima', name: '徳島県', short: '徳島', en: 'Tokushima', region: '四国' },
  { code: 37, slug: 'kagawa', name: '香川県', short: '香川', en: 'Kagawa', region: '四国' },
  { code: 38, slug: 'ehime', name: '愛媛県', short: '愛媛', en: 'Ehime', region: '四国' },
  { code: 39, slug: 'kochi', name: '高知県', short: '高知', en: 'Kochi', region: '四国' },
  { code: 40, slug: 'fukuoka', name: '福岡県', short: '福岡', en: 'Fukuoka', region: '九州・沖縄' },
  { code: 41, slug: 'saga', name: '佐賀県', short: '佐賀', en: 'Saga', region: '九州・沖縄' },
  { code: 42, slug: 'nagasaki', name: '長崎県', short: '長崎', en: 'Nagasaki', region: '九州・沖縄' },
  { code: 43, slug: 'kumamoto', name: '熊本県', short: '熊本', en: 'Kumamoto', region: '九州・沖縄' },
  { code: 44, slug: 'oita', name: '大分県', short: '大分', en: 'Oita', region: '九州・沖縄' },
  { code: 45, slug: 'miyazaki', name: '宮崎県', short: '宮崎', en: 'Miyazaki', region: '九州・沖縄' },
  { code: 46, slug: 'kagoshima', name: '鹿児島県', short: '鹿児島', en: 'Kagoshima', region: '九州・沖縄' },
  { code: 47, slug: 'okinawa', name: '沖縄県', short: '沖縄', en: 'Okinawa', region: '九州・沖縄' },
];

export const REGIONS = ['北海道・東北', '関東', '中部', '近畿', '中国', '四国', '九州・沖縄'];

/** @type {Map<string, Prefecture>} */
export const BY_SLUG = new Map(PREFECTURES.map((p) => [p.slug, p]));

// 都道府県名が書かれていない住所 (「渋谷区道玄坂…」「横浜市西区…」など) のための補助表。
// 住所の「先頭」に現れた場合だけ使う (文中の一致は誤判定が多いため)。
// 他県に同名の市区町村がある名前 (中央区・港区・北区・府中市・伊達市など) は入れないこと。
/** @type {Array<[string, string]>} [市区名, slug] */
export const CITY_HINTS = [
  // 東京 23 区のうち、他の政令市に同名の区がないもの
  ...[
    '千代田区', '新宿区', '文京区', '台東区', '墨田区', '江東区', '品川区', '目黒区', '大田区',
    '世田谷区', '渋谷区', '中野区', '杉並区', '豊島区', '荒川区', '板橋区', '練馬区', '足立区',
    '葛飾区', '江戸川区',
  ].map((w) => [w, 'tokyo']),
  // 東京の主な市
  ['八王子市', 'tokyo'], ['立川市', 'tokyo'], ['武蔵野市', 'tokyo'], ['三鷹市', 'tokyo'],
  ['町田市', 'tokyo'], ['調布市', 'tokyo'], ['小金井市', 'tokyo'], ['国分寺市', 'tokyo'],
  // 政令指定都市 (都道府県名と同名の市は short 名の判定で拾えるが、明示しておく)
  ['札幌市', 'hokkaido'], ['仙台市', 'miyagi'], ['さいたま市', 'saitama'], ['千葉市', 'chiba'],
  ['横浜市', 'kanagawa'], ['川崎市', 'kanagawa'], ['相模原市', 'kanagawa'], ['新潟市', 'niigata'],
  ['静岡市', 'shizuoka'], ['浜松市', 'shizuoka'], ['名古屋市', 'aichi'], ['京都市', 'kyoto'],
  ['大阪市', 'osaka'], ['堺市', 'osaka'], ['神戸市', 'hyogo'], ['岡山市', 'okayama'],
  ['広島市', 'hiroshima'], ['北九州市', 'fukuoka'], ['福岡市', 'fukuoka'], ['熊本市', 'kumamoto'],
  // その他、IT 系イベントの多い主な市 (全国で一意な名前のみ)
  ['つくば市', 'ibaraki'], ['水戸市', 'ibaraki'], ['宇都宮市', 'tochigi'], ['前橋市', 'gunma'],
  ['高崎市', 'gunma'], ['船橋市', 'chiba'], ['柏市', 'chiba'], ['浦安市', 'chiba'],
  ['藤沢市', 'kanagawa'], ['鎌倉市', 'kanagawa'], ['甲府市', 'yamanashi'], ['金沢市', 'ishikawa'],
  ['松本市', 'nagano'], ['大津市', 'shiga'], ['姫路市', 'hyogo'], ['松江市', 'shimane'],
  ['高松市', 'kagawa'], ['松山市', 'ehime'], ['那覇市', 'okinawa'], ['盛岡市', 'iwate'],
];
