// 用簡單幾何組成的小客車。車頭朝 +x，原點在車身中心的地面上。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { CAR } from './physics.js';
import { contactShadow, finish } from './textures.js';

// 側面輪廓往寬度方向拉伸
export function sideShape(points, width, material) {
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  g.translate(0, 0, -(width - 0.12) / 2);
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  return m;
}
export function box(w, h, d, x, y, z, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

export function createCarModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = finish.paint(0xe28a00);
  const glass = finish.glass();
  const dark = finish.matte(0x1b1e20);
  const L = CAR.length / 2;

  body.add(sideShape([[-L + 0.06, 0.34], [L - 0.06, 0.34], [L - 0.08, 0.66], [L - 0.35, 0.8], [0.95, 0.92], [-L + 0.3, 0.95], [-L + 0.06, 0.82]], CAR.width, paint));
  body.add(sideShape([[-1.85, 0.92], [0.98, 0.92], [0.3, 1.38], [-1.3, 1.4]], CAR.width - 0.22, glass));
  body.add(sideShape([[-1.3, 1.38], [0.28, 1.36], [0.2, 1.44], [-1.2, 1.46]], CAR.width - 0.2, paint));
  for (const z of [-0.75, 0.75]) body.add(box(0.1, 0.5, 0.06, -0.45, 1.13, z * 1.06, paint)); // 車門柱
  body.add(box(0.06, 0.2, 1, L - 0.02, 0.46, 0, dark));
  body.add(box(0.03, 0.16, 0.38, -L - 0.015, 0.62, 0, finish.matte(0xf4f4f0))); // 空白車牌

  const headlight = finish.lamp(0xfdf8e4, { emissive: 0x6b6650 });
  const tail = finish.lamp(0x9c1c14, { emissive: 0x2a0000 });
  const reverse = finish.lamp(0xd8d8d8);
  const amber = { left: finish.lamp(0xb86a12), right: finish.lamp(0xb86a12) };
  for (const z of [-0.65, 0.65]) {
    body.add(box(0.08, 0.13, 0.34, L - 0.05, 0.67, z, headlight));
    body.add(box(0.06, 0.16, 0.36, -L - 0.01, 0.76, z, tail));
    body.add(box(0.06, 0.07, 0.18, -L - 0.01, 0.62, z * 0.9, reverse));
    // 車頭朝 +x，所以左邊是 -z
    const turn = amber[z < 0 ? 'left' : 'right'];
    body.add(box(0.1, 0.13, 0.14, L - 0.07, 0.67, z * 1.34, turn), box(0.07, 0.16, 0.16, -L - 0.015, 0.76, z * 1.26, turn), box(0.05, 0.05, 0.1, 0.62, 0.98, z * 1.62, turn));
    body.add(box(0.16, 0.12, 0.16, 0.72, 0.98, z * 1.5, paint)); // 後照鏡
  }

  // 車頂燈：空車時亮，載客時熄
  const sign = canvasTexture(256, 96, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#1d2a2f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 66px "Noto Sans TC", sans-serif'; g.fillText('TAXI', 128, 51);
  }, false);
  const roofLamp = new THREE.MeshLambertMaterial({ map: sign, emissiveMap: sign, emissive: 0x000000 });
  const plain = finish.matte(0xf2f0e6);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.56), [roofLamp, roofLamp, plain, plain, plain, plain]);
  roof.position.set(-0.45, 1.56, 0);
  body.add(roof);

  const tyre = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 20).rotateX(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.235, 6).rotateX(Math.PI / 2);
  const wheels = [];
  for (const x of [CAR.wheelbase / 2, -CAR.wheelbase / 2]) {
    for (const z of [-0.8, 0.8]) {
      const steerNode = new THREE.Group();
      const spin = new THREE.Group();
      const t = new THREE.Mesh(tyre, dark);
      t.castShadow = true;
      spin.add(t, new THREE.Mesh(hub, finish.metal()));
      steerNode.position.set(x, 0.33, z);
      steerNode.add(spin);
      root.add(steerNode);
      wheels.push({ steerNode, spin, front: x > 0 });
    }
  }

  const shade = contactShadow(CAR.length + 0.9, CAR.width + 0.9);
  root.add(new THREE.Mesh(shade.geometry, shade.material));

  let pitch = 0;
  let roll = 0;
  let lastSpeed = 0;
  return {
    object: root,
    update(car, dt, lit, vacant = true) {
      roofLamp.emissive.setHex(vacant ? 0x9a8a50 : 0x000000);
      for (const w of wheels) {
        w.spin.rotation.z -= (car.speed * dt) / 0.33;
        if (w.front) w.steerNode.rotation.y = car.steer;
      }
      // 煞車點頭、過彎側傾，幅度很小但能感覺到車重
      if (dt > 0) {
        const accel = Math.max(-9, Math.min(5, (car.speed - lastSpeed) / dt));
        const side = (car.speed ** 2 * Math.tan(car.steer)) / CAR.wheelbase;
        const k = 1 - Math.exp(-dt * 7);
        pitch += (accel * 0.0045 - pitch) * k;
        roll += (side * 0.008 - roll) * k;
        lastSpeed = car.speed;
      }
      body.rotation.set(roll, 0, pitch);
      tail.emissive.setHex(car.braking ? 0xff2a18 : 0x2a0000);
      for (const side of ['left', 'right']) amber[side].emissive.setHex(lit === side ? 0xff9a00 : 0x000000);
      reverse.emissive.setHex(car.reversing ? 0xffffff : 0x000000);
    },
  };
}
