// 台南街景：全部路段的街屋、電線桿、路燈、行道樹和停放的機車。街屋的外觀在 houses.js。
// 位置和樣式是示意，不是實景。
import { light } from './mood.js';
import * as THREE from 'three';
import { bars, cement, corrugated, hedge, leaves, panels, rooftiles, signs } from './facades.js';
import { to3 } from './geometry.js';
import { coverShapes } from './covers.js';
import { fieldShapes } from './fields.js';
import { drawMedians, medianShapes } from './medians.js';
import { build } from './heritage.js';
import { panelMaterial } from './solar.js';
import { dress, FRONT_M, gap2, Grid, Quads, SignBook } from './houses.js';
import { cottage } from './old-houses.js';
import { BLUEPRINT, blueprint, oldShop } from './old-street.js';
import { pairs, tileKey } from './tiles.js';
import { civicShapes } from './civic-shapes.js';
import { courtShapes } from './courts.js';
import { plateMaterial, plateShape } from './plates.js';
import { fortShapes } from './fort.js';
import { parkShapes } from './parks.js';
import { dogShape } from './animals-scene.js';
import { campusWalls } from './campus.js';
import { FENCE_H, faces } from './vacant.js';
import { treeShapes, treeSort } from './trees.js';
import { vacantShapes } from './vacant-shapes.js';
import { workShapes } from './works.js';
import { roadsideShapes } from './roadside-shapes.js';
import { placeShapes } from './places-scene.js';
import { skinned } from './skins.js';
import { waysideShapes } from './wayside-shapes.js';
import { at, fuse, rod, roundBox, scooterParts, simplify } from './shapes.js';
import { finish, glowing, grounded, seeded } from './textures.js';

// ---------- 材質 ----------
let looks = null;
const WIRE_M = { value: 300 };
const FAR = 1.7; // 電線桿和路燈比其他東西看得更遠
export function streetLooks(small) {
  if (looks) return looks;
  const wide = small ? 1024 : 2048;
  const { map, shine } = panels(wide);
  const plain = cement(256);
  const sheet = corrugated();
  const own = (material) => grounded(material);
  looks = {
    tile: skinned(own(finish.add(new THREE.MeshStandardMaterial({ map: plain, vertexColors: true, roughness: 0.42, metalness: 0 }), 0.35))),
    cement: own(new THREE.MeshLambertMaterial({ map: plain, vertexColors: true })),
    // 頂點透明度存的是夜裡亮不亮：1 不亮，越小越亮
    panel: glowing(finish.add(new THREE.MeshStandardMaterial({ map, roughnessMap: shine, metalnessMap: shine, vertexColors: true, roughness: 1, metalness: 1 }), 0.75), 'panel', `// 樓上的玻璃自己發光，店面照貼圖的明暗發光。亮度 0.8 是白光，其他是黃光
      float lampOn = 1.0 - vColor.a, pane = step(0.6, metalnessFactor);
      vec3 lampTone = mix(vec3(1.0, 0.8, 0.54), mix(vec3(1.0, 0.7, 0.36), vec3(0.78, 0.9, 1.0), step(0.7, lampOn) * step(lampOn, 0.9)), pane);
      totalEmissiveRadiance += lampOn * (diffuseColor.rgb * 1.7 + 0.05 + pane * 0.38) * lampTone * signGlow;`),
    sheet: finish.add(new THREE.MeshStandardMaterial({ map: sheet, vertexColors: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), 0.5),
    sign: glowing(finish.add(new THREE.MeshStandardMaterial({ map: signs(wide), vertexColors: true, roughness: 0.35, metalness: 0 }), 0.35), 'sign', 'totalEmissiveRadiance += diffuseColor.rgb * signGlow;'),
    paint: own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 })),
    roof: own(new THREE.MeshStandardMaterial({ map: rooftiles(), vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide })),
    rail: new THREE.MeshLambertMaterial({ map: bars(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35 }),
    hedge: own(new THREE.MeshLambertMaterial({ map: hedge(), vertexColors: true })),
    wire: new THREE.LineBasicMaterial({ color: 0x23272a }),
  };
  // 遠到看不見電線桿時，電線也不畫，才不會浮在空中
  looks.wire.onBeforeCompile = (s) => { s.uniforms.uWire = WIRE_M; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWire;').replace('#include <fog_fragment>', 'if (vFogDepth > uWire) discard;\n#include <fog_fragment>'); };
  return looks;
}

// ---------- 路邊 ----------
const halfOf = (r) => r.l * 1.5 + 0.5;
function* roadside(data, segs, homes, add, wires, props, mid = () => 0) {
  const clearOf = (p, m) => data.signals.every((g) => Math.hypot(g.pole[0] - p[0], g.pole[1] - p[1]) > m);
  // 離每條路的路面、每棟房子和號誌桿都要有距離
  const free = (p, room, wall = 0.7) => segs.at(p).every((s) => gap2(p, s.a, s.b) > (s.half + room) ** 2) && homes.at(p).every((h) => h.every((q, i) => gap2(p, q, h[(i + 1) % h.length]) > wall ** 2)) && clearOf(p, 3.5);
  // 國道橋底下不立電線桿、路燈和樹
  const under = (p) => (data.free ?? []).some((s) => s.z < 10 && gap2(p, s.a, s.b) < (s.wide + 2) ** 2);
  // 過河橋上不種樹
  const bridge = (p) => (data.rails ?? []).some(([x1, y1, x2, y2]) => gap2(p, [x1, y1], [x2, y2]) < 9);
  for (const [n, r] of data.roads.entries()) {
    if (n % 6 === 5) yield;
    if (r.z || (!r.c && r.l < 2)) continue;
    const pts = pairs(r.p);
    const half = halfOf(r);
    const sort = r.c === 2 ? treeSort(pts) : null;
    const random = seeded(Math.round(Math.abs(pts[0][0] * 31 + pts[0][1] * 57)) + 3);
    for (const side of [1, -1]) {
      let s = 6;
      let from = 0;
      let last = null;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.01) continue;
        const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const heading = Math.atan2(d[1], d[0]);
        for (; s < from + len; s += 6) {
          const step = Math.round(s / 6);
          const spot = (out) => [a[0] + d[0] * (s - from) - d[1] * side * out, a[1] + d[1] * (s - from) + d[0] * side * out];
          if (step % 6 === 1) {
            // 一側電線桿、一側路燈
            const p = spot(half + 0.65);
            if (!free(p, 0.45, 0.5) || under(p)) { last = null; continue; }
            // 分隔島上不立電線桿，改立在對面；窄的分隔島自己有雙臂路燈
            const island = r.o ? mid(p) : 0;
            if (island || (r.o && side === 1 && mid(p, 6))) { last = null; if (island >= 2.5) add('lamp', [...p, 0], heading - (side * Math.PI) / 2, { rank: 0 }); continue; }
            if (side === 1 || (r.o && mid(spot(-half - 0.8)))) { add('pole', [...p, 0], heading, { rank: 0 }); if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 48) wires.push([last, p, d]); last = p; } else add('lamp', [...p, 0], heading + Math.PI / 2, { rank: 0 });
          } else if (r.c === 2 && step % 4 === 3) {
            const p = spot(half + 1.25);
            // 路口前後不種樹，才不會擋住紅綠燈
            if (!(r.o && mid(p)) && free(p, 0.9, 1.6) && clearOf(p, 28) && !bridge(p) && !under(p)) add('tree', [...p, 0], random() * 7, { rank: random(), size: 0.78 + random() * 0.3, sort });
          }
        }
        from += len;
      }
    }
  }
  yield;
  // 消防栓、變電箱、人孔蓋和凸面鏡。用另一組亂數，原本的電線桿和樹才不會變
  for (const [n, r] of data.roads.entries()) {
    if (n % 12 === 11) yield;
    if (r.z) continue;
    const pts = pairs(r.p);
    const half = halfOf(r);
    const random = seeded(Math.round(Math.abs(pts[0][0] * 43 + pts[0][1] * 29)) + 9);
    let s = 9 + random() * 12;
    let from = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const heading = Math.atan2(d[1], d[0]);
      const spot = (along, out) => [a[0] + d[0] * along - d[1] * out, a[1] + d[1] * along + d[0] * out];
      // 巷口的凸面鏡，面向巷子裡
      if (i === 1 && !r.c && len > 9 && random() < 0.3) {
        const p = spot(3.2, (random() < 0.5 ? 1 : -1) * (half + 0.35));
        if (free(p, 0.25, 0.3) && clearOf(p, 24) && !under(p)) add('mirror', [...p, 0], heading + (random() - 0.5) * 0.5, { rank: 0 });
      }
      for (; s < from + len; s += 17 + random() * 21) {
        const [what, side, slip] = [random(), random() < 0.5 ? 1 : -1, random()];
        if (what < 0.42) { if (r.l > 1 || r.c) add('manhole', [...spot(s - from, (slip - 0.5) * (r.l * 3 - 1.6)), 0.046], heading, { rank: slip }); } else if (r.c) {
          const p = spot(s - from, side * (half + (what < 0.72 ? 0.6 : 0.95)));
          const room = what < 0.72 ? 0.35 : 0.5;
          if ((r.o && side === 1 && mid(p, 5)) || !free(p, room, 1.1) || under(p) || props().some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1.9)) continue;
          if (what < 0.72) add('hydrant', [...p, 0], heading - (side * Math.PI) / 2, { rank: 0 }); else if (what < 0.9) add('cabinet', [...p, 0], heading - (side * Math.PI) / 2, { rank: 0 });
        }
      }
      from += len;
    }
  }
}
// 電線：三條，中間微微下垂
function wireMesh(wires, origin, material) {
  if (!wires.length) return null;
  const pos = [];
  for (const [a, b, d] of wires) for (const [off, h] of [[-0.7, 8.7], [0, 8.75], [0.7, 8.7], [0.12, 7.1]]) {
    let last = null;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const p = to3(a[0] + (b[0] - a[0]) * t - d[1] * off - origin[0], a[1] + (b[1] - a[1]) * t + d[0] * off - origin[1], h - (1 - (2 * t - 1) ** 2) * 0.55);
      if (last) pos.push(...last, ...p);
      last = p;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, material);
  m.position.set(...to3(...origin));
  return m;
}

// 建一個分塊的街景：houses 是要做成街屋的建物，others 是維持原樣、只需要避開的外框。
// 逐一交出網格，最後回傳要重複擺放的物件；分段執行，開車時才不會卡
export function* buildStreet({ houses, others, data, origin, fences = [], campus = null, medians = null, key = '', turf, small, windows, show }) {
  const look = streetLooks(small);
  // 分成四個角落，看不到或照不到影子的角落就不用畫
  const corners = [0, 1, 2, 3].map(() => Object.fromEntries(['tile', 'cement', 'panel', 'sheet', 'sign', 'roof', 'paint', 'window', 'rail', 'hedge', 'solar'].map((k) => [k, new Quads(origin, 256)])));
  const cornerOf = (p) => corners[(p[0] > origin[0] ? 1 : 0) + (p[1] > origin[1] ? 2 : 0)];
  const props = [];
  const add = (kind, p, heading, { turn = 0, ...options } = {}) => props.push({ kind, p, heading: heading + turn, ...options });
  const segs = new Grid();
  for (const r of data.roads) { if (r.z) continue; const p = pairs(r.p); const half = halfOf(r); for (let i = 1; i < p.length; i++) { const ends = [p[i - 1], p[i]]; segs.add(ends, { a: ends[0], b: ends[1], half, c: r.c }, half + FRONT_M[r.c] + 0.5); } }
  // 隔壁分塊靠邊界的馬路和房子
  for (const [ax, ay, bx, by, half, c] of data.near?.r ?? []) segs.add([[ax, ay], [bx, by]], { a: [ax, ay], b: [bx, by], half, c }, half + FRONT_M[c] + 0.5);
  yield;
  const homes = new Grid();
  for (const b of houses) b.p.top = b.front === undefined ? b.height : b.floors * 3.3 + 0.9;
  for (const [n, h] of [...houses.map((b) => b.p), ...others, ...(data.near?.h ?? []).map(pairs)].entries()) { homes.add(h, h, 3); if (n % 150 === 149) yield; }
  yield;
  const book = new SignBook();
  for (const [n, b] of houses.entries()) { const tools = { book, roads: segs, homes, out: cornerOf(b.p[0]), add, small }; if (b.make) build(b, tools); else if (b.id === BLUEPRINT) blueprint(b, tools); else if (!oldShop(b, tools) && !cottage(b, tools)) dress(b, tools); if (b.make || n % 4 === 3) yield; }
  // 空地的鐵皮圍籬，浪板加上下兩條鐵管
  for (const f of fences) for (const [a, b] of faces(f)) {
    const out = cornerOf(a);
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const front = [u[1], -u[0], 0];
    const plate = (h0, h1, d, c, list, unit) => list.add([[a[0] + front[0] * d, a[1] + front[1] * d, h0], [b[0] + front[0] * d, b[1] + front[1] * d, h0], [b[0] + front[0] * d, b[1] + front[1] * d, h1], [a[0] + front[0] * d, a[1] + front[1] * d, h1]], d < 0 ? front.map((v) => -v) : front, [[0, h0 / unit], [len / unit, h0 / unit], [len / unit, h1 / unit], [0, h1 / unit]], c);
    plate(0.06, FENCE_H, 0, FENCES[f.color], out.sheet, 1);
    for (const d of [0.05, -0.05]) for (const h of [0.35, FENCE_H - 0.12]) plate(h, h + 0.07, d, STEEL, out.paint, 1);
  }
  yield;
  yield* campusWalls(campus, cornerOf);
  const wires = [];
  // 電線桿、路燈、路樹要先排好，小東西才能避開
  const fixed = [];
  const note = (kind, p, ...more) => { add(kind, p, ...more); fixed.push({ kind, p }); };
  const lawn = yield* drawMedians(medians, key, { cornerOf, add: note, origin, turf, clearOf: (p, m) => data.signals.every((g) => Math.hypot(g.pole[0] - p[0], g.pole[1] - p[1]) > m) });
  if (lawn) show(lawn);
  yield;
  yield* roadside(data, segs, homes, note, wires, () => fixed, (p, room = 0.3) => medians?.at(p[0], p[1], room) ?? 0);
  yield;
  for (const out of corners) for (const [k, q] of Object.entries(out)) {
    if (!q.n) continue;
    const m = q.mesh(k === 'window' ? windows() : k === 'solar' ? panelMaterial() : look[k], { cast: k !== 'panel' && !(small && k === 'sign') }); if (m) show(m);
    yield;
  }
  const lines = wireMesh(wires, origin, look.wire);
  if (lines) show(lines);
  return props;
}

// ---------- 重複的物件 ----------
const SCOOTER = [0x9fb3bd, 0xd8d4c8, 0x2c3236, 0x7d1f22, 0x2f5a73, 0xc7b38a, 0x4d6b57, 0xb9c0c4].map((c) => new THREE.Color(c));
const DOGS = [0xb98a55, 0x2a2624, 0xd9cdb8, 0x7a5638].map((c) => new THREE.Color(c));
const FENCES = [0x3c7a58, 0x3c7a58, 0x4b7ea6, 0xc9cbc6, 0xa9a08c].map((c) => new THREE.Color(c));
const STEEL = new THREE.Color(0x7d8487);
export function foliage(cards = 46, wide = 1.75) {
  const random = seeded(71);
  const parts = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const [a, t] = [random() * 7, Math.acos(1 - random() * 1.55)];
    v.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    const r = 0.62 + random() * 0.38;
    const g = at(new THREE.PlaneGeometry(wide, wide), v.x * 1.9 * r, 4.35 + v.y * 1.35 * r, v.z * 1.9 * r, { rx: random() * 7, ry: random() * 7 });
    // 法線一律朝外，整棵樹的明暗才會柔和
    const n = g.attributes.normal;
    for (let k = 0; k < 4; k++) n.setXYZ(k, v.x * 0.8, v.y * 0.8 + 0.35, v.z * 0.8);
    parts.push([g, 0xffffff]);
  }
  return fuse(parts, { uv: true });
}
// 鐵窗：前、左、右、上、下五面欄杆，往外凸 0.55 公尺
function cageShape() {
  const face = (w, h) => new THREE.PlaneGeometry(w, h);
  return fuse([[at(face(1, 1), 0.55, 0, 0, { ry: Math.PI / 2 }), 0xffffff], [at(face(0.55, 1), 0.275, 0, 0.5), 0xffffff], [at(face(0.55, 1), 0.275, 0, -0.5), 0xffffff], [at(face(0.55, 1), 0.275, 0.5, 0, { rx: Math.PI / 2 }), 0xffffff], [at(face(0.55, 1), 0.275, -0.5, 0, { rx: Math.PI / 2 }), 0xffffff]], { uv: true });
}
// 葉片兩面用同一個法線
export const softLeaf = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'); };
let leafMap = null;
// 樹冠的葉片：側對著鏡頭的那幾片慢慢收掉，才不會變成一條條拉長的線；樹冠下方暗一點，隨風輕輕搖
export const airyLeaf = (s) => {
  softLeaf(s);
  s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `vec3 leafSide = cross(dFdx(vViewPosition), dFdy(vViewPosition));
    diffuseColor.a *= smoothstep(0.18, 0.58, abs(dot(leafSide, vViewPosition)) / max(1e-9, length(leafSide) * length(vViewPosition)));
    diffuseColor.rgb *= vLeafLit;
    #include <alphatest_fragment>`).replace('#include <common>', '#include <common>\nvarying float vLeafLit;');
  s.uniforms.leafTime = light.rainTime;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float leafTime; varying float vLeafLit;')
    .replace('#include <project_vertex>', `vLeafLit = mix(0.66, 1.1, smoothstep(-0.55, 0.85, normal.y));
    #ifdef USE_INSTANCING
    { float at = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.11; transformed.xz += (vec2(sin(leafTime * 0.9 + at), cos(leafTime * 0.7 + at * 1.3)) * 0.05 + vec2(sin(leafTime * 2.3 + normal.x * 5.0 + at), cos(leafTime * 2.0 + normal.z * 5.0)) * 0.025) * smoothstep(0.8, 4.0, position.y); }
    #endif
    #include <project_vertex>`);
};
export const leafMaterial = () => new THREE.MeshLambertMaterial({ map: (leafMap ??= leaves()), side: THREE.DoubleSide, alphaTest: 0.42 });
function shapes() {
  const vertex = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05, ...o });
  const alpha = (map, o) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42, ...o });
  const leaf = leafMaterial();
  leaf.onBeforeCompile = airyLeaf;
  const scooter = scooterParts({ detail: 0.5 });
  const legs = [];
  for (const [x, z] of [[0.42, 0.42], [0.42, -0.42], [-0.42, 0.42], [-0.42, -0.42]]) legs.push([rod([x, 0, z], [x, 0.85, z], 0.035, 5), 0x8b9194]);
  legs.push([at(roundBox(1, 0.06, 1, 0.02, 1), 0, 0.85, 0), 0x8b9194]);
  const fan = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 18).rotateZ(Math.PI / 2);
  return [
    { kind: 'tank', cap: 90, cast: 2, material: finish.metal(0xffffff, { vertexColors: true, roughness: 0.28, metalness: 0.85 }), geometry: fuse([...legs, [at(new THREE.CylinderGeometry(0.58, 0.58, 1.25, 20), 0, 1.52, 0), 0xc4cacc], [at(new THREE.SphereGeometry(0.58, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.14, 0, { s: [1, 0.35, 1] }), 0xc4cacc], [at(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), 0, 1.3, 0), 0x9fa5a7], [at(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), 0, 1.78, 0), 0x9fa5a7], [rod([0.62, 0.1, 0], [0.62, 1.1, 0], 0.03, 5), 0x4d6f86]]) },
    { kind: 'cage', cap: 420, cast: 0, near: 0.7, material: alpha(bars(), { alphaTest: 0.35 }), geometry: cageShape() },
    { kind: 'cooler', cap: 260, cast: 0, near: 0.7, material: vertex(), geometry: fuse([[at(roundBox(0.32, 0.58, 0.82, 0.03, 1), 0.24, 0, 0), 0xdcdcd4], [at(fan.clone(), 0.405, 0, -0.12), 0x33393b], [at(fan.clone(), 0.41, 0, -0.12, { s: [1, 0.32, 0.32] }), 0xc9c9c2], [at(new THREE.BoxGeometry(0.5, 0.04, 0.05), 0.24, -0.32, 0.3), 0x7d8385], [at(new THREE.BoxGeometry(0.5, 0.04, 0.05), 0.24, -0.32, -0.3), 0x7d8385]]) },
    { kind: 'pole', cap: 120, near: FAR, cast: 1, material: vertex(), geometry: fuse([[at(new THREE.CylinderGeometry(0.11, 0.17, 9.2, 12), 0, 4.6, 0), 0xa3a19a], [at(new THREE.BoxGeometry(0.09, 0.1, 1.9), 0, 8.55, 0), 0x6d7376], [at(new THREE.BoxGeometry(0.07, 0.08, 0.8), 0, 7.05, 0.1), 0x6d7376], ...[-0.7, 0, 0.7].map((z) => [at(new THREE.CylinderGeometry(0.045, 0.06, 0.2, 8), 0, 8.7, z), 0xd8d3c6]), [at(new THREE.CylinderGeometry(0.26, 0.26, 0.75, 14), 0.38, 6.4, 0), 0x8f979a], [at(new THREE.CylinderGeometry(0.178, 0.178, 0.5, 12), 0, 1.25, 0), 0xe0b11c], [at(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), 0, 1.25, 0), 0x1f2224]]) },
    { kind: 'lamp', cap: 120, near: FAR, cast: 1, material: vertex({ metalness: 0.4, roughness: 0.45 }), geometry: fuse([[at(new THREE.CylinderGeometry(0.06, 0.1, 7.6, 12), 0, 3.8, 0), 0x7c8a86], [rod([0, 7.55, 0], [1.9, 8.1, 0], 0.045), 0x7c8a86], [at(roundBox(0.75, 0.1, 0.28, 0.04, 1), 2.1, 8.12, 0, { rz: 0.12 }), 0xb7bdbd], [at(new THREE.BoxGeometry(0.5, 0.02, 0.2), 2.12, 8.06, 0, { rz: 0.12 }), 0xfaf6e0], [at(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), 0, 0.15, 0), 0x68736f]]) },
    { kind: 'lamp', part: 'bulb', cap: 120, near: FAR, cast: 0, material: new THREE.MeshBasicMaterial({ color: 0xd4d8d6, toneMapped: false }), geometry: new THREE.BoxGeometry(0.6, 0.03, 0.2).translate(2.1, 8.055, 0) },
    { kind: 'tree', part: 'trunk', cap: 60, cast: 1, material: vertex({ roughness: 0.95 }), geometry: fuse([[rod([0, -0.1, 0], [0.06, 2.6, 0.04], 0.13, 8), 0x6f6254], [rod([0.06, 2.5, 0.04], [0.9, 4.1, 0.3], 0.07, 6), 0x6f6254], [rod([0.06, 2.4, 0.04], [-0.7, 4.0, 0.6], 0.075, 6), 0x6f6254], [rod([0.06, 2.6, 0.04], [0, 4.4, -0.8], 0.07, 6), 0x6f6254], [at(roundBox(1.1, 0.12, 1.1, 0.04, 1), 0, 0.03, 0), 0x9b958a], [at(new THREE.BoxGeometry(0.9, 0.02, 0.9), 0, 0.1, 0), 0x5a4a38]]) },
    { kind: 'tree', part: 'crown', cap: 60, cast: 1, material: leaf, geometry: foliage() },
    { kind: 'dog', cap: 10, near: 0.4, cast: 2, tint: true, tones: DOGS, material: vertex({ roughness: 0.95, metalness: 0 }), geometry: dogShape() },
    { kind: 'scooter', part: 'paint', cap: 60, near: 0.5, cast: 2, tint: true, material: finish.paint(0xffffff, { vertexColors: true }), geometry: fuse(scooter.paint) },
    { kind: 'scooter', part: 'plate', cap: 60, near: 0.3, cast: 0, material: plateMaterial(true), geometry: plateShape('moto') },
    { kind: 'scooter', part: 'rest', cap: 60, near: 0.5, cast: 0, material: finish.add(vertex({ roughness: 0.5, metalness: 0.25 }), 0.5), geometry: fuse(scooter.rest) },
  ];
}

const CELL_M = 64;
// 數量多又細緻的物件，遠處換成簡化版。數字是併點的格子大小（公尺）
const FAR_CELL = { scooter: 0.08, parked: 0.2, parkedtruck: 0.16, parkedvan: 0.16, cooler: 0.12, tank: 0.2, pots: 0.12, ubike: 0.08 };
// 每種物件全地圖只用一組 InstancedMesh，隨車子移動換成附近的那些，繪製次數固定
// 遠一點就要看得到的高大物件
const FAR_KINDS = new Set(['tower0', 'tower1', 'tower2', 'tower3', 'pole', 'lamp', 'floodlight', 'scoreboard', 'backstop', 'dugout', 'pin']);

export class Props {
  constructor(parent, { small = false } = {}) {
    this.parent = parent;
    this.small = small;
    this.sets = null;
    this.lists = new Map(); // 分塊 → 依 64 公尺方格分開的物件，每次只看附近幾格
    this.at = null;
    this.dirty = false;
    this.version = 0; // 物件有增減時加一，路牌才知道要重排
  }

  set(key, props) {
    this.version++;
    const cells = new Map();
    for (const p of props) {
      const k = `${tileKey(p.p[0], p.p[1], CELL_M)}${FAR_KINDS.has(p.kind) ? '_far' : ''}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
    this.lists.set(key, [...cells].map(([k, list]) => ({ at: k.split('_').slice(0, 2).map((v) => (Number(v) + 0.5) * CELL_M), far: k.endsWith('far') ? FAR : 1, list })));
    this.dirty = true;
  }

  * #around(x, y, reach) { for (const cells of this.lists.values()) for (const { at: c, far, list } of cells) if (Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)) < reach * far + CELL_M / 2) yield* list; }
  // 附近行道樹的位置，給落葉用
  trees(x, y, reach = 45) { const out = []; for (const p of this.#around(x, y, reach)) if (p.kind === 'tree' && Math.hypot(p.p[0] - x, p.p[1] - y) < reach) out.push(p.p); return out; }
  // 建物上的真實名稱牌
  plaques(x, y, reach) { const out = []; for (const p of this.#around(x, y, reach)) if (p.kind === 'plaque' && Math.hypot(p.p[0] - x, p.p[1] - y) < reach) out.push({ kind: 'plaque', text: p.text, wide: p.wide, x: p.p[0], y: p.p[1], z: p.p[2], facing: p.heading + Math.PI }); return out; }
  // 會照亮地面的路燈和店面
  * lights(x, y, reach) { for (const cells of this.lists.values()) for (const { at: c, list } of cells) if (Math.max(Math.abs(c[0] - x), Math.abs(c[1] - y)) < reach + CELL_M / 2) for (const p of list) if (/^(lamp|spill|flood|plamp|betel|stall\d)$/.test(p.kind)) yield p; }
  setNight(on) {
    for (const s of this.sets ?? []) if (s.glow) s.material.color.setHex(s.glow[on ? 1 : 0]).multiplyScalar(on ? Math.max(1, finish.glow() * 0.55) : 1);
    this.bulb?.color.setHex(on ? 0xffd894 : 0xd4d8d6).multiplyScalar(on ? Math.max(1, finish.glow() * 0.8) : 1);
  }
  drop(key) { if (this.lists.delete(key)) this.dirty = true; }
  // thrift 是手機跟不上時的節省段數，越高擺得越近、越少
  setLevel({ rich, thrift = 0 }) { Object.assign(this, { reach: rich ? 190 : [95, 78, 64][thrift], share: rich ? 1 : [0.55, 0.45, 0.35][thrift], rich, dirty: true }); WIRE_M.value = this.reach * FAR - 12; }

  prepare() {
    if (this.sets) return;
    this.sets = [...shapes(), ...placeShapes(this.small), ...civicShapes(), ...parkShapes(this.small), ...courtShapes(), ...fortShapes(), ...roadsideShapes(this.small), ...vacantShapes(), ...workShapes(), ...waysideShapes(this.small), ...coverShapes(this.small), ...fieldShapes(this.small), ...medianShapes(), ...treeShapes(this.small, airyLeaf)].flatMap((s) => {
      const cell = FAR_CELL[s.kind];
      if (!cell) return [s];
      const split = this.small ? 24 : 50;
      return [{ ...s, until: split }, { ...s, from: split, geometry: simplify(s.geometry, cell) }];
    }).map((s) => {
      const mesh = new THREE.InstancedMesh(s.geometry, s.material, s.cap);
      if (s.part === 'bulb') this.bulb = s.material;
      if (s.tint) mesh.setColorAt(0, new THREE.Color());
      mesh.count = 1; // 第一次先在地底畫一個，把材質準備好
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -60, 0));
      mesh.castShadow = s.cast > 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = s.part !== 'crown';
      this.parent.add(mesh);
      return { ...s, mesh };
    });
  }

  update(x, y) {
    if (!this.dirty && this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 12) return;
    this.prepare();
    this.at = [x, y];
    this.dirty = false;
    const near = { };
    for (const p of this.#around(x, y, this.reach)) {
      const d = Math.hypot(p.p[0] - x, p.p[1] - y);
      if (d < this.reach * FAR && p.rank <= this.share) (near[p.sort ?? p.kind] ??= []).push([d, p]);
    }
    for (const list of Object.values(near)) list.sort((a, b) => a[0] - b[0]);
    const pose = new THREE.Object3D();
    pose.rotation.order = 'YXZ';
    for (const s of this.sets) {
      const list = (near[s.kind] ?? []).filter(([d]) => d < this.reach * (s.near ?? 1)).slice(0, s.cap).filter(([d]) => d >= (s.from ?? 0) && d < (s.until ?? Infinity));
      list.forEach(([, p], i) => {
        pose.position.set(...to3(...p.p));
        pose.rotation.set(p.lean ?? 0, p.heading, 0);
        if (p.scale) pose.scale.set(...p.scale); else pose.scale.setScalar(p.size ?? 1);
        pose.updateMatrix();
        s.mesh.setMatrixAt(i, pose.matrix);
        if (s.tint) s.mesh.setColorAt(i, p.tone ?? (s.tones ?? SCOOTER)[p.color]);
      });
      s.mesh.count = list.length;
      s.mesh.visible = list.length > 0;
      s.mesh.castShadow = s.cast === 1 || (s.cast === 2 && this.rich);
      s.mesh.instanceMatrix.needsUpdate = true;
      if (s.tint) s.mesh.instanceColor.needsUpdate = true;
    }
  }
}
