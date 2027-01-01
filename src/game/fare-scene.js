// 停車區標示與乘客。乘客在人行道等車，停妥後走到車邊上車；下車時走回人行道。
import * as THREE from 'three';
import { Flat, flatMaterial, to3 } from './geometry.js';
import { HOLD_S, ZONE_M } from './taxi-settings.js';
import { contactShadow } from './textures.js';

const SHIRTS = [0xc94f3d, 0x3f6fa8, 0x4b8a5b, 0x8a5a9c, 0xd08a2e, 0xe8e6df];
const WALK_S = 2;

function createPerson() {
  const root = new THREE.Group();
  const cloth = new THREE.MeshLambertMaterial({ color: SHIRTS[0] });
  const add = (geometry, material, x, y, z, parent = root) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const dark = new THREE.MeshLambertMaterial({ color: 0x2c3a48 });
  const skin = new THREE.MeshLambertMaterial({ color: 0xd9a988 });
  const legs = [-0.1, 0.1].map((z) => add(new THREE.CylinderGeometry(0.08, 0.07, 0.8, 8).translate(0, -0.4, 0), dark, 0, 0.8, z));
  add(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), cloth, 0, 1.12, 0);
  add(new THREE.SphereGeometry(0.15, 14, 12), skin, 0, 1.62, 0);
  add(new THREE.SphereGeometry(0.162, 14, 8, 0, 7, 0, 1.5), new THREE.MeshLambertMaterial({ color: 0x1d1a19 }), -0.015, 1.64, 0);
  const arm = (z) => { const g = new THREE.Group(); g.position.set(0, 1.36, z); root.add(g); add(new THREE.CylinderGeometry(0.055, 0.05, 0.56, 8), cloth, 0, -0.28, 0, g); return g; };
  const [left, right] = [arm(-0.26), arm(0.26)];
  const shade = contactShadow(0.9, 0.9);
  root.add(new THREE.Mesh(shade.geometry, shade.material));
  return { root, cloth, legs, left, right };
}

export function createFareScene(scene) {
  let track = null;
  const zone = new THREE.Group();
  scene.add(zone);
  const fill = flatMaterial(0xffd23f, 7);
  Object.assign(fill, { transparent: true, opacity: 0.45, depthWrite: false });
  const line = flatMaterial(0xffc400, 8);
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffc400, toneMapped: false }));
  scene.add(pin);
  const setNight = (v) => { fill.emissive.setHex(0xffd23f).multiplyScalar(v * 0.5); line.emissive.setHex(0xffc400).multiplyScalar(v * 0.7); };
  const person = createPerson();
  scene.add(person.root);
  // 開場時先在地底放一塊，讓遊戲把停車區的材質準備好；第一次顯示停車區時就會換掉
  for (const m of [fill, line]) { const f = new Flat([0, 0], -60, m); f.ribbon([[0, 0], [1, 0]], 0.5); zone.add(f.mesh()); }
  zone.visible = pin.visible = person.root.visible = false;

  const beside = (s, d) => { const p = track.at(s); return [p.x - Math.sin(p.heading) * d, p.y + Math.cos(p.heading) * d]; };
  const curb = (s) => beside(s, track.lanesAt(s).lo - 1.2);
  let shown = null;
  let count = 0;
  let leaving = null; // { from, to, t }

  function drawZone(atM) {
    for (const m of zone.children) m.geometry.dispose();
    zone.clear();
    const { lo } = track.lanesAt(atM);
    const along = (d, a = -ZONE_M, b = ZONE_M) => Array.from({ length: 9 }, (_, i) => beside(atM + a + ((b - a) * i) / 8, d));
    const origin = beside(atM, lo + 1.5).map(Math.round);
    const area = new Flat(origin, 0.055, fill);
    area.ribbon(along(lo + 1.5), 1.45);
    const edge = new Flat(origin, 0.06, line);
    for (const d of [lo + 0.08, lo + 2.92]) edge.ribbon(along(d), 0.08);
    for (const s of [-ZONE_M, ZONE_M]) edge.ribbon([beside(atM + s, lo), beside(atM + s, lo + 3)], 0.08);
    zone.add(area.mesh(), edge.mesh());
    pin.position.set(...to3(...beside(atM, lo + 1.5), 4.4));
  }

  const place = (p, toward) => {
    person.root.position.set(...to3(p[0], p[1], 0.02));
    person.root.rotation.y = Math.atan2(toward[1] - p[1], toward[0] - p[0]);
  };
  const walk = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const pose = (t, walking, waving) => {
    const swing = walking ? Math.sin(t * 9) * 0.5 : 0;
    person.legs[0].rotation.z = swing;
    person.legs[1].rotation.z = -swing;
    person.left.rotation.set(0, 0, -swing);
    person.right.rotation.set(waving ? -2.6 + Math.sin(t * 6) * 0.25 : 0, 0, swing);
  };

  return {
    setNight,
    // 乘客付完錢，從車子右側走回人行道
    alight(car) {
      const door = [car.x + Math.sin(car.heading) * 1.2, car.y - Math.cos(car.heading) * 1.2];
      leaving = { from: door, to: [car.x + Math.sin(car.heading) * 3.6, car.y - Math.cos(car.heading) * 3.6], t: 0 };
    },
    clear() { leaving = null; shown = null; },
    update(shift, car, t, dt) {
      const target = shift?.target ?? null;
      const id = target ? `${shift.state}${shift.leg.targetM}${target.name}` : null;
      if (target) track = shift.leg.track;
      if (id !== shown) {
        shown = id;
        zone.visible = pin.visible = Boolean(target);
        if (target) drawZone(target.atM);
        if (target && (shift.state === 'pickup' || shift.job.id === 'delivery')) count++;
      }
      if (target) { pin.position.y = 4.4 + Math.sin(t * 3) * 0.25; pin.rotation.y = t * 1.2; }

      if (leaving) {
        leaving.t += dt;
        const k = Math.min(1, leaving.t / WALK_S);
        person.root.visible = true;
        place(walk(leaving.from, leaving.to, k), k < 1 ? leaving.to : [car.x, car.y]);
        pose(t, k < 1, false);
        // 乘客走到人行道、車子開遠後，才把人換成下一位
        if (k === 1 && Math.hypot(car.x - leaving.to[0], car.y - leaving.to[1]) > 60) leaving = null;
        return;
      }
      person.root.visible = shift?.state === 'pickup' || (shift?.state === 'ride' && shift.job.id === 'delivery');
      if (!person.root.visible) return;
      person.cloth.color.setHex(SHIRTS[count % SHIRTS.length]);
      const from = curb(target.atM);
      const door = [car.x + Math.sin(car.heading) * 1.2, car.y - Math.cos(car.heading) * 1.2];
      const k = shift.hold / HOLD_S;
      place(k ? walk(from, door, k) : from, [car.x, car.y]);
      pose(t, k > 0, !k);
    },
  };
}
