// 把車流畫出來。同一種零件一次畫完所有車（InstancedMesh），15 台車只多十次繪製。
import * as THREE from 'three';
import { box, sideShape } from './car-model.js';
import { to3 } from './geometry.js';
import { CAR, MOTO } from './physics.js';
import { contactShadow, finish } from './textures.js';

const MAX = 15;
const CAR_PAINTS = [0xf2f2ee, 0xc9cdd0, 0x8d9499, 0x2c3236, 0x8c1f22, 0x274a78, 0xf0b323, 0x6d6a5c];
const MOTO_PAINTS = [0x2f3b45, 0xb23a30, 0xe9e6dc, 0x31665f, 0x5d6d9a, 0x1f2326];

// 把多個網格合成一個幾何，各自的顏色存進頂點
function merge(meshes) {
  const parts = meshes.map((m) => { m.updateMatrix(); const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); return { g, c: m.material.color }; });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal']) {
    const all = new Float32Array(parts.reduce((n, { g }) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const { g } of parts) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(parts.flatMap(({ g, c }) => Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat())), 3));
  return out;
}

const flat = (color) => new THREE.MeshLambertMaterial({ color });
const wheel = (r, w, x, z) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14).rotateX(Math.PI / 2), flat(0x1f2427)); m.position.set(x, r, z); return m; };

function carParts() {
  const [paint, glass, dark, white] = [0xffffff, 0xffffff, 0x1b1e20, 0xf4f4f0].map(flat);
  const L = CAR.length / 2;
  return {
    paint: [
      sideShape([[-L + 0.06, 0.34], [L - 0.06, 0.34], [L - 0.08, 0.66], [L - 0.35, 0.8], [0.95, 0.92], [-L + 0.3, 0.95], [-L + 0.06, 0.82]], CAR.width, paint),
      sideShape([[-1.3, 1.38], [0.28, 1.36], [0.2, 1.44], [-1.2, 1.46]], CAR.width - 0.2, paint),
    ],
    glass: [sideShape([[-1.85, 0.92], [0.98, 0.92], [0.3, 1.38], [-1.3, 1.4]], CAR.width - 0.22, glass)],
    rest: [
      box(0.06, 0.2, 1, L - 0.02, 0.46, 0, dark), box(0.03, 0.16, 0.38, -L - 0.015, 0.62, 0, white), box(0.03, 0.16, 0.38, L + 0.02, 0.46, 0, white),
      ...[-0.65, 0.65].map((z) => box(0.08, 0.13, 0.34, L - 0.05, 0.67, z, flat(0xfdf8e4))),
      ...[CAR.wheelbase / 2, -CAR.wheelbase / 2].flatMap((x) => [-0.8, 0.8].map((z) => wheel(0.33, 0.22, x, z))),
    ],
    tail: [-0.65, 0.65].map((z) => box(0.06, 0.16, 0.36, -L - 0.01, 0.76, z, white)),
    // 車頭朝 +x，所以左邊是 -z
    turn: (z) => [box(0.1, 0.13, 0.14, L - 0.07, 0.67, z * 0.87, white), box(0.07, 0.16, 0.16, -L - 0.015, 0.76, z * 0.82, white)],
  };
}

function motoParts() {
  const [paint, dark, cloth, skin, white] = [0xffffff, 0x22282b, 0x4a5561, 0xd9a988, 0xf4f4f0].map(flat);
  const put = (g, material, x, y, z, turn = 0) => { const m = new THREE.Mesh(g, material); m.position.set(x, y, z); m.rotation.z = turn; return m; };
  return {
    paint: [box(0.5, 0.1, 0.3, 0.12, 0.34, 0, paint), box(0.75, 0.3, 0.3, -0.42, 0.56, 0, paint), put(new THREE.BoxGeometry(0.1, 0.62, 0.34), paint, 0.46, 0.66, 0, 0.25), put(new THREE.SphereGeometry(0.175, 12, 10), paint, -0.14, 1.55, 0)],
    rest: [
      box(0.7, 0.08, 0.28, -0.34, 0.75, 0, dark), box(0.05, 0.05, 0.62, 0.4, 1.02, 0, dark), box(0.02, 0.12, 0.22, -0.84, 0.48, 0, white), box(0.05, 0.1, 0.14, 0.56, 0.95, 0, flat(0xfdf8e4)),
      put(new THREE.CapsuleGeometry(0.19, 0.38, 3, 8), cloth, -0.22, 1.12, 0, -0.12), box(0.05, 0.1, 0.24, 0.02, 1.54, 0, dark),
      ...[-0.13, 0.13].flatMap((z) => [put(new THREE.CylinderGeometry(0.08, 0.07, 0.46, 6), dark, 0, 0.82, z, 1.35), put(new THREE.CylinderGeometry(0.065, 0.06, 0.46, 6), skin, 0.2, 0.58, z, 0.1), put(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 6), cloth, 0.1, 1.17, z * 1.9, 1.05)]),
      wheel(0.26, 0.1, MOTO.wheelbase / 2, 0), wheel(0.26, 0.1, -MOTO.wheelbase / 2, 0),
    ],
    tail: [box(0.05, 0.09, 0.22, -0.81, 0.62, 0, white)],
    turn: (z) => [box(0.06, 0.08, 0.08, -0.8, 0.62, z * 0.17, white), box(0.06, 0.07, 0.07, 0.5, 0.92, z * 0.16, white)],
  };
}

export function createTrafficScene(scene) {
  const kinds = [[carParts(), CAR_PAINTS], [motoParts(), MOTO_PAINTS]].map(([parts, paints]) => {
    const make = (meshes, material, shadow = false) => {
      const m = new THREE.InstancedMesh(meshes.isBufferGeometry ? meshes : merge(meshes), material, MAX);
      m.setColorAt(0, new THREE.Color()); // 先建立顏色欄位，著色器才會用到
      m.castShadow = shadow;
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    const glow = new THREE.MeshBasicMaterial({ toneMapped: false });
    const size = parts.glass ? CAR : MOTO;
    const shade = contactShadow(size.length + 0.8, parts.glass ? size.width + 0.9 : 1.1);
    return { paints: paints.map((c) => new THREE.Color(c)), shade: make(shade.geometry, shade.material), glass: parts.glass ? make(parts.glass, finish.glass(), true) : null, paint: make(parts.paint, finish.paint(0xffffff, { vertexColors: true }), true), rest: make(parts.rest, solid, true), tail: make(parts.tail, glow), left: make(parts.turn(-1), glow), right: make(parts.turn(1), glow) };
  });
  const [white, tailOff, tailOn, turnOff, turnOn] = [0xffffff, 0x7a1812, 0xff2a18, 0x9a5a14, 0xffa51e].map((c) => new THREE.Color(c));
  const pose = new THREE.Object3D();
  pose.rotation.order = 'YXZ';
  return {
    update(cars, clock) {
      kinds.forEach((k, i) => {
        const mine = cars.filter((c) => c.moto === Boolean(i));
        const blink = clock % 0.8 < 0.4;
        mine.forEach((c, n) => {
          pose.position.set(...to3(c.x, c.y, c.z));
          pose.rotation.set(0, c.heading, 0);
          pose.updateMatrix();
          k.shade.setMatrixAt(n, pose.matrix);
          k.glass?.setMatrixAt(n, pose.matrix);
          for (const [name, color] of [['paint', k.paints[Math.floor(c.color * k.paints.length)]], ['rest', white], ['tail', c.braking ? tailOn : tailOff], ['left', c.side === 'left' && blink ? turnOn : turnOff], ['right', c.side === 'right' && blink ? turnOn : turnOff]]) { k[name].setMatrixAt(n, pose.matrix); k[name].setColorAt(n, color); }
        });
        for (const m of [k.shade, k.glass]) if (m) { m.count = mine.length; m.instanceMatrix.needsUpdate = true; }
        for (const name of ['paint', 'rest', 'tail', 'left', 'right']) { k[name].count = mine.length; k[name].instanceMatrix.needsUpdate = true; k[name].instanceColor.needsUpdate = true; }
      });
    },
  };
}
