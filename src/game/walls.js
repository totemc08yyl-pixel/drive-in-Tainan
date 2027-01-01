// 大樓外牆的貼圖：一張圖分四區，每區 4×4 格，一格是一層樓高、3.2 公尺寬。
// 0 一般窗、1 辦公大樓的整排玻璃、2 公寓陽台、3 學校走廊。哪一區由頂點顏色的透明度決定。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { seeded } from './textures.js';

export const CELLS = 4;
export const WALL = { plain: 0, office: 1, balcony: 2, corridor: 3 };
// 透明度欄位存種類，著色器再讀回來
export const wallColor = (color, kind) => ({ r: color.r, g: color.g, b: color.b, a: 1 - kind / 3 });

const shade = (c, k) => `rgb(${c.map((v) => Math.round(v * k))})`;
// pen：fill(種類, 顏色, x, y, 寬, 高)。種類是 wall、frame 或 glass，反射圖只畫後兩種
function plain({ fill, glass, random }) {
  for (let i = 0; i < 26; i++) fill('wall', `rgba(90,80,66,${(random() * 0.07).toFixed(3)})`, random() * 118, random() * 90, 2 + random() * 9, 14 + random() * 38);
  fill('wall', 'rgba(70,62,52,.22)', 24, 93, 80, 16);
  fill('wall', '#dcdcd8', 0, 116, 128, 8);
  fill('wall', 'rgba(60,56,50,.35)', 0, 124, 128, 3);
  fill('wall', 'rgba(50,48,44,.55)', 22, 25, 84, 4);
  fill('frame', '#c9cdcd', 24, 28, 80, 62);
  for (const [x, y, w, h] of [[29, 33, 33, 52], [66, 33, 33, 52]]) { glass(x, y, w, h); if (random() < 0.3) fill('wall', ['#cfc6b2', '#b9c0be', '#a98f72'][Math.floor(random() * 3)], x, y, w, h * (0.35 + random() * 0.6)); }
}
function office({ fill, glass, random }) {
  fill('wall', 'rgba(60,62,64,.28)', 0, 98, 128, 30);
  fill('wall', '#e9eae8', 0, 108, 128, 9);
  fill('frame', '#8f979a', 0, 17, 128, 82);
  for (let i = 0; i < 4; i++) { glass(i * 32 + 1.5, 20, 29, 20); glass(i * 32 + 1.5, 42, 29, 54); if (random() < 0.34) fill('wall', random() < 0.5 ? '#c8cbc6' : '#b4bab8', i * 32 + 1.5, 42, 29, 10 + random() * 36); }
  fill('wall', 'rgba(30,32,34,.4)', 0, 14, 128, 3);
}
function balcony(pen, column) {
  const { fill, glass, random } = pen;
  if (column % 2) { plain(pen); return; }
  fill('wall', '#8b867d', 5, 12, 118, 100);
  fill('wall', 'rgba(20,20,20,.45)', 5, 12, 118, 16);
  fill('frame', '#b9bebe', 22, 28, 72, 80);
  for (const x of [25, 60]) { glass(x, 31, 31, 76); if (random() < 0.45) fill('wall', ['#c9bfa8', '#a9b2b0', '#b99f83'][Math.floor(random() * 3)], x, 31, 31, 76); }
  // 晾的衣服
  if (random() < 0.45) for (let i = 0; i < 4; i++) fill('wall', ['#d8d5cb', '#5f7f9c', '#b0524a', '#d9b65a', '#54605a'][Math.floor(random() * 5)], 14 + i * 24 + random() * 5, 34, 13 + random() * 6, 20 + random() * 12);
  // 欄杆
  fill('wall', '#f2f1ec', 2, 78, 124, 34);
  fill('wall', 'rgba(60,58,52,.5)', 2, 84, 124, 2);
  for (let x = 8; x < 124; x += 7) fill('wall', 'rgba(70,68,62,.3)', x, 87, 2, 22);
  fill('wall', '#e0dfd9', 0, 112, 128, 11);
  fill('wall', 'rgba(40,38,34,.45)', 0, 123, 128, 4);
  if (random() < 0.6) { fill('wall', '#d3d5d1', 98, 52, 22, 18); fill('wall', '#565b5d', 102, 55, 13, 12); }
}
function corridor({ fill, glass, random }, column) {
  fill('wall', '#77736a', 0, 14, 128, 74);
  fill('wall', 'rgba(15,15,15,.45)', 0, 14, 128, 20);
  fill('wall', '#a39d90', 0, 34, 128, 54);
  if (column % 2) { fill('wall', '#5f7d6c', 46, 36, 26, 52); glass(50, 40, 18, 14); } else { fill('frame', '#aab0ae', 24, 40, 84, 32); for (const x of [26, 54, 82]) glass(x, 42, 24, 28); }
  fill('wall', '#f0eee7', 0, 82, 128, 34);
  fill('wall', 'rgba(120,70,50,.55)', 0, 90, 128, 5);
  fill('wall', '#dddcd6', 0, 116, 128, 8);
  fill('wall', 'rgba(50,48,44,.5)', 0, 124, 128, 4);
  fill('wall', '#f3f1ea', 0, 0, 13, 128);
  fill('wall', 'rgba(40,38,34,.35)', 13, 14, 4, 68);
  if (random() < 0.3) fill('wall', 'rgba(80,140,80,.9)', 30 + random() * 60, 76, 14, 8);
}
const KINDS = [plain, office, balcony, corridor];

function each(g, size, make) {
  const random = seeded(51);
  const k = size / (CELLS * 2) / 128;
  KINDS.forEach((draw, kind) => {
    for (let i = 0; i < CELLS * CELLS; i++) {
      g.save();
      g.scale(k, k);
      g.translate(((kind % 2) * CELLS + (i % CELLS)) * 128, (Math.floor(kind / 2) * CELLS + Math.floor(i / CELLS)) * 128);
      g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
      draw(make(random), i % CELLS);
      g.restore();
    }
  });
}

// reflective 的玻璃顏色是反射的顏色，所以比較亮
export function wallTexture(size, reflective) {
  const t = canvasTexture(size, size, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
    each(g, size, (random) => ({
      random,
      fill: (_, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); },
      glass: (x, y, w, h) => {
        const v = random();
        g.fillStyle = reflective ? shade([112, 128, 134], 0.75 + v * 0.45) : shade([62, 80, 90], 0.8 + v * 0.5);
        g.fillRect(x, y, w, h);
        if (!reflective) { g.fillStyle = '#71899a'; g.fillRect(x, y, w, h * 0.3); }
      },
    }));
  });
  t.repeat.setScalar(1 / CELLS);
  return t;
}
// 哪裡是玻璃：綠色是粗糙度，藍色是金屬感
export function wallShine(size) {
  const t = canvasTexture(size / 2, size / 2, (g) => {
    g.fillStyle = 'rgb(0,235,0)'; g.fillRect(0, 0, size, size);
    each(g, size / 2, (random) => ({ random, fill: (type, _, x, y, w, h) => { g.fillStyle = type === 'frame' ? 'rgb(0,90,120)' : 'rgb(0,235,0)'; g.fillRect(x, y, w, h); }, glass: (x, y, w, h) => { random(); g.fillStyle = 'rgb(0,22,215)'; g.fillRect(x, y, w, h); } }));
  });
  t.colorSpace = THREE.NoColorSpace;
  t.repeat.setScalar(1 / CELLS);
  return { roughnessMap: t, metalnessMap: t };
}

// 從四區裡取樣。細節程度用連續的座標算，格子邊緣才不會出現接縫
export const WALL_SWAPS = [
  ['#include <map_fragment>', `float wallKind = floor((1.0 - vColor.a) * 3.0 + 0.5);
    vec2 wallUv = (fract(vMapUv) + vec2(mod(wallKind, 2.0), 1.0 - floor(wallKind * 0.5))) * 0.5;
    vec2 wallDx = dFdx(vMapUv) * 0.5, wallDy = dFdy(vMapUv) * 0.5;
    vec4 wallPick = textureGrad(map, wallUv, wallDx, wallDy);
    diffuseColor *= wallPick;
    // 玻璃不跟著牆色走，磚紅色的樓才不會變成咖啡色玻璃。偏藍的就是玻璃；辦公大樓的整排窗連窗簾一起算
    float wallPane = smoothstep(0.84, 0.7, wallPick.r / max(wallPick.b, 0.001));
    if (wallKind > 0.5 && wallKind < 1.5) { vec2 wallCell = vMapUv * ${CELLS.toFixed(1)}; float wallY = fract(wallCell.y); wallPane = mix(step(0.23, wallY) * step(wallY, 0.865), wallPane, smoothstep(0.35, 1.0, max(fwidth(wallCell.x), fwidth(wallCell.y)))); }
    diffuseColor.rgb /= mix(vec3(1.0), max(vColor.rgb, vec3(0.08)), wallPane * 0.85);`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * textureGrad(roughnessMap, wallUv, wallDx, wallDy).g;'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * textureGrad(metalnessMap, wallUv, wallDx, wallDy).b;'],
];
// 夜裡有幾成的窗戶亮著。顏色是 0–255 的整數，加 0.0098 就不會剛好落在整數邊界上而出現雜點。離太遠時改用平均亮度，才不會閃爍
export const WALL_LIGHTS = `if (signGlow > 0.0) {
  vec2 w = vMapUv * ${CELLS.toFixed(1)}, cell = floor(w), f = w - cell;
  float r = fract(sin(dot(cell + floor(vColor.rg * 40.0 + 0.0098), vec2(12.9898, 78.233))) * 43758.5453);
  float odd = mod(cell.x, 2.0);
  // 每種外牆發亮的範圍：左、右、下、上，以及遠看的平均亮度
  vec4 box = vec4(0.19, 0.81, 0.3, 0.78);
  float few = 0.62, mean = 0.11;
  if (wallKind > 2.5) { box = vec4(0.1, 1.0, 0.36, 0.88); few = 0.8; mean = 0.09; }
  else if (wallKind > 1.5 && odd < 0.5) { box = vec4(0.17, 0.74, 0.39, 0.78); few = 0.5; mean = 0.1; }
  else if (wallKind > 0.5 && wallKind < 1.5) { box = vec4(0.0, 1.0, 0.24, 0.85); few = 0.6; mean = 0.24; }
  float pane = step(box.x, f.x) * step(f.x, box.y) * step(box.z, f.y) * step(f.y, box.w) * step(few, r);
  pane = mix(pane, mean, smoothstep(0.35, 1.0, max(fwidth(w.x), fwidth(w.y))));
  totalEmissiveRadiance += pane * mix(vec3(1.0, 0.72, 0.4), vec3(0.8, 0.92, 1.0), step(0.5, fract(r * 57.0))) * (0.36 + diffuseColor.rgb * 1.1) * signGlow * (0.5 + fract(r * 91.0) * 0.7);
}`;
