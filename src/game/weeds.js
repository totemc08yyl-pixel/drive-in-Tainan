// 路邊空地的雜草：只長在沒有用途的地上，避開馬路、房子門口、停車場、公園、田和水面。
import * as THREE from 'three';
import { Grid } from './houses.js';
import { at, fuse } from './shapes.js';
import { canvasTexture } from './geometry.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';

const STEP = 1.5;
const YARD = 2; // 離牆多遠
// 草一片一片長，不是平均分布
const clump = (x, y) => (Math.sin(x * 0.23 + Math.sin(y * 0.17) * 2.1) * Math.sin(y * 0.29 + Math.sin(x * 0.13) * 1.7) + Math.sin(x * 0.071 + y * 0.053)) * 0.35 + 0.5;
const odd = (x, y, p) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = [p[i], p[j]]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) o = !o; } return o; };

// 回傳 [x, y, 大小, 色調]。mask 是 land.js 算好的馬路房子和水面；wild(x, y) 是 0 到 1 的空曠程度
export function* weeds(data, mask, [cx, cy], size, wild) {
  const homes = new Grid();
  const keep = new Grid();
  const note = (grid, p, pad) => grid.add([[Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))], [Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]], p, pad);
  for (const b of [...data.buildings, ...data.filler]) note(homes, pairs(b.p), YARD);
  yield;
  for (const h of data.near?.h ?? []) note(homes, pairs(h), YARD);
  for (const a of data.areas) note(keep, pairs(a.p), 0);
  yield;
  const random = seeded((Math.imul(cx | 0, 6007) ^ Math.imul(cy | 0, 90017)) >>> 1 || 1);
  const close = ([x, y], p) => { let [a, b, c, d] = [1e9, 1e9, -1e9, -1e9]; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)) < YARD; };
  const out = [];
  let n = 0;
  let tried = 0;
  for (const r of data.roads) {
    if (r.z) continue;
    const pts = pairs(r.p);
    const from = r.l * 1.5 + 0.5 + (r.c === 2 ? 3.6 : 2);
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      for (let s = random() * STEP; s < len; s += STEP) { if (++tried % 30 === 0) yield; for (const side of [1, -1, 1, -1, 1, -1]) {
        const [off, big, tone, luck] = [random(), random(), random(), random()];
        const d = side * (from + off ** 1.5 * 17);
        const [x, y] = [a[0] + u[0] * (s + big) - u[1] * d, a[1] + u[1] * (s + big) + u[0] * d];
        if (Math.abs(x - cx) > size / 2 || Math.abs(y - cy) > size / 2 || luck > clump(x, y) * (0.55 + wild(x, y) * 0.6) || mask.busy(x, y) || mask.wet(x, y)) continue;
        if (homes.at([x, y]).some((p) => close([x, y], p)) || keep.at([x, y]).some((p) => odd(x, y, p)) || data.paved?.(x, y)) continue;
        // 房子和路之間是門口的水泥地
        const yard = (k) => { const p = [x - u[1] * Math.sign(d) * k, y + u[0] * Math.sign(d) * k]; return homes.at(p).some((h) => odd(...p, h)); };
        if ([2, 4, 7, 10, 13, 16, 18].some(yard)) continue;
        out.push([x, y, 0.5 + big * big * 0.95, tone]);
      } }
    }
    if (++n % 3 === 0) yield;
  }
  return out;
}

// 一叢草：三片交叉的面
export const tuftShape = () => fuse([0, 1, 2].map((i) => { const g = at(new THREE.PlaneGeometry(1.15, 0.62).translate(0, 0.3, 0), 0, 0, 0, { ry: (i / 3) * Math.PI }); const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0); return [g, 0xffffff]; }), { uv: true });
export const grassBlades = () => canvasTexture(256, 128, (g) => {
  const random = seeded(29);
  g.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 74; i++) {
    const x = 24 + random() * 208;
    const lean = (x - 128) * 0.28 + (random() - 0.5) * 50;
    const top = 8 + random() * 62 + Math.abs(x - 128) * 0.25;
    const dry = random();
    g.fillStyle = dry < 0.25 ? `hsl(${48 + random() * 12} 26% ${44 + random() * 16}%)` : `hsl(${78 + random() * 22} ${20 + random() * 14}% ${27 + random() * 20}%)`;
    g.beginPath(); g.moveTo(x - 2.6, 130); g.quadraticCurveTo(x - 1 + lean * 0.2, 80, x + lean, top); g.quadraticCurveTo(x + 2.6 + lean * 0.3, 82, x + 2.8, 130); g.fill();
  }
}, false);

// 蘆葦：比人高的一大叢，細長的葉子和淺色的花穗
export const reedShape = () => fuse(Array.from({ length: 8 }, (_, i) => { const a = i * 2.4; const r = Math.sqrt(i / 8) * 1.5; const g = at(new THREE.PlaneGeometry(2.3, 2.5).translate(0, 1.2, 0), Math.cos(a) * r, -0.05, Math.sin(a) * r, { ry: a * 1.7 }); const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0); return [g, 0xffffff]; }), { uv: true });
export const reedBlades = () => canvasTexture(256, 256, (g) => {
  const random = seeded(31);
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = 20 + random() * 216;
    const lean = (x - 128) * 0.16 + (random() - 0.5) * 46;
    const top = 30 + random() * 120;
    const dry = random();
    g.fillStyle = dry < 0.35 ? `hsl(${44 + random() * 12} ${24 + random() * 10}% ${46 + random() * 16}%)` : `hsl(${70 + random() * 22} ${22 + random() * 14}% ${30 + random() * 18}%)`;
    g.beginPath(); g.moveTo(x - 2.2, 258); g.quadraticCurveTo(x - 1 + lean * 0.2, 150, x + lean, top); g.quadraticCurveTo(x + 2.4 + lean * 0.3, 152, x + 2.4, 258); g.fill();
  }
  for (let i = 0; i < 6; i++) { const [x, y] = [34 + i * 34 + random() * 16, 6 + random() * 60]; g.fillStyle = `hsl(38 ${18 + random() * 12}% ${50 + random() * 14}%)`; g.fillRect(x - 0.9, y + 20, 1.8, 230); for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse(x + (random() - 0.5) * 5, y + k * 2.2, 0.8 + k * 0.13, 4, (random() - 0.5) * 0.9, 0, 7); g.fill(); } }
}, false);
