// 街屋用到的貼圖：磁磚牆、鐵捲門與門窗、招牌、浪板、樹葉和鐵窗。全部用程式畫，店名都是虛構的。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { GLAZED, paintShop, TRADES } from './shopfronts.js';
import { noise, seeded } from './textures.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';

// 二丁掛磁磚牆：灰階明暗，顏色由每棟屋子自己決定。一張 1.2 公尺見方
export function tileWall(size) {
  return canvasTexture(size, size, (g) => {
    const random = seeded(61);
    const [cols, rows] = [5, 16];
    g.fillStyle = '#b4b2ae'; g.fillRect(0, 0, size, size);
    const [w, h] = [size / cols, size / rows];
    for (let y = 0; y < rows; y++) for (let x = -1; x < cols; x++) {
      const v = Math.round(226 + random() * 29);
      const px = (x + (y % 2) * 0.5) * w;
      g.fillStyle = `rgb(${v},${v},${v})`;
      for (const shift of x < 0 ? [0, size] : [0]) g.fillRect(px + shift + 1, y * h + 1, w - 2, h - 2);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(px + 1, y * h + 1, w - 2, 1);
    }
  });
}
// 水泥粉光牆：斑駁、雨水痕。一張 6 公尺見方
export function cement(size) {
  const n = noise(size, 6, 6, 62);
  return canvasTexture(size, size, (g) => {
    const image = g.createImageData(size, size);
    n.forEach((v, i) => { const c = 208 + (v - 0.5) * 72; image.data.set([c, c, c * 0.985, 255], i * 4); });
    g.putImageData(image, 0, 0);
    const random = seeded(63);
    // 水痕從不同高度開始、上下都淡出，超出底邊的接回頂端，牆上才不會有一條橫線
    for (let i = 0; i < 46; i++) {
      const [x, y, h, w] = [random() * size, random() * size, size * (0.2 + random() * 0.5), 2 + random() * size * 0.03];
      const dark = (random() * 0.14).toFixed(2);
      for (const shift of y + h > size ? [0, -size] : [0]) {
        const f = g.createLinearGradient(0, y + shift, 0, y + shift + h);
        f.addColorStop(0, 'rgba(52,50,46,0)'); f.addColorStop(0.14, `rgba(52,50,46,${dark})`); f.addColorStop(1, 'rgba(52,50,46,0)');
        g.fillStyle = f; g.fillRect(x, y + shift, w, h);
      }
    }
  });
}
// 浪板：直條起伏。一張 1 公尺寬
export function corrugated() {
  return canvasTexture(128, 128, (g) => {
    for (let x = 0; x < 128; x++) { const v = Math.round(178 + Math.sin((x / 128) * Math.PI * 12) * 58); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 128); }
    const random = seeded(64);
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(122,66,34,${(random() * 0.2).toFixed(2)})`; g.fillRect(random() * 128, random() * 128, 2 + random() * 7, 10 + random() * 50); }
  });
}

// 筒瓦：一道一道直的瓦壟，顏色由各屋頂自己決定。一張 0.9 公尺見方
export function rooftiles() {
  return canvasTexture(128, 128, (g) => {
    for (let x = 0; x < 128; x++) { const k = (x % 32) / 32; const v = Math.round(k < 0.62 ? 120 + Math.sin((k / 0.62) * Math.PI) * 130 : 92); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 128); }
    const random = seeded(65);
    for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) { g.fillStyle = 'rgba(20,16,12,.45)'; g.fillRect(x, y, 32, 3); g.fillStyle = `rgba(${random() < 0.5 ? '30,24,18' : '255,240,220'},${(random() * 0.16).toFixed(2)})`; g.fillRect(x, y, 32, 32); }
  });
}

// ---------- 門窗：8 欄 4 列。第 0 列是一樓，第 1 列是樓上，第 2、3 列是各行各業的店面 ----------
export const PANELS = { cols: 8, rows: 4, ground: { shutter: [0, 1, 2, 3], half: [4], shop: [5, 6], door: [7] }, upper: [0, 1, 2, 3, 4, 5], balcony: [6], small: [7] };
// 圖集座標：[左, 下, 右, 上]
export const panelCell = (row, col) => { const [x, y, m] = [col / PANELS.cols, 1 - (row + 1) / PANELS.rows, 0.003]; return [x + m, y + m / 2, x + 1 / PANELS.cols - m, y + 1 / PANELS.rows - m / 2]; };
export const tradeCell = (trade) => { const i = TRADES.indexOf(trade); return panelCell(2 + (i >> 3), i % 8); };
const S = 256; // 每格用 256 的座標畫，再縮放
function eachPanel(g, draw) {
  const k = g.canvas.width / PANELS.cols / S;
  for (let r = 0; r < PANELS.rows; r++) for (let c = 0; c < PANELS.cols; c++) { g.save(); g.scale(k, k); g.translate(c * S, r * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); draw(r, c); g.restore(); }
}
// 樓上窗戶的玻璃位置，給顏色和反光兩張圖共用
const GLASS = [[[14, 34, 110, 196], [132, 34, 110, 196]], [[14, 34, 110, 196], [132, 34, 110, 196]], [[14, 24, 72, 206], [92, 24, 72, 206], [170, 24, 72, 206]], [[14, 70, 110, 160], [132, 70, 110, 160], [14, 24, 228, 38]], [[14, 34, 110, 196], [132, 34, 110, 196]], [[14, 24, 228, 90], [14, 122, 110, 108], [132, 122, 110, 108]], [[24, 14, 98, 236], [134, 14, 98, 236]], [[20, 20, 216, 216]]];
export function panels(width) {
  const height = width / 2;
  const random = seeded(65);
  const map = canvasTexture(width, height, (g) => eachPanel(g, (row, c) => {
    if (row > 1) { paintShop(g, TRADES[(row - 2) * 8 + c]); return; }
    if (row === 1) {
      g.fillStyle = ['#a9adad', '#8f8778', '#5e6260', '#b9bbb6', '#6d5a48', '#a4a8a8', '#8c9090', '#a9adad'][c]; g.fillRect(0, 0, S, S);
      GLASS[c].forEach(([x, y, w, h], i) => {
        const f = g.createLinearGradient(0, y, 0, y + h);
        const tint = [['#7f9aa0', '#3e5257'], ['#7b8f86', '#3c4b45'], ['#869aa6', '#414f58'], ['#93a19a', '#4d5954']][(c + i) % 4];
        f.addColorStop(0, tint[0]); f.addColorStop(1, tint[1]);
        g.fillStyle = f; g.fillRect(x, y, w, h);
        if ((c + i) % 3 === 1) { g.fillStyle = ['#cbbfa4', '#b7c2c4', '#b98f7d'][c % 3]; g.fillRect(x, y, w, h * 0.7); g.fillStyle = 'rgba(0,0,0,.12)'; for (let k = 0; k < w; k += 14) g.fillRect(x + k, y, 5, h * 0.7); }
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, w, 5); g.fillRect(x, y, 4, h);
      });
      return;
    }
    if (c <= 4) { // 鐵捲門
      const [cr, cg, cb] = [[168, 172, 173], [178, 168, 146], [104, 134, 152], [128, 150, 132], [160, 164, 166]][c];
      const bottom = c === 4 ? 120 : S;
      g.fillStyle = '#16181a'; g.fillRect(0, 0, S, S);
      for (let y = 0; y < bottom; y += 9) { const v = 0.82 + random() * 0.1; g.fillStyle = `rgb(${cr * v},${cg * v},${cb * v})`; g.fillRect(0, y, S, 9); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, y + 1, S, 2); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y + 7, S, 2); }
      for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(96,58,34,${(random() * 0.3).toFixed(2)})`; g.fillRect(random() * S, bottom - 60 + random() * 40, 3 + random() * 16, 60); }
      g.fillStyle = 'rgba(40,42,44,.9)'; g.fillRect(0, bottom - 9, S, 9); g.fillRect(0, 0, 7, S); g.fillRect(S - 7, 0, 7, S); g.fillRect(0, 0, S, 16);
      if (c === 1) { g.fillStyle = '#e9e2c8'; g.fillRect(150, 110, 54, 72); g.fillStyle = '#a3342a'; g.font = `700 26px ${FONT}`; g.fillText('招租', 151, 154); }
      if (c === 4) { g.fillStyle = '#4a3f31'; g.fillRect(20, 190, 90, 66); g.fillStyle = '#6a4a35'; g.fillRect(140, 168, 76, 88); g.fillStyle = '#c9b37a'; g.fillRect(150, 136, 40, 8); }
      return;
    }
    if (c === 7) { // 不鏽鋼門加信箱
      g.fillStyle = '#7d7f7c'; g.fillRect(0, 0, S, S); g.fillStyle = '#8f9698'; g.fillRect(16, 18, 224, 238);
      g.fillStyle = '#676e71'; for (const x of [24, 134]) { g.fillRect(x, 28, 98, 96); g.fillRect(x, 134, 98, 112); }
      g.fillStyle = '#aab1b3'; for (let k = 0; k < 6; k++) for (const x of [32, 142]) { g.fillRect(x + k * 15, 32, 4, 88); g.fillRect(x + k * 15, 138, 4, 104); }
      return;
    }
    // 玻璃店面
    g.fillStyle = c === 5 ? '#3c4144' : '#6b5846'; g.fillRect(0, 0, S, S);
    const f = g.createLinearGradient(0, 20, 0, S); f.addColorStop(0, '#cfc7ac'); f.addColorStop(0.35, '#8d8672'); f.addColorStop(1, '#3b3933');
    for (const x of [10, 90, 170]) { g.fillStyle = f; g.fillRect(x, 18, 74, 228); }
    for (let i = 0; i < 26; i++) { g.fillStyle = ['#a5482f', '#d8c178', '#4f6d5a', '#e4dfd0', '#6d5136', '#35566d'][Math.floor(random() * 6)]; const x = 12 + random() * 218; g.fillRect(x, 104 + Math.floor(random() * 4) * 32, 8 + random() * 14, 20); }
    g.fillStyle = 'rgba(255,252,232,.85)'; for (const x of [24, 104, 184]) g.fillRect(x, 30, 46, 6);
    if (c === 6) { g.fillStyle = '#b5392b'; g.fillRect(12, 196, 232, 26); g.fillStyle = '#fff6dd'; g.font = `700 19px ${FONT}`; g.fillText('歡迎光臨　內有冷氣', 34, 216); }
  }), false);
  const shine = canvasTexture(width / 2, height / 2, (g) => eachPanel(g, (row, c) => {
    g.fillStyle = 'rgb(0,150,40)'; g.fillRect(0, 0, S, S);
    if (row > 1) { if (GLAZED.has(TRADES[(row - 2) * 8 + c])) { g.fillStyle = 'rgb(0,20,60)'; for (const x of [8, 134]) g.fillRect(x, 10, 112, 236); } }
    else if (row === 1) { g.fillStyle = 'rgb(0,24,190)'; for (const p of GLASS[c]) g.fillRect(...p); }
    else if (c === 5 || c === 6) { g.fillStyle = 'rgb(0,20,60)'; for (const x of [10, 90, 170]) g.fillRect(x, 18, 74, 228); }
    else g.fillStyle = 'rgb(0,120,110)';
  }), false);
  shine.colorSpace = THREE.NoColorSpace;
  return { map, shine };
}

// ---------- 招牌 ----------
// 圖集由上到下：直式 32 格、橫式 32 格，重複三次。店名都是虛構的，和真實店家無關
const TALL = ['禾日早餐', '鹿耳冰室', '青瓦麵館', '雲朵洗衣', '老榕滷味', '木棉理髮', '海風眼鏡', '星砂文具', '半月茶行', '紅磚鎖印', '小南風藥局', '豆芽補習班', '橘子通訊行', '石虎機車行', '風箏旅社', '藍雀水電',
  '松果牙醫', '晴耕書店', '麥穗烘焙', '水鹿影印', '竹影茶坊', '螢火照相', '浮雲按摩', '布穀鳥幼教', '金桔當舖', '月見民宿', '蘆葦針車行', '鳳蝶美髮', '南瓜車修車', '潮汐游泳', '白鶴中藥', '稻浪米行'];
const WIDE = ['古井邊碗粿', '晒鹽小吃部', '貓頭鷹五金百貨', '糖罐子甜品', '魚麟鮮魚湯', '竹蜻蜓玩具', '鳳凰影印輸出', '巷口桃花米糕', '芒果樹果菜行', '大鼓牛肉湯', '三輪車自行車行', '白鷺鷥便當', '紙飛機文具行', '銅鑼燒餅店', '月桃葉肉粽', '風鈴花花坊',
  '龍眼乾南北貨', '石獅子水果行', '蚵仔殼海產粥', '小板凳鍋燒意麵', '玻璃珠彈珠汽水', '燈塔電器行', '黑糖磚剉冰', '榕樹下古早味', '木屐街鞋行', '青蛙雨傘行', '花布窗簾家飾', '陀螺機車材料', '鐵馬站輪胎行', '蓮霧園青果', '算盤會計事務所', '搖椅寢具行'];
// 後面 32 個只用在地圖資料有標店家種類的地方
TALL.push('芒果超商', '夜鷹超商', '翡翠手搖飲', '珍珠貝茶飲', '鯨魚咖啡', '慢郵咖啡', '紙燈籠餐廳', '灶腳貓小館', '竹籬笆食堂', '太陽蛋早餐', '金角炸雞', '胖河馬漢堡', '小元寶水餃', '櫻花蝦壽司', '暖爐火鍋', '鐵牛牛排',
  '銀杏葉診所', '小草診所', '白貝殼牙醫', '蒲公英藥局', '蝸牛眼鏡', '鳳凰木銀行', '水牛銀行', '菜籃子超市', '向日葵超市', '織女服飾', '春分花坊', '四葉草彩券', '毛線球寵物', '傳聲筒通訊', '木芙蓉美容', '順風車保養');
WIDE.push('芒果超商 24H', '夜鷹超商 24H', '翡翠手搖飲', '珍珠貝茶飲', '鯨魚咖啡館', '慢郵咖啡館', '紙燈籠家常菜', '灶腳貓小館', '竹籬笆食堂', '太陽蛋早餐店', '金角炸雞', '胖河馬漢堡', '小元寶水餃館', '櫻花蝦壽司', '暖爐小火鍋', '鐵牛牛排館',
  '銀杏葉診所', '小草診所', '白貝殼牙醫診所', '蒲公英藥局', '蝸牛眼鏡行', '鳳凰木銀行', '布穀鳥幼兒園', '菜籃子超市', '雲朵自助洗衣', '織女服飾店', '麥穗烘焙坊', '四葉草彩券行', '毛線球寵物店', '傳聲筒手機行', '木芙蓉美髮', '順風車汽車保養');
// 再 32 個，一般街屋用，讓同一條街少一點重複
TALL.push('柚子刻印', '銀魚釣具', '蜜蜂蠟燭', '木瓜牛乳舖', '松鼠堅果', '麻雀雜貨', '琥珀鐘錶', '小雨傘店', '梅子蜜餞', '山羌登山社', '紙鶴婚紗', '蟬鳴樂器', '白兔裱框', '貝殼美甲', '蓮子冰坊', '楊桃湯舖',
  '大象搬家', '蒲扇涼席', '飛魚旅行社', '鐵釘木材行', '黃牛皮件', '蜻蜓窗簾', '杏仁茶店', '風車玩具', '海豚冷氣', '芋頭粿店', '陶甕酒坊', '百香果茶', '菜瓜布行', '彩虹油漆', '瓢蟲童裝', '雪人冷凍');
WIDE.push('浮水印名片印刷', '小蝌蚪童鞋', '竹筏海產店', '柿餅伯南北貨', '鉛筆盒文具', '海葵水族館', '銅鈴鐺鎖匙行', '菱角嫂肉圓', '麻糬姨點心舖', '齒輪伯機車行', '茄子燈飾', '桂竹筍麵攤', '線香伯香舖', '木蘭花苗園', '水車豆花', '石臼米漿店',
  '雞蛋花按摩', '北極星冷氣行', '老樟樹茶行', '鐵皮人五金', '蘿蔔糕早點', '小木屋傢俱', '黃槿粿舖', '鹽田鴨肉飯', '麒麟花園藝', '鋸子伯木工行', '花生糖老舖', '蝦米婆婆羹麵', '銀河網路站', '紅瓦厝古物', '魚丸伯湯店', '芭樂園果汁');
// 店家種類 → [直式的店名, 橫式的店名]
const KINDS = {
  store: '芒果超商 夜鷹超商|芒果超商_24H 夜鷹超商_24H', drinks: '翡翠手搖飲 珍珠貝茶飲 鹿耳冰室 半月茶行|翡翠手搖飲 珍珠貝茶飲 黑糖磚剉冰 糖罐子甜品', cafe: '鯨魚咖啡 慢郵咖啡|鯨魚咖啡館 慢郵咖啡館', breakfast: '太陽蛋早餐 禾日早餐|太陽蛋早餐店 銅鑼燒餅店',
  dumpling: '小元寶水餃|小元寶水餃館', noodle: '青瓦麵館|小板凳鍋燒意麵', fried: '金角炸雞|金角炸雞', burger: '胖河馬漢堡|胖河馬漢堡', japan: '櫻花蝦壽司|櫻花蝦壽司', hotpot: '暖爐火鍋|暖爐小火鍋', steak: '鐵牛牛排|鐵牛牛排館',
  meal: '紙燈籠餐廳 灶腳貓小館 竹籬笆食堂 老榕滷味|紙燈籠家常菜 灶腳貓小館 竹籬笆食堂 古井邊碗粿 晒鹽小吃部 大鼓牛肉湯 白鷺鷥便當 蚵仔殼海產粥 榕樹下古早味 魚麟鮮魚湯', bakery: '麥穗烘焙|麥穗烘焙坊', hair: '木棉理髮 鳳蝶美髮 木芙蓉美容|木芙蓉美髮',
  pharmacy: '蒲公英藥局 小南風藥局|蒲公英藥局', clinic: '銀杏葉診所 小草診所|銀杏葉診所 小草診所', dentist: '白貝殼牙醫 松果牙醫|白貝殼牙醫診所', glasses: '蝸牛眼鏡 海風眼鏡|蝸牛眼鏡行', bank: '鳳凰木銀行 水牛銀行|鳳凰木銀行', super: '菜籃子超市 向日葵超市|菜籃子超市', fruit: '稻浪米行|芒果樹果菜行 石獅子水果行 蓮霧園青果',
  clothes: '織女服飾|織女服飾店 木屐街鞋行', moto: '石虎機車行|陀螺機車材料 鐵馬站輪胎行', bike: '石虎機車行|三輪車自行車行', car: '順風車保養 南瓜車修車|順風車汽車保養', phone: '傳聲筒通訊 橘子通訊行|傳聲筒手機行 燈塔電器行', book: '星砂文具 晴耕書店 水鹿影印|紙飛機文具行 鳳凰影印輸出 竹蜻蜓玩具',
  home: '藍雀水電 紅磚鎖印|貓頭鷹五金百貨 搖椅寢具行 花布窗簾家飾', laundry: '雲朵洗衣|雲朵自助洗衣', flower: '春分花坊|風鈴花花坊', pet: '毛線球寵物|毛線球寵物店', kids: '布穀鳥幼教|布穀鳥幼兒園', lottery: '四葉草彩券|四葉草彩券行',
};
// 同一家店兩種招牌要同名：brands 是成對的 [直式, 橫式]，沒有的填 -1
export const SHOP_SIGNS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => { const [a, b] = v.split('|').map((s) => s.split(' ')); const same = (x, y) => x.slice(0, 2) === y.slice(0, 2); return [k, [...b.map((w) => [TALL.indexOf(a.find((n) => same(n, w))), WIDE.indexOf(w.replace('_', ' '))]), ...a.filter((n) => !b.some((w) => same(n, w))).map((n) => [TALL.indexOf(n), -1])]]; }));
const PAINT = [['#c22a20', '#fff3d2'], ['#f4c21e', '#8f1712'], ['#1f5b8f', '#ffffff'], ['#f5f1e6', '#b3231b'], ['#1d7a4e', '#fff7dc'], ['#e8742a', '#ffffff'], ['#f7f7f2', '#1f4f86'], ['#5d2a78', '#ffe88a']];
// 沒有店家資料的地方，從第一批和第三批裡面挑
const BLOCKS = 3;
export const SIGNS = { tall: TALL.length, wide: WIDE.length };
export const COMMON = Array.from({ length: 64 }, (_, i) => (i < 32 ? i : i + 32));
export const signName = (i, tall) => (tall ? TALL : WIDE)[i];
// 圖集座標：[左, 下, 右, 上]
export const tallCell = (i) => { const [c, r] = [i % 16, Math.floor(i / 16)]; const y = ((r >> 1) * 4 + (r % 2)) / (4 * BLOCKS); return [c / 16, 1 - y - 1 / (4 * BLOCKS), (c + 1) / 16, 1 - y]; };
export const wideCell = (i) => { const [c, r] = [i % 4, Math.floor(i / 4)]; const y = ((r >> 3) + 0.5 + (r % 8) / 16) / BLOCKS; return [c / 4, 1 - y - 1 / (16 * BLOCKS), (c + 1) / 4, 1 - y]; };
// 便利商店的招牌和色帶，自己配的顏色
export const STORE_PAINT = ['#0f7a80', '#ffe9a8'];
export function signs(width) {
  const k = width / 2048;
  return canvasTexture(width, width * BLOCKS, (g) => {
    g.scale(k, k);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    TALL.forEach((name, i) => {
      const [paper, ink] = name.includes('超商') ? STORE_PAINT : PAINT[(i * 3 + 1 + (i >> 4)) % 8];
      const [x, y] = [(i % 16) * 128, (Math.floor(i / 16) % 2) * 512 + (i >> 5) * 2048];
      g.fillStyle = paper; g.fillRect(x, y, 128, 512);
      g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 114, 498);
      const step = 476 / name.length;
      g.fillStyle = ink; g.font = `900 ${Math.min(100, step * 0.94)}px ${FONT}`;
      [...name].forEach((ch, n) => g.fillText(ch, x + 64, y + 258 + (n - (name.length - 1) / 2) * step));
    });
    WIDE.forEach((name, i) => {
      const [paper, ink] = name.includes('超商') ? STORE_PAINT : PAINT[(i * 5 + 2 + (i >> 3)) % 8];
      const [x, y] = [(i % 4) * 512, 1024 + (Math.floor(i / 4) % 8) * 128 + (i >> 5) * 2048];
      g.fillStyle = paper; g.fillRect(x, y, 512, 128);
      g.fillStyle = ink; g.fillRect(x, y + 116, 512, 6);
      g.font = `900 ${Math.min(80, 476 / name.length)}px ${FONT}`; g.fillText(name, x + 256, y + 50);
      g.font = `500 18px ${FONT}`; g.fillText('虛構店家　歡迎參觀', x + 256, y + 101);
    });
  }, false);
}

// 一簇樹葉，透明底
export function leaves() {
  return canvasTexture(256, 256, (g) => {
    const random = seeded(66);
    for (let i = 0; i < 330; i++) {
      const [a, r] = [random() * 7, Math.sqrt(random()) * 108];
      const v = 0.55 + random() * 0.6;
      g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(random() * 7);
      g.fillStyle = `rgb(${Math.round(98 * v)},${Math.round(116 * v)},${Math.round(68 * v)})`;
      g.beginPath(); g.ellipse(0, 0, 13, 5.5, 0, 0, 7); g.fill(); g.restore();
    }
  }, false);
}
// 鐵窗的欄杆，透明底
// 綠籬：密密的小葉子，深淺不一
export function hedge() {
  return canvasTexture(256, 256, (g) => {
    const random = seeded(97);
    g.fillStyle = '#7d8472'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const [x, y, v] = [random() * 256, random() * 256, 120 + random() * 135];
      g.fillStyle = `rgb(${v * 0.97},${v},${v * 0.9})`;
      for (const [dx, dy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) { g.beginPath(); g.ellipse(x + dx, y + dy, 5.5, 2.8, random() * 3.1, 0, 7); g.fill(); }
    }
  });
}
export function bars() {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = '#d6dadb';
    for (let x = 0; x <= 128; x += 16) g.fillRect(x - 2.5, 0, 5, 128);
    for (const y of [0, 42, 84, 124]) g.fillRect(0, y, 128, 5);
  });
}
