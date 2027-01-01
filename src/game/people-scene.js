// 把行人畫出來。所有人共用一個模型、一次繪製，走路的動作在顯示卡上算。下雨時撐傘。
import * as THREE from 'three';
import { to3 } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { contactShadow } from './textures.js';

const SHIRTS = [0xe8e6df, 0x2f4a6b, 0xb4473a, 0x5f7f5a, 0x23272b, 0xd9a441, 0x8a5a78, 0x7fa3b8, 0xc9c2b4, 0x4a5560];
const PANTS = [0x2b3644, 0x3c3a38, 0x6b6356, 0x1f2326, 0x4f6178, 0x8d8272];
const UMBRELLAS = [0x2b3f66, 0x1e2022, 0x9c2f36, 0x3f7a6c, 0xd8c9a0, 0x6a4d80];
const HAIR = 0x1b1817;

// limb：0 身體、1 和 2 左右腿、3 和 4 左右手、5 雨傘。dye：0 本色、1 上衣、2 褲子、3 雨傘
function shape(small) {
  const n = small ? 7 : 10;
  const groups = [];
  const put = (limb, dye, parts) => { const g = fuse(parts); const count = g.attributes.position.count; g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(count * 2).map((_, i) => (i % 2 ? dye : limb)), 2)); groups.push(g); };
  const cap = (r, len, x, y, z, s = 1) => at(new THREE.CapsuleGeometry(r, len, 2, n), x, y, z, { s });
  const ball = (r, x, y, z, s = 1) => at(new THREE.SphereGeometry(r, n + 2, n), x, y, z, { s });
  const [white, skin] = [0xffffff, 0xd3a380];
  put(0, 1, [[cap(0.15, 0.3, 0, 1.2, 0, [0.78, 1, 1.22]), white]]);
  put(0, 2, [[cap(0.13, 0.08, 0, 0.94, 0, [0.85, 1, 1.18]), white]]);
  put(0, 0, [[rod([0, 1.4, 0], [0.01, 1.52, 0], 0.05, n), skin], [ball(0.1, 0.015, 1.6, 0, [1, 1.2, 0.88]), skin], [ball(0.112, -0.012, 1.635, 0, [1, 1.06, 0.92]), HAIR], [ball(0.018, 0.104, 1.585, 0, [1, 1.3, 0.8]), skin]]);
  for (const [k, z] of [[1, 0.085], [2, -0.085]]) {
    put(k, 2, [[cap(0.073, 0.3, 0, 0.72, z), white], [cap(0.055, 0.32, 0, 0.3, z), white]]);
    put(k, 0, [[at(roundBox(0.25, 0.08, 0.095, 0.03, 1), 0.045, 0.045, z), 0x2a2522]]);
  }
  for (const [k, z] of [[3, 0.225], [4, -0.225]]) {
    put(k, 1, [[cap(0.05, 0.2, 0, 1.27, z), white]]);
    put(k, 0, [[cap(0.036, 0.24, 0, 1.0, z), skin], [ball(0.042, 0.01, 0.84, z, [1, 1.2, 0.7]), skin]]);
  }
  put(5, 0, [[rod([0.2, 1.02, -0.2], [0.1, 2.02, -0.06], 0.012, 5), 0x8a8f92]]);
  put(5, 3, [[at(new THREE.ConeGeometry(0.58, 0.24, 8, 1, true), 0.1, 2.0, -0.06), white]]);
  const out = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'color', 'limb']) {
    const size = groups[0].attributes[name].itemSize;
    const all = new Float32Array(groups.reduce((s, g) => s + g.attributes[name].count * size, 0));
    let k = 0;
    for (const g of groups) { all.set(g.attributes[name].array.subarray(0, g.attributes[name].count * size), k); k += g.attributes[name].count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  return out;
}

const HEAD = /* glsl */`
attribute vec2 limb;
attribute vec4 stride; // 走到第幾公尺、擺動幅度、是否撐傘、身高
mat2 lean(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec3 moved(vec3 p, float back) {
  float swing = sin(stride.x * 4.4) * stride.y;
  float kind = limb.x;
  if (kind > 4.5) return p * step(0.5, stride.z);
  if (kind > 0.5 && kind < 2.5) {
    float a = (kind < 1.5 ? swing : -swing) * 0.55;
    // 往前抬的那條腿會彎膝蓋
    float knee = max(0.0, cos(stride.x * 4.4) * (kind < 1.5 ? 1.0 : -1.0)) * stride.y * 0.9;
    p.xy -= vec2(0.0, 0.5) * back;
    if (position.y < 0.5) p.xy = lean(-knee) * p.xy;
    p.xy += vec2(0.0, 0.5 - 0.9) * back;
    p.xy = lean(a) * p.xy;
    p.xy += vec2(0.0, 0.9) * back;
  } else if (kind > 2.5) {
    float a = (kind < 3.5 ? -swing : swing) * 0.45;
    p.xy -= vec2(0.0, 1.38) * back;
    // 撐傘的那隻手舉在胸前
    if (kind > 3.5 && stride.z > 0.5) a = position.y < 1.14 ? 1.9 : 0.6;
    if (kind > 3.5 && stride.z > 0.5 && position.y < 1.14) { p.xy += vec2(0.0, 0.24) * back; p.xy = lean(a) * p.xy; p.xy -= vec2(-0.13, 0.2) * back; } else p.xy = lean(a) * p.xy;
    p.xy += vec2(0.0, 1.38) * back;
  }
  return p;
}`;
function walking(material, dyed) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${dyed ? 'attribute vec3 shirt, pants, cover;\n' : ''}${HEAD}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = moved(position, 1.0);\ntransformed.y += abs(cos(stride.x * 4.4)) * 0.025 * stride.y;\ntransformed *= stride.w;');
    if (dyed) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = moved(normal, 0.0);').replace('#include <color_vertex>', '#include <color_vertex>\nif (limb.y > 2.5) vColor.rgb *= cover; else if (limb.y > 1.5) vColor.rgb *= pants; else if (limb.y > 0.5) vColor.rgb *= shirt;');
  };
  material.customProgramCacheKey = () => `walking${dyed}`;
  return material;
}

export function createPeopleScene(scene, { max, small = false }) {
  const geometry = shape(small);
  const extra = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
  const [stride, shirt, pants, cover] = [extra('stride', 4), extra('shirt', 3), extra('pants', 3), extra('cover', 3)];
  const mesh = new THREE.InstancedMesh(geometry, walking(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), true), max);
  mesh.customDepthMaterial = walking(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false);
  const blob = contactShadow(0.85, 0.75);
  const shade = new THREE.InstancedMesh(blob.geometry, blob.material, max);
  mesh.castShadow = true;
  for (const m of [mesh, shade]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  const pose = new THREE.Object3D();
  const colors = (list) => list.map((c) => new THREE.Color(c));
  const [S, P, U] = [colors(SHIRTS), colors(PANTS), colors(UMBRELLAS)];
  return {
    mesh,
    update(list, { wet = false } = {}) {
      const n = Math.min(max, list.length);
      for (let i = 0; i < n; i++) {
        const p = list[i];
        pose.position.set(...to3(p.x, p.y, (p.z ?? 0) + 0.02));
        pose.rotation.y = p.heading;
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
        shade.setMatrixAt(i, pose.matrix);
        const r = (k) => Math.floor((p.look * k) % 1 * 1000) / 1000;
        stride.setXYZW(i, p.step, Math.min(1.5, p.speed / 1.25), wet && r(17) < 0.85 && !(p.speed > 2) ? 1 : 0, 0.92 + r(31) * 0.14);
        const [a, b, c] = [S[Math.floor(r(7) * S.length)], P[Math.floor(r(13) * P.length)], U[Math.floor(r(23) * U.length)]];
        shirt.setXYZ(i, a.r, a.g, a.b); pants.setXYZ(i, b.r, b.g, b.b); cover.setXYZ(i, c.r, c.g, c.b);
      }
      mesh.count = shade.count = n;
      for (const a of [mesh.instanceMatrix, shade.instanceMatrix, stride, shirt, pants, cover]) a.needsUpdate = true;
    },
  };
}
