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
// 下雨：天色灰、陽光弱、看得比較近，白天也會開燈
export function rainy(m) {
  const grey = (hex, to, k) => new THREE.Color(hex).lerp(new THREE.Color(to).multiplyScalar(Math.max(0.05, m.street)), k).getHex();
  return { ...m, horizon: grey(m.horizon, 0xa3adb2, 0.82), middle: grey(m.middle, 0x8c979e, 0.85), zenith: grey(m.zenith, 0x6e7a82, 0.85), sky: grey(m.sky, 0xc2ccd2, 0.6), sunPower: m.sunPower * 0.22, skyPower: m.skyPower * 1.08, halo: m.halo.map((v) => v * 0.12), lamps: Math.max(0.3, m.lamps), signs: Math.max(0.3, m.signs), bounce: m.bounce * 0.5, stars: 0, overcast: 1, wet: 1 };
}
const WEATHER_KEY = 'tainan-taxi-weather';
export function savedWeather() { try { return localStorage.getItem(WEATHER_KEY) === 'rain' ? 'rain' : 'clear'; } catch { return 'clear'; } }
export function saveWeather(v) { try { localStorage.setItem(WEATHER_KEY, v); } catch { /* 存不了就只在這次有效 */ } }
export function savedTime() { try { const v = localStorage.getItem(KEY); return v === 'now' || v === 'flow' || v in MOODS ? v : 'day'; } catch { return 'day'; } }
export function saveTime(v) { try { localStorage.setItem(KEY, v); } catch { /* 存不了就只在這次有效 */ } }
// 依現在的時間挑一種
export function moodOf(choice, date = new Date()) {
  if (choice !== 'now') return choice;
  const h = date.getHours() + date.getMinutes() / 60;
  return h >= 6.2 && h < 17 ? 'day' : (h >= 5.3 && h < 6.2) || (h >= 17 && h < 18.7) ? 'dusk' : 'night';
}

// 時間會走：從下午三點開始，實際一秒是遊戲裡的半分鐘，天色照鐘點在三種光線之間慢慢換
export const FLOW = { from: 15, minutesPerS: 0.5 };
const HOURS = [[0, 'night'], [5.3, 'night'], [6.4, 'dusk'], [7.8, 'day'], [16.2, 'day'], [17.8, 'dusk'], [19.1, 'night'], [24, 'night']];
// 太陽從東邊出來、中午偏南、西邊下山。x 往東，z 往南
const SUNS = [[5.6, [98, 6, 30]], [6.4, [95, 21, 34]], [9, [72, 78, 38]], [12, [6, 100, 42]], [14.5, [-45, 92, 40]], [16.2, [-80, 55, 37]], [17.8, [-95, 21, 34]], [18.6, [-98, 6, 30]]];
const [RISE, SET] = [5.6, 18.6];
const between = (list, h) => { const i = Math.max(1, list.findIndex(([t]) => t >= h)); const [[t0, a], [t1, b]] = [list[i - 1], list[i]]; return [a, b, Math.min(1, Math.max(0, (h - t0) / (t1 - t0)))]; };
const [c0, c1] = [new THREE.Color(), new THREE.Color()];
const TINTS = new Set(['horizon', 'middle', 'zenith', 'sunColor', 'sky', 'ground']);
export function moodAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  const [from, to, k] = between(HOURS, h);
  const [a, b] = [MOODS[from], MOODS[to]];
  const mix = (x, y) => x + (y - x) * k;
  const m = {};
  for (const key of Object.keys(a)) m[key] = TINTS.has(key) ? c0.setHex(a[key]).lerp(c1.setHex(b[key]), k).getHex() : Array.isArray(a[key]) ? a[key].map((v, i) => mix(v, b[key][i])) : mix(a[key], b[key]);
  const up = h > RISE && h < SET;
  if (up) { const [p, q, t] = between(SUNS, h); m.sun = p.map((v, i) => v + (q[i] - v) * t); } else m.sun = MOODS.night.sun;
  // 太陽和月亮交班的時候光線降到零，影子才不會突然換邊
  m.sunPower *= Math.min(1, Math.abs(h - RISE) / 0.4, Math.abs(h - SET) / 0.4);
  // 路燈是同時亮、同時關的，招牌早一點
  m.lamps = h > 6.2 && h < 17.5 ? 0 : Math.max(0.45, m.lamps);
  return m;
}
export const clockText = (hour) => { const m = Math.floor((((hour % 24) + 24) % 24) * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const blank = new THREE.DataTexture(new Uint8Array(1), 1, 1, THREE.RedFormat);
blank.needsUpdate = true;
// 所有受光的材質共用同一份數值，改一次就全部一起變
export const light = {
  wetness: { value: 0 }, rainTime: { value: 0 }, wetLow: { value: new THREE.Color() }, wetHigh: { value: new THREE.Color() },
  // 上一格畫面縮小後的樣子（只有高畫質的雨夜才有），濕地面拿來當倒影
  wetMap: { value: blank }, wetView: { value: new THREE.Matrix4() }, wetMirror: { value: 0 },
  nightAmount: { value: 0 }, signGlow: { value: 0 }, bounceLight: { value: 1 },
  lampMap: { value: blank }, lampArea: { value: new THREE.Vector4(0, 0, 0, 0) },
  beamAt: { value: new THREE.Vector4(0, 0, 0, 0) }, beamDir: { value: new THREE.Vector3(1, 0, 0) },
};

const C = THREE.ShaderChunk;
C.lights_pars_begin += /* glsl */`
uniform float nightAmount, signGlow, bounceLight, wetness, rainTime, wetMirror;
uniform sampler2D wetMap;
uniform mat4 wetView;
uniform vec3 wetLow, wetHigh;
uniform sampler2D lampMap;
uniform vec4 lampArea, beamAt;
uniform vec3 beamDir;
// 濕地面映出的天空和路燈。往反射方向看上去，在幾個高度各查一次燈光圖，燈影會拉長
vec3 wetShine(vec3 at, vec3 n, float pool) {
  vec3 eye = normalize(cameraPosition - at);
  vec3 r = reflect(-eye, n);
  r.y = max(r.y, 0.03);
  float f = 0.025 + 0.975 * pow(1.0 - max(dot(eye, n), 0.0), 5.0);
  vec3 sum = mix(wetLow, wetHigh, smoothstep(0.05, 0.7, r.y)) * 0.78;
  if (nightAmount > 0.0) {
    vec2 step1 = r.xz / r.y;
    step1 *= min(1.0, 3.4 / max(length(step1), 0.01));
    float s = 0.0;
    for (int i = 1; i < 5; i++) { float p = texture2D(lampMap, (at.xz + step1 * float(i) * 2.0 - lampArea.xy) * lampArea.z).r * 1.5; p *= p; s += p * p * p; }
    sum += vec3(1.0, 0.74, 0.44) * s * nightAmount * 0.3;
  }
  // 招牌、店面和車燈的倒影：沿著反射方向往前找，落在上一格畫面的哪裡就取那裡的顏色
  if (wetMirror > 0.0) {
    vec3 far = vec3(0.0);
    float t = 2.2;
    for (int i = 0; i < 9; i++) {
      vec4 p = wetView * vec4(at + r * t, 1.0);
      if (p.w > 0.2) {
        vec2 q = p.xy / p.w;
        float keep = (1.0 - smoothstep(0.86, 1.0, abs(q.x))) * (1.0 - smoothstep(0.86, 1.0, abs(q.y))) * (1.0 - float(i) * 0.07) * smoothstep(0.1, 0.9, r.y * t);
        if (keep > 0.0) far = max(far, texture2D(wetMap, q * 0.5 + 0.5).rgb * keep);
      }
      t *= 1.4;
    }
    sum += far * wetMirror * 1.7;
  }
  return sum * f * pool;
}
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
const STALL = [kernel(7), 0.16];
const SHAPES = { ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`stall${i}`, STALL])), betel: STALL, plamp: [kernel(10), 0.6], lamp: [kernel(19), 1], spill: [kernel(7), 0.2], flood: [kernel(22), 0.9] };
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
