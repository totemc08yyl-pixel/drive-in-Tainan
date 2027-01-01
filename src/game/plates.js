// 車牌：自用車白底黑字、計程車白底紅字、公車綠底白字。
// 台灣現在的車牌不用數字 4 和字母 I、O；這裡每個號碼都帶一個 4，所以不會是真的車。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { finish, seeded } from './textures.js';

const [COLS, ROWS] = [6, 16];
export const KINDS = { own: [0, 72], taxi: [72, 84], bus: [84, 96] }; // 每種車用哪幾格
const INK = { own: ['#f3f3ee', '#16181a'], taxi: ['#f3f3ee', '#b3201c'], bus: ['#14683f', '#f4f4ef'] };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const kindOf = (cell) => Object.keys(KINDS).find((k) => cell >= KINDS[k][0] && cell < KINDS[k][1]);

export function numberOf(cell) {
  const random = seeded(cell * 7919 + 101);
  for (let i = 0; i < 4; i++) random();
  const letter = () => LETTERS[Math.floor(random() * LETTERS.length)];
  const digits = Array.from({ length: 4 }, () => '01235678'[Math.floor(random() * 8)]);
  digits[Math.floor(random() * 4)] = '4';
  return `${kindOf(cell) === 'taxi' ? 'T' : letter()}${letter()}${letter()}-${digits.join('')}`;
}
// 照車子的編號輪流用，路上同時出現的車不會同號
export const cellOf = (kind, id) => { const [a, b] = KINDS[kind]; return a + ((Math.abs(Math.round(id)) * 5) % (b - a === 72 ? 71 : 11)); };

function draw(g, cell, x, y, w, h) {
  const [back, ink] = INK[kindOf(cell)];
  g.fillStyle = back; g.fillRect(x, y, w, h);
  g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = h * 0.025; g.strokeRect(x + h * 0.05, y + h * 0.05, w - h * 0.1, h * 0.9); g.globalAlpha = 1;
  g.fillStyle = '#8c8f8e'; for (const k of [0.26, 0.74]) { g.beginPath(); g.arc(x + w * k, y + h * 0.13, h * 0.035, 0, 7); g.fill(); }
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${h * 0.62}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
  g.save(); g.translate(x + w / 2, y + h * 0.56); const text = numberOf(cell); const wide = g.measureText(text).width; g.scale(Math.min(1, (w * 0.9) / wide), 1.12); g.fillText(text, 0, 0); g.restore();
}
const texture = (cells, cols, rows, w, h) => canvasTexture(cols * w, rows * h, (g) => cells.forEach((c, i) => draw(g, c, (i % cols) * w, Math.floor(i / cols) * h, w, h)), false);
let atlas = null;
const sheet = () => (atlas ??= texture(Array.from({ length: COLS * ROWS }, (_, i) => i), COLS, ROWS, 200, 88));
const look = (map) => finish.add(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.45 }), 0.3);

// 每種車的前後車牌：[離車子中心多遠, 高度, 寬, 高, 往後倒多少]，負的距離是車尾
export const SPOTS = {
  car: [[2.2975, 0.4, 0.345, 0.146, 0], [-2.3125, 0.6, 0.345, 0.146, 0]],
  truck: [[2.263, 0.46, 0.33, 0.146, 0], [-2.243, 0.56, 0.33, 0.146, 0]],
  moto: [[-0.908, 0.532, 0.235, 0.135, 0.2]],
  bus: [[5.33, 0.52, 0.42, 0.18, 0], [-5.33, 0.9, 0.42, 0.18, 0]],
};
export function plateShape(kind) {
  const parts = SPOTS[kind].map(([x, y, w, h, tilt]) => new THREE.PlaneGeometry(w, h).rotateX(-tilt).rotateY((Math.sign(x) * Math.PI) / 2).translate(x, y, 0));
  const out = new THREE.BufferGeometry();
  const join = (name, size) => out.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((g) => [...g.attributes[name].array]), size));
  join('position', 3); join('normal', 3); join('uv', 2);
  out.setIndex(parts.flatMap((g, i) => [...g.index.array].map((k) => k + i * 4)));
  return out;
}
// 一大批車共用的材質。own 是 true 時由停放的位置決定號碼，不然讀每台車的 cell
export function plateMaterial(own = false) {
  const m = look(sheet());
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${own ? '' : 'attribute float cell;'}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        float at = ${own ? `floor(fract(sin(dot(floor(instanceMatrix[3].xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453) * ${KINDS.own[1].toFixed(1)})` : 'floor(cell + 0.5)'};
        vec2 spot = (vec2(mod(at, ${COLS}.0), ${ROWS - 1}.0 - floor(at / ${COLS}.0)) + uv) / vec2(${COLS}.0, ${ROWS}.0);
        vMapUv = spot; vEmissiveMapUv = spot;`);
  };
  const key = m.customProgramCacheKey?.() ?? '';
  m.customProgramCacheKey = () => `plate${own}${key}`;
  return m;
}
// 玩家自己的車
export const ownPlate = (kind, cell) => new THREE.Mesh(plateShape(kind), look(texture([cell], 1, 1, 512, 224)));
