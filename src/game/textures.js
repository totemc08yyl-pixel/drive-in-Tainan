// 用程式畫的紋理和共用材質，不必下載圖片。亂數固定，每次開都長一樣。
import * as THREE from 'three';
import './mood.js'; // 要比任何材質先載入

// 頂點顏色只在三角形範圍內取樣。否則遠處很小的三角形會算出超過範圍的亮度，泛光後變成白點
for (const name of ['color_pars_vertex', 'color_pars_fragment']) THREE.ShaderChunk[name] = THREE.ShaderChunk[name].replace('varying vec4 vColor', 'centroid varying vec4 vColor');

// 固定種子的亂數；不用 Math.random，才不會影響派客
export function seeded(seed) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 可以無縫接續的雜訊，0 到 1。cells 是最粗一層的格數
export function noise(size, cells, octaves, seed) {
  const out = new Float32Array(size * size);
  const random = seeded(seed);
  let weight = 0;
  for (let o = 0, n = cells, amp = 1; o < octaves && n <= size; o++, n *= 2, amp *= 0.5) {
    const grid = Float32Array.from({ length: n * n }, random);
    weight += amp;
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n; const y0 = Math.floor(fy); const y1 = (y0 + 1) % n; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n; const x0 = Math.floor(fx); const x1 = (x0 + 1) % n; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = grid[y0 * n + x0] + (grid[y0 * n + x1] - grid[y0 * n + x0]) * tx;
        const b = grid[y1 * n + x0] + (grid[y1 * n + x1] - grid[y1 * n + x0]) * tx;
        out[y * size + x] += (a + (b - a) * ty) * amp;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= weight;
  return out;
}

function dataTexture(size, data) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
export function noiseField(size, cells, octaves, seed) {
  const n = noise(size, cells, octaves, seed);
  const data = new Uint8Array(size * size * 4);
  n.forEach((v, i) => data.fill(v * 255, i * 4, i * 4 + 4));
  return dataTexture(size, data);
}

// 高度圖轉成一張貼圖：R 是明暗（128 為不變），G、B 是表面傾斜
function reliefTexture(size, height, shade, slope) {
  const data = new Uint8Array(size * size * 4);
  const mean = shade.reduce((s, v) => s + v, 0) / shade.length;
  const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    data[i * 4] = byte(128 + (shade[i] - mean) * 127);
    data[i * 4 + 1] = byte(128 + (at(x - 1, y) - at(x + 1, y)) * slope);
    data[i * 4 + 2] = byte(128 + (at(x, y - 1) - at(x, y + 1)) * slope);
    data[i * 4 + 3] = 255;
  }
  return dataTexture(size, data);
}

// 柏油近看：粗細不一的石子，一張 5 公尺見方
function asphaltDetail(size) {
  const random = seeded(21);
  const soft = noise(size, 16, 4, 22);
  const height = new Float32Array(size * size);
  const shade = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) { const g = random(); height[i] = g * 0.7 + soft[i] * 0.6; shade[i] = (g - 0.5) * 0.75 + (soft[i] - 0.5) * 0.8 + (g > 0.965 ? 0.75 : 0); }
  return reliefTexture(size, height, shade, 90);
}
// 人行道地磚：錯縫的長方磚，一張 2.5 公尺見方
function paverDetail(size) {
  const [cols, rows] = [10, 20];
  const tone = Array.from({ length: cols * rows }, seeded(31));
  const grit = noise(size, 64, 3, 32);
  const height = new Float32Array(size * size);
  const shade = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = Math.floor((y / size) * rows);
    const across = ((x / size) * cols + (row % 2) * 0.5) % cols;
    const [fx, fy] = [across % 1, ((y / size) * rows) % 1];
    // 磚長是磚寬的兩倍，縫寬要一致
    const edge = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy));
    const face = Math.min(1, edge / 0.1);
    const i = y * size + x;
    height[i] = face + grit[i] * 0.15;
    shade[i] = (tone[row * cols + Math.floor(across)] - 0.5) * 0.42 + (grit[i] - 0.5) * 0.5 - (1 - face) * 0.6;
  }
  return reliefTexture(size, height, shade, 60);
}
// 大範圍的變化：深淺、修補方塊、管線回填、裂縫、人孔蓋和油漬。一張 50 公尺見方
const MACRO_M = 50;
// bare 是沒有補丁、裂縫和人孔蓋，只有大片的深淺
function wearTexture(size, bare = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  const m = size / MACRO_M;
  const random = seeded(41);
  const between = (a, b) => a + (b - a) * random();
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, size, size);
  // 每個圖案畫九次，跨過邊界的部分才接得起來
  const wrapped = (x, y, turn, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.save(); g.translate(x + dx, y + dy); g.rotate(turn); draw(); g.restore(); } };
  const spot = () => [between(0, size), between(0, size)];
  const patch = (long, wide, turn) => {
    const [x, y] = spot();
    const v = Math.round(random() < 0.7 ? between(78, 104) : between(146, 162));
    wrapped(x, y, turn, () => { g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, long * m, wide * m); g.strokeStyle = 'rgba(48,48,48,.85)'; g.lineWidth = Math.max(1, 0.05 * m); g.strokeRect(0, 0, long * m, wide * m); });
  };
  if (!bare) {
  for (let i = 0; i < 12; i++) patch(between(1.4, 5), between(1, 2.4), (i % 2) * (Math.PI / 2) + between(-0.05, 0.05));
  for (let i = 0; i < 3; i++) patch(between(12, 24), 0.7, (i % 2) * (Math.PI / 2) + between(-0.02, 0.02));
  g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const [x, y] = spot();
    const path = [[0, 0]];
    let a = between(0, 7);
    for (let k = 0; k < 14; k++) { a += between(-0.7, 0.7); const [px, py] = path.at(-1); const step = between(0.2, 0.6) * m; path.push([px + Math.cos(a) * step, py + Math.sin(a) * step]); }
    wrapped(x, y, 0, () => { g.strokeStyle = `rgba(40,40,40,${between(0.5, 0.8).toFixed(2)})`; g.lineWidth = Math.max(1, 0.035 * m); g.beginPath(); path.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke(); });
  }
  for (let i = 0; i < 9; i++) {
    const [x, y] = spot();
    const r = between(0.4, 1.1) * m;
    wrapped(x, y, 0, () => { const f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, 'rgba(60,60,60,.5)'); f.addColorStop(1, 'rgba(60,60,60,0)'); g.fillStyle = f; g.fillRect(-r, -r, r * 2, r * 2); });
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = spot();
    wrapped(x, y, 0, () => { g.fillStyle = 'rgb(84,84,84)'; g.beginPath(); g.arc(0, 0, 0.36 * m, 0, 7); g.fill(); g.strokeStyle = 'rgb(166,166,166)'; g.lineWidth = Math.max(1, 0.06 * m); g.stroke(); });
  }
  }
  const image = g.getImageData(0, 0, size, size);
  const broad = noise(size, 5, 6, 42);
  for (let i = 0; i < broad.length; i++) { const v = image.data[i * 4] + (broad[i] - 0.5) * 100; image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = Math.max(0, Math.min(255, v)); }
  g.putImageData(image, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let shared = null;
export function groundTextures(small) {
  shared ??= { asphalt: asphaltDetail(512), paver: paverDetail(512), wear: wearTexture(small ? 1024 : 2048), soil: wearTexture(512, true) };
  return shared;
}

// 貼地的材質。紋理直接用平面座標對位，相鄰的分塊和重疊的路面都接得起來。
// layer 越大越優先顯示，避免遠處的平面互相閃爍
export function groundMaterial({ color, layer, detail, wear, period = 5, grain = 0.5, stain = 0.5, bump = 1, roughness = 0.95, yard = false, rim = false, ...rest }) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4, ...rest });
  material.defines.GROUND_BUMP = '';
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { groundDetail: { value: detail }, groundWear: { value: wear }, groundLook: { value: new THREE.Vector4(1 / period, grain, stain, bump) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform sampler2D groundDetail, groundWear;\nuniform vec4 groundLook;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 grainAt = texture2D(groundDetail, vGround * groundLook.x).rgb - 0.502;
        float wearAt = texture2D(groundWear, vGround / ${MACRO_M.toFixed(1)}).r - 0.502;
        diffuseColor.rgb *= max(0.0, 1.0 + grainAt.r * 2.0 * groundLook.y) * max(0.0, 1.0 + wearAt * 2.0 * groundLook.z);
        // 下雨：變深、變亮滑，低窪處積水
        float puddle = 0.0;
        if (wetness > 0.0) { puddle = smoothstep(0.02, 0.2, texture2D(groundWear, vGround / 173.0).r - 0.5 - wearAt * 0.35) * wetness; diffuseColor.rgb *= 1.0 - wetness * (0.36 + puddle * 0.2); }`)
      .replace('#include <opaque_fragment>', `if (wetness > 0.0) {
          vec2 ripple = texture2D(groundDetail, vGround * 0.9 + vec2(rainTime * 0.7, -rainTime * 0.5)).gb + texture2D(groundDetail, vGround * 0.7 - vec2(rainTime * 0.6, rainTime * 0.8)).gb - 1.004;
          vec3 flatUp = normalize(vec3(ripple.x * 0.1 + grainAt.g * (1.0 - puddle) * 0.35, 1.0, ripple.y * 0.1 + grainAt.b * (1.0 - puddle) * 0.35));
          outgoingLight += wetShine(cameraPosition - vViewPosition * mat3(viewMatrix), flatUp, wetness * (0.5 + puddle * 0.9));
        }
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + wearAt * 0.5 * groundLook.z, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef GROUND_BUMP
          normal = normalize(normal + mat3(viewMatrix) * vec3(grainAt.g, 0.0, grainAt.b) * groundLook.w);
        #endif`);
  };
  // 房子旁邊的水泥地和柏油地，空地上的碎石和雜草。邊緣照著磨損的紋理，不是一條直線
  if (yard) {
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (s) => {
      base(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float paved;\nvarying float vPaved;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaved = paved;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPaved;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float patchAt = texture2D(groundWear, vGround / 97.0).r - 0.5;
            float wideAt = texture2D(groundWear, vGround / 263.0 + 0.37).r - 0.5;
            float shade = (1.0 + grainAt.r * 1.1) * (1.0 + wearAt * 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.262, 0.262, 0.248) * shade, smoothstep(-0.04, 0.07, patchAt + wearAt * 0.35) * 0.7 * (1.0 - smoothstep(0.1, 0.5, color_green())));
            float edge = vPaved + wearAt * 0.7 + patchAt * 0.5;
            float solid = smoothstep(0.34, 0.4, edge);
            vec2 cell = abs(fract(vGround / 4.2) - 0.5);
            vec2 wide = fwidth(vGround / 4.2) + 0.0025;
            float joint = max(smoothstep(0.5 - wide.x * 1.6, 0.5, cell.x), smoothstep(0.5 - wide.y * 1.6, 0.5, cell.y)) * (1.0 - smoothstep(0.02, 0.12, max(wide.x, wide.y)));
            vec3 cement = vec3(0.335, 0.325, 0.3) * (1.0 - joint * 0.2);
            vec3 tar = vec3(0.118, 0.12, 0.122);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(cement, tar, smoothstep(-0.01, 0.03, wideAt)) * shade, solid * 0.94);
          }`);
      s.fragmentShader = s.fragmentShader.replace('color_green()', 'vColor.g - vColor.r');
    };
  }
  // 路肩：兩邊的邊緣都不整齊，rim 是 0（柏油上）到 1（草地上）
  if (rim) {
    const base = material.onBeforeCompile;
    material.onBeforeCompile = (s) => {
      base(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float rim;\nvarying float vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRim;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float n1 = texture2D(groundWear, vGround / 7.3).r - 0.5, n2 = texture2D(groundWear, vGround / 31.0 + 0.4).r - 0.5;
            float ragged = (n1 + n2) * 0.9 + grainAt.r * 0.5;
            float inner = smoothstep(0.17, 0.27, vRim + ragged * 0.42);
            float outer = 1.0 - smoothstep(0.45, 0.95, vRim + ragged * 0.8);
            diffuseColor.a *= inner * outer;
            diffuseColor.rgb *= 1.0 + grainAt.r * 1.2;
          }`);
    };
  }
  material.customProgramCacheKey = () => (yard ? 'ground-yard' : rim ? 'ground-rim' : 'ground');
  return material;
}

// 牆腳漸暗，建築才像站在地上。用在整棟建物的材質
// extra 是額外的發光，例如夜裡亮著的窗戶
// swaps 是要換掉的著色器片段
export function grounded(material, key = '', extra = '', swaps = []) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAbove;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAbove = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAbove;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.0, smoothstep(-0.3, 2.4, vAbove));')
      // 路面曬到太陽後反彈的暖光，越靠近地面越強
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.17, 0.145, 0.11) * bounceLight * exp(-max(vAbove, 0.0) * 0.28);\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${extra}`);
  };
  if (swaps.length) { const base = material.onBeforeCompile; material.onBeforeCompile = (s, r) => { base(s, r); for (const [a, b] of swaps) s.fragmentShader = s.fragmentShader.replace(a, b); }; }
  material.customProgramCacheKey = () => `grounded${key}`;
  return material;
}

// 夜裡自己會亮的貼圖，例如招牌和店面
export function glowing(material, key, code) {
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${code}`); };
  material.customProgramCacheKey = () => key;
  return material;
}

// ---------- 車輛與金屬：會映出反射圖的材質 ----------
// 依物件自己的座標畫細節，不需要貼圖座標。離遠了就淡掉，不會閃爍
function local(material, key, code) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;\nvFace = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;\nfloat spin3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${code}`);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
const FLAKES = `{
  float near = 1.0 - smoothstep(0.3, 2.2, length(fwidth(vSpot)) * 420.0);
  vec3 cell = floor(vSpot * 420.0);
  vec3 tilt = vec3(spin3(cell), spin3(cell + 17.0), spin3(cell + 43.0)) - 0.5;
  normal = normalize(normal + tilt * 0.34 * near);
}`;
const CARBON = `{
  vec3 a = abs(vFace);
  vec2 p = (a.x > a.y && a.x > a.z ? vSpot.zy : a.y > a.z ? vSpot.xz : vSpot.xy) * 260.0;
  float near = 1.0 - smoothstep(0.25, 0.9, length(fwidth(p)));
  vec2 c = floor(p);
  float over = step(mod(c.x + c.y, 4.0), 1.5);
  vec2 f = fract(p) - 0.5;
  float strand = 1.0 - 1.6 * (over > 0.5 ? f.x * f.x : f.y * f.y);
  diffuseColor.rgb *= mix(1.0, mix(0.45, 2.1, over) * strand, near);
  normal = normalize(normal + (over > 0.5 ? vec3(f.x, 0.0, 0.0) : vec3(0.0, f.y, 0.0)) * 0.5 * near);
}`;
const RUBBER = `{
  float r = length(vSpot.xy);
  float turn = atan(vSpot.y, vSpot.x) / 6.2831853;
  float tread = smoothstep(0.945, 0.965, r / 0.33);
  float groove = smoothstep(0.32, 0.4, abs(fract(vSpot.z * 21.0) - 0.5));
  float block = smoothstep(0.36, 0.44, abs(fract(turn * 64.0 + abs(vSpot.z) * 3.0) - 0.5));
  float letters = (1.0 - tread) * step(0.8, r / 0.33) * step(r / 0.33, 0.86) * step(0.45, fract(turn * 46.0)) * step(fract(turn * 2.0), 0.3);
  diffuseColor.rgb *= 1.0 - 0.7 * tread * max(groove, block);
  diffuseColor.rgb += letters * 0.05;
}`;
const shiny = new Set();
let reflection = null;
let rich = true;
const register = (material, strength) => { material.envMap = reflection; material.envMapIntensity = strength; shiny.add(material); return material; };
export const finish = {
  // 車漆：高畫質多一層亮光漆
  paint: (color, extra) => { const m = register(new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.12, clearcoat: rich ? 0.7 : 0, clearcoatRoughness: 0.05, ...extra }), 0.42); m.userData.coat = 0.7; return m; },
  glass: (color = 0x0d1417, extra) => register(new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 0.35, ...extra }), 1.25),
  metal: (color = 0xaab2b5, extra) => register(new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.75, ...extra }), 0.9),
  matte: (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }),
  // 燈：不套用色調映射，亮起時顏色才夠鮮明
  lamp: (color, extra) => new THREE.MeshLambertMaterial({ color, toneMapped: false, ...extra }),
  // 金屬漆：底漆裡有細小的亮片，外面一層亮光漆
  metallic: (color, extra) => { const m = register(new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.4, specularColor: color, clearcoat: rich ? 0.8 : 0, clearcoatRoughness: 0.03, ...extra }), 0.36); m.userData.coat = 0.8; return local(m, 'flakes', FLAKES); },
  // 碳纖維：2×2 斜紋編織，外面一層透明漆
  carbon: (extra) => { const m = register(new THREE.MeshPhysicalMaterial({ color: 0x0e0f11, roughness: 0.42, metalness: 0.2, clearcoat: rich ? 1 : 0, clearcoatRoughness: 0.04, ...extra }), 0.5); m.userData.coat = 1; return local(m, 'carbon', CARBON); },
  // 橡膠：霧面，胎面有溝紋
  rubber: (extra, radius = 0.33) => local(new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.94, metalness: 0, ...extra }), `rubber${radius}`, RUBBER.replaceAll('0.33', radius.toFixed(3))),
  // 透光的深色車窗
  window: (extra) => register(new THREE.MeshStandardMaterial({ color: 0x0b1113, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.66, ...extra }), 1.1),
  // 塑膠飾條、座椅等，顏色存在頂點
  trim: (extra) => register(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, ...extra }), 0.45),
  // 燈亮起來的強度。高畫質超過 1，才會產生泛光
  glow: () => (rich ? 3.2 : 1),
  add: register,
  // 已經有反射圖時只換圖，材質不用重新準備
  setReflection(texture) { reflection = texture; for (const m of shiny) { if (!m.envMap) m.needsUpdate = true; m.envMap = texture; } },
  setRich(on) { rich = on; for (const m of shiny) if (m.userData.coat) m.clearcoat = on ? m.userData.coat : 0; },
};

// 車底的接觸陰影：中間深、邊緣柔和
let blob = null;
export function contactShadow(length, width) {
  if (!blob) {
    const size = 64;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [u, v] = [Math.abs((x + 0.5) / size - 0.5) * 2, Math.abs((y + 0.5) / size - 0.5) * 2];
      const soft = (t) => { const k = Math.min(1, Math.max(0, (1 - t) / 0.42)); return k * k * (3 - 2 * k); };
      data[(y * size + x) * 4 + 3] = 205 * soft(u) * soft(v);
    }
    const map = dataTexture(size, data);
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    blob = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -36 });
  }
  const geometry = new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2).translate(0, 0.07, 0);
  return { geometry, material: blob };
}
