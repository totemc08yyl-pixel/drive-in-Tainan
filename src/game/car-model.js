// 玩家的計程車：把造型配上金屬漆、碳纖維、橡膠和玻璃材質，並讓輪胎、車燈和車身動起來。
import * as THREE from 'three';
import { AXLES, carShape, driverShape, HINGE, rearDoor, WHEEL, wheelShape } from './car-shape.js';
import { canvasTexture } from './geometry.js';
import { seated } from './passenger-shape.js';
import { CAR } from './physics.js';
import { fuse, roundBox } from './shapes.js';
import { light } from './mood.js';
import { ownPlate } from './plates.js';
import { contactShadow, finish } from './textures.js';

export const LIT = { head: 0xfff4dc, tail: 0xff2414, amber: 0xff6a00, reverse: 0xffffff };

export function createCarModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shape = carShape();
  const add = (parts, material, shadow = false, parent = body) => { const m = new THREE.Mesh(fuse(parts), material); m.castShadow = shadow; m.receiveShadow = shadow; parent.add(m); return m; };
  const trim = finish.trim();
  const coat = finish.metallic(0xeb9500);
  const pane = finish.window({ opacity: 0.5 });
  add(shape.paint, coat, true);
  const glass = add(shape.glass, pane, true);
  add([...shape.trim, ...shape.plate], trim, true);
  body.add(ownPlate('car', 83));
  const seats = add(shape.cabin, trim);
  const driver = add(driverShape(), trim);
  // 後座的乘客，和上下車時才換上的右後車門
  const rider = new THREE.Mesh(new THREE.BufferGeometry(), trim);
  body.add(rider);
  rider.visible = false;
  let riding = null;
  let within = false;
  const doorShape = rearDoor();
  const door = new THREE.Group();
  door.position.set(HINGE[0], 0, HINGE[1]);
  body.add(door);
  add(doorShape.paint, coat, false, door); add(doorShape.trim, trim, false, door); add(doorShape.glass, pane, false, door);
  const hole = add(doorShape.hole, trim);
  let open = 0;
  door.visible = hole.visible = false;
  add(shape.chrome, finish.metal(0xffffff, { vertexColors: true, roughness: 0.16, metalness: 1 }));
  add(shape.carbon, finish.carbon());
  add(shape.lens, finish.glass(0x22282b));
  const lamps = {
    head: finish.lamp(0xe9edf0, { emissive: LIT.head, emissiveIntensity: 0.35 }),
    tail: finish.lamp(0x8c120d, { emissive: LIT.tail, emissiveIntensity: 0.1 }),
    reverse: finish.lamp(0xcfd2d3, { emissive: LIT.reverse, emissiveIntensity: 0 }),
    left: finish.lamp(0xa85f12, { emissive: LIT.amber, emissiveIntensity: 0 }),
    right: finish.lamp(0xa85f12, { emissive: LIT.amber, emissiveIntensity: 0 }),
  };
  for (const name of Object.keys(lamps)) add(shape[name], lamps[name]);

  // 車頂燈：空車時亮，載客時熄
  const sign = canvasTexture(256, 96, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#1d2a2f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 66px "Noto Sans TC", sans-serif'; g.fillText('TAXI', 128, 51);
  }, false);
  const roofLamp = new THREE.MeshLambertMaterial({ map: sign, emissiveMap: sign, emissive: 0x000000, toneMapped: false });
  add([[roundBox(0.17, 0.17, 0.56, 0.05).translate(-0.4, 1.56, 0), 0xf4f1e4], [roundBox(0.24, 0.03, 0.62, 0.012).translate(-0.4, 1.483, 0), 0x1b1d1f]], trim, true);
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.13).rotateY((s * Math.PI) / 2), roofLamp);
    face.position.set(-0.4 + s * 0.0865, 1.56, 0);
    body.add(face);
  }

  const { tyre, rim } = wheelShape();
  const [rubber, alloy] = [finish.rubber(), finish.metal(0xffffff, { vertexColors: true, roughness: 0.28, metalness: 0.9 })];
  const [tyreShape, rimShape] = [fuse(tyre), fuse(rim)];
  const caliper = roundBox(0.09, 0.15, 0.07, 0.02);
  const wheels = [];
  for (const x of AXLES) {
    for (const z of [-WHEEL.z, WHEEL.z]) {
      const steerNode = new THREE.Group();
      const spin = new THREE.Group();
      const t = new THREE.Mesh(tyreShape, rubber);
      t.castShadow = true;
      spin.add(t, new THREE.Mesh(rimShape, alloy));
      steerNode.position.set(x, WHEEL.radius, z);
      steerNode.add(spin);
      const brake = new THREE.Mesh(caliper, finish.paint(0xa3211a));
      brake.position.set(0.13, 0.02, Math.sign(z) * 0.03);
      steerNode.add(brake);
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
    body,
    // 第一人稱：眼睛的位置（車身座標），以及要藏起來的東西
    eye: new THREE.Vector3(-0.36, 1.19, -0.36),
    // clear：車內後照鏡拍照時，玻璃不要再染一層色
    inside(on, clear = false) { within = on; seats.visible = driver.visible = !on; glass.visible = !on && !clear; rider.visible = Boolean(riding) && !on; },
    // who 是坐在後座的乘客（沒有就是 null）；ajar 是車門要不要打開
    carry(who, ajar, dt) {
      if (who !== riding) { riding = who; if (who) { rider.geometry.dispose(); rider.geometry = seated(who); } rider.visible = Boolean(who) && !within; }
      open = Math.max(0, Math.min(1, open + (ajar ? dt : -dt) * 2.2));
      door.visible = hole.visible = open > 0;
      door.rotation.y = 1.1 * open * open * (3 - 2 * open);
    },
    get doorOpen() { return open; },
    update(car, dt, lit, vacant = true) {
      roofLamp.emissive.setHex(vacant ? 0xb39a4e : 0x000000);
      for (const w of wheels) {
        w.spin.rotation.z -= (car.speed * dt) / WHEEL.radius;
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
      const glow = finish.glow();
      lamps.tail.emissiveIntensity = car.braking ? glow : 0.1 + light.nightAmount.value * 0.55;
      lamps.head.emissiveIntensity = 0.35 + light.nightAmount.value * glow * 0.9;
      for (const side of ['left', 'right']) lamps[side].emissiveIntensity = lit === side ? glow : 0;
      lamps.reverse.emissiveIntensity = car.reversing ? glow : 0;
    },
  };
}
