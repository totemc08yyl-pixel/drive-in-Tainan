// 有名字的老建築：洋樓、日式木屋、武德殿、老倉庫。位置、外框和名字來自 OpenStreetMap；
// 樓高、窗戶、顏色和屋頂是依照這類建築常見樣子的示意。
import * as THREE from 'three';
import { masonry } from './museums.js';

const c = (v) => new THREE.Color(v);
const T = { brick: c(0x9b5b48), pale: c(0xe6dfcd), cream: c(0xd8c9a6), tan: c(0xb08e6c), white: c(0xf0ece2), stone: c(0xa9a294), slate: c(0x565f65), tile: c(0x5d6164), clay: c(0x8d5340), plank: c(0x6b4a34), dark: c(0x4a3427), plaster: c(0xe9e3d3), shed: c(0x9a9484), door: c(0x3f5a50), green: c(0x5f8a72) };

// 洋樓：樓層、牆、屋頂、正面山牆、圓頂
const WEST = {
  'way/490367901': { floors: 2, brick: true, roof: T.slate, gable: true }, // 總爺紅樓
  'way/490367908': { floors: 1, brick: true, roof: T.tile }, // 紅磚工藝館
  'way/161023095': { floors: 2, wall: T.pale, roof: T.slate, gable: true }, // 原臺南公會堂
  'way/274594793': { floors: 2, wall: T.cream, roof: T.slate, gable: true, dome: true }, // 原臺南地方法院
  'relation/8829269': { floors: 2, wall: T.tan, flat: true }, // 原台南警察署
  'way/203986617': { floors: 2, wall: T.tan, flat: true }, // 嘉南管理處
  'way/278557299': { floors: 2, brick: true, roof: T.clay, gable: true }, // 原愛國婦人會館
  'way/279037184': { floors: 2, brick: true, roof: T.slate, gable: true }, // 知事官邸
  'way/507869445': { floors: 2, wall: T.cream, roof: T.slate, gable: true }, // 原台南廳長官邸
  'way/378622969': { floors: 2, brick: true, roof: T.tile, gable: true }, // 原台南高等女學校本部
  'way/203986619': { floors: 2, wall: T.pale, roof: T.tile }, // 葉石濤文學紀念館
  'way/159633242': { floors: 2, wall: T.white, roof: T.clay }, // 原英商德記洋行
  'way/303616626': { floors: 1, brick: true, roof: T.clay }, // 德商東興洋行
  'way/1186150464': { floors: 1, wall: T.cream, roof: T.slate, gable: true }, // 原台南運河海關
  'way/251597380': { floors: 2, brick: true, flat: true }, // 成大歷史系館
};
// 日式木屋和木造車站
const WOOD = new Set(['way/490367907', 'way/490367910', 'way/490367902', 'way/490367905', 'way/490367911', 'way/490367912', 'way/1130934839', 'way/1491231695', 'way/1593968335', 'way/657011135', 'way/303464700', 'way/865078830', 'way/1151171797', 'way/498039302', 'way/217843511', 'way/490354255', 'way/490848358', 'way/492159788', 'way/440499083', 'way/554665810', 'relation/8046737#2', 'relation/8046738', 'way/362722952']);
const DOJO = new Set(['way/203987699', 'way/376356938']); // 臺南、新化武德殿
const SHED = /^(A\d+倉庫|台鐵隆田車站倉庫$|台糖台鹽隆田車站倉庫$)/;
export const HEIRLOOMS = { WEST, WOOD, DOJO };
export function heirloomOf(b) {
  if (WEST[b.id]) return 'west';
  if (WOOD.has(b.id)) return 'wood';
  if (DOJO.has(b.id)) return 'dojo';
  if (b.id === 'way/359257701') return 'works'; // 紅磚舊倉庫
  return SHED.test(b.n ?? '') ? 'shed' : null;
}

export function heirlooms(kit) {
  const { b, p, whole, fill, out, block, quad, prism, openings, inset, slopes, roof, turned, P, plaque } = kit;
  const { arched, edges, faces, lengthwise } = masonry(kit);
  const square = fill >= 0.72; // 方正的用一整片屋頂，不規則的沿著外框做斜邊
  const lid = (z, h, color, over = 0.8) => {
    if (!square) return slopes(inset(p, -over), z, 1.8, Math.min(h, 1.9), color);
    const f = lengthwise(whole);
    roof(f, { L: f.L + over * 2, W: f.W + over * 2, z, h, ridge: Math.max(1.2, f.L - f.W * 0.7), lift: 0, color });
  };
  // 正面：朝著馬路那邊、最靠外又夠長的一面牆
  const front = () => {
    const list = edges(p).map(([f, len]) => ({ ...f, L: len, W: 0, out: f.c[0] * whole.v[0] + f.c[1] * whole.v[1], dot: f.v[0] * whole.v[0] + f.v[1] * whole.v[1] })).filter((f) => f.dot > 0.85);
    const most = Math.max(...list.map((f) => f.L));
    return list.filter((f) => f.L > most * 0.6).sort((m, n) => n.out - m.out)[0] ?? { ...whole, c: P(whole, 0, whole.W / 2, 0).slice(0, 2), W: 0 };
  };
  return {
    west() {
      const { floors, brick, wall = T.brick, roof: top, flat, gable, dome } = WEST[b.id];
      const H = floors * 4.3;
      prism(p, -0.3, H + 0.3, wall, brick ? out.tile : out.paint, T.stone);
      prism(inset(p, -0.15), -0.3, 0.9, T.stone, out.paint, null);
      for (let k = 1; k <= floors; k++) prism(inset(p, -0.18), k * 4.3 - 0.35, 0.4, brick ? T.white : T.stone, out.paint, null);
      for (const [f, len] of edges(p)) { const n = Math.floor(len / 3.5); for (let i = 0; i < n; i++) for (let k = 0; k < floors; k++) arched(f, ((i + 0.5) / n - 0.5) * len, 0, k * 4.3 + 1, 1.35, 2.5); }
      if (flat) prism(inset(p, 0.1), H, 0.8, wall, out.paint, T.stone); else lid(H, Math.min(4, Math.min(whole.L, whole.W) * 0.28), top);
      const f = front();
      const turn = Math.atan2(f.v[1], f.v[0]);
      if (gable) {
        // 正面中間往上的三角山牆
        const w = Math.max(1.9, Math.min(4.5, f.L * 0.17));
        const d = 0.35;
        block(f, 0, d - 0.3, -0.3, w * 2, 0.6, H + 0.6, wall, brick ? out.tile : out.paint, brick ? 1.2 : 3);
        for (const [s, col, r] of [[0, T.white, w + 0.35], [0.04, wall, w - 0.25]]) out.paint.add([P(f, -r, d + s, H + 0.3), P(f, r, d + s, H + 0.3), P(f, 0, d + s, H + 0.3 + r * 0.62)], [...f.v, 0], [[0, 0], [1, 0], [0.5, 1]], col);
        out.paint.add([P(f, w + 0.35, d - 0.6, H + 0.3), P(f, -w - 0.35, d - 0.6, H + 0.3), P(f, 0, d - 0.6, H + 0.3 + (w + 0.35) * 0.62)], [-f.v[0], -f.v[1], 0], [[0, 0], [1, 0], [0.5, 1]], T.white);
        block(f, 0, d + 0.02, 0.1, 1.9, 0.1, 2.9, T.door);
        for (const s of [-1, 1]) { turned(P(f, s * (w - 0.5), d + 0.7, 0), [[0.34, -0.2], [0.28, 0.4], [0.26, 3.7], [0.38, 4]], 10, T.white); if (floors > 1) arched(f, s * w * 0.5, d, 5.3, 1.2, 2.4); }
        block(f, 0, d + 0.5, 3.95, w * 2 + 0.4, 1.3, 0.35, T.white);
      }
      if (dome) { const q = P(f, -f.L * 0.36, -4.2, 0).slice(0, 2); turned(q, [[4.3, -0.3], [4.3, H + 3]], 16, wall); turned(q, [[4.7, H + 3], [4.7, H + 3.6]], 16, T.white); turned(q, [[4.4, H + 3.6], [4, H + 5.8], [2.8, H + 7.6], [1.1, H + 8.6], [0.9, H + 10], [0.02, H + 11.2]], 16, T.slate); }
      plaque(f, 0, gable ? 1.25 : 0.25, gable ? 4.12 : floors > 1 ? 4.15 : 3.9, Math.min(5, f.L * 0.4), 'plain0', turn);
    },
    // 木板牆、白灰泥、紙門一樣的窗、灰瓦
    wood() {
      const q = inset(p, 0.15);
      prism(p, -0.3, 0.75, T.stone, out.paint, T.stone);
      prism(q, 0.45, 2, T.plank, out.paint, null);
      for (const z of [0.8, 1.2, 1.6, 2]) prism(inset(p, 0.12), z, 0.04, T.dark, out.paint, null);
      prism(q, 2.45, 0.95, T.plaster, out.paint, null);
      for (const z of [2.4, 3.3]) prism(inset(p, 0.08), z, 0.13, T.dark, out.paint, null);
      openings(q, 1.15, 1.7, 1.5, 2.9, null, T.dark);
      lid(3.4, Math.min(3.2, Math.min(whole.L, whole.W) * 0.3), T.tile, 0.95);
      const f = front();
      // 玄關
      if (f.L > 9) { for (const s of [-1, 1]) block(f, s * 1.5, f.W / 2 + 1.5, -0.2, 0.18, 0.18, 2.9, T.dark); roof({ ...f, c: P(f, 0, f.W / 2 + 0.7, 0).slice(0, 2) }, { L: 4, W: 2.6, z: 2.7, h: 0.9, ridge: 4, lift: 0, color: T.tile, gable: T.plaster }); block(f, 0, f.W / 2 + 0.06, 0.3, 1.8, 0.1, 2.1, T.plaster); }
      plaque(f, 0, f.W / 2 + (f.L > 9 ? 2.05 : 0.3), 2.65, Math.min(3, f.L * 0.5), 'plain0', Math.atan2(f.v[1], f.v[0]));
    },
    // 武德殿：架高的台基、厚重的大屋頂
    dojo() {
      const f = lengthwise(whole);
      block(f, 0, 0, -0.3, f.L, f.W, 1.9, T.stone);
      block(f, 0, 0, 1.6, f.L - 1.6, f.W - 1.6, 4, T.plaster);
      for (const [g, wide, deep] of faces(f)) {
        const n = Math.max(3, Math.round(wide / 3.4));
        for (let i = 0; i <= n; i++) block(g, (i / n - 0.5) * (wide - 1.9), deep / 2 - 0.72, 1.6, 0.3, 0.2, 4, T.dark);
        for (let i = 0; i < n; i++) block(g, ((i + 0.5) / n - 0.5) * (wide - 1.9), deep / 2 - 0.76, 2.5, (wide - 1.9) / n - 0.9, 0.12, 1.9, T.door);
      }
      roof(f, { L: f.L + 2.6, W: f.W + 2.6, z: 5.4, h: Math.min(6, f.W * 0.36), ridge: f.L * 0.62, lift: 0.35, color: T.tile });
      const g = whole;
      for (const s of [-1, 1]) block(g, s * 2.6, g.W / 2 + 2.3, -0.2, 0.34, 0.34, 4, T.dark);
      roof({ ...g, c: P(g, 0, g.W / 2 + 1, 0).slice(0, 2) }, { L: 7, W: 4.4, z: 3.8, h: 1.9, ridge: 7, lift: 0.1, color: T.tile, gable: T.plaster });
      for (let i = 0; i < 4; i++) block(g, 0, g.W / 2 + 0.9 + i * 0.35, -0.3, 5, 1.6, 1.7 - i * 0.4, T.stone);
      plaque(g, 0, g.W / 2 + 3.3, 3.6, 3, 'plain0');
    },
    // 糖廠和車站的老倉庫：長長一間，兩端是山牆
    shed() {
      const f = lengthwise(whole);
      block(f, 0, 0, -0.3, f.L, f.W, 1.2, T.stone);
      block(f, 0, 0, 0.9, f.L - 0.1, f.W - 0.1, 3.9, T.shed, out.cement, 4);
      for (const [g, wide, deep] of faces(f)) {
        const n = Math.max(1, Math.round(wide / 5.5));
        for (let i = 0; i <= n; i++) block(g, (i / n - 0.5) * (wide - 0.4), deep / 2 + 0.06, 0, 0.35, 0.16, 4.7, T.stone);
        for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n - 0.5) * (wide - 0.4); if (i % 3 === 1 || n === 1) { block(g, s, deep / 2 + 0.05, 0, 2.7, 0.14, 3.1, T.door); block(g, s, deep / 2 + 0.16, 3.2, 3.2, 0.5, 0.12, T.slate); } else block(g, s, deep / 2, 3, 1.4, 0.1, 0.8, T.slate); }
      }
      roof(f, { L: f.L + 0.8, W: f.W + 1.2, z: 4.7, h: Math.max(1.6, f.W * 0.24), ridge: f.L + 0.8, lift: 0, color: T.tile, gable: T.shed });
      const end = { ...f, u: f.v, v: f.u.map((v) => -v), L: f.W, W: f.L };
      plaque(end, 0, f.L / 2 + 0.25, 4.1, Math.min(3.6, f.W * 0.4), 'plain0', Math.atan2(end.v[1], end.v[0]));
    },
  };
}
