// 田野風景：有高度的稻田和菜園、果樹、樹林、魚塭的土堤和水車、鹽田的鹽堆。
// 位置和種類來自地圖資料；農田沒寫作物的，作物是推定的。只影響畫面，不擋車。
import * as THREE from 'three';
import { to3 } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { light } from './mood.js';
import { airyLeaf, foliage, leafMaterial, softLeaf } from './street.js';
import { onAxis } from './palace.js';
import { isWonder } from './wonders.js';
import { fruitAt, fruitShape, FRUITS } from './orchards.js';
import { layered } from './overlap.js';
import { Crops, DICE, LOT, LOTS } from './crops.js';
import { PARK_SORTS, parkSort, parkTree, petalMaterial } from './trees.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';
import { GARDEN, gardens } from './gardens.js';
import { bambooAt, marshAt, nearRoads, OWN_REACH, THICKET } from './thicket.js';
import { Turf, turfOf } from './turf.js';
import { grassBlades, reedBlades, reedShape, tuftShape, weeds } from './weeds.js';

// 作物：顏色、土色、行距、株距、高度（公尺）
export const CROPS = {
  rice: { color: 0x71893f, soil: 0x4f5936, row: 0.34, gap: 0.3, tall: 0.5 },
  ripe: { color: 0xad9650, soil: 0x6a5f3a, row: 0.34, gap: 0.3, tall: 0.62 },
  veg: { color: 0x5a7a45, soil: 0x7c6a50, row: 1.1, gap: 0.55, tall: 0.34 },
  pine: { color: 0x7f9a80, soil: 0x86694a, row: 1.25, gap: 0.62, tall: 0.72 },
  bare: { color: 0x8c8a55, soil: 0x85735a, row: 0.9, gap: 0.8, tall: 0.1 },
};
// 樹：間距、大小、模型
const GROVES = {
  tomb: { step: 5.8, size: [0.8, 1.12], make: 'tomb', neat: true, face: true, sparse: 0.2 },
  golf: { step: 9, size: [0.85, 1.35], make: 'round', sparse: 0.3 },
  marsh: { step: 6.5, size: [0.75, 1.35], make: 'reed', sparse: 0.12 },
  fruit: { step: 6.5, size: [0.62, 0.85], make: 'round', neat: true },
  wood: { step: 8.5, size: [1.05, 1.75], make: 'round' },
  scrub: { step: 11, size: [0.3, 0.62], make: 'round' },
  palm: { step: 6, size: [0.85, 1.15], make: 'palm', neat: true },
};
const Y = { crop: -0.03, bank: -0.06 };
export { LOT };
const SORTS = [...PARK_SORTS, ...GARDEN, ...THICKET]; // 樹幹和葉子合成一個模型的種類
const MASK = 256;
const CELL = 60;
const area = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
const within = ([x, y], p) => p.reduce((odd, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd; }, false);
// 田埂和果樹的方向跟最長的一邊平行
function along(p) {
  let best = [0, 1, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > best[0]) best = [d, (b[0] - a[0]) / d, (b[1] - a[1]) / d]; });
  return best.slice(1);
}

// ---------- 馬路、房子、水面在這個分塊的位置 ----------
// 紅色是馬路和房子（作物和樹要避開），綠色是水面，藍色是疊在大塊田上面的小塊田
// 分塊是一個接一個建的，所以可以共用一張畫布；分段畫，開車時才不會卡
let pad = null;
function* maskOf(data, [cx, cy], size, inner = []) {
  pad ??= Object.assign(document.createElement('canvas'), { width: MASK, height: MASK }).getContext('2d', { willReadFrequently: true });
  const g = pad;
  const k = MASK / size;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#000'; g.fillRect(0, 0, MASK, MASK);
  g.setTransform(k, 0, 0, k, MASK / 2 - cx * k, MASK / 2 - cy * k);
  g.globalCompositeOperation = 'lighter';
  const draw = (p, fill) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (fill) g.closePath(); };
  // 瀏覽器會把畫圖的工作留到讀取時才一次做，先讀一個點，讓它分次做完
  const flush = () => g.getImageData(0, 0, 1, 1);
  g.fillStyle = '#0f0';
  for (const a of data.areas) if (a.k) { draw(a.p, true); g.fill(); }
  // 水中間的島是陸地
  if (data.isles?.length) { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; for (const p of data.isles) { draw(p, true); g.fill(); } g.globalCompositeOperation = 'lighter'; }
  g.fillStyle = '#00f';
  for (const p of inner) { g.beginPath(); for (const q of p) g.lineTo(...q); g.closePath(); g.fill(); }
  g.fillStyle = g.strokeStyle = '#f00';
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  for (const [n, b] of [...data.buildings, ...data.filler].entries()) { draw(b.p, true); g.fill(); g.lineWidth = 3; g.stroke(); if (n % 120 === 119) { flush(); yield; } }
  flush();
  yield;
  for (const r of data.roads) { draw(r.p); g.lineWidth = r.l * 3 + 1 + (r.c === 2 ? 5 : 3.4); g.stroke(); }
  for (const r of data.near?.r ?? []) { draw(r.slice(0, 4)); g.lineWidth = r[4] * 2 + (r[5] === 2 ? 5 : 3.4); g.stroke(); }
  for (const s of data.free ?? []) { draw([...s.a, ...s.b]); g.lineWidth = s.wide * 2 + 2; g.stroke(); }
  for (const list of Object.values(data.field ?? {})) for (const p of list) { draw(p, true); g.fillStyle = '#f00'; g.fill(); }
  // 光電板底下和兩排中間不長樹、不種東西
  if (data.solar) { const { rows, pitch } = data.solar; g.fillStyle = '#f00'; for (let i = 0; i < rows.length; i += 4) g.fillRect(rows[i] - 1, rows[i + 2] * pitch - pitch / 2 - 0.2, rows[i + 1] + 2, pitch + 0.4); }
  flush();
  yield;
  const { data: px } = g.getImageData(0, 0, MASK, MASK);
  const get = (x, y, c) => { const [i, j] = [Math.floor((x - cx) * k + MASK / 2), Math.floor((y - cy) * k + MASK / 2)]; return i < 0 || j < 0 || i >= MASK || j >= MASK ? 0 : px[(j * MASK + i) * 4 + c]; };
  return { px, busy: (x, y) => get(x, y, 0) > 60, wet: (x, y) => get(x, y, 1) > 120, inner: (x, y) => get(x, y, 2) > 120 };
}

// ---------- 作物：疊好幾層，每層只留下長得到那個高度的部分 ----------
export function cropMaterial(layers) {
  // 圖層在草地（1）上面、水面（2）和馬路下面
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -6 });
  m.userData.mask = { value: null };
  m.userData.home = { value: new THREE.Vector2() };
  m.onBeforeCompile = (s) => {
    s.uniforms.mask = m.userData.mask;
    s.uniforms.home = m.userData.home;
    s.uniforms.sway = light.rainTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 soil;\nattribute vec4 crop;\nattribute float tall;\nattribute float over;\nattribute float level;\nvarying float vOver;\nvarying vec3 vSoil;\nvarying vec4 vCrop;\nvarying vec3 vField;\nvarying float vTall;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;\ntransformed.y += tall * level;\nvSoil = soil; vCrop = crop; vField = vec3(position.xz, level); vTall = tall; vOver = over;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSoil; varying vec4 vCrop; varying vec3 vField; varying float vTall; varying float vOver; uniform sampler2D mask; uniform vec2 home;
      ${DICE}`)
      .replace('#include <color_fragment>', `
      float level = vField.z;
      vec2 told = texture2D(mask, vec2(vField.x, -vField.y) / 500.0 + 0.5).rg;
      float taken = told.r;
      if (vOver > 0.5 && told.g > 0.5) discard; // 重疊的地方讓給小塊的田
      float edge = 1.0 - smoothstep(0.1, 0.55, taken);
      vec2 run = vCrop.xy, pace = vCrop.zw;
      vec2 f = vec2(dot(vField.xy, run), dot(vField.xy, vec2(-run.y, run.x)));
      // 一塊一塊的田：長 ${LOT[0]} 公尺、寬 ${LOT[1]} 公尺，中間是田埂，田頭是水圳。用全地圖的座標算，隔壁分塊才接得起來
      vec2 w = f + vec2(dot(home, run), dot(home, vec2(-run.y, run.x)));
      float fine = max(length(vec2(dFdx(f.x), dFdy(f.x))), length(vec2(dFdx(f.y), dFdy(f.y))));
      ${LOTS}
      float ridge = (1.0 - smoothstep(0.38 - fine, 0.5 + fine, side.y)) * min(1.0, 0.5 / fine);
      float ditch = (1.0 - smoothstep(1.15 - fine, 1.3 + fine, side.x)) * min(1.0, 1.3 / fine);
      float bund = max(ridge, ditch);
      edge = min(edge, 1.0 - bund);
      if (level > 0.0 ? level > edge : taken > 0.5) discard;
      // 每塊田的長勢、顏色都不同；有的剛插秧灌著水，有的收割了，菜園有的鋪銀色塑膠布
      bool paddy = vTall > 0.45 && vTall < 0.7, garden = vTall > 0.2 && vTall < 0.4;
      float grow = mix(paddy ? 0.55 : 0.62, 1.0, b_);
      vec3 hue = vec3(1.0), earth = vSoil;
      if (paddy) { hue = mix(vec3(0.84, 1.1, 0.7), vec3(1.26, 1.1, 0.8), c_); if (a_ < 0.1) { grow = 0.3; if (vTall > 0.56) hue *= vec3(0.42, 0.86, 0.7); earth = vec3(0.3, 0.37, 0.4); } else if (a_ > 0.9) { grow = 0.0; earth = vec3(0.34, 0.27, 0.14) * (0.85 + 0.3 * abs(fract(f.y / pace.y) - 0.5) * (1.0 - min(1.0, fine * 3.0))); } }
      else if (garden) { hue = mix(vec3(0.72, 1.0, 0.86), vec3(1.35, 1.16, 0.66), c_); if (a_ < 0.24) earth = mix(vec3(0.4, 0.42, 0.44), vSoil, smoothstep(0.34, 0.42, abs(fract(f.y / pace.y) - 0.5))); else if (a_ > 0.82) grow = 0.0; }
      // 休耕地：翻過的土夾著雜草，沒有一株一株的作物
      bool idle = vTall < 0.2;
      if (idle) grow = 0.0;
      // 大片的深淺不同，才不像一整塊地毯
      float patch_ = sin(f.x * 0.11 + sin(f.y * 0.07) * 2.0) * sin(f.y * 0.13 + 1.7) * 0.5 + 0.5;
      vec2 cellAt = f / pace, id = floor(cellAt), q = fract(cellAt) - 0.5;
      float r = dice(id);
      q += (vec2(r, fract(r * 91.7)) - 0.5) * 0.35;
      float ang = atan(q.y, q.x);
      float leaf = 0.62 + 0.38 * cos(ang * 5.0 + r * 40.0);
      float h = (0.72 + 0.28 * fract(r * 37.3)) * (1.0 - smoothstep(0.1, 0.62, length(q) * (1.55 - leaf * 0.75)));
      float blur = smoothstep(0.22, 0.75, max(fwidth(cellAt.x), fwidth(cellAt.y)));
      h = mix(h, 0.74, blur) * grow;
      if (level > 0.0 && h < level) discard;
      float shade_ = level > 0.0 ? 0.5 + min(1.0, level / max(0.2, grow)) * 0.62 : mix(0.0, 0.92, blur);
      vec3 plant = vColor.rgb * hue * (0.84 + patch_ * 0.24 + (fract(r * 17.1) - 0.5) * 0.3 * (1.0 - blur));
      if (idle) { float mix_ = smoothstep(0.3, 0.72, patch_ * 0.6 + dice(floor(w * 1.7)) * 0.22 * (1.0 - blur) + b_ * 0.45); earth = mix(vSoil * (0.86 + 0.28 * abs(fract(f.y / pace.y) - 0.5) * (1.0 - blur)), vec3(0.2, 0.235, 0.085), mix_ * 0.85) * 1.15; }
      diffuseColor.rgb = level > 0.0 ? plant * shade_ : mix(earth * (0.72 + patch_ * 0.3), plant * 0.9, blur * edge * smoothstep(0.1, 0.55, grow));
      if (level == 0.0) {
        // 田埂長草；水圳兩邊是水泥，中間是水
        vec3 bank = vec3(0.19, 0.235, 0.075) * (0.75 + dice(floor(w * 3.0)) * 0.4 * (1.0 - blur));
        vec3 canal = mix(vec3(0.035, 0.055, 0.05), vec3(0.4, 0.385, 0.335), smoothstep(0.3, 0.36 + fine, side.x));
        canal = mix(canal, bank, smoothstep(0.56, 0.62 + fine, side.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, ditch > ridge ? canal : bank, bund);
      }
      diffuseColor.rgb *= 1.0 - wetness * 0.25;`);
  };
  m.customProgramCacheKey = () => `crop${layers}`;
  return m;
}
function cropMesh(list, [cx, cy], layers, mask) {
  const [pos, color, soil, crop, tall, upon, index] = [[], [], [], [], [], [], []];
  const [a, b] = [new THREE.Color(), new THREE.Color()];
  for (const { p, t, over } of list) {
    const c = CROPS[t];
    a.set(c.color); b.set(c.soil);
    const u = along(p);
    const start = pos.length / 3;
    for (const [x, y] of p) { pos.push(...to3(x - cx, y - cy, Y.crop)); color.push(a.r, a.g, a.b); soil.push(b.r, b.g, b.b); crop.push(u[0], -u[1], c.gap, c.row); tall.push(c.tall); upon.push(over ? 1 : 0); }
    for (const tri of THREE.ShapeUtils.triangulateShape(p.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      const [i, j, k] = tri;
      const turn = (p[j][0] - p[i][0]) * (p[k][1] - p[i][1]) - (p[j][1] - p[i][1]) * (p[k][0] - p[i][0]);
      index.push(...(turn > 0 ? [i, j, k] : [i, k, j]).map((v) => v + start));
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  const set = (name, v, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(v, n));
  set('position', pos, 3); set('normal', pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3); set('color', color, 3); set('soil', soil, 3); set('crop', crop, 4); set('tall', tall, 1); set('over', upon, 1);
  // 最上層先畫，下面被擋住的就不用再算
  g.setAttribute('level', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: layers + 1 }, (_, i) => 1 - i / layers)).map((v) => v * 0.95), 1));
  g.setIndex(index);
  g.instanceCount = layers + 1;
  const material = cropMaterial(layers);
  const red = new Uint8Array(MASK * MASK * 2);
  for (let i = 0; i < MASK * MASK; i++) { red[i * 2] = Math.max(mask.px[i * 4], mask.px[i * 4 + 1]); red[i * 2 + 1] = mask.px[i * 4 + 2]; }
  const tex = new THREE.DataTexture(red, MASK, MASK, THREE.RGFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  material.userData.mask.value = tex;
  material.userData.home.value.set(cx, -cy);
  const mesh = new THREE.Mesh(g, material);
  mesh.position.set(...to3(cx, cy));
  mesh.receiveShadow = true;
  g.computeBoundingSphere();
  mesh.userData.free = () => { tex.dispose(); material.dispose(); };
  return mesh;
}

// ---------- 魚塭和鹽田的土堤 ----------
const BANK = [[-1.25, 0], [-0.5, 0.5], [0.5, 0.5], [1.15, 0]];
// 河岸：靠陸地是草坡，靠水是水泥護坡
const LEVEE = [[-3.4, 0], [-1, 0.95], [0.5, 0.95], [2.4, 0]];
// 漁港的碼頭：平的水泥岸，靠水那一面是直的
const QUAY = [[-4.2, 0], [-3.9, 0.42], [0.1, 0.42], [0.16, -0.1]];
const TONES = { quay: [0xa39f93, 0xbdb8aa, 0x8f8b80], river: [0xa9a79c, 0xb6b2a5, 0x74824e], grass: [0x6f7d48, 0x8d8a63, 0x8f9088], salt: [0x8d8878, 0xa39d8c, 0x8d8b84] };
function* banks(list, origin, mask, size, quays = []) {
  const docked = ([x, y]) => quays.some(([x1, y1, x2, y2]) => { const [dx, dy] = [x2 - x1, y2 - y1]; const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) < 2; });
  const [pos, normal, color] = [[], [], []];
  const seen = new Set();
  const fresh = [];
  const tone = Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, v.map((c) => new THREE.Color(c))]));
  const onBorder = (a, b) => [0, 1].some((c) => Math.abs(a[c] - b[c]) < 0.02 && Math.abs(a[c] / size - Math.round(a[c] / size)) < 1e-4);
  let n = 0;
  for (const { p, t } of list) {
    const turn = p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1;
    const tall = t === 'salt' ? 0.5 : 1;
    const river = t === 'river';
    const shape = river ? LEVEE : BANK;
    for (let i = 0; i < p.length; i++) {
      const [a, b] = [p[i], p[(i + 1) % p.length]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 0.3 || onBorder(a, b)) continue;
      const u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
      const out = [u[1] * turn, -u[0] * turn];
      const parts = Math.max(1, Math.round(d / 6));
      const spot = (s) => [a[0] + u[0] * s, a[1] + u[1] * s];
      for (let k = 0; k < parts; k++) {
        const [s0, s1] = [(d * k) / parts, (d * (k + 1)) / parts];
        const mid = spot((s0 + s1) / 2);
        // 馬路邊不做；兩池共用的堤只做一次
        if ([spot(s0), mid, spot(s1)].some(([x, y]) => mask.busy(x, y) || (river && (mask.busy(x + out[0] * 3.6, y + out[1] * 3.6) || mask.busy(x - out[0] * 2.4, y - out[1] * 2.4))))) continue;
        const quay = docked(mid);
        const key = (dx, dy) => `${Math.floor(mid[0] / 3) + dx},${Math.floor(mid[1] / 3) + dy},${Math.round(((Math.atan2(u[1], u[0]) + Math.PI * 2) % Math.PI) / 0.6) % 5}`;
        if ([-1, 0, 1].some((x) => [-1, 0, 1].some((y) => seen.has(key(x, y))))) continue;
        fresh.push(key(0, 0));
        const row = (s) => (quay ? QUAY : shape).map(([w, h]) => { const q = spot(s); return to3(q[0] - out[0] * w - origin[0], q[1] - out[1] * w - origin[1], Y.bank + h * (quay ? 1 : tall)); });
        const [r0, r1] = [row(s0 - 0.3), row(s1 + 0.3)];
        for (let m = 0; m < 3; m++) {
          const c = tone[quay ? 'quay' : t === 'salt' || river ? t : 'grass'][m];
          const up = m === 1 ? [0, 1, 0] : (() => { const w = m === 0 ? 1 : -1; const v = to3(out[0] * w * 0.55, out[1] * w * 0.55, 0.83); return v; })();
          const [A, B, D] = [r0[m], r1[m], r1[m + 1]];
          const [e, f] = [[0, 1, 2].map((q) => B[q] - A[q]), [0, 1, 2].map((q) => D[q] - A[q])];
          // 面要朝外，背光面才不會變黑
          const face = (e[1] * f[2] - e[2] * f[1]) * up[0] + (e[2] * f[0] - e[0] * f[2]) * up[1] + (e[0] * f[1] - e[1] * f[0]) * up[2];
          for (const v of face > 0 ? [A, B, D, A, D, r0[m + 1]] : [A, D, B, A, r0[m + 1], D]) { pos.push(...v); normal.push(...up); color.push(c.r, c.g, c.b); }
        }
      }
      if (++n % 40 === 0) yield;
    }
    for (const k of fresh) seen.add(k);
    fresh.length = 0;
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

// ---------- 樹、水車、鹽堆的模型 ----------
const shapes = {
  trunk: () => fuse([[rod([0, -0.1, 0], [0.06, 2.6, 0.04], 0.13, 5), 0x6f6254], [rod([0.06, 2.2, 0.04], [0.8, 3.7, 0.3], 0.07, 4), 0x6f6254], [rod([0.04, 2.1, 0], [-0.7, 3.6, -0.4], 0.07, 4), 0x6f6254]]),
  round: () => foliage(30),
  // 遠一點的樹：葉片少、每片大一些
  far: () => foliage(11, 2.5),
  palm: () => {
    const parts = [[rod([0, -0.1, 0], [0.12, 5.4, 0], 0.13, 6), 0x8b8272]];
    for (let i = 0; i < 9; i++) {
      // 一片葉子：先往上再垂下的兩段
      const leaf = new THREE.PlaneGeometry(2.3, 0.6, 3, 1).rotateX(-Math.PI / 2).translate(1.15, 0, 0);
      const p = leaf.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setY(k, 0.75 * x - 0.48 * x * x - Math.abs(p.getZ(k)) * 0.35); p.setZ(k, p.getZ(k) * (1 - Math.max(0, x - 1.1) * 0.6)); }
      leaf.computeVertexNormals();
      parts.push([at(leaf, 0.12, 5.35 - (i % 2) * 0.12, 0, { ry: (i / 9) * Math.PI * 2 }), i % 2 ? 0xe6efd8 : 0xffffff]);
    }
    return fuse(parts);
  },
  // 魚塭的水車：兩個浮筒、馬達和四組葉片
  wheel: () => {
    const parts = [];
    for (const z of [-0.55, 0.55]) parts.push([at(roundBox(1.7, 0.2, 0.26, 0.08, 1), 0, 0.1, z), 0x2f6fae]);
    parts.push([at(roundBox(0.5, 0.34, 0.34, 0.08, 1), 0, 0.52, 0), 0xd9dcda], [rod([0, 0.42, -1.25], [0, 0.42, 1.25], 0.03, 5), 0x8d9497]);
    for (const x of [-0.5, 0.5]) parts.push([rod([x, 0.2, -0.55], [x * 0.3, 0.46, 0], 0.025, 4), 0x8d9497], [rod([x, 0.2, 0.55], [x * 0.3, 0.46, 0], 0.025, 4), 0x8d9497]);
    const foam = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    for (const z of [-1, 1]) parts.push([at(foam.clone(), -0.25, 0.035, z * 0.98, { s: [1.5, 1, 0.55] }), 0xdfe8e6]);
    const still = parts.length;
    for (const z of [-1.05, -0.85, 0.85, 1.05]) for (let i = 0; i < 6; i++) parts.push([at(new THREE.BoxGeometry(0.16, 0.34, 0.14), 0, 0.3, 0).rotateZ((i / 6) * Math.PI * 2).translate(0, 0.42, z), 0xf0f1ec]);
    // 被打起來的水花
    const random = seeded(9);
    for (let i = 0; i < 16; i++) parts.push([new THREE.OctahedronGeometry(0.03 + random() * 0.04).translate(-0.3 - random() * 0.7, 0.15 + random() * 0.6, (i % 2 ? 1 : -1) * (0.8 + random() * 0.4)), 0xffffff]);
    const g = fuse(parts);
    const spin = new Float32Array(g.attributes.position.count);
    let k = 0;
    parts.forEach(([q], i) => { const n = (q.index ? q.index.count : q.attributes.position.count); spin.fill(i < still ? 0 : i < still + 24 ? 1 : 2 + random(), k, k + n); k += n; });
    g.setAttribute('spin', new THREE.BufferAttribute(spin, 1));
    return g;
  },
  ...Object.fromEntries(FRUITS.map((k) => [k, () => fruitShape(k)])),
  tuft: tuftShape,
  reed: reedShape,
  salt: () => fuse([[at(new THREE.ConeGeometry(0.62, 0.5, 9, 1), 0, 0.22, 0), 0xffffff]]),
};
// 距離接近邊界的樹慢慢縮小，才不會突然冒出來
const edgeAt = { value: 200 };
const tuftAt = { value: 90 };
const ownAt = Object.fromEntries(Object.keys(OWN_REACH).map((k) => [k, { value: 90 }]));
const clock = { value: 0 };
function grown(material, key) {
  material.onBeforeCompile = (s) => {
    if (key === 'round' || key === 'far' || (SORTS.includes(key) && key !== 'tomb')) airyLeaf(s); else if (key === 'tuft' || key === 'reed' || key === 'tomb') softLeaf(s);
    s.uniforms.edgeAt = key === 'tuft' ? tuftAt : ownAt[key] ?? edgeAt;
    s.uniforms.landClock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float edgeAt, landClock;${key === 'wheel' ? '\nattribute float spin;' : ''}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        ${key === 'wheel' ? 'if (spin > 0.5 && spin < 1.5) { float a = landClock * 5.0; vec2 q = transformed.xy - vec2(0.0, 0.42); transformed.xy = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a)) + vec2(0.0, 0.42); } else if (spin > 1.5) { float f = fract(landClock * 1.7 + spin * 5.0); transformed.x -= f * 0.6; transformed.y += 2.6 * f * (1.0 - f) - 0.25; }' : ''}
        vec3 rootAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        transformed *= 1.0 - smoothstep(edgeAt * 0.86, edgeAt, distance(rootAt.xz, cameraPosition.xz));`);
  };
  material.customProgramCacheKey = () => `grown${key}`;
  return material;
}

// 每 8 公尺一圈數有幾棵，找出放得下 cap 棵的最大半徑
function split(list, cap, reach) {
  if (list.length <= cap) return [reach];
  const rings = new Uint32Array(Math.ceil(reach / 8) + 1);
  for (const [d] of list) rings[Math.floor(d / 8)]++;
  let [k, sum] = [0, 0];
  while (k < rings.length && sum + rings[k] <= cap) sum += rings[k++];
  return [Math.max(8, k * 8)];
}

export class Land {
  constructor(parent, { small = false } = {}) {
    Object.assign(this, { small, parent, tiles: new Map(), at: null, dirty: false, layers: small ? 4 : 7 });
    this.full = this.reach = small ? 150 : 260;
    this.bank = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.turf = new Turf(parent, { small });
    this.crops = new Crops(parent, { small, clock });
    const caps = small ? { round: 170, far: 520, palm: 60, wheel: 14, salt: 90, tuft: 520 } : { round: 620, far: 2400, palm: 160, wheel: 40, salt: 260, tuft: 2200 };
    caps.trunk = caps.round;
    for (const k of PARK_SORTS) caps[k] = k === 'royal' ? (small ? 14 : 50) : small ? 45 : 170;
    for (const k of GARDEN) caps[k] = k === 'areca' ? (small ? 40 : 130) : small ? 14 : 50;
    Object.assign(caps, small ? { bamboo: 70, bush: 360, mangrove: 260, reed: 260, tomb: 260 } : { bamboo: 300, bush: 1800, mangrove: 1100, reed: 1100, tomb: 1000 });
    for (const k of FRUITS) caps[k] = small ? 48 : 130;
    this.sets = Object.entries(caps).map(([make, cap]) => {
      const leafy = make === 'round' || make === 'far' || make === 'palm' || make === 'tuft' || make === 'reed' || SORTS.includes(make);
      const mesh = new THREE.InstancedMesh(shapes[make]?.() ?? parkTree(make), SORTS.includes(make) ? grown(petalMaterial(), make) : make === 'tuft' || make === 'reed' ? grown(new THREE.MeshLambertMaterial({ map: make === 'reed' ? reedBlades() : grassBlades(), side: THREE.DoubleSide, alphaTest: 0.4 }), make) : make === 'round' || make === 'far' ? grown(leafMaterial(), make) : grown(new THREE.MeshLambertMaterial({ vertexColors: true, side: make === 'palm' ? THREE.DoubleSide : THREE.FrontSide }), make), cap);
      if (leafy) mesh.setColorAt(0, new THREE.Color());
      Object.assign(mesh, { count: 0, frustumCulled: false, castShadow: leafy && make !== 'far' && make !== 'tuft' && make !== 'bush' && make !== 'reed' && !small, receiveShadow: make === 'tuft' });
      parent.add(mesh);
      return { make, cap, mesh, leafy, own: SORTS.includes(make) };
    });
  }

  // 依分塊資料排出作物、土堤和樹。分好幾步做，開車時才不會停頓
  * build(key, data, origin, size, group, rural = 0) {
    const list = data.areas.filter((a) => a.t).concat(data.areas.filter((a) => a.k === 1 && !a.t && a.p.length > 6).map((a) => ({ t: 'river', p: a.p })));
    const wild = this.hills?.near(origin, size);
    const plots = (this.plots?.[key] ?? []).map((a) => ({ t: a.t, p: pairs(a.p) }));
    if (!list.length && !plots.length && !data.trees?.length && !wild && !data.roads.length) return;
    const areas = layered(list.map((a) => ({ t: a.t, p: pairs(a.p) })));
    const mask = yield* maskOf(data, origin, size, areas.filter((a) => a.inner).map((a) => a.p));
    yield;
    const crops = areas.filter((a) => CROPS[a.t] && area(a.p) > 30);
    if (crops.length) { const m = cropMesh(crops, origin, this.layers, mask); m.userData.layers = this.layers; group.add(m); yield; }
    const pool = (a) => data.pools?.some(([x, y]) => Math.abs(a.p[0][0] - x) < 0.1 && Math.abs(a.p[0][1] - y) < 0.1);
    const g = yield* banks(areas.filter((a) => !pool(a)).filter((a) => ((a.t === 'fish' || a.t === 'pond' || a.t === 'salt') && area(a.p) > 60) || (a.t === 'river' && area(a.p) > 900)), origin, mask, size, this.quays?.[key]);
    if (g) { const m = new THREE.Mesh(g, this.bank); m.position.set(...to3(...origin)); m.receiveShadow = true; group.add(m); }
    yield;
    const plants = areas.filter((a) => area(a.p) > 30);
    if (plants.length) this.crops.set(key, plants.map((a) => ({ ...a, u: along(a.p) })), (x, y, over) => mask.busy(x, y) || mask.wet(x, y) || (over && mask.inner(x, y)), origin);
    const cells = new Map();
    // grove 是野生的樹，那裡如果是山坡，改由 hills.js 排樹
    const put = (make, x, y, heading, s, tone, grove = false, fruit = null) => {
      if (isWonder(x, y)) return;
      const k = `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`;
      if (!cells.has(k)) cells.set(k, { at: [(Math.floor(x / CELL) + 0.5) * CELL, (Math.floor(y / CELL) + 0.5) * CELL], list: [] });
      cells.get(k).list.push({ make, x, y, heading, size: s, tone, grove, fruit });
    };
    // 樹底下的灌木
    const low = seeded((Math.imul(origin[0] | 0, 6151) ^ Math.imul(origin[1] | 0, 92821)) >>> 1 || 1);
    const beside = nearRoads(data.roads, pairs);
    const under = (x, y, inside) => {
      const many = beside(x, y) * 4;
      for (let k = 0; k < many; k++) {
        const [a, r, s, tone] = [low() * 6.28, 1.6 + low() * 4, low(), low()];
        const q = [x + Math.cos(a) * r, y + Math.sin(a) * r];
        if (mask.busy(...q) || mask.wet(...q) || mask.busy(q[0] + 1.5, q[1]) || mask.busy(q[0] - 1.5, q[1]) || mask.busy(q[0], q[1] + 1.5) || mask.busy(q[0], q[1] - 1.5) || (inside && !within(q, inside))) continue;
        put('bush', ...q, a, 0.65 + s * s * 1.05, tone, true);
      }
    };
    const random = seeded((Math.imul(origin[0] | 0, 7919) ^ Math.imul(origin[1] | 0, 104729)) >>> 1 || 1);
    for (const { t, p, over } of [...areas, ...plots]) {
      const rule = GROVES[t] ?? (t === 'salt' ? { step: 7, make: 'salt', size: [0.7, 1.1], neat: true } : null);
      const u = along(p);
      const n = [-u[1], u[0]];
      if (!rule) {
        if (t !== 'fish') continue;
        // 每個魚塭放一到四台水車
        const want = Math.min(4, Math.floor(area(p) / 1500));
        const c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
        for (let i = 0; i < want; i++) { const d = (i - (want - 1) / 2) * 16; const q = [c[0] + u[0] * d, c[1] + u[1] * d]; if (within(q, p) && !mask.busy(...q)) put('wheel', ...q, Math.atan2(u[1], u[0]) + (i % 2) * Math.PI, 1, 0); }
        continue;
      }
      const s = p.map((q) => [q[0] * u[0] + q[1] * u[1], q[0] * n[0] + q[1] * n[1]]);
      const box = [0, 1].map((c) => [Math.min(...s.map((q) => q[c])), Math.max(...s.map((q) => q[c]))]);
      const wild = rule.neat ? 0.12 : 0.8;
      const fruit = t === 'fruit' ? fruitAt(...p[0]) : null;
      let count = 0;
      // 對齊全地圖的格線，被分塊切開的同一片果園才接得起來
      const first = (v) => Math.ceil(v / rule.step) * rule.step;
      for (let a = first(box[0][0]); a < box[0][1]; a += rule.step) {
        for (let b = first(box[1][0]); b < box[1][1]; b += rule.step) {
          const [da, db] = [a + (random() - 0.5) * rule.step * wild, b + (random() - 0.5) * rule.step * wild];
          const q = [u[0] * da + n[0] * db, u[1] * da + n[1] * db];
          const [s1, tone, turn] = [random(), random(), random()];
          if (!within(q, p) || mask.busy(...q) || (over && mask.inner(...q)) || (rule.make !== 'salt' && (mask.wet(...q) || mask.busy(q[0] + 2, q[1]) || mask.busy(q[0] - 2, q[1]) || mask.busy(q[0], q[1] + 2) || mask.busy(q[0], q[1] - 2)))) continue;
          if (rule.sparse > (tone * 31) % 1) continue;
          const kind = t === 'marsh' ? marshAt(...q) : t === 'golf' ? (marshAt(q[0] * 1.7, q[1] * 1.7) === 'mangrove' ? 'round' : null) : t === 'tomb' && (tone * 53) % 1 < 0.05 ? 'round' : rule.make;
          if (!kind || (t === 'scrub' && plots.some((m) => m.t === 'marsh' && within(q, m.p)))) continue;
          if (t === 'wood' && data.glades?.some((g) => within(q, g))) continue; // 樹林中間的空地
          const reed = t === 'wood' && bambooAt(...q);
          put(reed ? 'bamboo' : kind, ...q, rule.face ? Math.atan2(u[1], u[0]) + (turn - 0.5) * 0.35 : turn * 6.28, reed ? 0.8 + s1 * 0.5 : rule.size[0] + s1 * (rule.size[1] - rule.size[0]), t === 'scrub' ? 0.4 + tone * 0.6 : tone, !rule.neat, fruit);
          if (t === 'wood') under(...q, p);
        }
        if (++count % 12 === 0) yield;
      }
    }
    // 山腳和路之間的樹林：不在田裡、水裡、路上和房子旁邊
    if (wild) {
      const STEP = 7.5;
      const fields = areas.filter((a) => a.t !== 'river').map((a) => ({ p: a.p, box: [0, 1].flatMap((c) => [Math.min(...a.p.map((q) => q[c])), Math.max(...a.p.map((q) => q[c]))]) }));
      const taken = (x, y) => mask.busy(x, y) || mask.wet(x, y);
      let rows = 0;
      for (let a = origin[0] - size / 2 + STEP / 2; a < origin[0] + size / 2; a += STEP) {
        for (let b = origin[1] - size / 2 + STEP / 2; b < origin[1] + size / 2; b += STEP) {
          const [x, y, s1, tone, turn] = [a + (random() - 0.5) * 6, b + (random() - 0.5) * 6, random(), random(), random()];
          if (!this.hills.foot(x, y) || taken(x, y) || taken(x + 3, y) || taken(x - 3, y) || taken(x, y + 3) || taken(x, y - 3) || this.hills.height(x, y) > 0.3) continue;
          if (fields.some(({ p, box }) => x > box[0] && x < box[1] && y > box[2] && y < box[3] && within([x, y], p))) continue;
          const reed = bambooAt(x, y);
          put(reed ? 'bamboo' : 'round', x, y, turn * 6.28, reed ? 0.8 + s1 * 0.5 : 0.6 + s1 * s1 * 0.95, tone, reed);
          under(x, y);
        }
        if (++rows % 8 === 0) yield;
      }
    }
    // 村子屋旁的香蕉、檳榔、木瓜和菜園
    for (const o of yield* gardens(data, mask, origin, size, rural)) if (!this.hills || this.hills.height(o.x, o.y) < 0.2) put(o.make, o.x, o.y, o.heading, o.size, o.tone);
    // 空地的雜草
    const spots = yield* weeds(data, mask, origin, size, (a, b) => wildAt(data, origin, size, a, b));
    // 水泥地上只有少少幾叢
    const PAVE = 26;
    const hard = data.buildings.length ? pavedGrid(data, origin, size, PAVE) : null;
    const firm = (x, y) => { if (!hard) return 0; const c = (v, o) => Math.max(0, Math.min(PAVE - 1, Math.round(((v - o) / size + 0.5) * (PAVE - 1)))); return hard[c(y, origin[1]) * PAVE + c(x, origin[0])] * (1 - wildAt(data, origin, size, x, y) * 0.55); };
    for (const [x, y, s, tone] of spots) if (((tone * 97) % 1 < 0.22 || firm(x, y) < 0.42) && !isWonder(x, y) && (!this.hills || this.hills.height(x, y) < 0.2)) { put('tuft', x, y, tone * 6.28, s, tone); const { list } = cells.get(`${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`); list.at(-1).z = -0.02; }
    this.turf.set(key, yield* turfOf(data, origin, size, { paths: data.trails, paved: data.stone, firm }), Boolean(wild));
    // 公園的樹
    for (let i = 0; i + 2 < (data.trees?.length ?? 0); i += 3) { const [x, y, s] = data.trees.slice(i, i + 3); if (onAxis(x, y) || (this.hills?.height(x, y) ?? 0) > 0.2) continue; put(parkSort(x, y), x, y, (x * 7.3 + y * 3.1) % 6.28, s / 100, Math.abs(Math.sin(x * 3.7 + y * 9.1))); }
    if (cells.size) { this.tiles.set(key, [...cells.values()]); this.dirty = true; }
  }

  drop(key) { this.turf.drop(key); this.crops.drop(key); if (this.tiles.delete(key)) this.dirty = true; }
  setThrift(n) { this.turf.setThrift(n); this.crops.setThrift(n); this.reach = this.full * [1, 0.8, 0.62][n]; this.dirty = true; }

  update(x, y, t) {
    clock.value = t % 1000;
    this.crops.update(x, y);
    this.turf.update(x, y, (a, b) => this.hills?.height(a, b) ?? 0);
    if (this.hills && this.hills.changed !== this.seen) { this.seen = this.hills.changed; this.dirty = true; }
    if (!this.dirty && this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 10) return;
    this.dirty = false;
    this.at = [x, y];
    const near = {};
    for (const q of this.hills?.trees(x, y, this.reach) ?? []) (near[bambooAt(q[1].x, q[1].y) ? 'bamboo' : 'round'] ??= []).push(q);
    for (const cells of this.tiles.values()) for (const c of cells) if (Math.hypot(c.at[0] - x, c.at[1] - y) < this.reach + CELL * 0.71) for (const o of c.list) { const d = Math.hypot(o.x - x, o.y - y); if (d < this.reach) { o.z ??= this.hills?.height(o.x, o.y) ?? 0; if (!(o.grove && o.z > 0.3)) (near[o.make] ??= []).push([d, o]); } }
    const pose = new THREE.Object3D();
    const tint = new THREE.Color();
    edgeAt.value = this.reach;
    const room = Object.fromEntries(this.sets.map((s) => [s.make, s.cap]));
    // 畫不下的竹子在遠處用一般的樹代替
    const [reeds] = split(near.bamboo ?? [], room.bamboo, this.reach);
    for (const q of near.bamboo ?? []) if (q[0] >= reeds) (near.round ??= []).push(q);
    near.bamboo = (near.bamboo ?? []).filter(([d]) => d < reeds);
    for (const q of near.round ?? []) if (q[1].fruit) (near[q[1].fruit] ??= []).push(q);
    for (const [k, far] of Object.entries(OWN_REACH)) { [ownAt[k].value] = split(near[k] ?? [], room[k], far[this.small ? 0 : 1]); near[k] = (near[k] ?? []).filter(([d]) => d < ownAt[k].value); }
    // 近的樹用細緻的模型，遠的用簡單的
    const all = near.round ?? [];
    const [close] = split(all, room.round, this.reach);
    const [whole] = split(all, room.round + room.far, this.reach);
    const swap = Math.min(close, whole);
    near.round = all.filter(([d]) => d < swap);
    near.far = all.filter(([d]) => d >= swap && d < whole);
    edgeAt.value = whole;
    const grass = near.tuft ?? [];
    [tuftAt.value] = split(grass, room.tuft, this.small ? 75 : 130);
    near.tuft = grass.filter(([d]) => d < tuftAt.value);
    for (const { make, cap, mesh, leafy, own } of this.sets) {
      let list = near[make === 'trunk' ? 'round' : make] ?? [];
      if (list.length > cap) { list.sort((a, b) => a[0] - b[0]); list = list.slice(0, cap); }
      list.forEach(([, o], i) => {
        pose.position.set(...to3(o.x, o.y, (o.z ?? 0) - 0.03));
        pose.rotation.y = o.heading;
        pose.scale.setScalar(o.size);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        if (own) { const k = 0.86 + ((o.tone * 7) % 1) * 0.2; mesh.setColorAt(i, tint.setRGB(k, k, k)); } else if (make === 'round' || make === 'far' || make === 'tuft' || make === 'reed') { const k = 0.78 + ((o.tone * 7) % 1) * 0.35; mesh.setColorAt(i, tint.setRGB(k * (0.82 + o.tone * 0.3), k, k * 0.85)); } else if (leafy) mesh.setColorAt(i, tint.setHSL(0.23 + o.tone * 0.07, 0.34 + o.tone * 0.12, 0.2 + ((o.tone * 7) % 1) * 0.09));
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (leafy) mesh.instanceColor.needsUpdate = true;
    }
  }

  // 開場先畫一次，開車途中才不會為了準備材質而停頓
  sample(group) {
    const p = [0, 0, 1, 0, 1, 1, 0, 1];
    const m = cropMesh([{ t: 'rice', p: pairs(p) }], [0, 0], this.layers, { px: new Uint8ClampedArray(MASK * MASK * 4) });
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    const b = new THREE.Mesh(g, this.bank);
    b.receiveShadow = true;
    m.frustumCulled = b.frustumCulled = false;
    group.add(m, b);
    for (const { mesh, leafy } of this.sets) { mesh.count = 1; mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); if (leafy) mesh.instanceColor.needsUpdate = true; mesh.instanceMatrix.needsUpdate = true; }
    this.at = null;
    this.keep = m.material; // 留著，編譯好的程式才不會被丟掉
    return () => { m.geometry.dispose(); for (const { mesh } of this.sets) mesh.count = 0; };
  }
}

// 地面顏色：市區是水泥土色，越空曠草越多。數字由建置程式算好，相鄰分塊接得起來
const [SOIL, GRASS] = [new THREE.Color(0x989181), new THREE.Color(0x7d8b58)];
export const wildAt = (data, origin, size, x, y) => {
  if (!data.g) return 0;
  const n = Math.sqrt(data.g.length);
  const c = (v, o) => Math.max(0, Math.min(n - 1, Math.round(((v - o) / size + 0.5) * (n - 1))));
  return Number(data.g[c(y, origin[1]) * n + c(x, origin[0])]) / 9;
};
// 格點離最近的房子多近：貼著牆是 1，32 公尺外是 0。房子旁邊的地多半鋪了水泥或柏油，鄉下少一點
export function pavedGrid(data, origin, size, n) {
  const grid = new Float32Array(n * n);
  const step = size / (n - 1);
  const [x0, y0] = [origin[0] - size / 2, origin[1] - size / 2];
  for (const { p } of [...data.buildings, ...(data.filler ?? [])]) {
    let [a, b, c, d] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]); }
    for (let j = Math.max(0, Math.ceil((c - 32 - y0) / step)); j <= Math.min(n - 1, Math.floor((d + 32 - y0) / step)); j++) for (let i = Math.max(0, Math.ceil((a - 32 - x0) / step)); i <= Math.min(n - 1, Math.floor((b + 32 - x0) / step)); i++) {
      const [x, y] = [x0 + i * step, y0 + j * step];
      let best = x > a && x < b && y > c && y < d ? 9 : 1024; // 在外框裡面當成很近
      for (let k = 0, m = p.length - 2; k < p.length; m = k, k += 2) { const [dx, dy] = [p[k] - p[m], p[k + 1] - p[m + 1]]; const t = Math.max(0, Math.min(1, ((x - p[m]) * dx + (y - p[m + 1]) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, (x - p[m] - dx * t) ** 2 + (y - p[m + 1] - dy * t) ** 2); }
      const v = Math.min(1, Math.max(0, (32 - Math.sqrt(best)) / 23));
      if (v > grid[j * n + i]) grid[j * n + i] = v;
    }
  }
  return grid;
}
export function groundTile(data, origin, size, y, material, fine = 41) {
  const town = data.buildings.length || data.filler?.length;
  if (!town && (!data.g || /^0*$/.test(data.g))) return null;
  const n = town ? fine : Math.sqrt(data.g.length);
  const near = town ? pavedGrid(data, origin, size, n) : new Float32Array(n * n);
  const [pos, color, paved, index] = [[], [], [], []];
  const green = (i, j) => { if (!data.g) return 0; const m = Math.sqrt(data.g.length); const [u, v] = [(i / (n - 1)) * (m - 1), (j / (n - 1)) * (m - 1)]; const [a, b] = [Math.min(m - 2, Math.floor(u)), Math.min(m - 2, Math.floor(v))]; const q = (s, t) => Number(data.g[t * m + s]) / 9; const [f, h] = [u - a, v - b]; return (q(a, b) * (1 - f) + q(a + 1, b) * f) * (1 - h) + (q(a, b + 1) * (1 - f) + q(a + 1, b + 1) * f) * h; };
  const c = new THREE.Color();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    pos.push(...to3((i / (n - 1) - 0.5) * size, (j / (n - 1) - 0.5) * size, y));
    const wild = green(i, j);
    c.copy(SOIL).lerp(GRASS, wild);
    paved.push(near[j * n + i] * (1 - wild * 0.55));
    color.push(c.r, c.g, c.b);
    if (i && j) { const k = j * n + i; index.push(k - n - 1, k - n, k, k - n - 1, k, k - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('paved', new THREE.Float32BufferAttribute(paved, 1));
  g.setIndex(index);
  const m = new THREE.Mesh(g, material);
  m.position.set(...to3(...origin));
  m.receiveShadow = true;
  return m;
}
