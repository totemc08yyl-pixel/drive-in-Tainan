// 行道樹的樹種。同一條直路種同一種，跨分塊也一樣；哪條路種什麼是示意，樹形和花色照台南常見的樣子。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { seeded } from './textures.js';
import { thicketShapes } from './thicket.js';

// 小葉欖仁、鳳凰木、阿勃勒、榕樹、大王椰子；tree 是原本的樟樹款。數字是比例
const MIX = [['tier', 27], ['flame', 20], ['golden', 15], ['banyan', 11], ['royal', 9], ['tree', 18]];
const TOTAL = MIX.reduce((s, [, n]) => s + n, 0);

// 用路的方向和它離原點的垂直距離當這條路的代號，切成好幾段也會一樣
export function treeSort(points) {
  const [a, b] = [points[0], points.at(-1)];
  let turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  if (turn < 0) turn += Math.PI;
  const way = Math.round(turn / (Math.PI / 12)) % 12;
  const t = (way * Math.PI) / 12;
  const off = Math.round(((a[0] + b[0]) / 2 * -Math.sin(t) + (a[1] + b[1]) / 2 * Math.cos(t)) / 90);
  let pick = seeded(Math.abs(Math.imul(way + 7, 7919) ^ Math.imul(off + 4001, 104729)) % 2147483646 + 1);
  pick();
  pick = pick() * TOTAL;
  return MIX.find(([, n]) => (pick -= n) < 0)?.[0] ?? 'tree';
}

// 淺色的葉片，顏色由頂點決定，綠葉和花可以用同一張
const petals = () => canvasTexture(256, 256, (g) => {
  const random = seeded(67);
  for (let i = 0; i < 300; i++) {
    const [a, r, v] = [random() * 7, Math.sqrt(random()) * 110, Math.round(150 + random() * 105)];
    g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(random() * 7);
    g.fillStyle = `rgb(${v},${v},${Math.round(v * 0.94)})`;
    g.beginPath(); g.ellipse(0, 0, 12, 6, 0, 0, 7); g.fill(); g.restore();
  }
  g.fillStyle = '#fff'; g.fillRect(0, 0, 16, 16); // 樹幹用的實心白
}, false);

// 一團葉子：n 片、每片多寬、中心、三個方向的半徑；flat 越大葉片越平；colors 依高低挑選
function clump(random, { n, wide, tall = wide, center, r, flat = 0, hang = false, color }) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const [a, t] = [random() * Math.PI * 2, Math.acos(1 - random() * 1.7)];
    const v = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
    const k = 0.6 + random() * 0.4;
    // 平放的葉片往外斜一點，從旁邊看才有厚度
    const turn = hang ? { ry: random() * 7 } : random() < flat ? { rx: -Math.PI / 2 + (random() - 0.5) * 1.3, ry: (random() - 0.5) * 1.3 } : { rx: random() * 7, ry: random() * 7 };
    const g = at(new THREE.PlaneGeometry(wide, tall), center[0] + v[0] * r[0] * k, center[1] + v[1] * r[1] * k, center[2] + v[2] * r[2] * k, turn);
    for (let j = 0; j < 4; j++) g.attributes.normal.setXYZ(j, v[0] * 0.8, v[1] * 0.8 + 0.35, v[2] * 0.8);
    parts.push([g, color(random, v[1])]);
  }
  return parts;
}
const among = (...list) => (random) => list[Math.floor(random() * list.length)];
const PLANTER = [[at(roundBox(1.1, 0.12, 1.1, 0.04, 1), 0, 0.03, 0), 0x9b958a], [at(new THREE.BoxGeometry(0.9, 0.02, 0.9), 0, 0.1, 0), 0x5a4a38]];
const planter = () => PLANTER.map(([g, c]) => [g.clone(), c]);

const crowns = {
  // 小葉欖仁：筆直的樹幹，枝葉一層一層平平地張開
  tier: (random) => [[3.2, 2.1, 17], [4.3, 1.8, 14], [5.4, 1.35, 11], [6.4, 0.8, 7]].flatMap(([y, r, n]) => clump(random, { n, wide: 1.35, center: [0, y, 0], r: [r, 0.3, r], flat: 1, color: among(0x86ab50, 0x95b85c, 0x789d47) })),
  // 鳳凰木：低矮寬闊的傘形，上面開滿橘紅色的花
  flame: (random) => [...clump(random, { n: 24, wide: 1.6, center: [0, 4.3, 0], r: [2.55, 0.65, 2.55], flat: 0.45, color: among(0x6f9c42, 0x62903c, 0x7daa4e) }), ...clump(random, { n: 32, wide: 1, center: [0, 4.75, 0], r: [2.45, 0.7, 2.45], flat: 0.5, color: among(0xe0542c, 0xe86c3a, 0xcf4526, 0xee8048) })],
  // 阿勃勒：黃色花串垂下來
  golden: (random) => [...clump(random, { n: 17, wide: 1.6, center: [0, 4.6, 0], r: [1.65, 1.25, 1.65], color: among(0x6f9a3e, 0x82a94a) }), ...clump(random, { n: 24, wide: 0.75, tall: 1.5, center: [0, 4.15, 0], r: [1.95, 1.2, 1.95], hang: true, color: among(0xf4cb1f, 0xf7d744, 0xe9b916) })],
  // 榕樹：樹冠又密又暗，枝條垂下氣根
  banyan: (random) => [...clump(random, { n: 40, wide: 1.9, center: [0, 4.3, 0], r: [2.3, 1.25, 2.3], color: among(0x4a7835, 0x56883e, 0x40692f) })],
};
const BARK = 0x7a6a58;
const fork = (c, r, top, arms) => [[rod([0, -0.1, 0], [0.05, top, 0.03], r, 7), c], ...arms.map(([x, y, z]) => [rod([0.05, top - 0.15, 0.03], [x, y, z], r * 0.52, 5), c])];
const trunks = {
  tier: () => [[rod([0, -0.1, 0], [0, 6.7, 0], 0.1, 7), 0x8a8072], ...[[3.1, 1.8], [4.3, 1.5], [5.4, 1.1]].flatMap(([y, l], i) => [0, 1, 2, 3].map((k) => { const a = k * 1.571 + i * 0.7; return [rod([0, y, 0], [Math.cos(a) * l, y + 0.15, Math.sin(a) * l], 0.032, 4), 0x8a8072]; }))],
  flame: () => fork(BARK, 0.16, 2.5, [[1.7, 4.2, 0.4], [-1.5, 4.1, 0.9], [0.2, 4.3, -1.7], [-0.6, 4.4, -0.5]]),
  golden: () => fork(0x7d7464, 0.12, 2.5, [[0.8, 4.1, 0.3], [-0.7, 4.1, 0.5], [0, 4.4, -0.8]]),
  banyan: () => {
    const random = seeded(23);
    const out = fork(0x75695a, 0.27, 2, [[1.3, 3.8, 0.4], [-1.2, 3.7, 0.7], [0.1, 3.9, -1.4], [0.5, 4, 1.2]]);
    for (let i = 0; i < 4; i++) { const a = i * 1.6; out.push([rod([Math.cos(a) * 0.34, -0.1, Math.sin(a) * 0.34], [Math.cos(a) * 0.12, 1.9, Math.sin(a) * 0.12], 0.1, 5), 0x75695a]); }
    for (let i = 0; i < 12; i++) { const [a, r] = [random() * 7, 0.6 + random() * 1.3]; out.push([rod([Math.cos(a) * r, 3.7, Math.sin(a) * r], [Math.cos(a) * r, 1.9 + random() * 1.1, Math.sin(a) * r], 0.014, 3), 0x6a5c49]); }
    return out;
  },
};
// 大王椰子：灰白的粗樹幹、頂上一截綠色葉鞘，羽狀葉往外垂
function royal() {
  const out = [[at(new THREE.CylinderGeometry(0.19, 0.24, 4, 10), 0, 1.95, 0), 0xb5afa2], [at(new THREE.CylinderGeometry(0.15, 0.21, 3.2, 10), 0, 5.5, 0), 0xb5afa2], [at(new THREE.CylinderGeometry(0.09, 0.15, 1.1, 8), 0, 7.6, 0), 0x6f9a48]];
  for (let y = 0.8; y < 7; y += 0.8) out.push([at(new THREE.CylinderGeometry(0.245 - y * 0.011, 0.245 - y * 0.011, 0.04, 10), 0, y, 0), 0x9a9486]);
  fronds(out, 8.05, 11);
  return out;
}
// 一圈羽葉：中間一條葉軸，兩邊各一排細長的小葉往下垂
function fronds(out, top, count, size = 1, tones = [0x6a9743, 0x7ba651]) {
  const s3 = [size, size, size];
  const spine = (lift, x) => lift * x - 0.42 * x * x;
  for (let i = 0; i < count; i++) {
    const lift = [1.3, 0.85, 0.4][i % 3];
    const pos = [];
    for (let k = 0; k < 15; k++) for (const s of [1, -1]) {
      const x = 0.3 + k * 0.168;
      const long = 0.78 * Math.sin(Math.min(1, k / 15 + 0.2) * Math.PI * 0.92) + 0.12;
      const [y0, y1] = [spine(lift, x), spine(lift, x + 0.13)];
      const tip = [x + 0.32, spine(lift, x + 0.3) - long * 0.55, s * long];
      pos.push(...(s > 0 ? [x, y0, 0, ...tip, x + 0.15, y1, 0] : [x, y0, 0, x + 0.15, y1, 0, ...tip]));
    }
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // 法線一律偏上，葉子才不會一片亮一片黑
    leaf.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, n) => [0.25, 0.95, 0][n % 3]), 3));
    const turn = { ry: (i / count) * Math.PI * 2, s: s3 };
    out.push([at(leaf, 0, top, 0, turn), tones[i % 2 ? 0 : 1]]);
    for (let k = 0; k < 4; k++) out.push([at(rod([k * 0.66, spine(lift, k * 0.66), 0], [(k + 1) * 0.66, spine(lift, (k + 1) * 0.66), 0], 0.022, 3), 0, top, 0, turn), 0x8a9a5a]);
  }
}
// 屋旁常見的：檳榔又細又直；香蕉是大片的葉子；木瓜樹頂一圈葉子，下面掛著果實；還有一小塊菜園
const garden = {
  areca() {
    const out = [[at(new THREE.CylinderGeometry(0.06, 0.09, 6.4, 7), 0, 3.1, 0), 0xa9a897], [at(new THREE.CylinderGeometry(0.05, 0.085, 0.9, 7), 0, 6.7, 0), 0x6f9a48]];
    for (let y = 0.5; y < 6.2; y += 0.5) out.push([at(new THREE.CylinderGeometry(0.094 - y * 0.0045, 0.094 - y * 0.0045, 0.03, 7), 0, y, 0), 0x84836f]);
    fronds(out, 7.05, 7, 0.62, [0x5f8f3d, 0x719f48]);
    return out;
  },
  banana() {
    const random = seeded(41);
    const out = [];
    for (const [x, z, tall] of [[0, 0, 2.5], [0.75, 0.35, 1.9], [-0.55, 0.65, 2.1], [0.1, -0.7, 1.4]]) {
      out.push([rod([x, -0.1, z], [x * 1.15, tall, z * 1.15], 0.11, 7), 0x8c9459]);
      for (let i = 0; i < 7; i++) {
        // 一片大葉子：先往上、再往外垂，中間有葉脈
        const [a, lift, long] = [(i / 7) * 6.28 + random() * 0.6, 0.55 + random() * 0.6, tall * 0.82 + random() * 0.35];
        const leaf = new THREE.PlaneGeometry(long, 0.74, 5, 2).rotateX(-Math.PI / 2).translate(long / 2, 0, 0);
        const p = leaf.attributes.position;
        for (let k = 0; k < p.count; k++) { const t = p.getX(k) / long; p.setY(k, (lift * t - (lift * 0.62 + 0.28) * t * t) * long - Math.abs(p.getZ(k)) * 0.35); p.setZ(k, p.getZ(k) * Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI) ** 0.6); p.setX(k, p.getX(k) * (1 - t * 0.12)); }
        const n = leaf.attributes.normal;
        for (let k = 0; k < n.count; k++) n.setXYZ(k, 0.25, 0.95, 0);
        out.push([at(leaf, x * 1.15, tall - 0.05, z * 1.15, { ry: a }), [0x7fae47, 0x8dbb52, 0x6f9f3f][i % 3]]);
      }
    }
    // 一串香蕉
    for (let k = 0; k < 4; k++) out.push([at(new THREE.CylinderGeometry(0.14 - k * 0.015, 0.16 - k * 0.015, 0.13, 8), 0.36, 2.05 - k * 0.15, 0.05), k % 2 ? 0x9fb64e : 0xb3c45a]);
    out.push([rod([0, 2.45, 0], [0.34, 2.15, 0.05], 0.025, 4), 0x8c9459]);
    return out;
  },
  papaya() {
    const random = seeded(53);
    const out = [[rod([0, -0.1, 0], [0.04, 2.7, 0], 0.09, 7), 0xa49d8c]];
    for (let i = 0; i < 13; i++) {
      const [a, up, long] = [i * 2.4, 0.5 - (i % 4) * 0.27, 0.85 + random() * 0.25];
      const end = [Math.cos(a) * long, 2.7 + up * long, Math.sin(a) * long];
      out.push([rod([0.04, 2.65, 0], end, 0.016, 3), 0x9fb36a]);
      // 掌狀的葉子，七個尖
      const pos = [];
      for (let k = 0; k < 7; k++) { const t = (k / 7) * 6.28; const q = (r, v) => [end[0] + Math.cos(v) * r, end[1] - r * 0.28, end[2] + Math.sin(v) * r]; pos.push(...q(0, 0), ...q(0.24, t - 0.44), ...q(0.5, t), ...q(0, 0), ...q(0.5, t), ...q(0.24, t + 0.44)); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => [0.1, 0.98, 0][k % 3]), 3));
      out.push([g, [0x6f9c42, 0x7fae4d][i % 2]]);
    }
    for (let i = 0; i < 8; i++) { const a = i * 2.1; out.push([at(new THREE.SphereGeometry(0.1, 7, 6), 0.04 + Math.cos(a) * 0.16, 2.42 - (i % 4) * 0.13, Math.sin(a) * 0.16, { s: [0.85, 1.35, 0.85] }), i % 4 === 3 ? 0xd9a441 : 0x7d9c48]); }
    return out;
  },
  patch() {
    const random = seeded(61);
    const out = [];
    for (const [i, z] of [-1.35, 0, 1.35].entries()) {
      out.push([at(roundBox(4.6, 0.24, 0.95, 0.08, 1), 0, 0.06, z), 0x8a7357]);
      for (let k = 0; k < 9; k++) {
        const x = -2 + k * 0.5;
        if (i === 1) { // 竹架上的豆子
          if (k % 2 === 0) for (const s of [-1, 1]) out.push([rod([x, 0.1, z + s * 0.3], [x, 1.5, z - s * 0.06], 0.014, 3), 0xb39a62]);
          for (let j = 0; j < 3; j++) out.push([at(new THREE.OctahedronGeometry(0.17 + random() * 0.06), x + random() * 0.2, 0.45 + j * 0.38, z + (random() - 0.5) * 0.25, { ry: random() * 6, s: [1, 0.9, 0.7] }), [0x6d9a41, 0x7fab4d][j % 2]]);
        } else for (const s of [-0.22, 0.22]) out.push([at(new THREE.OctahedronGeometry(0.15 + random() * 0.05, 1), x, 0.25, z + s, { ry: random() * 6, s: [1, 0.72, 1] }), i ? [0x86b24f, 0x94bd5b][k % 2] : [0x5f9144, 0x6b9c4c][k % 2]]);
      }
      if (i === 1) out.push([rod([-2.1, 1.48, 0], [2.1, 1.48, 0], 0.014, 3), 0xb39a62]);
    }
    return out;
  },
};

// 公園和校園裡的樹：樹幹和葉子合成一個模型，一種樹只畫一次。附近的樹多半是同一種
export const PARK_SORTS = ['banyan', 'flame', 'golden', 'royal'];
export function parkSort(x, y) {
  const spot = seeded(Math.abs(Math.imul(Math.floor(x / 45) + 5003, 7907) ^ Math.imul(Math.floor(y / 45) + 6007, 104711)) % 2147483646 + 1);
  spot();
  const [which, own] = [spot(), Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1];
  if (own < 0.3) return 'round';
  return which < 0.34 ? 'round' : which < 0.6 ? 'banyan' : which < 0.76 ? 'flame' : which < 0.9 ? 'golden' : 'royal';
}
export function parkTree(make) {
  const thick = thicketShapes[make]?.();
  const wood = thick ? thick.wood : make === 'royal' ? royal() : garden[make]?.() ?? trunks[make]();
  // 樹幹全部對到貼圖角落的實心白
  const solid = wood.map(([g, c]) => { const q = g.index ? g.toNonIndexed() : g; const uv = new Float32Array(q.attributes.position.count * 2); for (let i = 0; i < uv.length; i += 2) { uv[i] = 0.03; uv[i + 1] = 0.97; } q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return [q, c]; });
  return fuse([...solid, ...(thick?.leaf ?? crowns[make]?.(seeded(make.length * 31 + 5)) ?? [])], { uv: true });
}
let petalMap = null;
export const petalMaterial = () => new THREE.MeshLambertMaterial({ map: (petalMap ??= petals()), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42 });

// 給 Props 的物件種類，格式和 street.js 裡的一樣。soft 是讓葉片兩面受光一樣的處理
export function treeShapes(small, soft) {
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const leaf = petalMaterial();
  leaf.onBeforeCompile = soft;
  leaf.customProgramCacheKey = () => 'petals';
  const cap = small ? 36 : 60;
  return [...Object.keys(crowns).flatMap((k) => [
    { kind: k, part: 'trunk', cap, cast: 1, material: bark, geometry: fuse([...trunks[k](), ...planter()]) },
    { kind: k, part: 'crown', cap, cast: 1, material: leaf, geometry: fuse(crowns[k](seeded(k.length * 31 + 5)), { uv: true }) },
  ]), { kind: 'royal', cap, cast: 1, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), geometry: fuse([...royal(), ...planter()]) }];
}
