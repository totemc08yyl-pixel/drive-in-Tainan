// 太陽能光電場：一排一排朝南的光電板。範圍來自 OpenStreetMap，排法由 scripts/build-solar.mjs 算好。
import * as THREE from 'three';
import { Obstacles } from './collision.js';
import { to3 } from './geometry.js';

const LOW = 0.75; // 南邊（低的一邊）離地
const TILT = 0.26; // 每公尺升高多少，大約 15 度
const FLOAT = 0.55; // 水面型的離水面比較近
export const PANEL = { low: LOW, tilt: TILT };

// 一片板子 1 × 2 公尺：深藍的電池、細的銀線、鋁框。貼圖是橫 4 片、直 2 片
function cells() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const [x, y] = [i * 128, j * 256];
    g.fillStyle = '#9aa3aa'; g.fillRect(x, y, 128, 256);
    g.fillStyle = '#0d1a30'; g.fillRect(x + 4, y + 4, 120, 248);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 12; b++) { g.fillStyle = ['#12233f', '#142745', '#10203a'][(a * 5 + b * 3 + i + j) % 3]; g.fillRect(x + 5 + a * 20, y + 6 + b * 20.5, 18.6, 19); }
    g.fillStyle = 'rgba(150,168,190,.28)';
    for (let a = 0; a < 6; a++) for (const d of [6, 12]) g.fillRect(x + 5 + a * 20 + d, y + 5, 0.8, 246);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
// 支架：一根根的柱子和斜撐，中間是透明的
function frame() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 64 });
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 64);
  g.strokeStyle = g.fillStyle = '#9fa5a6';
  g.fillRect(60, 0, 7, 64); g.fillRect(0, 0, 128, 7);
  g.lineWidth = 4; g.beginPath(); g.moveTo(64, 46); g.lineTo(24, 2); g.moveTo(64, 46); g.lineTo(104, 2); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
let looks = null;
export const panelMaterial = () => materials()[0];
const materials = () => looks ??= [
  new THREE.MeshStandardMaterial({ map: cells(), roughness: 0.24, metalness: 0.25, envMapIntensity: 0.9 }),
  new THREE.MeshLambertMaterial({ color: 0xa4a9aa, emissive: 0x23282c }),
  new THREE.MeshLambertMaterial({ map: frame(), emissive: 0x2a2d2f, alphaTest: 0.5, side: THREE.DoubleSide }),
];

const each = (rows, { pitch, deep }, origin, visit) => { for (let i = 0; i < rows.length; i += 4) { const [x, len, k, floating] = rows.slice(i, i + 4); visit(x - origin[0], len, k * pitch - origin[1], deep, floating ? FLOAT - 0.25 : LOW); } };
function shape(quads) {
  const g = new THREE.BufferGeometry();
  const [pos, normal, uv] = [[], [], []];
  for (const [p, n, t] of quads) for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...to3(...p[k])); normal.push(...to3(...n)); uv.push(...t[k]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
// 一個分塊的光電板：板面、背面、支架各一個網格
export function* solarMeshes(rows, info, origin) {
  const [top, under, legs] = [[], [], []];
  const up = new THREE.Vector3(0, -TILT, 1).normalize().toArray();
  each(rows, info, origin, (x, len, y, deep, low) => {
    const [s, n] = [y - deep / 2, y + deep / 2];
    const high = low + deep * TILT;
    const p = [[x, s, low], [x + len, s, low], [x + len, n, high], [x, n, high]];
    top.push([p, up, [[0, 0], [len / 4, 0], [len / 4, 1], [0, 1]]]);
    under.push([p.map(([a, b, c]) => [a, b, c - 0.06]).reverse(), up.map((v) => -v), [[0, 0], [0, 0], [0, 0], [0, 0]]]);
    for (const [at, h] of [[s + 0.5, low + 0.5 * TILT], [n - 0.5, high - 0.5 * TILT]]) legs.push([[[x, at, -0.1], [x + len, at, -0.1], [x + len, at, h - 0.05], [x, at, h - 0.05]], [0, -0.5, 0.85], [[0, 0], [Math.round(len / 4), 0], [Math.round(len / 4), 1], [0, 1]]]);
  });
  const M = materials();
  for (const [i, quads] of [top, under, legs].entries()) {
    const m = new THREE.Mesh(shape(quads), M[i]);
    m.position.set(...to3(...origin));
    m.castShadow = i === 0;
    m.receiveShadow = i !== 0;
    yield m;
  }
}
// 車子開不進板子底下
export function solarObstacles(rows, info) {
  const out = new Obstacles();
  each(rows, info, [0, 0], (x, len, y, deep) => out.add([[x, y - deep / 2], [x + len, y - deep / 2], [x + len, y + deep / 2], [x, y + deep / 2]], { kind: 'solar' }));
  return out;
}
// 這個點是不是在光電場裡（板子和兩排中間的走道）
export function solarAt(rows, { pitch }) {
  if (!rows) return () => false;
  const lines = new Map();
  for (let i = 0; i < rows.length; i += 4) { const k = rows[i + 2]; if (!lines.has(k)) lines.set(k, []); lines.get(k).push([rows[i] - 2, rows[i] + rows[i + 1] + 2]); }
  return (x, y) => (lines.get(Math.round(y / pitch)) ?? []).some(([a, b]) => x > a && x < b);
}
