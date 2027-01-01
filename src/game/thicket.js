// 淺山的林子：一叢一叢的刺竹，和樹底下的灌木。龍崎、左鎮、關廟一帶以竹林出名；每一叢的位置是示意。
import * as THREE from 'three';
import { at, rod } from './shapes.js';
import { seeded } from './textures.js';

export const THICKET = ['bamboo', 'bush'];
const HILLS_X = 9500; // 平地的樹林不長刺竹
const wave = (x, y) => Math.sin(x * 0.021 + Math.sin(y * 0.016) * 2.3) * Math.sin(y * 0.024 + Math.sin(x * 0.013) * 1.9) + Math.sin(x * 0.0061 - y * 0.0047) * 0.45;
// 竹子一大片長在一起，不是平均分布
export const bambooAt = (x, y) => x > HILLS_X && wave(x, y) > 0.28;

// 離路多近的地方才種灌木：遠的看不到，種了只會增加負擔。回傳 (x, y) → 0 到 1
const SPAN = 20;
export function nearRoads(roads, pairs) {
  const close = new Map();
  for (const r of roads) {
    const p = pairs(r.p);
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SPAN) || 1;
      for (let k = 0; k <= n; k++) { const [cx, cy] = [0, 1].map((c) => Math.floor((a[c] + ((b[c] - a[c]) * k) / n) / SPAN)); for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) { const key = (cx + u) * 100003 + cy + v; const d = Math.max(Math.abs(u), Math.abs(v)); if (!(close.get(key) <= d)) close.set(key, d); } }
    }
  }
  return (x, y) => { const d = close.get(Math.floor(x / SPAN) * 100003 + Math.floor(y / SPAN)); return d === undefined ? 0 : d <= 2 ? 1 : 0.5; };
}

const card = (w, h, x, y, z, turn, n) => { const g = at(new THREE.PlaneGeometry(w, h), x, y, z, turn); for (let j = 0; j < 4; j++) g.attributes.normal.setXYZ(j, ...n); return g; };

export const thicketShapes = {
  // 刺竹：十幾根竹竿從同一處往外彎，上半段掛著細葉，底下是糾結的枝條
  bamboo() {
    const random = seeded(131);
    const [wood, leaf] = [[], []];
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + random() * 0.5;
      const [r, tall, out] = [0.2 + random() * 0.75, 6.4 + random() * 3.2, 1.1 + random() * 2];
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // 一根竹竿分三段，越上面彎得越多
      const point = (t) => [c * (r + out * t ** 2.6), tall * (t - 0.13 * t ** 3.5), s * (r + out * t ** 2.6)];
      for (let k = 0; k < 3; k++) wood.push([rod(point(k / 3), point((k + 1) / 3), 0.062 - k * 0.014, 3), [0x93a05c, 0x84944f, 0xa8a767][i % 3]]);
      for (let k = 0; k < 6; k++) {
        const p = point(0.42 + k * 0.115);
        const size = 1.75 - k * 0.1;
        leaf.push([card(size, size * 0.9, p[0] + c * 0.25, p[1] + 0.05, p[2] + s * 0.25, { rx: random() * 7, ry: random() * 7 }, [c * 0.6, 0.75, s * 0.6]), [0x8fa84f, 0x7d9a45, 0xa0b25c][(i + k) % 3]]);
      }
    }
    for (let i = 0; i < 12; i++) { const a = random() * 7; leaf.push([card(1.5, 1.1, Math.cos(a) * 1.05, 0.5 + random() * 0.7, Math.sin(a) * 1.05, { ry: random() * 7, rx: (random() - 0.5) * 0.8 }, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]), [0x6f8243, 0x7c8a4c][i % 2]]); }
    return { wood, leaf };
  },
  // 灌木：一團貼著地面的葉子
  bush() {
    const random = seeded(137);
    const leaf = [];
    for (let i = 0; i < 13; i++) { const [a, r, h] = [i * 2.4, 0.25 + random() * 0.75, random()]; leaf.push([card(1.25, 1.05, Math.cos(a) * r, 0.34 + h * 0.5 * (1.25 - r), Math.sin(a) * r, { ry: random() * 7, rx: (random() - 0.5) * 1.4 }, [Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5]), [0x5f7f3a, 0x6d8c43, 0x53723a, 0x7b944c][i % 4]]); }
    return { wood: [], leaf };
  },
};
