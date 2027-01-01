// 天空：漸層、太陽光暈和慢慢飄的雲。霧用地平線的顏色，遠處的建築會淡進天空。
import * as THREE from 'three';
import { Clouds } from './clouds.js';
import { BINS, outside, readRidges, skyline, terrain } from './skyline.js';
import { noiseField } from './textures.js';

export const HORIZON = 0xc6d5da;
export const SUN = new THREE.Vector3(-55, 95, 40).normalize();
const MID = 0x86b0d2;
const ZENITH = 0x3a72ad;

const vertexShader = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = p.xyww; // 永遠在最遠處
}`;
const fragmentShader = /* glsl */`
uniform vec3 horizon, middle, zenith, sunDir, halo, cloudTint;
uniform float stars, overcast;
uniform sampler2D clouds, volume, ridges;
uniform float deep;
uniform float time, hdr;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 c = mix(horizon, middle, smoothstep(0.02, 0.3, h));
  c = mix(c, zenith, smoothstep(0.22, 0.95, h));
  float s = max(dot(d, sunDir), 0.0);
  float above = smoothstep(0.02, 0.25, h);
  c += above * halo * (pow(s, 9.0) * 0.2 + pow(s, 90.0) * 0.45);
  if (stars > 0.0) {
    // 星星和月亮
    vec3 g = d * 150.0, cell = floor(g);
    float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    c += stars * smoothstep(0.05, 0.4, h) * step(0.9975, r) * smoothstep(0.5, 0.05, length(g - cell - 0.5)) * vec3(0.8, 0.86, 1.0) * (0.35 + fract(r * 9137.0) * 0.65);
    c += stars * vec3(0.95, 0.95, 0.88) * smoothstep(0.99965, 0.9998, s);
  }

  // 雲層當成高處的一片平面，越靠近地平線越密
  vec2 p = d.xz / (h + 0.16) * 0.16;
  vec2 drift = vec2(time * 0.0011, time * 0.0004);
  float big = texture2D(clouds, p + drift).r;
  float small = texture2D(clouds, p * 3.1 - drift * 1.7).r;
  float body = big * 0.72 + small * 0.28;
  float cover = smoothstep(0.5, 0.68, body) * smoothstep(0.03, 0.2, h);
  // 往太陽的方向再取一次，比較薄的那側比較亮
  float toSun = texture2D(clouds, p + drift + normalize(sunDir.xz) * 0.012).r * 0.72 + small * 0.28;
  float lit = clamp(0.62 + (body - toSun) * 5.0 - (body - 0.6) * 0.9, 0.0, 1.0);
  vec3 cloud = mix(vec3(0.56, 0.62, 0.69), vec3(1.0, 0.985, 0.95), lit);
  cloud *= cloudTint;
  c = mix(c, cloud, cover * 0.88 * (1.0 - deep));
  // 高畫質改用立體雲
  vec4 v = texture2D(volume, d.xz / (1.0 + h) * 0.5 + 0.5);
  c = mix(c, c * (1.0 - v.a) + v.rgb * cloudTint, deep);
  // 太陽本身比白色更亮，會產生泛光
  // 陰雨天：整片灰雲，深淺慢慢移動
  if (overcast > 0.0) c = mix(c, mix(horizon, middle, smoothstep(0.0, 0.5, h)) * (0.8 + body * 0.42), overcast * 0.94);
  c += deep * (1.0 - hdr) * (1.0 - stars) * (1.0 - overcast) * vec3(1.0, 0.9, 0.7) * smoothstep(0.99972, 0.99994, s) * 9.0 * (1.0 - v.a * 0.92);

  // 遠山：近、中、遠三層，越遠越淡，山腳藏在霧裡
  if (h < 0.45) {
    vec3 r = texture2D(ridges, vec2(atan(d.x, -d.z) / 6.2831853, 0.5)).rgb;
    float t = h / sqrt(1.0 - h * h);
    float soft = fwidth(t) * 0.9 + 0.0002;
    vec3 m = smoothstep(-soft, soft, r - t);
    float foot = smoothstep(0.0, 0.035, t) * (1.0 - overcast * 0.72);
    c = mix(c, horizon * vec3(0.8, 0.87, 0.94), m.z * 0.5 * (0.35 + 0.65 * foot) * (1.0 - overcast * 0.9));
    c = mix(c, horizon * vec3(0.68, 0.78, 0.86), m.y * (0.25 + 0.6 * foot) * (1.0 - overcast * 0.6));
    c = mix(c, horizon * vec3(0.5, 0.62, 0.64), m.x * (0.15 + 0.75 * foot));
  }

  // 反射圖要比畫面亮，太陽在車漆上才會有亮點
  c = mix(c, c * c * 1.5 + c * 0.55 + halo * 1.1 * pow(s, 700.0) * 60.0, hdr);
  // 加一點雜訊，漸層不會出現一圈一圈的色帶
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * (1.0 - hdr);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function createSky(scene, renderer = null) {
  const map = noiseField(256, 4, 5, 11);
  const ridges = new THREE.DataTexture(new Uint16Array(BINS * 4), BINS, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  ridges.minFilter = ridges.magFilter = THREE.LinearFilter;
  ridges.wrapS = THREE.RepeatWrapping;
  ridges.needsUpdate = true;
  const hills = { peaks: [], at: null, next: -1, view: new Float32Array(BINS * 3) };
  // 不套用色調映射：地平線的顏色才會和霧完全一樣
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false,
    uniforms: { halo: { value: new THREE.Vector3(1, 0.86, 0.62) }, cloudTint: { value: new THREE.Vector3(1, 1, 1) }, stars: { value: 0 }, overcast: { value: 0 }, horizon: { value: new THREE.Color(HORIZON) }, middle: { value: new THREE.Color(MID) }, zenith: { value: new THREE.Color(ZENITH) }, sunDir: { value: SUN }, clouds: { value: map }, volume: { value: null }, ridges: { value: ridges }, deep: { value: 0 }, time: { value: 0 }, hdr: { value: 0 } },
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material);
  dome.frustumCulled = false;
  dome.renderOrder = 5; // 其他不透明的東西先畫，被擋住的天空就不用算
  scene.add(dome);
  let layer = null;
  return {
    dome, material,
    setMood(m) {
      const { uniforms: u } = material;
      u.horizon.value.setHex(m.horizon); u.middle.value.setHex(m.middle); u.zenith.value.setHex(m.zenith);
      u.halo.value.set(...m.halo); u.cloudTint.value.set(...m.cloud); u.stars.value = m.stars; u.overcast.value = m.overcast ?? 0;
      SUN.set(...m.sun).normalize(); // 雲和光影都看同一個方向
    },
    setPeaks(peaks, ridges) { hills.land = readRidges(ridges); hills.peaks = outside(hills.land, peaks); },
    // 遠山跟著位置變。每開 30 公尺重算一次，分成十幾格算完，不會頓
    look(x, y, eye = 0, all = false) {
      if (hills.next < 0) {
        if (!hills.land || (hills.at && Math.hypot(x - hills.at[0], y - hills.at[1]) < 30)) return;
        all ||= !hills.at || Math.hypot(x - hills.at[0], y - hills.at[1]) > 400;
        Object.assign(hills, { at: [x, y], eye, next: 0 });
      }
      // 第一格算範圍外的山頭，接著每格算一段方位
      if (!hills.next) skyline(hills.peaks, ...hills.at, hills.view, 0, hills.peaks.length, hills.eye);
      const to = all ? BINS : Math.min(BINS, hills.next + 86);
      terrain(hills.land, ...hills.at, hills.view, hills.next, to, hills.eye);
      hills.next = to;
      if (to < BINS) return;
      hills.next = -1;
      const { data } = ridges.image;
      for (let i = 0; i < BINS; i++) for (let k = 0; k < 3; k++) data[i * 4 + k] = THREE.DataUtils.toHalfFloat(hills.view[i * 3 + k]);
      ridges.needsUpdate = true;
    },
    setRich(on) {
      if (on && renderer) layer ??= new Clouds(renderer, SUN);
      material.uniforms.deep.value = on && layer ? 1 : 0;
      if (layer) material.uniforms.volume.value = layer.map;
    },
    update(t) {
      material.uniforms.time.value = t;
      if (material.uniforms.deep.value && layer.step(t)) material.uniforms.volume.value = layer.map;
    },
  };
}

// 反射圖：天空加上簡化的街道輪廓，開場時算一次。車漆和玻璃映出的是它，不是旁邊真實的建築。
// dim 是街道的明暗，夜晚比較暗
let stage = null; // 布景和產生器只做一次，天色變化時才能很快重算
function reflectionStage(renderer, sky) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), sky.material);
  dome.frustumCulled = false;
  scene.add(dome);
  const tones = [];
  const flat = (color) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); tones.push([m, new THREE.Color(color)]); return m; };
  const road = new THREE.Mesh(new THREE.CircleGeometry(80, 24).rotateX(-Math.PI / 2), flat(0x3d4142));
  road.position.y = -1.5;
  scene.add(road);
  const walls = [0x8d8375, 0xa59a89, 0x77736c, 0x968a7c].map(flat);
  const glass = flat(0x46545c);
  for (let i = 0; i < 26; i++) {
    // 留出兩個方向的缺口，像站在路中間
    const a = (i / 26) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.3) continue;
    const high = 7 + ((i * 7) % 5) * 2.6;
    const house = new THREE.Mesh(new THREE.BoxGeometry(6, high, 11), walls[i % 4]);
    house.position.set(Math.cos(a) * 34, high / 2 - 1.5, Math.sin(a) * 34);
    house.lookAt(0, high / 2 - 1.5, 0);
    scene.add(house);
    for (let y = 1.5; y < high - 2; y += 3.2) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 9), glass);
      band.position.copy(house.position).setY(y).multiplyScalar(0.985).setY(y);
      band.quaternion.copy(house.quaternion);
      scene.add(band);
    }
  }
  return { scene, tones, maker: new THREE.PMREMGenerator(renderer) };
}
export function createReflection(renderer, sky, dim = 1) {
  stage ??= reflectionStage(renderer, sky);
  const { uniforms } = sky.material;
  uniforms.hdr.value = 1;
  for (const [m, c] of stage.tones) m.color.copy(c).multiplyScalar(dim);
  const target = stage.maker.fromScene(stage.scene, 0.015, 0.1, 200);
  uniforms.hdr.value = 0;
  return target;
}
