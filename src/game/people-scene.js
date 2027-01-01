// 把行人畫出來。所有人共用一個模型、一次繪製，走路的動作在顯示卡上算。下雨時撐傘。
import * as THREE from 'three';
import { to3 } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { contactShadow } from './textures.js';

const SHIRTS = [0xe8e6df, 0x2f4a6b, 0xb4473a, 0x5f7f5a, 0x23272b, 0xd9a441, 0x8a5a78, 0x7fa3b8, 0xc9c2b4, 0x4a5560];
const PANTS = [0x2b3644, 0x3c3a38, 0x6b6356, 0x1f2326, 0x4f6178, 0x8d8272];
const UMBRELLAS = [0x2b3f66, 0x1e2022, 0x9c2f36, 0x3f7a6c, 0xd8c9a0, 0x6a4d80];
const GEAR = [0x23272b, 0x2f4a6b, 0x8c3a35, 0x4d6a4f, 0xb9a98c, 0xd9dad6];
const HAIR = 0x1b1817;

// limb：0 身體、1 和 2 左右腿、3 和 4 右手左手、5 雨傘、6 長髮、7 裙子、8 背包、9 帽子、10 手上提的飲料、11 手機。
// dye：0 本色、1 上衣、2 褲子、3 雨傘、4 皮膚、5 頭髮、6 背包或帽子、7 鞋子
export function personShape(small) {
  const n = small ? 7 : 12;
  const groups = [];
  const put = (limb, dye, parts) => { const g = fuse(parts); const count = g.attributes.position.count; g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(count * 2).map((_, i) => (i % 2 ? dye : limb)), 2)); groups.push(g); };
  const ball = (r, x, y, z, s = 1, d = n) => at(new THREE.SphereGeometry(r, d + 2, d), x, y, z, { s });
  // 一圈一圈疊起來的形狀：[半徑, 高度]
  const turned = (rows, s, x = 0, z = 0, seg = n + 2) => at(new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), seg), x, 0, z, { s });
  const [white, skin] = [0xffffff, 0xd3a380];
  // 上衣從肩膀到下襬是一整件，蓋住褲頭；肩膀斜下去接袖子
  put(0, 1, [[turned([[0.15, 0.925], [0.143, 1.0], [0.136, 1.1], [0.152, 1.24], [0.157, 1.32], [0.14, 1.385], [0.098, 1.428], [0.058, 1.452]], [0.8, 1, 1.2]), white]]);
  put(0, 2, [[turned([[0.01, 0.8], [0.09, 0.82], [0.134, 0.89], [0.126, 0.97]], [0.8, 1, 1.2]), white]]);
  put(0, 4, [[rod([-0.005, 1.4, 0], [0.008, 1.52, 0], 0.047, n), skin], [ball(0.1, 0.015, 1.6, 0, [1, 1.2, 0.86]), skin], [ball(0.07, 0.035, 1.535, 0, [1, 0.72, 0.84], small ? 5 : 8), skin], [ball(0.016, 0.112, 1.588, 0, [1, 1.35, 0.8], 4), skin],
    ...(small ? [] : [1, -1].map((z) => [ball(0.022, 0.008, 1.592, z * 0.087, [0.7, 1.25, 0.5], 5), skin]))]);
  // 頭髮蓋住頭頂和後腦，額頭和耳朵前面露出來
  put(0, 5, [[ball(0.112, -0.014, 1.64, 0, [1, 1.04, 0.92]), HAIR], [ball(0.095, -0.03, 1.575, 0, [0.86, 0.95, 0.95], small ? 5 : 8), HAIR]]);
  put(0, 0, small ? [[at(roundBox(0.012, 0.014, 0.088, 0.004, 1), 0.106, 1.613, 0), 0x241d1a]] : [...[1, -1].flatMap((z) => [[ball(0.0115, 0.1, 1.61, z * 0.035, [0.6, 1, 1.15], 5), 0x1a1614], [at(roundBox(0.008, 0.007, 0.034, 0.003, 1), 0.107, 1.637, z * 0.036), 0x2a211d]]), [ball(0.015, 0.1, 1.541, 0, [0.4, 0.3, 1.4], 5), 0x9a5548]]);
  for (const [k, z] of [[1, 0.083], [2, -0.083]]) {
    put(k, 2, [[turned([[0.02, 0.965], [0.07, 0.94], [0.083, 0.88], [0.079, 0.8], [0.068, 0.64], [0.06, 0.51], [0.058, 0.46], [0.056, 0.36], [0.048, 0.2], [0.046, 0.075]], [1.02, 1, 1], 0, z, n), white]]);
    put(k, 7, [[at(roundBox(0.25, 0.062, 0.092, 0.028, 1), 0.045, 0.058, z), white], [ball(0.046, -0.01, 0.085, z, [1.25, 0.85, 0.95], small ? 4 : 7), white]]);
    put(k, 0, [[at(roundBox(0.262, 0.026, 0.1, 0.012, 1), 0.046, 0.016, z), 0xcfcdc6]]);
  }
  // 手臂稍微往外斜。袖子是套在外面的一圈，手肘的地方彎得起來
  const out = (g, side) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + side * (1.37 - p.getY(i)) * 0.12); return g; };
  for (const [k, side] of [[3, 1], [4, -1]]) {
    const z = side * 0.172;
    put(k, 1, [[out(turned([[0.012, 1.423], [0.04, 1.415], [0.057, 1.385], [0.059, 1.34], [0.058, 1.25], [0.061, 1.165], [0.044, 1.168]], [1, 1, 0.95], 0, z, n), side), white]]);
    put(k, 4, [[out(turned([[0.043, 1.2], [0.041, 1.14], [0.039, 1.1], [0.041, 1.05], [0.036, 0.95], [0.027, 0.865]], 1, 0, z, n), side), skin], [out(ball(0.041, 0.008, 0.825, z, [1, 1.35, 0.55], small ? 5 : 7), side), skin], ...(small ? [] : [[out(at(new THREE.CapsuleGeometry(0.012, 0.035, 2, 5), 0.042, 0.84, z - side * 0.012, { rz: 0.5 }), side), skin]])]);
  }
  put(5, 0, [[rod([0.325, 1.16, -0.2], [0.13, 2.02, -0.09], 0.012, 5), 0x8a8f92]]);
  put(5, 3, [[at(new THREE.ConeGeometry(0.56, 0.23, 8, 1, true), 0.13, 2.0, -0.09), white]]);
  put(6, 5, [[at(new THREE.CapsuleGeometry(0.095, 0.16, 2, n), -0.045, 1.5, 0, { s: [0.62, 1, 1] }), HAIR]]);
  put(7, 2, [[turned([[0.122, 0.99], [0.15, 0.9], [0.19, 0.74], [0.228, 0.56]], [0.85, 1, 1.1]), white]]);
  put(8, 6, [[at(roundBox(0.15, 0.38, 0.28, 0.05, 1), -0.2, 1.2, 0), white], ...[0.09, -0.09].flatMap((z) => [[rod([-0.1, 1.43, z], [0.125, 1.33, z], 0.014, 5), 0x555555], [rod([0.125, 1.33, z], [0.1, 1.1, z * 1.2], 0.014, 5), 0x555555]])]);
  put(9, 6, [[at(new THREE.SphereGeometry(0.119, n, 5, 0, Math.PI * 2, 0, 1.45), -0.01, 1.65, 0, { s: [1, 1.05, 0.95] }), white], [at(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 10), 0.1, 1.67, 0, { s: [1, 1, 0.85] }), white]]);
  // 手搖飲：塑膠提袋掛在手上，杯子和封膜
  const cup = 0.172 + 0.065;
  put(10, 0, [[rod([0, 0.8, cup], [0, 0.7, cup], 0.008, 4), 0xf2f2ee], [at(new THREE.CylinderGeometry(0.045, 0.034, 0.15, small ? 6 : 10), 0, 0.625, cup), 0xb98a5a], [at(new THREE.CylinderGeometry(0.047, 0.047, 0.014, small ? 6 : 10), 0, 0.704, cup), 0xe9efe6]]);
  put(11, 0, [[at(roundBox(0.075, 0.15, 0.012, 0.004, 1), 0.02, 0.79, -0.205), 0x15181b]]);
  const all = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'color', 'limb']) {
    const size = groups[0].attributes[name].itemSize;
    const list = new Float32Array(groups.reduce((s, g) => s + g.attributes[name].count * size, 0));
    let k = 0;
    for (const g of groups) { list.set(g.attributes[name].array.subarray(0, g.attributes[name].count * size), k); k += g.attributes[name].count * size; }
    all.setAttribute(name, new THREE.BufferAttribute(list, size));
  }
  return all;
}

// 顯示卡上的動作。back 是 1 時算位置，0 時只算方向（給法線用）
const HEAD = /* glsl */`
attribute vec2 limb;
attribute vec4 stride; // 走到第幾公尺、擺動幅度、手上拿什麼（0 沒有、1 傘、2 手機）、身高
attribute vec4 wear; // 長髮、裙子、背包（1）或飲料（2）、帽子
mat2 lean(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 moved(vec3 p, float back) {
  float kind = limb.x;
  if ((kind > 10.5 && stride.z < 1.5) || (kind > 9.5 && kind < 10.5 && wear.z < 1.5) || (kind > 8.5 && kind < 9.5 && wear.w < 0.5) || (kind > 7.5 && kind < 8.5 && abs(wear.z - 1.0) > 0.5)
    || (kind > 6.5 && kind < 7.5 && wear.y < 0.5) || (kind > 5.5 && kind < 6.5 && wear.x < 0.5) || (kind > 4.5 && kind < 5.5 && abs(stride.z - 1.0) > 0.5)) return vec3(0.0);
  float swing = sin(stride.x * 4.4) * stride.y;
  float y = position.y;
  float twist = 0.0;
  if (kind > 0.5 && kind < 2.5) {
    float own = kind < 1.5 ? 1.0 : -1.0;
    // 短褲和裙子底下的小腿比褲管細
    if (fract(tone.w * 0.5) > 0.25 || wear.y > 0.5) { float thin = limb.y > 1.5 && limb.y < 2.5 ? mix(1.0, 0.8, smoothstep(0.52, 0.44, y)) : 1.0; p.x *= thin; p.z = (p.z - own * 0.083 * back) * thin + own * 0.083 * back; }
    // 往前抬的那條腿會彎膝蓋，腳掌跟著離地
    float knee = max(0.0, cos(stride.x * 4.4) * own) * stride.y * 0.95 + 0.04;
    p.y -= 0.49 * back;
    p.xy = lean(-knee * smoothstep(0.56, 0.42, y)) * p.xy;
    p.y += (0.49 - 0.9) * back;
    p.xy = lean(swing * own * 0.5) * p.xy;
    p.y += 0.9 * back;
  } else if (kind > 2.5 && kind < 4.5 || kind > 9.5) {
    bool right = kind < 3.5 || kind > 9.5 && kind < 10.5;
    float side = right ? 1.0 : -1.0;
    float go = -swing * side;
    float arm = go * 0.42;
    float bend = 0.2 + 0.4 * max(0.0, go + 0.3 * stride.y);
    float inward = 0.1;
    if (!right && stride.z > 1.5) { arm = 0.22; bend = 1.45; inward = 0.5; }
    else if (!right && stride.z > 0.5) { arm = 0.35; bend = 1.9; inward = 0.1; }
    else if (right && wear.z > 1.5) { arm *= 0.5; bend = 0.15; }
    float low = kind > 4.5 ? 1.0 : smoothstep(1.17, 1.05, y);
    p.z -= side * (1.11 * back - p.y) * low * inward;
    p.y -= 1.11 * back;
    p.xy = lean(bend * low) * p.xy;
    p.y += (1.11 - 1.37) * back;
    p.xy = lean(arm) * p.xy;
    p.y += 1.37 * back;
    // 提的東西永遠往下垂，所以只跟著手移動
    if (kind > 9.5 && kind < 10.5) { vec2 hand = vec2(0.0, 0.8 - 1.11); hand = lean(bend) * hand; hand.y += 1.11 - 1.37; hand = lean(arm) * hand; hand.y += 1.37; p.xy = (vec2(position.x, y - 0.8) + hand) * back + (1.0 - back) * vec2(0.0, 1.0); p.z = position.z * back; }
    twist = 1.0;
  } else if (kind > 4.5 && kind < 5.5) {
    return p;
  } else if (kind > 6.5 && kind < 7.5) {
    p.x += swing * (0.95 - y) * 0.16 * back; p.x *= 1.0 + abs(swing) * (0.95 - y) * 1.3;
  } else {
    // 看手機的人低著頭
    if (stride.z > 1.5 && kind < 7.5 || stride.z > 1.5 && kind > 8.5) { p.y -= 1.45 * back; p.xy = lean(-0.34 * smoothstep(1.43, 1.5, y + (kind > 5.5 ? 0.1 : 0.0))) * p.xy; p.y += 1.45 * back; }
    twist = kind > 7.5 && kind < 8.5 ? 1.0 : smoothstep(0.95, 1.3, y) * (1.0 - smoothstep(1.42, 1.5, y));
    if (kind > 5.5 && kind < 6.5 || kind > 8.5) twist = 0.0;
  }
  // 走路時肩膀和腿往相反方向轉
  float t = -swing * 0.13 * twist;
  p.xz = vec2(p.x + p.z * t, p.z - p.x * t);
  return p;
}`;
// 衣服的花樣：1 橫條、2 胸前圖案、3 格子、4 襯衫扣子。遠的時候自動變淡，不會閃
const CLOTH = /* glsl */`
#include <color_fragment>
if (vRule.x > 2.5 && vRule.x < 3.5) { if (vAt.y < vRule.y) diffuseColor.rgb = vOther; }
else if (vRule.x > 0.5) {
  float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  vec3 other = l > 0.3 ? diffuseColor.rgb * 0.3 : mix(diffuseColor.rgb, vec3(0.75), 0.7);
  float soft = fwidth(vAt.y) + 0.0015;
  float fade = clamp(1.6 - soft * 45.0, 0.0, 1.0);
  float mark = 0.0;
  if (vRule.y > 0.5 && vRule.y < 1.5) { float w = abs(fract(vAt.y * 13.0) - 0.5) / 13.0; mark = smoothstep(0.02 + soft, 0.02 - soft, w) * 0.8; }
  else if (vRule.y > 1.5 && vRule.y < 2.5 && vRule.x < 1.5 && vAt.x > 0.0) { float w = length((vAt.zy - vec2(0.0, 1.245)) * vec2(1.0, 1.25)) - 0.058; float cut = abs(fract((vAt.y + vAt.z * 0.5) * 22.0) - 0.5) / 22.0 - 0.006; mark = smoothstep(soft, -soft, w) * smoothstep(-soft, soft, cut); }
  else if (vRule.y > 2.5 && vRule.y < 3.5) { float a = abs(fract(vAt.y * 11.0) - 0.5) / 11.0, b = abs(fract(vAt.z * 11.0) - 0.5) / 11.0; mark = (smoothstep(0.012 + soft, 0.012 - soft, a) + smoothstep(0.012 + soft, 0.012 - soft, b)) * 0.34; }
  else if (vRule.y > 3.5 && vRule.x < 1.5 && vAt.x > 0.0) { mark = smoothstep(0.003 + soft, 0.003, abs(vAt.z - 0.014)) * 0.35; vec2 d = vec2(vAt.z, (fract(vAt.y * 11.0) - 0.5) / 11.0); mark = max(mark, smoothstep(0.007 + soft, 0.007, length(d)) * 0.8); mark = max(mark, smoothstep(1.412, 1.416, vAt.y) * 0.3); }
  diffuseColor.rgb = mix(diffuseColor.rgb, other, mark * fade);
  // 領口、腋下和下襬的陰影
  if (vRule.x < 1.5) diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.12, 0.17, abs(vAt.z)) * smoothstep(1.32, 1.24, vAt.y) - 0.2 * smoothstep(1.437, 1.443, vAt.y);
}`;
const DYE = /* glsl */`
#include <color_vertex>
vAt = position; vRule = vec2(0.0); vOther = vec3(0.0);
vec3 bare = vec3(0.651, 0.366, 0.216) * tone.x;
bool shorts = fract(tone.w * 0.5) > 0.25, longer = tone.w > 1.5;
if (limb.y > 6.5) vColor.rgb *= tone.w > 2.5 ? vec3(0.62) : fract(tone.x * 37.0) < 0.4 ? vec3(0.72, 0.71, 0.68) : fract(tone.x * 37.0) < 0.7 ? vec3(0.03) : vec3(0.1, 0.075, 0.06);
else if (limb.y > 5.5) vColor.rgb *= gear;
else if (limb.y > 4.5) vColor.rgb = tone.y > 10.0 ? vec3(0.36, 0.36, 0.37) : vColor.rgb * tone.y;
else if (limb.y > 3.5) { vColor.rgb *= tone.x; if (longer && limb.x > 2.5) { vColor.rgb = shirt; vOther = bare; vRule = vec2(3.0, 0.885); } }
else if (limb.y > 2.5) vColor.rgb *= cover;
else if (limb.y > 1.5) { bool leg = limb.x > 0.5 && limb.x < 2.5; vColor.rgb = wear.y > 0.5 && leg ? bare : vColor.rgb * pants; if (leg && shorts && wear.y < 0.5) { vOther = bare; vRule = vec2(3.0, 0.5); } }
else if (limb.y > 0.5) { vColor.rgb *= shirt; vRule = vec2(limb.x < 0.5 ? 1.0 : 2.0, tone.z); }`;
function walking(material, dyed) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 tone; // 膚色、髮色、上衣花樣、短褲（1）加長袖（2）\n${dyed ? 'attribute vec3 shirt, pants, cover, gear;\nvarying vec3 vAt, vOther;\nvarying vec2 vRule;\n' : ''}${HEAD}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = moved(position, 1.0);\ntransformed.y += abs(cos(stride.x * 4.4)) * 0.025 * stride.y;\ntransformed *= stride.w;');
    if (!dyed) return;
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = moved(normal, 0.0);').replace('#include <color_vertex>', DYE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vOther;\nvarying vec2 vRule;').replace('#include <color_fragment>', CLOTH);
  };
  material.customProgramCacheKey = () => `walking${dyed}`;
  return material;
}

export function createPeopleScene(scene, { max, small = false }) {
  const geometry = personShape(small);
  const extra = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
  const [stride, shirt, pants, cover, gear, wear, tone] = [extra('stride', 4), extra('shirt', 3), extra('pants', 3), extra('cover', 3), extra('gear', 3), extra('wear', 4), extra('tone', 4)];
  const mesh = new THREE.InstancedMesh(geometry, walking(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), true), max);
  mesh.customDepthMaterial = walking(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false);
  const blob = contactShadow(0.85, 0.75);
  const shade = new THREE.InstancedMesh(blob.geometry, blob.material, max);
  mesh.castShadow = true;
  for (const m of [mesh, shade]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  const pose = new THREE.Object3D();
  const colors = (list) => list.map((c) => new THREE.Color(c));
  const [S, P, U, G] = [colors(SHIRTS), colors(PANTS), colors(UMBRELLAS), colors(GEAR)];
  return {
    mesh,
    update(list, { wet = false, sunny = false } = {}) {
      const n = Math.min(max, list.length);
      for (let i = 0; i < n; i++) {
        const p = list[i];
        pose.position.set(...to3(p.x, p.y, (p.z ?? 0) + 0.02));
        pose.rotation.y = p.heading;
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        shade.setMatrixAt(i, pose.matrix);
        const r = (k) => Math.floor((p.look * k) % 1 * 1000) / 1000;
        const woman = r(41) < 0.5;
        // 下雨撐傘、大太陽有人撐洋傘；站著的人不少在看手機
        const hold = p.speed > 2 ? 0 : wet && r(17) < 0.85 || sunny && woman && r(17) < 0.22 ? 1 : r(19) < (p.speed > 0.2 ? 0.08 : 0.45) ? 2 : 0;
        stride.setXYZW(i, p.step, Math.min(1.5, p.speed / 1.25), hold, 0.92 + r(31) * 0.14);
        const [a, b, c] = [S[Math.floor(r(7) * S.length)], P[Math.floor(r(13) * P.length)], U[Math.floor(r(23) * U.length)]];
        shirt.setXYZ(i, a.r, a.g, a.b); pants.setXYZ(i, b.r, b.g, b.b); cover.setXYZ(i, c.r, c.g, c.b);
        const d = G[Math.floor(r(53) * G.length)];
        gear.setXYZ(i, d.r, d.g, d.b);
        wear.setXYZW(i, woman && r(61) < 0.7 ? 1 : 0, woman && r(67) < 0.38 ? 1 : 0, r(71) < 0.25 ? 1 : r(71) < 0.45 ? 2 : 0, r(79) < 0.2 ? 1 : 0);
        const cloth = r(97);
        tone.setXYZW(i, 0.82 + r(83) * 0.3, r(89) < 0.16 ? 32 : r(89) < 0.4 ? 4 : 1, cloth < 0.16 ? 1 : cloth < 0.4 ? 2 : cloth < 0.52 ? 3 : cloth < 0.7 ? 4 : 0, (r(101) < 0.34 ? 1 : 0) + (r(103) < (cloth >= 0.4 && cloth < 0.7 ? 0.5 : 0.12) ? 2 : 0)); // 膚色深淺、灰髮或染髮
      }
      mesh.count = shade.count = n;
      for (const a of [mesh.instanceMatrix, shade.instanceMatrix, stride, shirt, pants, cover, gear, wear, tone]) a.needsUpdate = true;
    },
  };
}
