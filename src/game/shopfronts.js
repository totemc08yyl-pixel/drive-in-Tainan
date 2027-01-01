// 一樓店面看進去的樣子：十六款，依行業分。全部是畫出來的，沒有真實品牌。
import { seeded } from './textures.js';

const FONT = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
const S = 256;
export const TRADES = ['store', 'drinks', 'noodle', 'fry', 'drug', 'fruit', 'clothes', 'hair', 'moto', 'ware', 'bake', 'clinic', 'show', 'dry', 'wash', 'home'];
// 有玻璃門的款式，會反光；其他是整面打開的
export const GLAZED = new Set(['store', 'drug', 'clothes', 'hair', 'bake', 'clinic', 'show', 'wash', 'home']);
// 地圖資料的店家種類 → 款式
const KIND = { store: 'store', super: 'store', drinks: 'drinks', cafe: 'bake', breakfast: 'fry', dumpling: 'noodle', noodle: 'noodle', fried: 'fry', burger: 'fry', japan: 'noodle', hotpot: 'noodle', steak: 'noodle', meal: 'noodle', bakery: 'bake', hair: 'hair', pharmacy: 'drug', clinic: 'clinic', dentist: 'clinic', glasses: 'show', bank: 'clinic', fruit: 'fruit', clothes: 'clothes', moto: 'moto', bike: 'moto', car: 'moto', phone: 'show', book: 'show', home: 'ware', laundry: 'wash', flower: 'fruit', pet: 'store', kids: 'clinic', lottery: 'show' };
// 沒有標種類的，看店名裡的字。前面的先比
const WORDS = [['store', /超商|超市|寵物/], ['clinic', /牙醫|診所|銀行/], ['dry', /堅果/], ['drinks', /冰|飲|果汁|果茶|汽水|楊桃|牛乳|豆花|茶店|甜品/], ['bake', /烘焙|咖啡|蜜餞|點心|桃花/], ['fry', /早餐|燒餅|早點|炸雞|米漿|漢堡/], ['noodle', /麵|湯|粥|飯|粿|圓|粽|小吃|食堂|古早味|海產|水餃|羹|滷|便當|餐廳|小館|牛排|火鍋|壽司|家常/], ['drug', /藥|中藥/], ['fruit', /果|花坊|苗園|園藝|青果/],
  ['moto', /機車|修車|輪胎|自行車|針車|保養/], ['clothes', /服飾|鞋|童裝|皮件|婚紗|寢具|窗簾|登山/], ['hair', /髮|美甲|按摩|美容/], ['clinic', /補習|會計|幼|旅|民宿|當舖|游泳|搬家/], ['wash', /洗衣/], ['show', /眼鏡|通訊|手機|鐘錶|文具|書店|影印|照相|玩具|電器|燈飾|樂器|裱框|網路|刻印|名片|水族|冷氣|冷凍|彩券/], ['dry', /米行|南北貨|茶|酒|香|乾|蠟燭|老舖|雜貨|古物/], ['ware', /./]];
export const tradeOf = (name, kind) => KIND[kind] ?? (name ? WORDS.find(([, re]) => re.test(name))[0] : 'home');

export function paintShop(g, trade) {
  const random = seeded(301 + TRADES.indexOf(trade) * 17);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const say = (text, x, y, size, c, align = 'center') => { g.fillStyle = c; g.font = `800 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y); };
  const ball = (x, y, r, c, squash = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * squash, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.35 * squash, r * 0.35, r * 0.25, 0, 0, 7); g.fill(); };
  // 房間：後牆、天花板、地板和兩側牆，往裡面縮，看起來有深度
  const room = (wall, floor, ceiling, { side = 34, top = 34, low = 196 } = {}) => {
    box(0, 0, S, S, wall);
    const shape = (pts, c, shade) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.fillStyle = `rgba(0,0,0,${shade})`; g.fill(); };
    shape([[0, 0], [S, 0], [S - side, top], [side, top]], ceiling, 0.06);
    shape([[0, 0], [side, top], [side, low], [0, S]], wall, 0.22);
    shape([[S, 0], [S - side, top], [S - side, low], [S, S]], wall, 0.16);
    shape([[0, S], [S, S], [S - side, low], [side, low]], floor, 0.05);
    for (const x of [70, 150]) { box(x, 12, 44, 5, '#fffdf0'); }
    const f = g.createLinearGradient(0, low - 60, 0, low); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = f; g.fillRect(side, low - 60, S - side * 2, 60);
  };
  const shelf = (x, y, w, rows, gap, colors, back = '#d9d6cb') => {
    box(x, y, w, rows * gap, back);
    for (let r = 0; r < rows; r++) {
      for (let k = x + 2; k < x + w - 4;) { const n = 5 + random() * 6; const h = gap * (0.45 + random() * 0.32); box(k, y + (r + 1) * gap - 4 - h, n, h, pick(colors)); k += n + 1; }
      box(x, y + (r + 1) * gap - 4, w, 4, 'rgba(60,58,52,.75)');
    }
  };
  const frame = (c, posts = [0, 128, 250]) => { box(0, 0, S, 9, c); box(0, 248, S, 8, c); for (const x of posts) box(x === 0 ? 0 : x - 3, 0, 7, S, c); };
  const glare = () => { g.fillStyle = 'rgba(225,240,245,.10)'; for (const [x, w] of [[24, 30], [66, 12], [158, 34]]) { g.beginPath(); g.moveTo(x + 46, 9); g.lineTo(x + 46 + w, 9); g.lineTo(x + w - 20, 248); g.lineTo(x - 20, 248); g.fill(); } };
  const stool = (x, y, c) => { box(x - 9, y, 18, 5, c); box(x - 8, y + 5, 3, 18, c); box(x + 5, y + 5, 3, 18, c); };
  const MIX = ['#b9402f', '#e3bd4b', '#3f7a58', '#e9e4d5', '#2f6390', '#d97b2f', '#8a4f7a', '#f2efe6'];
  const price = (x, y, t) => { box(x - 15, y - 8, 30, 16, '#f6e9a8'); say(t, x, y, 12, '#a62a20'); };

  if (trade === 'store') {
    room('#eceee9', '#cfd2cd', '#f4f4ee');
    box(40, 44, 84, 104, '#2c4650'); for (let k = 0; k < 4; k++) { box(42 + k * 21, 46, 18, 100, '#bfe0e6'); for (let r = 0; r < 5; r++) for (let j = 0; j < 3; j++) box(44 + k * 21 + j * 5, 50 + r * 19, 4, 14, pick(MIX)); }
    shelf(132, 62, 84, 5, 26, MIX); shelf(20, 150, 92, 3, 26, MIX, '#c9c6ba');
    box(150, 176, 106, 64, '#3f8f86'); box(150, 176, 106, 7, '#f2efe4'); box(176, 156, 26, 20, '#3a3f42'); box(214, 146, 30, 30, '#d9e6e6'); for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) ball(219 + k * 7, 153 + r * 9, 3, '#b8793a');
    glare(); frame('#a9b0b2'); box(4, 120, 246, 10, 'rgba(15,122,128,.85)'); box(4, 130, 246, 3, 'rgba(255,233,168,.9)'); say('自動門', 128, 150, 11, '#1b5c60');
  } else if (trade === 'drinks') {
    room('#f1e6cf', '#9f9484', '#f6efe0');
    box(14, 30, 228, 56, '#3a5a45'); for (let c = 0; c < 4; c++) { box(20 + c * 56, 35, 48, 8, '#f0cd6a'); for (let r = 0; r < 5; r++) { box(20 + c * 56, 48 + r * 7, 30 + random() * 6, 3, '#f5f0df'); box(60 + c * 56, 48 + r * 7, 8, 3, '#f0cd6a'); } }
    shelf(30, 92, 90, 2, 28, ['#e8d9b8', '#b98b55', '#efeae0', '#7e9a6a']); for (let k = 0; k < 4; k++) { box(132 + k * 24, 104, 19, 44, '#c3c9ca'); box(132 + k * 24, 104, 19, 6, '#8b9294'); box(139 + k * 24, 140, 5, 5, '#3c3f41'); }
    box(0, 156, S, 100, '#e7b64a'); box(0, 150, S, 10, '#f6f1e4'); for (let k = 0; k < 7; k++) { const x = 18 + k * 17; g.fillStyle = pick(['#c98a4a', '#e7c9a0', '#9fbf6a', '#d9826a']); g.beginPath(); g.moveTo(x - 6, 128); g.lineTo(x + 6, 128); g.lineTo(x + 4, 150); g.lineTo(x - 4, 150); g.fill(); box(x - 7, 125, 14, 4, '#f4f4f0'); }
    box(196, 122, 36, 28, '#33383b'); ball(128, 204, 30, '#fdf6e2'); ball(128, 204, 22, '#7fae5e'); say('冰涼', 128, 205, 17, '#fff9e6'); say('中杯　大杯', 56, 206, 14, '#6b3f17'); say('少糖　去冰', 202, 206, 14, '#6b3f17');
  } else if (trade === 'noodle') {
    room('#e6ddc6', '#8f8a80', '#efe8d6');
    for (let k = 0; k < 9; k++) { box(40 + k * 20, 44, 15, 46, '#d3392b'); for (let r = 0; r < 4; r++) box(45 + k * 20, 49 + r * 10, 5, 7, '#fbe9b0'); }
    box(168, 100, 40, 26, '#f3efe3'); for (let r = 0; r < 3; r++) box(172, 104 + r * 7, 30, 3, '#77716a');
    for (const [x, y] of [[64, 148], [136, 142]]) { box(x - 26, y, 56, 6, '#c9cdca'); box(x - 20, y + 6, 4, 34, '#8d9391'); box(x + 20, y + 6, 4, 34, '#8d9391'); stool(x - 34, y + 20, '#c43a2e'); stool(x + 40, y + 20, '#c43a2e'); box(x - 6, y - 10, 6, 10, '#a5412f'); box(x + 4, y - 7, 9, 7, '#f1eee2'); }
    // 前面的白鐵攤車，冒著煙的鍋子
    box(132, 168, 124, 88, '#b9c0c1'); for (let k = 0; k < 124; k += 12) box(132 + k, 168, 2, 88, 'rgba(255,255,255,.35)'); box(128, 160, 128, 9, '#dfe4e4'); box(134, 96, 116, 5, '#c2c8c8'); box(136, 100, 4, 62, '#aab1b2'); box(246, 100, 4, 62, '#aab1b2');
    for (const x of [160, 212]) { box(x - 18, 138, 36, 24, '#949b9c'); g.fillStyle = '#5b4632'; g.beginPath(); g.ellipse(x, 138, 18, 5, 0, 0, 7); g.fill(); for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(255,255,255,${0.16 - k * 0.018})`; g.beginPath(); g.ellipse(x + Math.sin(k) * 6, 130 - k * 8, 8 + k * 1.6, 6, 0, 0, 7); g.fill(); } }
    box(140, 186, 108, 26, '#b32d22'); say('現煮　內用外帶', 194, 200, 14, '#ffeeb8');
  } else if (trade === 'fry') {
    room('#efe3c4', '#948d80', '#f4ecd8');
    box(18, 32, 220, 50, '#f3c64a'); for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) { box(26 + c * 43, 40 + r * 10, 24, 5, '#7a2c1c'); box(54 + c * 43, 40 + r * 10, 8, 5, '#b3231b'); }
    shelf(150, 92, 66, 2, 30, MIX); box(52, 92, 80, 46, '#c5cbcb'); box(52, 88, 80, 8, '#8a9293'); // 抽油煙機
    box(0, 160, S, 96, '#c6ccca'); box(0, 152, S, 10, '#e2e6e5'); box(16, 144, 116, 9, '#3a3c3d'); for (let k = 0; k < 6; k++) ball(28 + k * 18, 145, 7, pick(['#e9c36a', '#d99a45', '#f2e3b0']), 0.5);
    box(150, 112, 92, 42, 'rgba(210,232,236,.75)'); for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) ball(160 + k * 12, 126 + r * 18, 6, pick(['#c67d35', '#b5652a', '#dba04f']), 0.7);
    for (let k = 0; k < S; k += 32) box(k, 166, 16, 16, 'rgba(195,58,46,.8)'); say('現點現做', 128, 216, 24, '#9a2a1e'); stool(30, 226, '#3c6fa0'); stool(228, 226, '#3c6fa0');
  } else if (trade === 'drug') {
    room('#edf3ec', '#d8dad3', '#fafaf5');
    for (const x of [38, 102, 166]) shelf(x, 50, 58, 5, 24, ['#ffffff', '#cfe4ee', '#8fc0a8', '#e9d27b', '#d9857a', '#5b8fb5'], '#e6ebe4');
    box(24, 178, 208, 60, '#f4f7f3'); box(24, 172, 208, 8, '#3f9a6a'); box(104, 190, 48, 40, '#3f9a6a'); box(122, 194, 12, 32, '#ffffff'); box(112, 204, 32, 12, '#ffffff'); ball(180, 160, 8, '#e8c8a8'); box(170, 166, 20, 12, '#fdfdfb');
    glare(); frame('#9aa5a2'); say('處方箋', 60, 24, 15, '#1f7a4b');
  } else if (trade === 'fruit') {
    room('#b9b09a', '#7d776c', '#a39a86');
    shelf(34, 44, 188, 2, 32, ['#d9a23c', '#c0482e', '#6f9a3c', '#e6d7a6', '#8a5a34'], '#8d8470');
    for (let k = 0; k < 4; k++) { const x = 60 + k * 48; box(x - 1, 0, 2, 34, '#333'); ball(x, 42, 11, '#ffe9a6'); }
    const FRUIT = [['#e0a021', 1.1], ['#c9372c', 0.9], ['#7aa83c', 1.2], ['#e8782a', 0.9], ['#f0d04a', 1], ['#7b2f4a', 0.7], ['#b9c94a', 1], ['#d8584a', 0.85]];
    [[116, 46], [164, 52], [212, 52]].forEach(([y, h], r) => { for (let k = 0; k < 4; k++) { const [c, size] = FRUIT[(r * 3 + k) % 8]; const x = k * 64; box(x + 1, y, 62, h, '#8a6a44'); box(x + 4, y + 3, 56, h - 12, '#3b2f22'); for (let j = 0; j < 20; j++) ball(x + 10 + (j % 5) * 11 + random() * 3, y + 7 + Math.floor(j / 5) * 8 + random() * 2, 5.6 * size, c); box(x + 1, y + h - 9, 62, 9, '#a57f52'); price(x + 32, y + 3, ['50', '100', '39', '80', '60'][(r + k) % 5]); } });
  } else if (trade === 'clothes') {
    room('#efe7dc', '#b79f83', '#f7f2ea');
    box(40, 62, 90, 3, '#4a4a4a'); for (let k = 0; k < 11; k++) { const c = pick(['#7c8fa6', '#c98b7e', '#e9dfcf', '#5c6b55', '#a8553f', '#2f3a4c', '#d9b86a']); const x = 43 + k * 8; g.fillStyle = c; g.beginPath(); g.moveTo(x, 66); g.lineTo(x + 7, 66); g.lineTo(x + 9, 122); g.lineTo(x - 1, 122); g.fill(); }
    shelf(138, 56, 74, 4, 24, ['#d8c9b4', '#8a6f5a', '#c26a55', '#4f6074', '#eee6d8'], '#e2d6c5');
    for (const [x, c] of [[72, '#b84a3d'], [128, '#f1ead8'], [188, '#35506b']]) { ball(x, 118, 9, '#e0cbb2'); g.fillStyle = c; g.beginPath(); g.moveTo(x - 16, 132); g.lineTo(x + 16, 132); g.lineTo(x + 11, 168); g.lineTo(x + 20, 216); g.lineTo(x - 20, 216); g.lineTo(x - 11, 168); g.fill(); box(x - 2, 216, 4, 22, '#6c6c6c'); box(x - 14, 236, 28, 5, '#8c8c8c'); }
    glare(); frame('#4a4640'); say('新品上市', 208, 30, 15, '#a63a2e');
  } else if (trade === 'hair') {
    room('#e9e4e6', '#a79d98', '#f6f3f3');
    for (const x of [44, 112, 180]) { box(x - 2, 56, 40, 78, '#2e3336'); box(x + 1, 59, 34, 72, '#c6dbe2'); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x + 6, 126); g.lineTo(x + 26, 62); g.lineTo(x + 33, 62); g.lineTo(x + 13, 126); g.fill(); box(x - 4, 138, 44, 6, '#8a6a4f'); for (let k = 0; k < 4; k++) box(x + k * 9, 128, 5, 10, pick(MIX)); box(x + 4, 158, 28, 34, '#7b2d35'); box(x, 190, 36, 11, '#8f3a42'); box(x + 15, 200, 6, 20, '#9ca3a5'); box(x + 6, 219, 24, 5, '#7e8587'); }
    glare(); frame('#8f8588', [0, 128, 250]); box(14, 40, 14, 120, '#f5f5f5'); for (let k = -1; k < 8; k++) { g.fillStyle = k % 2 ? '#c23a33' : '#2f5f9b'; g.beginPath(); g.moveTo(14, 48 + k * 15); g.lineTo(28, 40 + k * 15); g.lineTo(28, 47 + k * 15); g.lineTo(14, 55 + k * 15); g.fill(); } box(12, 36, 18, 6, '#8d9496'); box(12, 158, 18, 6, '#8d9496');
  } else if (trade === 'moto') {
    room('#9c9a92', '#565350', '#8d8b84');
    for (let k = 0; k < 7; k++) { const x = 52 + k * 25; g.strokeStyle = '#1e1f20'; g.lineWidth = 7; g.beginPath(); g.arc(x, 62, 13, 0, 7); g.stroke(); }
    box(34, 90, 92, 62, '#6d5a43'); for (let k = 0; k < 16; k++) box(40 + (k % 8) * 11, 96 + Math.floor(k / 8) * 26, 3, 14 + random() * 8, pick(['#c9cfd1', '#a8342a', '#2b2d2e'])); shelf(134, 88, 84, 3, 24, ['#d9b13c', '#b9402f', '#2f5f8f', '#3c3c3c', '#e6e2d6'], '#55524c');
    for (const [x, c] of [[72, '#b03a30'], [178, '#dfe2de']]) { g.strokeStyle = '#18191a'; g.lineWidth = 7; for (const d of [-32, 32]) { g.beginPath(); g.arc(x + d, 218, 13, 0, 7); g.stroke(); } g.fillStyle = c; g.beginPath(); g.moveTo(x - 42, 198); g.lineTo(x - 8, 190); g.lineTo(x - 2, 210); g.lineTo(x + 18, 210); g.lineTo(x + 30, 170); g.lineTo(x + 38, 172); g.lineTo(x + 32, 214); g.lineTo(x + 10, 222); g.lineTo(x - 22, 220); g.fill(); box(x - 40, 186, 38, 7, '#26282a'); box(x + 22, 164, 18, 4, '#2a2c2e'); }
    box(112, 232, 40, 6, 'rgba(0,0,0,.45)'); say('換機油　補胎', 128, 30, 18, '#ffe48a');
  } else if (trade === 'ware') {
    room('#c4bba6', '#7c766a', '#b3aa96');
    shelf(36, 58, 184, 4, 30, [...MIX, '#8d9396', '#55595b'], '#9d9582');
    for (let k = 0; k < 9; k++) { const x = 18 + k * 27; const c = pick(['#3c78b0', '#c23d33', '#e2b53e', '#4f9a66', '#d9d4c6']); box(x, 0, 1, 24, '#333'); if (k % 3 === 0) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 11, 24); g.lineTo(x + 11, 24); g.lineTo(x + 8, 48); g.lineTo(x - 8, 48); g.fill(); } else if (k % 3 === 1) { box(x - 1, 22, 3, 20, '#a57c4c'); box(x - 8, 40, 17, 14, c); } else { ball(x, 36, 10, c); ball(x, 36, 5, '#8f8875'); } }
    for (let k = 0; k < 5; k++) { const [x, c] = [22 + k * 52, pick(['#3c78b0', '#c23d33', '#7f8b8f', '#4f9a66'])]; g.fillStyle = c; g.beginPath(); g.moveTo(x - 20, 196); g.lineTo(x + 20, 196); g.lineTo(x + 15, 246); g.lineTo(x - 15, 246); g.fill(); box(x - 21, 193, 42, 5, 'rgba(255,255,255,.35)'); for (let j = 0; j < 4; j++) box(x - 12 + j * 8, 160 + random() * 14, 3, 36, pick(['#a57c4c', '#c9cfd1', '#8a5f3a'])); }
  } else if (trade === 'bake') {
    room('#d9b78a', '#8c6743', '#e9d2ac');
    box(150, 44, 70, 44, '#2f3b36'); for (let r = 0; r < 4; r++) box(157, 52 + r * 9, 34 + random() * 20, 3, '#f0e6cc'); for (const x of [66, 110]) { box(x, 0, 2, 46, '#2b2b2b'); ball(x + 1, 52, 10, '#ffdf94'); }
    shelf(40, 84, 96, 3, 24, ['#c98b45', '#a8662e', '#e3bd7a', '#f0e3c6'], '#a67c4f');
    box(18, 150, 220, 90, '#7a5232'); box(22, 154, 212, 54, '#f3ead2'); for (let r = 0; r < 2; r++) { box(22, 178 + r * 26, 212, 3, '#c6b48f'); for (let k = 0; k < 13; k++) ball(32 + k * 16, 170 + r * 26, 7, pick(['#c67d35', '#dba04f', '#8a4b28', '#f2e2c0', '#b5452f']), 0.72); } box(18, 146, 220, 6, '#b98a55');
    glare(); frame('#4f3826'); say('新鮮出爐', 62, 34, 15, '#6b3413');
  } else if (trade === 'clinic') {
    room('#e7ecec', '#c3c5c0', '#f5f7f6');
    box(70, 130, 116, 46, '#b9946a'); box(66, 124, 124, 8, '#e9e2d3'); ball(128, 110, 9, '#e6c8ab'); box(114, 118, 28, 10, '#f4f6f5'); box(96, 54, 66, 24, '#4f8fa8'); say('櫃台', 129, 67, 16, '#ffffff'); for (let k = 0; k < 4; k++) box(44 + (k > 1 ? 132 : 0) + (k % 2) * 18, 168, 15, 22, '#3f7f9c'); ball(208, 142, 14, '#5e8f4d'); box(201, 154, 14, 18, '#d8cdb9');
    glare(); g.fillStyle = 'rgba(240,246,247,.62)'; g.fillRect(8, 142, 240, 46); frame('#aab0b0'); say('推', 104, 166, 20, '#5d7c86'); say('拉', 152, 166, 20, '#5d7c86');
  } else if (trade === 'show') {
    room('#eef1f4', '#b4b8ba', '#ffffff');
    for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const [x, y] = [40 + k * 30, 48 + r * 30]; box(x, y, 26, 24, '#d9e3ea'); if (r < 1) { g.strokeStyle = pick(['#2b2e30', '#8a4a2f', '#a83c3c']); g.lineWidth = 2; g.beginPath(); g.arc(x + 8, y + 13, 5, 0, 7); g.moveTo(x + 23, y + 13); g.arc(x + 18, y + 13, 5, 0, 7); g.stroke(); } else box(x + 7, y + 4, 12, 17, pick(['#26282b', '#3c6f9c', '#c9b7a0', '#b9402f', '#4c8a72'])); }
    for (const x of [18, 132]) { box(x, 168, 106, 74, '#54616a'); box(x + 4, 172, 98, 28, '#dfeaf0'); for (let k = 0; k < 8; k++) box(x + 9 + k * 12, 184, 8, 12, pick(MIX)); box(x, 164, 106, 5, '#a9b4ba'); }
    glare(); frame('#6d7579'); say('特價中', 50, 30, 16, '#c23328');
  } else if (trade === 'dry') {
    room('#a98d68', '#6d5b47', '#8f7554');
    for (let r = 0; r < 4; r++) { for (let k = 0; k < 9; k++) { const [x, y] = [38 + k * 20.5, 50 + r * 30]; box(x, y, 16, 22, pick(['#b9642f', '#d8c07f', '#7a4a2c', '#8a9a58', '#c9a468'])); box(x, y, 16, 5, '#b22e26'); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 2, y + 6, 3, 14); } box(34, 74 + r * 30, 188, 4, '#5d4128'); }
    for (const [x, c] of [[30, '#e9dfc4'], [80, '#c98f4f'], [128, '#7f4a2d'], [178, '#d9b25a'], [226, '#a3ad62']]) { g.fillStyle = '#c9b48d'; g.beginPath(); g.moveTo(x - 23, 206); g.lineTo(x + 23, 206); g.lineTo(x + 19, 250); g.lineTo(x - 19, 250); g.fill(); ball(x, 205, 22, c, 0.42); price(x, 226, pick(['80', '120', '45', '60'])); }
    for (const x of [60, 196]) { box(x, 0, 2, 22, '#222'); ball(x + 1, 32, 12, '#c8352b', 0.9); box(x - 5, 20, 12, 3, '#e0b64a'); }
  } else if (trade === 'wash') {
    room('#dfeaf0', '#b9c0c2', '#f6fafb');
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const [x, y] = [36 + k * 47, 52 + r * 68]; box(x, y, 43, 64, '#f2f4f3'); box(x, y, 43, 11, '#3f7fb0'); box(x + 28, y + 3, 11, 5, '#f4d65a'); ball(x + 21, y + 38, 17, '#9aa5aa'); ball(x + 21, y + 38, 13, '#2f4754'); g.fillStyle = pick(MIX); g.beginPath(); g.ellipse(x + 20, y + 43, 9, 5, 0.3, 0, 7); g.fill(); }
    box(60, 206, 136, 8, '#c98b45'); box(66, 214, 5, 26, '#8b9294'); box(186, 214, 5, 26, '#8b9294'); glare(); frame('#8e9a9e'); say('二十四小時', 128, 34, 16, '#1f5f92');
  } else { // 透天厝的客廳：拉開一半的鋁門
    room('#e4dcc8', '#a8845c', '#efe9da');
    box(84, 52, 72, 42, '#1f2426'); box(88, 56, 64, 34, '#35505c'); box(76, 98, 88, 30, '#6e4a30'); for (let k = 0; k < 4; k++) box(80 + k * 21, 103, 18, 20, '#835b3c'); box(176, 48, 26, 52, '#b6322a'); say('福', 189, 74, 20, '#f6d77a');
    box(38, 150, 74, 22, '#7b4f2e'); box(38, 130, 74, 22, '#8d5c36'); for (let k = 0; k < 6; k++) box(42 + k * 12, 133, 7, 16, '#6c4427'); box(126, 160, 56, 7, '#5f3f27'); box(132, 167, 5, 20, '#5f3f27'); box(172, 167, 5, 20, '#5f3f27'); ball(150, 155, 6, '#f2efe4'); for (const x of [60, 84, 108]) { box(x, 226, 14, 6, pick(['#3c6fa0', '#b9402f', '#3b3b3b'])); }
    box(150, 8, 100, 240, 'rgba(190,206,206,.86)'); for (let y = 14; y < 244; y += 10) box(150, y, 100, 1, 'rgba(255,255,255,.35)'); frame('#9aa1a2', [0, 150, 250]); box(150, 124, 100, 5, '#9aa1a2'); box(156, 118, 4, 18, '#5e6466');
  }
}
