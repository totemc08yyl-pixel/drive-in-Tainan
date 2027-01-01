// 把車流畫出來。同一種零件一次畫完所有車（InstancedMesh），15 台車只多幾十次繪製。
import * as THREE from 'three';
import { AXLES, carShape, driverShape, WHEEL, wheelShape } from './car-shape.js';
import { BUS } from './buses.js';
import { busParts } from './bus-shape.js';
import { lineColor } from './bus-scene.js';
import { to3 } from './geometry.js';
import { light } from './mood.js';
import { CAR, MOTO } from './physics.js';
import { cellOf, plateMaterial, plateShape } from './plates.js';
import { fuse, SCOOTER, scooterShape, wheelParts } from './shapes.js';
import { canvasTexture } from './geometry.js';
import { contactShadow, finish } from './textures.js';
import { MATE, riderLayers, riderLook } from './rider-look.js';
import { lookOf } from './traffic-look.js';
import { binBody, cargoBox, taxiLamp, truckParts, vanParts } from './truck-shape.js';

const MAX = 20;
const BUS_PAINTS = ['紅', '綠', '藍', '黃', '棕', '橘', '0'];
const MOTO_PAINTS = [0x2f3b45, 0x9c2820, 0xdcd8cb, 0x1f5a50, 0x4a5a8a, 0x1a1d20];

const SHIRTS = [0xe8e6df, 0x35506e, 0x7a2f2c, 0x2b2f33, 0xb7c4cc, 0x54684a, 0xd9b26a];
const tint = (parts, c) => parts.map(([g]) => [g, c]);
function carParts(style) {
  const s = carShape({ style, fine: false });
  const { tyre, rim } = wheelShape(false);
  const driver = driverShape(false); // 第 1 個零件是上衣，4 和 6 是袖子，顏色每台車不同
  const shirt = driver.filter((_, i) => [0, 3, 5].includes(i));
  return {
    size: CAR, paint: s.paint, glass: s.glass, shirt: tint(shirt, 0xffffff),
    rest: [...driver.filter((p) => !shirt.includes(p)), ...s.trim, ...s.plate, ...s.chrome, ...s.cabin, ...tint(s.carbon, 0x17191b), ...tint(s.lens, 0x2a3033), ...tint(s.reverse, 0xc9cccd)],
    head: s.head, tail: s.tail, left: s.left, right: s.right, wheel: [...tyre, ...rim],
    spots: AXLES.flatMap((x) => [-WHEEL.z, WHEEL.z].map((z) => [x, WHEEL.radius, z])),
  };
}
function motoParts() {
  const s = scooterShape({ wheelbase: MOTO.wheelbase, detail: 0.6 });
  const r = riderLayers();
  return {
    size: MOTO, paint: [...s.paint, ...s.front.paint], glass: null, rider: r,
    rest: [...s.rest, ...s.front.rest, ...r.rest],
    head: s.head, tail: s.tail, left: [...s.left, ...s.leftFront], right: [...s.right, ...s.rightFront], wheel: wheelParts(SCOOTER.radius, SCOOTER.width, { spokes: 5, seg: 16 }),
    spots: [[MOTO.wheelbase / 2, SCOOTER.radius, 0], [-MOTO.wheelbase / 2, SCOOTER.radius, 0]],
  };
}

export function createTrafficScene(scene, { small = false, buses = 2 } = {}) {
  const [solid, window, glow] = [finish.trim(), finish.window({ opacity: 0.8 }), new THREE.MeshBasicMaterial({ toneMapped: false })];
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const gloss = finish.add(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), 0.5);
  const list = [['sedan', carParts('sedan')], ...(small ? [] : [['suv', carParts('suv')], ['hatch', carParts('hatch')]]), ['van', vanParts()], ['truck', truckParts()], ['moto', motoParts()], ['bus', busParts()]];
  const plated = plateMaterial();
  const kinds = list.map(([type, parts]) => {
    const max = parts.size === BUS ? buses : MAX;
    const make = (geometry, material, { shadow = false, count = max } = {}) => {
      const m = new THREE.InstancedMesh(geometry, material, count);
      m.setColorAt(0, new THREE.Color()); // 先建立顏色欄位，著色器才會用到
      m.castShadow = shadow;
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
      return m;
    };
    const { size, spots } = parts;
    const plate = make(plateShape(type === 'moto' || type === 'truck' || type === 'bus' ? type : type === 'van' ? 'truck' : 'car'), plated);
    plate.geometry.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
    const shade = contactShadow(size.length + 0.8, size === MOTO ? 1.1 : size.width + 0.9);
    // 騎士的衣帽各有顏色，後座乘客、外送箱和雨衣只有一部分車有
    const wear = parts.rider ? Object.fromEntries(['coat', 'helmet', 'mateRest', 'mateCoat', 'cape', 'box'].map((name) => [name, make(fuse(parts.rider[name]), name === 'helmet' ? gloss : cloth, { shadow: !small || name === 'coat', count: name === 'helmet' || name === 'cape' ? max * 2 : max })])) : null;
    return {
      shirt: parts.shirt ? make(fuse(parts.shirt), cloth) : null, plate, wear, type, max, spots, radius: spots[0][1], shade: make(shade.geometry, shade.material), glass: parts.glass ? make(fuse(parts.glass), window) : null,
      paint: make(fuse(parts.paint), finish.paint(0xffffff, { vertexColors: true, metalness: 0.4, roughness: 0.32 }), { shadow: true }), rest: make(fuse(parts.rest), solid, { shadow: true }),
      wheel: make(fuse(parts.wheel), solid, { count: max * spots.length }), head: make(fuse(parts.head), glow), tail: make(fuse(parts.tail), glow), left: make(fuse(parts.left), glow), right: make(fuse(parts.right), glow), panes: parts.panes ? make(fuse(parts.panes), glow) : null,
      // 只有一部分車有的東西：廂式貨車的貨廂、計程車的車頂燈
      cargo: type === 'truck' ? make(fuse(cargoBox()), solid, { shadow: true }) : null, bin: type === 'truck' ? make(fuse(binBody()), solid, { shadow: true, count: 6 }) : null, lamp: type === 'sedan' ? make(fuse(taxiLamp()), glow) : null,
    };
  });
  const [white, tailOff, turnOff] = [0xffffff, 0x7a1812, 0x9a5a14].map((c) => new THREE.Color(c));
  const [tailOn, turnOn, tailNow, headNow, paneNow, lampNow, body] = Array.from({ length: 7 }, () => new THREE.Color());
  // 車頭燈照在路面上的光
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 7.5).rotateX(-Math.PI / 2).translate(10.4, 0.1, 0), new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0x8a7f68, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -40 }), MAX);
  pool.frustumCulled = false;
  pool.count = 0;
  scene.add(pool);
  const pose = new THREE.Object3D();
  pose.rotation.order = 'YXZ';
  const wheel = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  const behind = new THREE.Matrix4().makeTranslation(MATE[0], MATE[1], 0);
  const rolled = new WeakMap(); // 每台車輪胎轉到幾度
  const looks = new WeakMap(); // 每台車的外觀只決定一次
  const look = (c) => {
    if (!looks.has(c)) looks.set(c, c.bus ? { type: 'bus', paint: lineColor(BUS_PAINTS.includes(c.route[0][0]) ? c.route[0][0] : '0') } : c.moto ? { type: 'moto', paint: MOTO_PAINTS[Math.floor(c.color * MOTO_PAINTS.length)], rider: riderLook(c.color) } : lookOf(c.color, small));
    return looks.get(c);
  };
  return {
    // 比車外視角的鏡頭還擋視線的車：公車、廂型車和有車廂的小貨車
    tall: (c) => !c.moto && (c.bus || Boolean(look(c).box || look(c).bin) || look(c).type === 'van'),
    bin: (c) => !c.moto && !c.bus && Boolean(look(c).bin),
    update(cars, clock, dt = 0, wet = false) {
      const glowing = finish.glow();
      tailOn.setHex(0xff2414).multiplyScalar(glowing);
      turnOn.setHex(0xff6a00).multiplyScalar(glowing);
      const dark = light.nightAmount.value;
      tailNow.copy(tailOff).lerp(white.clone().setHex(0xff2414), dark * 0.6);
      headNow.setHex(0xf4f3ea).multiplyScalar(1 + dark * (glowing - 1));
      paneNow.setHex(0x1b2428).lerp(white.clone().setHex(0xd9c795), dark * 0.85);
      pool.visible = dark > 0;
      lampNow.setHex(0xfff3cf).multiplyScalar(0.92 + dark * 0.5);
      let lit = 0;
      const blink = clock % 0.8 < 0.4;
      kinds.forEach((k) => {
        const mine = cars.filter((c) => look(c).type === k.type).slice(0, k.max);
        let [boxes, lamps, bins] = [0, 0, 0];
        const worn = { coat: 0, helmet: 0, mateRest: 0, mateCoat: 0, cape: 0, box: 0 };
        const dress = (name, color, m = pose.matrix) => { const i = worn[name]++; k.wear[name].setMatrixAt(i, m); k.wear[name].setColorAt(i, body.set(color)); };
        mine.forEach((c, n) => {
          pose.position.set(...to3(c.x, c.y, c.z));
          pose.rotation.set(0, c.heading, 0);
          pose.updateMatrix();
          k.shade.setMatrixAt(n, pose.matrix);
          if (lit < MAX) pool.setMatrixAt(lit++, pose.matrix);
          k.glass?.setMatrixAt(n, pose.matrix);
          k.plate.setMatrixAt(n, pose.matrix);
          k.plate.setColorAt(n, white);
          k.plate.geometry.attributes.cell.setX(n, cellOf(c.bus ? 'bus' : look(c).taxi ? 'taxi' : 'own', c.id ?? Math.floor(c.color * 997)));
          const angle = ((rolled.get(c) ?? 0) - ((c.speed ?? 0) * dt) / k.radius) % (Math.PI * 2);
          rolled.set(c, angle);
          k.spots.forEach((s, w) => {
            wheel.position.set(...s);
            wheel.rotation.z = angle;
            wheel.updateMatrix();
            k.wheel.setMatrixAt(n * k.spots.length + w, matrix.multiplyMatrices(pose.matrix, wheel.matrix));
            k.wheel.setColorAt(n * k.spots.length + w, white);
          });
          if (k.panes) { k.panes.setMatrixAt(n, pose.matrix); k.panes.setColorAt(n, paneNow); }
          const { paint, box, bin, taxi, rider } = look(c);
          if (k.shirt) { k.shirt.setMatrixAt(n, pose.matrix); k.shirt.setColorAt(n, body.set(SHIRTS[Math.floor(((c.color * 173) % 1) * SHIRTS.length)])); }
          if (rider) {
            const { mate } = rider;
            dress('coat', rider.coat); dress('helmet', rider.helmet);
            if (wet) dress('cape', rider.cape);
            if (rider.box) dress('box', rider.box);
            if (mate) { matrix.multiplyMatrices(pose.matrix, behind); dress('mateRest', 0xffffff); dress('mateCoat', mate.coat); dress('helmet', mate.helmet, matrix); if (wet) dress('cape', mate.cape, matrix); }
          }
          if (box) { k.cargo.setMatrixAt(boxes, pose.matrix); k.cargo.setColorAt(boxes++, white); }
          if (bin && bins < 6) { k.bin.setMatrixAt(bins, pose.matrix); k.bin.setColorAt(bins++, white); }
          if (taxi) { k.lamp.setMatrixAt(lamps, pose.matrix); k.lamp.setColorAt(lamps++, lampNow); }
          for (const [name, color] of [['paint', body.set(paint)], ['rest', white], ['head', headNow], ['tail', c.braking ? tailOn : tailNow], ['left', c.side === 'left' && blink ? turnOn : turnOff], ['right', c.side === 'right' && blink ? turnOn : turnOff]]) { k[name].setMatrixAt(n, pose.matrix); k[name].setColorAt(n, color); }
        });
        k.plate.geometry.attributes.cell.needsUpdate = k.plate.instanceColor.needsUpdate = true;
        for (const m of [k.shade, k.glass, k.plate]) if (m) { m.count = mine.length; m.instanceMatrix.needsUpdate = true; }
        for (const [m, n] of [[k.shirt, mine.length], [k.cargo, boxes], [k.bin, bins], [k.lamp, lamps]]) if (m) { m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
        if (k.wear) for (const [name, m] of Object.entries(k.wear)) { m.count = worn[name]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
        if (k.panes) { k.panes.count = mine.length; k.panes.instanceMatrix.needsUpdate = k.panes.instanceColor.needsUpdate = true; }
        for (const name of ['paint', 'rest', 'wheel', 'head', 'tail', 'left', 'right']) { k[name].count = mine.length * (name === 'wheel' ? k.spots.length : 1); k[name].instanceMatrix.needsUpdate = true; k[name].instanceColor.needsUpdate = true; }
      });
      pool.count = lit;
      pool.instanceMatrix.needsUpdate = true;
    },
  };
}
function beamTexture() {
  return canvasTexture(128, 64, (g) => {
    const image = g.createImageData(128, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) {
      const [u, v] = [x / 127, (y / 63) * 2 - 1];
      const wide = 0.28 + u * 0.62;
      const a = Math.max(0, 1 - (v / wide) ** 2) ** 1.5 * Math.min(1, u * 7) * (1 - u) ** 1.3;
      image.data.set([255 * a, 255 * a, 255 * a, 255], (y * 128 + x) * 4);
    }
    g.putImageData(image, 0, 0);
  }, false);
}
