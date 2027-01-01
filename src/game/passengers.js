// 乘客的身分和上車時說的話，由上車和下車的地點決定。只影響外觀和對話，不影響車資、評價和派客。
const PLACE = [
  ['clinic', /醫院|診所|衛生所|分院/], ['school', /國小|實小|幼兒園/], ['campus', /國中|高中|中學|高工|高職|工商|家商|大學|學院|學校/],
  ['station', /車站|轉運站|機場/], ['market', /市場|百貨|商場|廣場|超市/], ['night', /夜市/], ['police', /派出所|分局|駐在所|警察|消防/],
  ['office', /公所|郵局|園區|中心|戶政|地政|法院|區公所/], ['book', /圖書館/], ['sight', /古堡|博物館|美術館|文物館|紀念館|故事館|老街|樓$|文化|農場|樂園/],
  ['park', /公園|綠園|球場|運動|體育|游泳/], ['church', /教會|教堂|聖堂/], ['temple', /[宮廟寺殿府堂]$|精舍|壇$/],
];
export const placeOf = (name) => PLACE.find(([, test]) => test.test(name.replace(/[（(].*$/, '')))?.[0] ?? 'other';

// 去這個地方的人可能是誰
const WHO = {
  clinic: ['elder', 'elder', 'adult'], school: ['adult', 'shopper'], campus: ['student', 'student', 'office'], station: ['traveller', 'traveller', 'student', 'office'],
  market: ['shopper', 'shopper', 'elder'], night: ['traveller', 'student', 'adult'], police: ['adult', 'office'], office: ['office', 'office', 'adult'], book: ['student', 'adult'],
  sight: ['traveller'], park: ['elder', 'adult', 'student'], church: ['elder', 'adult', 'office'], temple: ['elder', 'shopper', 'traveller'], other: ['adult', 'office', 'shopper'],
};
const SAY = {
  clinic: ['我約了看診。', '我去看朋友。', '拿個藥而已。'], school: ['我去接小孩。', '今天有家長會。'], campus: ['等一下有課。', '我要去找老師。'],
  station: ['我要去搭火車。', '朋友在車站等我。'], market: ['我去買點東西。', '家裡沒菜了。'], night: ['肚子餓了。', '聽說那裡很好吃。'], police: ['我去辦點事。', '我東西掉了，去問問看。'],
  office: ['我去辦點事。', '我有一份文件要送。'], book: ['我要去還書。', '我去看書。'], sight: ['第一次來台南玩。', '聽說那裡很好拍照。'], park: ['我去走一走。', '出去透透氣。'],
  church: ['我跟朋友約在那裡。', '等一下有聚會。'], temple: ['我去拜拜。', '我去還願。'], other: ['我跟人約好了。', '我去找朋友。'],
};
const RAIN = { park: ['我跟人約在那裡。', '雨好大，還好有車。'] };

// n 是第幾位乘客，同一趟每次算出來都一樣
export function passengerOf(from, to, n, { wet = false } = {}) {
  let h = 2166136261 ^ n;
  for (const c of `${from}>${to}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const pick = (list, k) => list[((h >>> k) & 0xff) % list.length];
  const place = placeOf(to);
  // 剛從車站或市場出來的人，身上帶著行李或菜
  const start = placeOf(from);
  const kind = start === 'station' && (h & 3) ? 'traveller' : start === 'market' && (h & 1) ? 'shopper' : start === 'campus' && (h & 3) ? 'student' : pick(WHO[place], 8);
  return { kind, place, look: (h >>> 4) & 0xffff, say: pick((wet && RAIN[place]) || SAY[place], 16) };
}
