// 車子附近的草：路邊、空地和公園草地上長滿一片會隨風動的草，只畫車子周圍幾十公尺，越遠越矮，最後貼回地面。
// 哪裡有草看地圖：避開馬路、房子四周、水面、農田、步道、石板地和水泥地。草的高矮是示意。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { light } from './mood.js';
import { at, fuse } from './shapes.js';
import { seeded } from './textures.js';

const N = 250; // 每個分塊的格數，一格 2 公尺
export const REACH = { rich: 38, small: 29 };
export const STEP = { rich: 0.92, small: 1.15 };
export const NONE = 0;
export const WILD = 1; // 空地的長草
export const LAWN = 2; // 公園的短草
const SHADE = new Set(['fruit', 'palm', 'wood', 'scrub']); // 樹底下也長草
const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// 草長得密不密：一片一片的
export const thick = (x, y) => 0.62 + 0.24 * Math.sin(x * 0.11 + Math.sin(y * 0.07) * 1.9) * Math.sin(y * 0.13 + Math.sin(x * 0.05) * 2.3) + 0.14 * Math.sin(x * 0.37 + y * 0.29);

// 把分塊畫成一張小圖，讀出每一格長什麼草。紅色不能長，綠色是公園草地
let pad = null;
export function* turfOf(data, [cx, cy], size, { paths = [], paved = [], firm }) {
  pad ??= Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d', { willReadFrequently: true });
  const g = pad;
  const k = N / size;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.setTransform(k, 0, 0, k, N / 2 - cx * k, N / 2 - cy * k);
  const trace = (p, from = 0) => { g.beginPath(); for (let i = from; i + 1 < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
  const fill = (p, color) => { trace(p); g.closePath(); g.fillStyle = color; g.fill(); };
  for (const a of data.areas) if (!a.k && !a.t) fill(a.p, '#0f0');
  for (const a of data.areas) if ((a.t || a.k) && !SHADE.has(a.t)) { fill(a.p, '#f00'); g.strokeStyle = '#f00'; g.lineWidth = 2; g.stroke(); }
  for (const p of data.isles ?? []) fill(p, '#0f0');
  g.strokeStyle = '#f00'; g.lineJoin = 'round'; g.lineCap = 'butt';
  for (const p of paved) fill(p, '#f00');
  for (const list of Object.values(data.field ?? {})) for (const p of list) fill(p, '#f00');
  // 停車場、加油站、遊戲場
  g.fillStyle = '#f00';
  for (const [x, y, a, l, w] of data.pads ?? []) { const [c, s] = [Math.cos(a), Math.sin(a)]; const [h, v] = [l / 2 + 1.2, w / 2 + 1.2]; g.beginPath(); for (const [m, n] of [[h, v], [-h, v], [-h, -v], [h, -v]]) g.lineTo(x + m * c - n * s, y + m * s + n * c); g.fill(); }
  const flush = () => g.getImageData(0, 0, 1, 1); // 讓瀏覽器分次畫，不要全部留到最後
  for (const p of paths) { trace(p, 1); g.lineWidth = p[0] * 2 + 1.6; g.stroke(); }
  flush();
  yield;
  for (const [n, b] of [...data.buildings, ...data.filler].entries()) { fill(b.p, '#f00'); g.lineWidth = 5; g.stroke(); if (n % 120 === 119) { flush(); yield; } }
  for (const h of data.near?.h ?? []) { fill(h, '#f00'); g.lineWidth = 5; g.stroke(); }
  for (const r of data.roads) { trace(r.p); g.lineWidth = r.l * 3 + (r.c === 2 ? 9 : 3.4); g.stroke(); }
  for (const r of data.near?.r ?? []) { trace(r.slice(0, 4)); g.lineWidth = r[4] * 2 + (r[5] === 2 ? 9 : 3.4); g.stroke(); }
  flush();
  yield;
  const { data: px } = g.getImageData(0, 0, N, N);
  const out = new Uint8Array(N * N);
  const B = 5; // 水泥地的程度變化很慢，10 公尺查一次就夠
  const bare = new Uint8Array((N / B) ** 2);
  for (let j = 0; j < N / B; j++) { for (let i = 0; i < N / B; i++) bare[(j * N) / B + i] = firm(cx + (((i + 0.5) * B) / N - 0.5) * size, cy + (((j + 0.5) * B) / N - 0.5) * size) >= 0.42 ? 1 : 0; if (j % 25 === 24) yield; }
  let any = false;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const o = (j * N + i) * 4;
      if (px[o] > 50) continue;
      const lawn = px[o + 1] > 120;
      if (!lawn && bare[Math.floor(j / B) * (N / B) + Math.floor(i / B)]) continue;
      out[j * N + i] = lawn ? LAWN : WILD; any = true;
    }
    if (j % 50 === 49) yield;
  }
  return any ? out : null;
}

const clump = () => fuse([0, 1].map((i) => { const g = at(new THREE.PlaneGeometry(1.5, 0.5, 2, 1).translate(0, 0.235, 0), 0, 0, 0, { ry: i * 1.75 }); const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0); return [g, 0xffffff]; }), { uv: true });
const blades = () => canvasTexture(512, 128, (g) => {
  const random = seeded(77);
  g.clearRect(0, 0, 512, 128);
  for (let i = 0; i < 190; i++) {
    const x = 6 + random() * 500;
    const edge = Math.min(1, Math.min(x, 512 - x) / 70);
    const lean = (random() - 0.5) * 46;
    const top = 128 - (38 + random() * 84) * (0.45 + edge * 0.55);
    const dry = random();
    g.fillStyle = dry < 0.16 ? `hsl(${50 + random() * 10} 26% ${56 + random() * 12}%)` : `hsl(${76 + random() * 20} ${24 + random() * 12}% ${44 + random() * 22}%)`;
    g.beginPath(); g.moveTo(x - 3, 130); g.quadraticCurveTo(x - 1.6 + lean * 0.2, 92, x + lean, top); g.quadraticCurveTo(x + 2.8 + lean * 0.3, 94, x + 3, 130); g.fill();
  }
}, false);

export class Turf {
  constructor(parent, { small = false, size = 500 } = {}) {
    Object.assign(this, { small, size, tiles: new Map(), at: null, ahead: [0, 0], dirty: false, thrift: 0 });
    this.reach = small ? REACH.small : REACH.rich;
    this.step = small ? STEP.small : STEP.rich;
    this.centre = { value: new THREE.Vector3() };
    const material = new THREE.MeshLambertMaterial({ map: blades(), alphaTest: 0.42, side: THREE.DoubleSide });
    material.onBeforeCompile = (s) => {
      s.uniforms.turfAt = this.centre;
      s.uniforms.turfWind = light.rainTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 turfAt; uniform float turfWind;')
        .replace('#include <begin_vertex>', `vec3 transformed = position;
          vec3 foot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          transformed.y *= 1.0 - smoothstep(turfAt.z * 0.6, turfAt.z, distance(foot.xz, turfAt.xy));
          float gust = sin(turfWind * 1.7 + foot.x * 0.16 + foot.z * 0.11) * 0.6 + sin(turfWind * 3.9 + foot.x * 0.7 - foot.z * 0.5) * 0.4;
          transformed.x += gust * 0.16 * max(0.0, position.y);`);
      // 兩面受光一樣；葉尖亮、根部暗
      s.fragmentShader = s.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
        .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 0.62 + 0.5 * smoothstep(0.0, 0.7, vMapUv.y);');
    };
    material.customProgramCacheKey = () => 'turf';
    const cap = Math.ceil((Math.PI * this.reach ** 2) / this.step ** 2 * 1.08);
    this.mesh = new THREE.InstancedMesh(clump(), material, cap);
    this.mesh.setColorAt(0, new THREE.Color());
    this.cap = cap;
    Object.assign(this.mesh, { count: 0, frustumCulled: false, castShadow: false, receiveShadow: !small });
    parent.add(this.mesh);
  }

  set(key, grid, steep) { if (grid) { this.tiles.set(key, { grid, steep }); this.dirty = true; } }
  drop(key) { if (this.tiles.delete(key)) this.dirty = true; }
  setThrift(n) { this.thrift = n; this.dirty = true; }
  kindAt(x, y) {
    const { size } = this;
    const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
    if (this.key !== i * 100003 + j) { this.key = i * 100003 + j; this.cell = this.tiles.get(`${i}_${j}`) ?? null; }
    return this.cell ? this.cell.grid[Math.min(N - 1, Math.floor((y / size - j) * N)) * N + Math.min(N - 1, Math.floor((x / size - i) * N))] : NONE;
  }

  update(x, y, height) {
    if (!this.dirty && this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 2.5) return;
    this.dirty = false;
    this.key = null;
    // 往前進的方向多畫一些，車後面少一些
    const moved = this.at ? Math.hypot(x - this.at[0], y - this.at[1]) : 0;
    if (moved > 2 && moved < 30) this.ahead = [(x - this.at[0]) / moved, (y - this.at[1]) / moved];
    this.at = [x, y];
    const reach = this.reach * [1, 0.72, 0][this.thrift];
    x += this.ahead[0] * reach * 0.3; y += this.ahead[1] * reach * 0.3;
    this.centre.value.set(x, -y, Math.max(1, reach - 2.5));
    const [m, c] = [this.mesh.instanceMatrix.array, this.mesh.instanceColor.array];
    let n = 0;
    const s = this.step;
    for (let i = Math.ceil((x - reach) / s); i * s < x + reach; i++) for (let j = Math.ceil((y - reach) / s); j * s < y + reach; j++) {
      const r = hash(i, j);
      const [px, py] = [(i + (r - 0.5) * 0.9) * s, (j + (((r * 97) % 1) - 0.5) * 0.9) * s];
      if ((px - x) ** 2 + (py - y) ** 2 > reach * reach || n >= this.cap) continue;
      const kind = this.kindAt(px, py);
      if (!kind) continue;
      const own = (r * 631) % 1;
      const many = thick(px, py);
      if (kind === WILD && own > many + 0.12) continue;
      if (this.cell.steep && height(px, py) > 0.12) continue;
      const turn = r * 6.283;
      const wide = 0.85 + own * 0.45;
      const tall = kind === LAWN ? 0.3 + own * 0.16 : (0.5 + many * 0.45 + own * 0.45) * Math.max(0.4, Math.min(1, (many + 0.12 - own) * 3.2)); // 草叢邊緣比較矮
      const [co, si] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
      const o = n * 16;
      m[o] = co; m[o + 1] = 0; m[o + 2] = -si; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = tall; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = si; m[o + 9] = 0; m[o + 10] = co; m[o + 11] = 0;
      m[o + 12] = px; m[o + 13] = -0.05; m[o + 14] = -py; m[o + 15] = 1;
      const pale = kind === LAWN ? 0.1 : Math.max(0, 0.75 - many) + own * 0.2;
      const lit = 0.72 + own * 0.18;
      c[n * 3] = lit * (0.9 + pale * 0.45); c[n * 3 + 1] = lit * (0.92 + pale * 0.1); c[n * 3 + 2] = lit * (0.78 + pale * 0.25);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
