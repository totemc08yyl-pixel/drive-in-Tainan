// 外送機車與騎士，用簡單幾何組成。車頭朝 +x，原點在車身中心的地面上；過彎時整台往內傾。
import * as THREE from 'three';
import { MOTO } from './physics.js';
import { contactShadow, finish } from './textures.js';


export function createMotoModel() {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const paint = finish.paint(0x2f7f86);
  const dark = finish.matte(0x22282b);
  const cloth = finish.matte(0x37485c);
  const bag = finish.matte(0xe07b2c);
  const skin = finish.matte(0xd9a988);
  const helmet = finish.paint(0xf0efe8);
  const add = (geometry, material, x, y, z, parent = lean, turn = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.z = turn; m.castShadow = true; parent.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // 車身：踏板、座墊、前擋板、把手
  add(box(0.5, 0.1, 0.3), paint, 0.12, 0.34, 0);
  add(box(0.75, 0.3, 0.3), paint, -0.42, 0.56, 0);
  add(box(0.7, 0.08, 0.28), dark, -0.34, 0.75, 0);
  add(box(0.1, 0.62, 0.34), paint, 0.46, 0.66, 0, lean, 0.25);
  const front = new THREE.Group();
  front.position.set(0.5, 0, 0);
  lean.add(front);
  add(box(0.05, 0.05, 0.62), dark, -0.1, 1.02, 0, front);
  add(box(0.16, 0.16, 0.2), paint, 0.02, 0.95, 0, front);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), dark, 0.08, 0.62, 0, front, 0.3);
  const headlight = finish.lamp(0xfdf8e4, { emissive: 0x6b6650 });
  add(box(0.05, 0.1, 0.14), headlight, 0.11, 0.95, 0, front);
  for (const z of [-0.33, 0.33]) add(box(0.02, 0.1, 0.12), dark, -0.12, 1.16, z, front);
  const tail = finish.lamp(0x9c1c14, { emissive: 0x2a0000 });
  add(box(0.05, 0.09, 0.22), tail, -0.81, 0.62, 0);
  add(box(0.02, 0.12, 0.22), finish.matte(0xf4f4f0), -0.84, 0.48, 0);
  const amber = { left: finish.lamp(0xb86a12), right: finish.lamp(0xb86a12) };
  for (const side of ['left', 'right']) {
    const z = side === 'left' ? -1 : 1; // 車頭朝 +x，所以左邊是 -z
    add(box(0.06, 0.08, 0.08), amber[side], -0.8, 0.62, z * 0.17);
    add(box(0.06, 0.07, 0.07), amber[side], 0.1, 0.92, z * 0.16, front);
  }
  // 外送箱
  add(box(0.46, 0.46, 0.46), bag, -0.72, 1.04, 0);
  add(box(0.48, 0.05, 0.48), dark, -0.72, 1.28, 0);

  // 騎士
  add(new THREE.CapsuleGeometry(0.19, 0.38, 4, 10), cloth, -0.22, 1.12, 0, lean, -0.12);
  add(new THREE.SphereGeometry(0.13, 12, 10), skin, -0.12, 1.5, 0);
  add(new THREE.SphereGeometry(0.175, 16, 12), helmet, -0.14, 1.55, 0);
  add(box(0.05, 0.1, 0.24), dark, 0.02, 1.54, 0);
  for (const z of [-0.13, 0.13]) {
    add(new THREE.CylinderGeometry(0.08, 0.07, 0.46, 8), dark, 0, 0.82, z, lean, 1.35);
    add(new THREE.CylinderGeometry(0.065, 0.06, 0.46, 8), dark, 0.2, 0.58, z, lean, 0.1);
    add(new THREE.CylinderGeometry(0.05, 0.045, 0.62, 8), cloth, 0.1, 1.17, z * 1.9, lean, 1.05);
  }

  const wheels = [[MOTO.wheelbase / 2, true], [-MOTO.wheelbase / 2, false]].map(([x, steers]) => {
    const node = new THREE.Group();
    const spin = new THREE.Group();
    node.position.set(steers ? x - 0.5 : x, 0.26, 0);
    (steers ? front : lean).add(node);
    node.add(spin);
    add(new THREE.CylinderGeometry(0.26, 0.26, 0.1, 18).rotateX(Math.PI / 2), dark, 0, 0, 0, spin);
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.115, 6).rotateX(Math.PI / 2), finish.metal(), 0, 0, 0, spin);
    return spin;
  });

  const shade = contactShadow(MOTO.length + 0.5, 1.1);
  root.add(new THREE.Mesh(shade.geometry, shade.material));

  let roll = 0;
  return {
    object: root,
    update(car, dt, lit) {
      for (const w of wheels) w.rotation.z -= (car.speed * dt) / 0.26;
      front.rotation.y = car.steer;
      const side = Math.atan((car.speed ** 2 * Math.tan(car.steer)) / MOTO.wheelbase / 9.8);
      roll += (side - roll) * (1 - Math.exp(-dt * 8));
      // 左彎時車身往左（-z）倒
      lean.rotation.x = -roll;
      tail.emissive.setHex(car.braking ? 0xff2a18 : 0x2a0000);
      for (const s of ['left', 'right']) amber[s].emissive.setHex(lit === s ? 0xff9a00 : 0x000000);
    },
  };
}
