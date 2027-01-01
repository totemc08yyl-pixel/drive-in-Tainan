// 外送機車與騎士。車頭朝 +x，原點在車身中心的地面上；過彎時整台往內傾，車頭跟著把手轉。
import * as THREE from 'three';
import { LIT } from './car-model.js';
import { MOTO } from './physics.js';
import { ownPlate } from './plates.js';
import { at, fuse, riderShape, roundBox, SCOOTER, scooterShape, wheelParts } from './shapes.js';
import { riderLayers } from './rider-look.js';
import { light } from './mood.js';
import { contactShadow, finish } from './textures.js';

export function createMotoModel() {
  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);
  const front = new THREE.Group();
  front.position.set(SCOOTER.stem, 0, 0);
  lean.add(front);
  const shape = scooterShape({ wheelbase: MOTO.wheelbase });
  const rider = riderShape();
  const add = (parts, material, parent = lean, shadow = true) => {
    const g = fuse(parts);
    if (parent === front) g.translate(-SCOOTER.stem, 0, 0);
    const m = new THREE.Mesh(g, material);
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };
  const [paint, trim, cloth] = [finish.metallic(0x1f7d86), finish.trim(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })];
  add(shape.paint, paint);
  add(shape.front.paint, paint, front);
  add(shape.rest, trim);
  lean.add(ownPlate('moto', 71));
  add(shape.front.rest, trim, front);
  const lamps = {
    head: finish.lamp(0xf0f0ea, { emissive: LIT.head, emissiveIntensity: 0.5 }), tail: finish.lamp(0x8c120d, { emissive: LIT.tail, emissiveIntensity: 0.1 }),
    left: finish.lamp(0xa85f12, { emissive: LIT.amber, emissiveIntensity: 0 }), right: finish.lamp(0xa85f12, { emissive: LIT.amber, emissiveIntensity: 0 }),
  };
  add(shape.head, lamps.head, front, false);
  add(shape.tail, lamps.tail, lean, false);
  for (const s of ['left', 'right']) { add(shape[s], lamps[s], lean, false); add(shape[`${s}Front`], lamps[s], front, false); }
  // 外送箱：布面箱體、碳纖維箱蓋、反光條
  add([[roundBox(0.44, 0.42, 0.44, 0.05).translate(-0.74, 1.09, 0), 0xd8701f], [at(roundBox(0.012, 0.035, 0.34, 0.005, 1), -0.965, 1.14, 0), 0xe9ebe6], [at(roundBox(0.3, 0.05, 0.3, 0.015, 1), -0.72, 0.87, 0), 0x1b1d1f]], cloth);
  add([[roundBox(0.47, 0.06, 0.47, 0.025).translate(-0.74, 1.32, 0), 0xffffff]], finish.carbon());

  const arms = add(rider.arms, cloth);
  // 下雨時穿黃色雨衣；車內視角看得到黃色的袖子
  const RAIN = 0xe2b81c;
  const cape = add(riderLayers(0.8).cape.map(([g]) => [g, RAIN]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
  const sleeves = add(rider.arms.map(([g, c], i) => [g, i % 3 < 2 ? RAIN : c]), cloth);
  let [wet, inside] = [false, false];
  const dress = () => { cape.visible = wet && !inside; arms.visible = !wet; sleeves.visible = wet; };
  dress();
  const hidden = [add(rider.body, cloth), add(rider.helmet, finish.paint(0xeeede6)), add(rider.visor, finish.glass(0x1a2226))];

  const [tyre, ...rim] = wheelParts(SCOOTER.radius, SCOOTER.width, { spokes: 5, seg: 34, rim: 0x8f9699, bar: 0.17 });
  const [tyreShape, rimShape] = [fuse([tyre]), fuse(rim)];
  const [rubber, alloy] = [finish.rubber({}, SCOOTER.radius), finish.metal(0xffffff, { vertexColors: true, roughness: 0.3, metalness: 0.9 })];
  const wheels = [[MOTO.wheelbase / 2 - SCOOTER.stem, front], [-MOTO.wheelbase / 2, lean]].map(([x, parent]) => {
    const spin = new THREE.Group();
    spin.position.set(x, SCOOTER.radius, 0);
    const t = new THREE.Mesh(tyreShape, rubber);
    t.castShadow = true;
    spin.add(t, new THREE.Mesh(rimShape, alloy));
    parent.add(spin);
    return spin;
  });

  const shade = contactShadow(MOTO.length + 0.35, 0.8);
  root.add(new THREE.Mesh(shade.geometry, shade.material));

  let roll = 0;
  return {
    object: root,
    body: lean,
    front,
    eye: new THREE.Vector3(-0.2, 1.52, 0),
    inside(on) { inside = on; for (const m of hidden) m.visible = !on; dress(); },
    rain(on) { wet = on; dress(); },
    update(car, dt, lit) {
      for (const w of wheels) w.rotation.z -= (car.speed * dt) / SCOOTER.radius;
      front.rotation.y = car.steer;
      const side = Math.atan((car.speed ** 2 * Math.tan(car.steer)) / MOTO.wheelbase / 9.8);
      roll += (side - roll) * (1 - Math.exp(-dt * 8));
      // 左彎時車身往左（-z）倒
      lean.rotation.x = -roll;
      const glow = finish.glow();
      lamps.tail.emissiveIntensity = car.braking ? glow : 0.1 + light.nightAmount.value * 0.55;
      lamps.head.emissiveIntensity = 0.5 + light.nightAmount.value * glow * 0.9;
      for (const s of ['left', 'right']) lamps[s].emissiveIntensity = lit === s ? glow : 0;
    },
  };
}
