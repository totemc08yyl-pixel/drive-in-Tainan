// 停車區標示與乘客。乘客在人行道等車，停妥後走到車邊上車；下車時走回人行道。
import * as THREE from 'three';
import { Flat, flatMaterial, to3 } from './geometry.js';
import { passengerParts, suitcase, TALL, umbrella } from './passenger-shape.js';
import { passengerOf } from './passengers.js';
import { HOLD_S, ZONE_M } from './taxi-settings.js';
import { contactShadow } from './textures.js';

const WALK_S = 2;
const HIP = 0.92;
const SHOULDER = 1.37;

function createPerson() {
  const root = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const part = (x, y, z) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), cloth); m.position.set(x, y, z); m.castShadow = true; root.add(m); return m; };
  const meshes = [part(0, 0, 0), part(0, HIP, -0.085), part(0, HIP, 0.085), part(0, SHOULDER, -0.174), part(0, SHOULDER, 0.174)];
  const [, legL, legR, left, right] = meshes;
  const bag = part(-0.1, 0, -0.42);
  const cover = part(0, 0, 0);
  const shade = contactShadow(0.9, 0.9);
  root.add(new THREE.Mesh(shade.geometry, shade.material));
  let wearing = null;
  return {
    root, legs: [legL, legR], left, right, cover,
    dress(who) {
      if (who === wearing) return;
      wearing = who;
      const shapes = [...passengerParts(who), suitcase(who), umbrella(who)];
      [...meshes, bag, cover].forEach((m, k) => { m.geometry.dispose(); m.geometry = shapes[k]; });
      bag.visible = who.kind === 'traveller';
      root.scale.setScalar(TALL[who.kind]);
    },
  };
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
  const PLAIN = { kind: 'adult', look: 0 };
  let who = PLAIN;
  person.dress(who);
  scene.add(person.root);
  // 開場時先在地底放一塊，讓遊戲把停車區的材質準備好；第一次顯示停車區時就會換掉
  for (const m of [fill, line]) { const f = new Flat([0, 0], -60, m); f.ribbon([[0, 0], [1, 0]], 0.5); zone.add(f.mesh()); }
  zone.visible = pin.visible = person.root.visible = false;

  // 右後車門外面
  const gate = (car) => [car.x - Math.cos(car.heading) * 1.2 + Math.sin(car.heading) * 1.3, car.y - Math.sin(car.heading) * 1.2 - Math.cos(car.heading) * 1.3];
  const beside = (s, d) => { const p = track.at(s); return [p.x - Math.sin(p.heading) * d, p.y + Math.cos(p.heading) * d]; };
  const curb = (s) => beside(s, track.lanesAt(s).lo - 1.2);
  let shown = null;
  let count = 0;
  let next = null; // 下一位乘客，等上一位走遠才換人
  let leaving = null; // { from, to, t }
  let seat = null;
  let ajar = false;
  let since = 9; // 乘客上車後過了幾秒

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
  const pose = (t, walking, waving, wet = false) => {
    const swing = walking ? Math.sin(t * 9) * 0.5 : 0;
    person.legs[0].rotation.z = swing;
    person.legs[1].rotation.z = -swing;
    // 左手提著東西，擺動小一點；右手招車，下雨時撐傘
    person.left.rotation.set(0, 0, -swing * (who.kind === 'adult' || who.kind === 'student' ? 1 : 0.25));
    person.right.rotation.set(!wet && waving ? -2.6 + Math.sin(t * 6) * 0.25 : 0, 0, wet ? 0.85 : swing);
    person.cover.visible = wet;
  };

  return {
    setNight,
    // 車上或路邊這位乘客是誰
    get who() { return next ?? who; },
    // 乘客付完錢，從車子右側走回人行道
    alight(car) {
      const door = gate(car);
      leaving = { from: door, to: [car.x + Math.sin(car.heading) * 3.6, car.y - Math.cos(car.heading) * 3.6], t: 0 };
    },
    clear() { leaving = null; shown = null; seat = null; },
    // 坐在車裡的乘客；右後車門現在要不要開著
    get rider() { return seat; },
    get ajar() { return ajar; },
    update(shift, car, t, dt, wet = false) {
      const target = shift?.target ?? null;
      const aboard = shift?.state === 'ride' && shift.job.id === 'taxi';
      since = aboard ? since + dt : 0;
      const turn = shift?.target && shift.job.id === 'taxi' ? shift.hold / HOLD_S : 0;
      ajar = leaving ? leaving.t < 1.1 : aboard ? since < 0.35 || turn > 0.55 : turn > 0.3;
      seat = aboard ? who : null;
      const id = target ? `${shift.state}${shift.leg.targetM}${target.name}` : null;
      if (target) track = shift.leg.track;
      if (id !== shown) {
        shown = id;
        zone.visible = pin.visible = Boolean(target);
        if (target) drawZone(target.atM);
        if (target && (shift.state === 'pickup' || shift.job.id === 'delivery')) { count++; next = shift.job.id === 'delivery' ? { kind: 'adult', look: (count * 7919) & 0xffff } : passengerOf(shift.from.name, shift.to.name, count, { wet }); }
      }
      if (target) { pin.position.y = 4.4 + Math.sin(t * 3) * 0.25; pin.rotation.y = t * 1.2; }

      if (leaving) {
        leaving.t += dt;
        const k = Math.min(1, leaving.t / WALK_S);
        person.root.visible = true;
        place(walk(leaving.from, leaving.to, k), k < 1 ? leaving.to : [car.x, car.y]);
        pose(t, k < 1, false, wet);
        // 乘客走到人行道、車子開遠後，才把人換成下一位
        if (k === 1 && Math.hypot(car.x - leaving.to[0], car.y - leaving.to[1]) > 60) leaving = null;
        return;
      }
      person.root.visible = shift?.state === 'pickup' || (shift?.state === 'ride' && shift.job.id === 'delivery');
      if (!person.root.visible) return;
      if (next) { who = next; next = null; person.dress(who); }
      const from = curb(target.atM);
      const door = gate(car);
      const k = shift.hold / HOLD_S;
      place(k ? walk(from, door, k) : from, [car.x, car.y]);
      pose(t, k > 0, !k, wet);
    },
  };
}
