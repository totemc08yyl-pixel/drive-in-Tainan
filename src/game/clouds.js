// 立體雲：在 1 到 2 公里高的雲層裡一步步往前取樣，算出厚薄、陽光穿透和背光面。
// 結果存成一張天空圖，每幀只更新其中一條，雲很慢，看不出來，負擔也小。只在高畫質使用。
import * as THREE from 'three';
import { seeded } from './textures.js';

const SIZE = 48;
// 可以無縫重複的立體雜訊：細胞狀的雲團加上平滑起伏
function volume() {
  const random = seeded(91);
  const layer = (cells) => {
    const p = Array.from({ length: cells ** 3 }, () => [random(), random(), random()]);
    const at = (x, y, z) => p[((x + cells) % cells) * cells * cells + ((y + cells) % cells) * cells + ((z + cells) % cells)];
    return (x, y, z) => {
      const [a, b, c] = [x * cells, y * cells, z * cells];
      const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
      let best = 9;
      for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (let w = -1; w < 2; w++) { const q = at(i + u, j + v, k + w); best = Math.min(best, (i + u + q[0] - a) ** 2 + (j + v + q[1] - b) ** 2 + (k + w + q[2] - c) ** 2); }
      return 1 - Math.min(1, Math.sqrt(best));
    };
  };
  const [big, mid, fine] = [layer(4), layer(8), layer(15)];
  const data = new Uint8Array(SIZE ** 3 * 2);
  for (let z = 0, n = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, n += 2) {
    const s = [x / SIZE, y / SIZE, z / SIZE];
    const m = mid(...s);
    data[n] = 255 * (big(...s) * 0.68 + m * 0.32);
    data[n + 1] = 255 * (m * 0.45 + fine(...s) * 0.55);
  }
  const t = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  Object.assign(t, { format: THREE.RGFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return t;
}

const fragmentShader = /* glsl */`
precision highp sampler3D;
uniform sampler3D noise;
uniform vec3 sunDir;
uniform float time;
varying vec2 vUv;
const float LOW = 1.0, HIGH = 2.15;

float density(vec3 p, bool fine) {
  float h = (p.y - LOW) / (HIGH - LOW);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = vec3(p.x + time * 0.004, p.y, p.z + time * 0.0015);
  float body = texture(noise, q * vec3(0.17, 0.3, 0.17)).r;
  // 大範圍疏密，讓天空有一塊一塊的空檔
  float cover = texture(noise, vec3(q.x * 0.037, 0.35, q.z * 0.037)).r;
  // 底部平、頂部圓
  float shape = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.35, 1.0, h));
  float d = body * 0.9 + cover * 0.62 - 0.80 - (1.0 - shape) * 0.42;
  if (d <= 0.0) return 0.0;
  if (fine) d -= (1.0 - texture(noise, q * vec3(0.9, 1.1, 0.9)).g) * 0.16 * (1.0 - d);
  return clamp(d * 5.5, 0.0, 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }

void main() {
  vec2 s = vUv * 2.0 - 1.0;
  float r2 = dot(s, s);
  gl_FragColor = vec4(0.0);
  if (r2 > 1.0) return;
  // 半球攤平成圓：圓心是頭頂，圓周是地平線
  vec3 d = normalize(vec3(2.0 * s.x, 1.0 - r2, 2.0 * s.y));
  if (d.y < 0.025) return;
  float from = LOW / d.y, to = min(HIGH / d.y, LOW / d.y + 9.0);
  const int STEPS = 44;
  float len = (to - from) / float(STEPS);
  float t = from + len * hash(gl_FragCoord.xy);
  float through = 1.0;
  vec3 light = vec3(0.0);
  float mu = dot(d, sunDir);
  // 迎著太陽的邊緣會發亮
  float phase = 0.62 + 0.5 * pow(max(mu, 0.0), 6.0) + 0.9 * pow(max(mu, 0.0), 40.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = d * t;
    float c = density(p, true);
    if (c > 0.01) {
      float shade = 0.0;
      float step1 = 0.07;
      for (int k = 0; k < 5; k++) { shade += density(p + sunDir * step1, false) * step1; step1 *= 1.75; }
      float h = (p.y - LOW) / (HIGH - LOW);
      float sun = exp(-shade * 3.6) * 0.78 + exp(-shade * 0.8) * 0.22;
      vec3 lit = vec3(1.06, 0.98, 0.88) * sun * phase + mix(vec3(0.27, 0.33, 0.41), vec3(0.42, 0.50, 0.60), h);
      float a = 1.0 - exp(-c * len * 9.0);
      light += through * a * lit;
      through *= 1.0 - a;
      if (through < 0.02) break;
    }
    t += len;
  }
  float far = smoothstep(0.03, 0.16, d.y);
  gl_FragColor = vec4(light, 1.0 - through) * far;
}`;

const SLICES = 40;
export class Clouds {
  constructor(renderer, sunDir) {
    this.renderer = renderer;
    const make = () => new THREE.WebGLRenderTarget(1280, 1280, { type: THREE.HalfFloatType, depthBuffer: false });
    this.targets = [make(), make()];
    this.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader, uniforms: { noise: { value: volume() }, sunDir: { value: sunDir }, time: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.Camera();
    this.slice = 0;
    for (let i = 0; i < SLICES; i++) this.step(0);
  }

  get map() { return this.targets[1].texture; }

  // 更新一條。整張畫完才換上去，畫面上不會看到接縫
  step(time) {
    const { renderer } = this;
    if (this.slice === 0) this.material.uniforms.time.value = time;
    const [back] = this.targets;
    const h = back.height / SLICES;
    back.scissorTest = true;
    back.scissor.set(0, this.slice * h, back.width, h);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(back);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
    this.slice = (this.slice + 1) % SLICES;
    if (this.slice === 0) this.targets.reverse();
    return this.slice === 0;
  }
}
