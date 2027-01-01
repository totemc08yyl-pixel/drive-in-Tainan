// 時間：白天、黃昏、夜晚。只改光線和顏色，不影響駕駛、規則和路線。
// 路燈很多，不用真的光源：先把附近每盞燈的亮度畫進一張俯視小圖，所有材質依自己的位置查一次就好。
import * as THREE from 'three';

const KEY = 'tainan-taxi-time';
export const MOODS = {
  day: {
    horizon: 0xc6d5da, middle: 0x86b0d2, zenith: 0x3a72ad, sun: [-55, 95, 40], sunColor: 0xffead0, sunPower: 3.5, sky: 0xd3e0ea, ground: 0x9a8f7c, skyPower: 1.75, exposure: 0.92,
    halo: [1, 0.86, 0.62], cloud: [1, 1, 1], stars: 0, lamps: 0, signs: 0, bounce: 1, street: 1,
  },
  dusk: {
    horizon: 0xe3ab84, middle: 0x9a8cab, zenith: 0x42558a, sun: [-95, 21, 34], sunColor: 0xff9d58, sunPower: 2.7, sky: 0xb9a9bf, ground: 0x86705f, skyPower: 1.2, exposure: 0.95,
    halo: [1.1, 0.62, 0.3], cloud: [0.98, 0.7, 0.6], stars: 0, lamps: 0.55, signs: 0.45, bounce: 0.55, street: 0.6,
  },
  night: {
    horizon: 0x232c3a, middle: 0x121b2d, zenith: 0x080d1a, sun: [45, 80, -50], sunColor: 0x9db4e2, sunPower: 0.32, sky: 0x64769c, ground: 0x4c4a50, skyPower: 1.05, exposure: 1,
    halo: [0.1, 0.12, 0.17], cloud: [0.085, 0.1, 0.135], stars: 1, lamps: 1, signs: 0.85, bounce: 0.05, street: 0.1,
  },
};
export function savedTime() { try { const v = localStorage.getItem(KEY); return v === 'now' || v in MOODS ? v : 'day'; } catch { return 'day'; } }
export function saveTime(v) { try { localStorage.setItem(KEY, v); } catch { /* 存不了就只在這次有效 */ } }
// 依現在的時間挑一種
export function moodOf(choice, date = new Date()) {
  if (choice !== 'now') return choice;
  const h = date.getHours() + date.getMinutes() / 60;
  return h >= 6.2 && h < 17 ? 'day' : (h >= 5.3 && h < 6.2) || (h >= 17 && h < 18.7) ? 'dusk' : 'night';
}

const blank = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
blank.needsUpdate = true;
// 所有受光的材質共用同一份數值，改一次就全部一起變
export const light = {
  nightAmount: { value: 0 }, signGlow: { value: 0 }, bounceLight: { value: 1 },
  lampMap: { value: blank }, lampArea: { value: new THREE.Vector4(0, 0, 0, 0) },
  beamAt: { value: new THREE.Vector4(0, 0, 0, 0) }, beamDir: { value: new THREE.Vector3(1, 0, 0) },
};

const C = THREE.ShaderChunk;
C.lights_pars_begin += /* glsl */`
uniform float nightAmount, signGlow, bounceLight;
uniform sampler2D lampMap;
uniform vec4 lampArea, beamAt;
uniform vec3 beamDir;
// 路燈、店面透出的光和自己的車頭燈
vec3 nightLight(vec3 at, vec3 n) {
  float pool = texture2D(lampMap, (at.xz - lampArea.xy) * lampArea.z).r * (1.0 - smoothstep(6.5, 11.0, at.y));
  vec3 sum = vec3(1.0, 0.74, 0.44) * pool * nightAmount * (0.42 + 0.58 * max(n.y, 0.0)) * 3.9;
  if (beamAt.w > 0.0) {
    vec3 v = at - beamAt.xyz;
    float d = length(v);
    v /= max(d, 0.01);
    float cone = smoothstep(0.80, 0.985, dot(normalize(vec3(v.x, v.y * 1.8, v.z)), beamDir)) * (1.0 - smoothstep(0.015, 0.11, v.y));
    sum += vec3(1.0, 0.95, 0.84) * cone * sqrt(max(dot(n, -v), 0.0)) * beamAt.w / (1.0 + d * d * 0.0024) * smoothstep(0.0, 2.5, d);
  }
  return sum;
}
`;
C.lights_fragment_end += /* glsl */`
#if defined( RE_IndirectDiffuse )
if (nightAmount > 0.0) {
  vec3 lampLit = nightLight(cameraPosition - vViewPosition * mat3(viewMatrix), geometryNormal * mat3(viewMatrix));
  #ifdef STANDARD
    reflectedLight.indirectDiffuse += lampLit * BRDF_Lambert(material.diffuseContribution);
  #else
    reflectedLight.indirectDiffuse += lampLit * BRDF_Lambert(material.diffuseColor);
  #endif
}
#endif
`;
// 每個材質編譯時都接上共用的數值；自己有改寫著色器的材質也一樣
const plain = function onBeforeCompile(s) { Object.assign(s.uniforms, light); };
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true,
  get() { return this.ownCompile ?? plain; },
  set(f) { const run = (s, r) => { f.call(this, s, r); Object.assign(s.uniforms, light); }; run.toString = () => f.toString(); Object.defineProperty(this, 'ownCompile', { value: run, configurable: true }); },
});

// ---------- 燈光俯視圖 ----------
const TEXEL_M = 2;
function kernel(radius) {
  const n = Math.ceil(radius / TEXEL_M);
  const out = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * TEXEL_M / radius; if (d < 1) out.push([i, j, (1 - d * d) ** 2]); }
  return out;
}
const SHAPES = { lamp: [kernel(19), 1], spill: [kernel(7), 0.2], flood: [kernel(22), 0.9] };
export class LampMap {
  constructor(props, { small }) {
    this.props = props;
    this.n = small ? 128 : 192;
    this.sum = new Float32Array(this.n * this.n);
    this.data = new Uint8Array(this.n * this.n);
    this.texture = new THREE.DataTexture(this.data, this.n, this.n, THREE.RedFormat);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    light.lampMap.value = this.texture;
    Object.assign(this, { at: null, version: -1 });
  }

  update(x, y) {
    if (!light.nightAmount.value || (this.at && this.version === this.props.version && Math.hypot(x - this.at[0], y - this.at[1]) < 14)) return;
    const { n, sum, data } = this;
    this.version = this.props.version;
    this.at = [x, y];
    const half = (n * TEXEL_M) / 2;
    const [x0, y0] = [Math.round((x - half) / TEXEL_M), Math.round((y - half) / TEXEL_M)];
    sum.fill(0);
    for (const p of this.props.lights(x, y, half)) {
      const [shape, power] = SHAPES[p.kind];
      const reach = p.kind === 'lamp' ? 2.1 : 0;
      const [ci, cj] = [Math.round((p.p[0] + Math.cos(p.heading) * reach) / TEXEL_M) - x0, Math.round((p.p[1] + Math.sin(p.heading) * reach) / TEXEL_M) - y0];
      for (const [i, j, v] of shape) { const [a, b] = [ci + i, cj + j]; if (a > 0 && b > 0 && a < n - 1 && b < n - 1) sum[b * n + a] += v * power; }
    }
    // y 往北，畫面的 z 往南，所以上下顛倒存
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) data[(n - 1 - j) * n + i] = Math.min(255, sum[j * n + i] * 165);
    this.texture.needsUpdate = true;
    light.lampArea.value.set((x0 - 0.5) * TEXEL_M, -((y0 + n) - 0.5) * TEXEL_M, 1 / (n * TEXEL_M), 0);
  }
}
