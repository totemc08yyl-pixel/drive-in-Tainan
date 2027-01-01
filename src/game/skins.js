// 街屋的外牆：六種面材（二丁掛、馬賽克、洗石子、油漆、直貼長條磚、方塊磁磚），還有陽台、樓板線和直條飾柱。
// 哪一棟用哪一種是示意。面材記在頂點顏色的透明度裡，全部畫在同一個網格，不會多畫一次。
import * as THREE from 'three';
import { noise, seeded } from './textures.js';

export const SKINS = ['brick', 'mosaic', 'pebble', 'paint', 'strip', 'square'];
// 一張圖代表幾公尺見方
const METRES = [1.2, 0.8, 1.6, 4.8, 0.9, 1.2];
const code = (skin) => 1 - SKINS.indexOf(skin) / 10;
export const skinOf = (a) => Math.round((1 - a) * 10);
const tint = (skin, hex) => Object.assign(new THREE.Color(hex), { a: code(skin) });
// 街上常見的搭配，重複的是比較多的
export const SKIN_COLORS = [
  ['brick', 0xe6dfd0], ['brick', 0xcdb7a3], ['brick', 0x9d5f4c], ['brick', 0xb8a98c], ['brick', 0x8d6a58], ['brick', 0xcfd3d4],
  ['mosaic', 0xd9c7c0], ['mosaic', 0xb9ccc4], ['mosaic', 0xe9e4da], ['mosaic', 0xa9bccb], ['mosaic', 0xd8c48e],
  ['pebble', 0xc9c2b4], ['pebble', 0xa9a69e], ['pebble', 0xd9d0bd],
  ['paint', 0xe9e2d2], ['paint', 0xdcc9a8], ['paint', 0xd6dcd8], ['paint', 0xc9a48c], ['paint', 0xb9c6ae], ['paint', 0xe7d3c6],
  ['strip', 0xa9765e], ['strip', 0xe3ddcf], ['strip', 0x8b8f8d], ['strip', 0xc2a888],
  ['square', 0xeceae3], ['square', 0xdfe6e4], ['square', 0xe8d9c8],
].map(([skin, hex]) => tint(skin, hex));

// 各種面材的灰階圖，畫在同一組貼圖的不同層
function paintSkin(g, n, size) {
  const random = seeded(610 + n);
  const grid = (cols, rows, gap, joint, tone, shift = 0) => {
    g.fillStyle = joint; g.fillRect(0, 0, size, size);
    const [w, h] = [size / cols, size / rows];
    for (let y = 0; y < rows; y++) for (let x = shift ? -1 : 0; x < cols; x++) {
      const v = Math.round(tone());
      g.fillStyle = `rgb(${v},${v},${v})`;
      const px = (x + (y % 2) * shift) * w;
      for (const k of x < 0 ? [0, size] : [0]) g.fillRect(px + k + gap / 2, y * h + gap / 2, w - gap, h - gap);
    }
  };
  if (n === 0) { grid(5, 16, 2, '#b4b2ae', () => 226 + random() * 29, 0.5); return; }
  if (n === 1) { grid(18, 18, 2, '#aaa8a2', () => 196 + random() * 59); return; }
  if (n === 4) { grid(15, 4, 2, '#9f9c96', () => 214 + random() * 41); return; }
  if (n === 5) { grid(8, 8, 2, '#a5a49e', () => 238 + random() * 17); return; }
  const tone = noise(size, n === 2 ? 64 : 5, n === 2 ? 4 : 6, 620 + n);
  const image = g.createImageData(size, size);
  tone.forEach((v, i) => { const c = n === 2 ? 214 + (v - 0.5) * 120 + (random() - 0.5) * 46 : 236 + (v - 0.5) * 34; image.data.set([c, c, c * 0.99, 255], i * 4); });
  g.putImageData(image, 0, 0);
  if (n === 2) { g.fillStyle = 'rgba(70,66,60,.55)'; g.fillRect(0, 0, size, 3); g.fillRect(0, 0, 3, size); return; } // 洗石子的分割縫
  for (let i = 0; i < 16; i++) { // 油漆牆的雨痕，上下都淡出
    const [x, y, h] = [random() * size, random() * size, size * (0.2 + random() * 0.4)];
    for (const k of y + h > size ? [0, -size] : [0]) {
      const f = g.createLinearGradient(0, y + k, 0, y + k + h);
      f.addColorStop(0, 'rgba(70,64,54,0)'); f.addColorStop(0.15, `rgba(70,64,54,${(random() * 0.16).toFixed(2)})`); f.addColorStop(1, 'rgba(70,64,54,0)');
      g.fillStyle = f; g.fillRect(x, y + k, 2 + random() * 7, h);
    }
  }
}
export function skinTexture(size = 256) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(size * size * 4 * SKINS.length);
  SKINS.forEach((_, n) => { paintSkin(g, n, size); data.set(g.getImageData(0, 0, size, size).data, size * size * 4 * n); });
  const t = new THREE.DataArrayTexture(data, size, size, SKINS.length);
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return t;
}
// 貼圖座標一律以 1.2 公尺為一單位，這裡換成各種面材自己的大小
export function skinned(material, skins = skinTexture()) {
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    base.call(material, s, r);
    s.uniforms.skins = { value: skins };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray skins;')
      .replace('#include <map_fragment>', `float skin = floor((1.0 - vColor.a) * 10.0 + 0.5);
      float skinUnit = skin < 0.5 ? ${unit(0)} : skin < 1.5 ? ${unit(1)} : skin < 2.5 ? ${unit(2)} : skin < 3.5 ? ${unit(3)} : skin < 4.5 ? ${unit(4)} : ${unit(5)};
      diffuseColor *= texture(skins, vec3(vMapUv * skinUnit, skin));`);
  };
  material.customProgramCacheKey = () => 'skinned';
  return material;
}
const unit = (n) => (1.2 / METRES[n]).toFixed(4);

// ---------- 立面：陽台、樓板線、直條飾柱 ----------
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const paint = (hex) => new THREE.Color(hex);
const T = { slab: paint(0xcfcbc0), under: paint(0xa9a69c), cap: paint(0xdedad0), steel: paint(0xd5dadb), dark: paint(0x50585a) };
const TRIMS = [0xe9e6dd, 0xd8d2c4, 0xa9aaa4, 0x9a6a55].map(paint);
export const DEEP = 0.95;
// 這一間要做成哪一種。gap 是離馬路多遠：太近就不做陽台，才不會伸到路上
export function faceOf([x, y], gap) {
  const dice = Math.abs(Math.sin(x * 12.99 + y * 78.23) * 4375.85) % 1;
  const sort = dice < 0.26 ? 'porch' : dice < 0.52 ? 'bands' : dice < 0.68 ? 'fins' : 'plain';
  return sort === 'porch' && gap < 1.4 ? { sort: 'bands', dice } : { sort, dice };
}
export function dressFace(e, { s0, s1, top, floors, FLOOR, face, color, columns, out, low, small }) {
  // ends 是左右兩側的面；手機版省掉樓板線的側面
  const box = (list, a, z, d, h0, h1, c, ends = true) => {
    const [w, h] = [(z - a) / 1.2, (h1 - h0) / 1.2];
    const uv = (k) => [[0, 0], [k, 0], [k, h], [0, h]];
    list.add([e.P(a, d, h0), e.P(z, d, h0), e.P(z, d, h1), e.P(a, d, h1)], e.n, uv(w), c);
    if (!ends) return;
    list.add([e.P(a, 0, h0), e.P(a, d, h0), e.P(a, d, h1), e.P(a, 0, h1)], e.left, uv(-d / 1.2), c);
    list.add([e.P(z, d, h0), e.P(z, 0, h0), e.P(z, 0, h1), e.P(z, d, h1)], e.right, uv(-d / 1.2), c);
  };
  const flat = (a, z, d, h, up, c) => out.paint.add([e.P(a, d, h), e.P(z, d, h), e.P(z, 0, h), e.P(a, 0, h)], [0, 0, up], UV, c);
  const trim = TRIMS[Math.floor(face.dice * 97) % TRIMS.length];
  if (face.sort === 'bands') for (let f = 1; f <= floors; f++) {
    const h = f * FLOOR;
    if (h + 0.14 > top || (f === 1 && low)) continue;
    box(out.paint, s0, s1, -0.12, h - 0.14, h + 0.14, trim, !small); if (!small || f < 3) flat(s0, s1, -0.12, h - 0.14, -1, trim);
  }
  if (face.sort === 'fins') for (let i = 1; i < columns; i++) { const s = s0 + ((s1 - s0) * i) / columns; box(out.paint, s - 0.11, s + 0.11, -0.2, FLOOR + (low ? 0.8 : 0), top, trim); }
  if (face.sort !== 'porch') return;
  const [a, z] = [s0 + 0.42, s1 - 0.42];
  const railed = (face.dice * 31) % 1 < 0.4;
  for (let f = low ? 2 : 1; f < floors; f++) {
    const h = f * FLOOR;
    if (h + 2.7 > top) break;
    box(out.paint, a, z, -DEEP, h - 0.16, h + 0.04, T.slab); flat(a, z, -DEEP, h - 0.16, -1, T.under); if (!small) flat(a, z, -DEEP, h + 0.04, 1, T.slab);
    if (!railed) { // 矮牆
      box(out.tile, a, z, -DEEP, h + 0.04, h + 0.98, color);
      if (!small) out.paint.add([e.P(a, -DEEP + 0.12, h + 0.04), e.P(z, -DEEP + 0.12, h + 0.04), e.P(z, -DEEP + 0.12, h + 0.98), e.P(a, -DEEP + 0.12, h + 0.98)], [-e.n[0], -e.n[1], 0], UV, T.slab);
      out.paint.add([e.P(a - 0.04, -DEEP - 0.04, h + 1), e.P(z + 0.04, -DEEP - 0.04, h + 1), e.P(z + 0.04, -DEEP + 0.16, h + 1), e.P(a - 0.04, -DEEP + 0.16, h + 1)], [0, 0, 1], UV, T.cap);
      continue;
    }
    const metal = (face.dice * 53) % 1 < 0.5 ? T.steel : T.dark; // 欄杆
    const bar = (p, q, n, wide) => out.rail.add([[...p, h + 0.04], [...q, h + 0.04], [...q, h + 1.02], [...p, h + 1.02]].map(([x, y, k]) => [x, y, k]), n, [[0, 0], [wide, 0], [wide, 1], [0, 1]], metal);
    const at = (s, d) => e.P(s, d, 0).slice(0, 2);
    bar(at(a, -DEEP), at(z, -DEEP), e.n, (z - a) / 1.1); bar(at(a, 0), at(a, -DEEP), e.left, 1); bar(at(z, -DEEP), at(z, 0), e.right, 1);
  }
}
