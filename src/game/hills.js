// 近山：4 公里內的山坡和樹林，山形來自真實的高程資料（見 scripts/build-hills.mjs），再遠的山畫在天空裡（skyline.js）。
// 路面是平的，山只從離馬路、房子和田幾十公尺外開始長，所以不影響行駛。
// 附近的山坡以旁邊的路當 0；遠處的山再加上「那邊的路比這裡高多少」，看過去的高度才和真實一樣。
import * as THREE from 'three';
import { Obstacles } from './collision.js';
import { to3 } from './geometry.js';
import { BLOCK, decode, groundAt, heightOf, N, STEP } from './hills-data.js';
import { seeded } from './textures.js';

const CHUNK = 32; // 一片山坡 32 格，800 公尺
const SIDE = CHUNK * STEP;
const TALL = Float32Array.from({ length: 256 }, (_, i) => heightOf(i));
const BUDGET = 1; // 每一幀最多做幾片
const PLAIN = 28; // 海拔低於這裡的平地都當成平原
const TREE = 8.5; // 樹的間距
const dice = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// 樹冠的貼圖：一叢一叢的樹頂。r 是明暗，g、b 是坡面的起伏
function canopy(size = 256) {
  const random = seeded(313);
  const high = new Float32Array(size * size);
  for (let k = 0; k < 420; k++) {
    const [x, y, r, top] = [random() * size, random() * size, 7 + random() * 9, 0.55 + random() * 0.45];
    for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
      const d = ((i - x) ** 2 + (j - y) ** 2) / (r * r);
      if (d >= 1) continue;
      const n = ((j + size) % size) * size + ((i + size) % size);
      high[n] = Math.max(high[n], top * Math.sqrt(1 - d) * (0.9 + random() * 0.1));
    }
  }
  const px = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const at = (a, b) => high[((j + b + size) % size) * size + ((i + a + size) % size)];
    px.set([at(0, 0) * 255, 128 + (at(-1, 0) - at(1, 0)) * 250, 128 + (at(0, -1) - at(0, 1)) * 250, 255].map((v) => Math.max(0, Math.min(255, v))), (j * size + i) * 4);
  }
  const t = new THREE.DataTexture(px, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function slopeMaterial(view, here) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { canopy: { value: canopy() }, view4: view, here });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bare, base;\nuniform vec2 view4;\nuniform float here;\nvarying vec3 vAt;\nvarying float vBare, vLow;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        vBare = bare;
        vAt = (modelMatrix * vec4(position, 1.0)).xyz;
        float far4 = distance(vAt.xz, cameraPosition.xz);
        float lift = max(0.0, base - here - 4.0) * smoothstep(500.0, 1700.0, far4);
        vLow = 1.0 - smoothstep(1.0, 9.0, position.y);
        transformed.y += lift;
        // 最遠處的山慢慢長出來，不會突然出現
        if (transformed.y > 0.0) transformed.y *= 1.0 - smoothstep(view4.x, view4.y, far4);
        vAt.y = transformed.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D canopy;\nvarying vec3 vAt;\nvarying float vBare, vLow;')
      .replace('#include <color_fragment>', `
        vec3 wide = texture2D(canopy, vAt.xz / 760.0).rgb;
        vec3 mid = texture2D(canopy, vAt.zx / 173.0).rgb;
        vec3 fine = texture2D(canopy, vAt.xz / 61.0).rgb;
        float patchy = wide.r * 0.6 + mid.r * 0.4;
        vec3 wood = mix(vec3(0.030, 0.052, 0.016), vec3(0.074, 0.098, 0.030), smoothstep(0.25, 0.75, patchy));
        wood *= 0.3 + fine.r * fine.r * 1.35;
        // 遠處比較高的平地：田和聚落
        wood = mix(wood, vec3(0.115, 0.135, 0.062) * (0.75 + mid.r * 0.4), vLow * smoothstep(500.0, 1200.0, distance(vAt.xz, cameraPosition.xz)));
        // 裸露的青灰岩（月世界那種地形）
        vec3 clay = vec3(0.215, 0.205, 0.172) * (0.62 + mid.r * 0.4 + fine.r * 0.2);
        float open = smoothstep(0.5, 0.66, vBare + (mid.r - 0.5) * 0.55 + (fine.r - 0.5) * 0.2);
        diffuseColor.rgb = mix(wood, clay, open);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 bump = vec3((fine.g - 0.5) * 1.5 + (mid.g - 0.5) * 0.9, 0.0, (fine.b - 0.5) * 1.5 + (mid.b - 0.5) * 0.9) * (1.0 - open * 0.3);
        normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);`)
      // 低處和路邊的景物一樣被霧蓋住，高處比較清楚，越遠越接近天邊山稜線的顏色
      .replace('#include <fog_fragment>', `
        float away = distance(vAt.xz, cameraPosition.xz);
        float mist = smoothstep(fogNear, fogFar, vFogDepth);
        float clear = smoothstep(4.0, 30.0 + away * 0.03, vAt.y);
        vec3 distant = fogColor * vec3(0.68, 0.77, 0.79);
        float thin = 1.0 - exp(-max(away - 240.0, 0.0) / (wetness > 0.5 ? 800.0 : 1900.0));
        gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, fogColor, mist), mix(gl_FragColor.rgb, mix(distant, fogColor, wetness * 0.55), thin), clear);`);
  };
  m.customProgramCacheKey = () => 'hill';
  return m;
}

export class Hills {
  constructor(parent, { small = false, load = null } = {}) {
    Object.assign(this, { small, load, known: new Set(), blocks: new Map(), chunks: new Map(), dirty: false, at: null, queue: [] });
    this.reach = small ? 3200 : 4200;
    this.view = { value: new THREE.Vector2(this.reach * 0.8, this.reach - 40) };
    this.group = new THREE.Group();
    this.here = { value: 0 }; // 車子所在地的海拔
    this.ground = null;
    this.material = slopeMaterial(this.view, this.here);
    this.changed = 0; // 每載入一塊加一，樹要重排
    parent.add(this.group);
  }

  set({ blocks, ground }) { this.known = new Set(blocks); this.ground = ground; this.at = null; }
  // 這附近的路海拔多少
  base(x, y) { return this.ground ? groundAt(this.ground, x, y) : 0; }

  // 這一塊的高度資料。沒有山的地方是 null
  async #fetch(key) {
    const entry = { codes: null, done: null };
    this.blocks.set(key, entry);
    entry.done = this.load(`net/hills/${key}`).then((text) => { entry.codes = decode(text); this.last = null; this.changed++; this.at = null; }).catch(() => { setTimeout(() => this.blocks.delete(key), 4000); });
    return entry.done;
  }
  // 等某個範圍的資料到齊
  ready(x0, y0, x1, y1) {
    const wait = [];
    for (let i = Math.floor(x0 / BLOCK); i <= Math.floor(x1 / BLOCK); i++) for (let j = Math.floor(y0 / BLOCK); j <= Math.floor(y1 / BLOCK); j++) { const k = `${i}_${j}`; if (this.known.has(k)) wait.push(this.blocks.get(k)?.done ?? this.#fetch(k)); }
    return Promise.all(wait);
  }

  // 第 i、j 個點（整張地圖的編號）的代碼
  #code(i, j) {
    const [a, b] = [Math.floor(i / N), Math.floor(j / N)];
    const c = this.last?.[0] === a && this.last[1] === b ? this.last[2] : (this.last = [a, b, this.blocks.get(`${a}_${b}`)?.codes ?? null])[2];
    return c ? c[(j - b * N) * (N + 1) + i - a * N] : 0;
  }
  height(x, y) {
    const [u, v] = [x / STEP, y / STEP];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b, c, d] = [TALL[this.#code(i, j)], TALL[this.#code(i + 1, j)], TALL[this.#code(i, j + 1)], TALL[this.#code(i + 1, j + 1)]];
    const [f, g] = [u - i, v - j];
    // 和畫面上的三角形同一個切法
    return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g);
  }
  // 山腳附近的空地，適合種樹
  foot(x, y) { return this.#code(Math.round(x / STEP), Math.round(y / STEP)) > 0; }

  // 這個分塊裡有沒有山腳
  near([cx, cy], size) {
    for (let y = cy - size / 2; y <= cy + size / 2; y += STEP) for (let x = cx - size / 2; x <= cx + size / 2; x += STEP) if (this.foot(x, y)) return true;
    return false;
  }

  // 附近山坡上的樹，位置固定不變
  * trees(x, y, reach) {
    if (!this.blocks.size) return;
    const c = (v) => Math.floor(v / TREE);
    for (let j = c(y - reach); j <= c(y + reach); j++) for (let i = c(x - reach); i <= c(x + reach); i++) {
      const [a, b] = [(i + 0.5 + (dice(i, j, 1) - 0.5) * 0.85) * TREE, (j + 0.5 + (dice(i, j, 2) - 0.5) * 0.85) * TREE];
      const d = Math.hypot(a - x, b - y);
      if (d >= reach) continue;
      const h = this.height(a, b);
      if (h < 0.3) continue;
      if (bareAt(a, b) > 0.5 && dice(i, j, 6) < 0.85) continue;
      // 山坡上的樹冠一棵貼著一棵，樹幹大多被遮住
      const size = 1.25 + dice(i, j, 4) * 0.95;
      yield [d, { x: a, y: b, z: h - Math.min(h, size * 1.9), heading: dice(i, j, 3) * 6.28, size, tone: dice(i, j, 5) }];
    }
  }

  // 車子不能開進山裡：這個範圍裡高度 1.2 公尺的等高線
  walls(x0, y0, size) {
    const out = new Obstacles();
    const LINE = 1.2;
    const [i0, j0, n] = [Math.round(x0 / STEP), Math.round(y0 / STEP), Math.round(size / STEP)];
    for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) {
      const p = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map(([a, b]) => [a * STEP, b * STEP, TALL[this.#code(a, b)]]);
      for (const t of [[p[0], p[1], p[2]], [p[3], p[2], p[1]]]) {
        const cut = [];
        for (let k = 0; k < 3; k++) { const [a, b] = [t[k], t[(k + 1) % 3]]; if ((a[2] > LINE) !== (b[2] > LINE)) { const f = (LINE - a[2]) / (b[2] - a[2]); cut.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } }
        if (cut.length === 2) out.add(cut, { kind: 'hill' });
      }
    }
    return out;
  }

  // 開場先畫一次，第一次看到山時才不會停頓
  sample(group) {
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    for (const name of ['bare', 'base']) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(4), 1));
    const m = new THREE.Mesh(g, this.material);
    m.frustumCulled = false;
    group.add(m);
    return () => g.dispose();
  }

  // 依距離決定每一片的精細程度
  update(x, y) {
    if (!this.known.size) return;
    this.here.value = this.base(x, y);
    if (!this.at || Math.hypot(x - this.at[0], y - this.at[1]) > 60) {
      this.at = [x, y];
      const far = this.reach + 300;
      this.ready(x - far, y - far, x + far, y + far);
      for (const [k, b] of this.blocks) { const [i, j] = k.split('_').map(Number); if (b.codes && Math.hypot((i + 0.5) * BLOCK - x, (j + 0.5) * BLOCK - y) > far + BLOCK * 1.6) { this.blocks.delete(k); this.last = null; } }
      const want = new Map();
      const c = (v) => Math.floor(v / SIDE);
      for (let i = c(x - this.reach); i <= c(x + this.reach); i++) for (let j = c(y - this.reach); j <= c(y + this.reach); j++) {
        const d = Math.hypot(Math.max(i * SIDE - x, 0, x - (i + 1) * SIDE), Math.max(j * SIDE - y, 0, y - (j + 1) * SIDE));
        if (d > this.reach) continue;
        const block = this.blocks.get(`${Math.floor((i * CHUNK) / N)}_${Math.floor((j * CHUNK) / N)}`);
        if (!block?.codes) continue;
        want.set(`${i}_${j}`, { i, j, d, step: d < (this.small ? 350 : 800) ? 1 : d < (this.small ? 1200 : 2000) ? 2 : 4 });
      }
      for (const [k, m] of this.chunks) if (!want.has(k)) { this.#free(m); this.chunks.delete(k); }
      this.queue = [...want.values()].filter((w) => this.chunks.get(`${w.i}_${w.j}`)?.step !== w.step).sort((a, b) => a.d - b.d);
    }
    this.build(BUDGET);
  }
  // 開車時每幀做一片，還在選單時一次做完
  build(count) {
    for (let n = count; n > 0 && this.queue.length; n--) {
      const w = this.queue.shift();
      const key = `${w.i}_${w.j}`;
      const old = this.chunks.get(key);
      const mesh = this.#chunk(w);
      if (mesh) this.group.add(mesh);
      this.chunks.set(key, { step: w.step, mesh });
      if (old) this.#free(old);
    }
  }
  get settled() { return !this.queue.length && [...this.blocks.values()].every((b) => b.codes); }
  #free({ mesh }) { if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); } }

  #chunk({ i, j, step }) {
    const n = CHUNK / step;
    const [i0, j0] = [i * CHUNK, j * CHUNK];
    const w = n + 3; // 外圈是往下垂的裙邊，不同精細度之間才不會有縫
    const pos = new Float32Array(w * w * 3);
    const normal = new Int8Array(w * w * 4);
    const bare = new Uint8Array(w * w);
    const base = new Float32Array(w * w);
    let [top, up] = [0, 0];
    for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
      const [u, v] = [Math.max(0, Math.min(n, a - 1)), Math.max(0, Math.min(n, b - 1))];
      const [gi, gj] = [i0 + u * step, j0 + v * step];
      const h = TALL[this.#code(gi, gj)];
      top = Math.max(top, h);
      const k = b * w + a;
      const edge = a === 0 || b === 0 || a === w - 1 || b === w - 1;
      // 平地藏在地面下
      pos.set([u * step * STEP, edge ? Math.min(h - step * 9, -1) : h > 0 ? h : -0.9, -v * step * STEP], k * 3);
      const dx = (TALL[this.#code(gi - step, gj)] - TALL[this.#code(gi + step, gj)]) / (2 * step * STEP);
      const dy = (TALL[this.#code(gi, gj - step)] - TALL[this.#code(gi, gj + step)]) / (2 * step * STEP);
      const len = Math.hypot(dx, dy, 1);
      normal.set([(dx / len) * 127, 127 / len, (-dy / len) * 127, 0], k * 4);
      bare[k] = bareAt(gi * STEP, gj * STEP) * 255;
      up = Math.max(up, base[k] = this.base(gi * STEP, gj * STEP));
    }
    // 平原不用畫；比較高的平地要畫，從低處看過去才不會缺一塊
    const plain = up < PLAIN;
    if (!top && plain) return null;
    const index = [];
    for (let b = 0; b < w - 1; b++) for (let a = 0; a < w - 1; a++) {
      const k = b * w + a;
      if (plain && Math.max(pos[k * 3 + 1], pos[k * 3 + 4], pos[(k + w) * 3 + 1], pos[(k + w) * 3 + 4]) <= 0) continue;
      index.push(k, k + 1, k + w, k + 1, k + w + 1, k + w);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    g.setAttribute('bare', new THREE.BufferAttribute(bare, 1, true));
    g.setAttribute('base', new THREE.BufferAttribute(base, 1));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(SIDE / 2, (top + up) / 2, -SIDE / 2), Math.hypot(SIDE * 0.72, (top + up) / 2 + 20));
    const m = new THREE.Mesh(g, this.material);
    m.position.set(...to3(i0 * STEP, j0 * STEP, 0));
    return m;
  }
}

// 左鎮、龍崎、田寮一帶的青灰岩惡地，寸草不生的地方比較多。範圍和位置是推算的
const smooth = (x, y, s) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [x - i, y - j].map((f) => f * f * (3 - 2 * f)); const [a, b, c, d] = [dice(i, j, s), dice(i + 1, j, s), dice(i, j + 1, s), dice(i + 1, j + 1, s)]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
export function bareAt(x, y) {
  const d = Math.hypot((x - 20800) / 5200, (y - 2500) / 6500);
  const area = Math.max(0, Math.min(1, (1.25 - d) * 1.6));
  return area ? area * Math.max(0, Math.min(1, smooth(x / 170, y / 170, 21) * 0.7 + smooth(x / 60, y / 60, 22) * 0.5 - 0.2)) : 0;
}
