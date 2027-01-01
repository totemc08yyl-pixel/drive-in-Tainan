// 把鳥畫出來：站著的白鷺鷥、飛行中的白鷺鷥和鴿子，各用一組 InstancedMesh。翅膀在著色器裡拍動。
import * as THREE from 'three';
import { Egrets, flocks } from './animals.js';
import { to3 } from './geometry.js';
import { softLeaf } from './street.js';
import { at, fuse, loft, oval, rod } from './shapes.js';

const tube = (points, r, n = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, 7);
const limb = (a, b, r) => at(new THREE.CapsuleGeometry(r, Math.hypot(b[0] - a[0], b[1] - a[1]), 3, 7).rotateZ(Math.PI / 2 + Math.atan2(b[1] - a[1], b[0] - a[0])), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]);

const egg = (rx, ry, rz, x, y, z = 0, turn) => at(new THREE.SphereGeometry(1, 10, 7), x, y, z, { s: [rx, ry, rz], ...turn });
const [WHITE, BEAK, LEG] = [0xf6f6f2, 0xd9a324, 0x25282a];

export function standingEgret() {
  const parts = [[egg(0.2, 0.1, 0.085, -0.03, 0.5, 0, { rz: 0.35 }), WHITE], [egg(0.13, 0.035, 0.05, -0.23, 0.42, 0, { rz: 0.45 }), WHITE]];
  parts.push([tube([[0.08, 0.53, 0], [0.18, 0.6, 0], [0.155, 0.71, 0], [0.165, 0.79, 0], [0.21, 0.835, 0]], 0.026), WHITE]);
  parts.push([egg(0.052, 0.036, 0.032, 0.215, 0.835), WHITE], [at(new THREE.ConeGeometry(0.014, 0.13, 5).rotateZ(-Math.PI / 2), 0.32, 0.828, 0), BEAK]);
  for (const z of [-0.035, 0.035]) parts.push([rod([-0.02, 0.44, z], [0, 0.22, z], 0.009, 4), LEG], [rod([0, 0.22, z], [-0.02, 0, z], 0.008, 4), LEG]);
  return fuse(parts);
}
// 黑面琵鷺：黑臉、黑色像湯匙的長嘴、黑腳，比白鷺鷥壯。一半低頭在水裡掃來掃去找魚
const BLACK = 0x17181a;
const spoonBill = (x, y, lean) => [at(new THREE.BoxGeometry(0.15, 0.014, 0.022), x + Math.cos(lean) * 0.1, y + Math.sin(lean) * 0.1, 0, { rz: lean }), BLACK];
const spoonTip = (x, y, lean) => [egg(0.036, 0.008, 0.028, x + Math.cos(lean) * 0.2, y + Math.sin(lean) * 0.2, 0, { rz: lean }), BLACK];
export function standingSpoonbill(feeding = false) {
  const parts = [[egg(0.25, 0.135, 0.12, -0.03, 0.47, 0, { rz: feeding ? 0.02 : 0.28 }), WHITE], [egg(0.15, 0.05, 0.075, -0.27, feeding ? 0.45 : 0.39, 0, { rz: feeding ? 0.1 : 0.4 }), WHITE]];
  const [x, y, lean] = feeding ? [0.4, 0.3, -1.05] : [0.27, 0.78, -0.5];
  parts.push([tube(feeding ? [[0.14, 0.5, 0], [0.25, 0.5, 0], [0.34, 0.42, 0], [0.39, 0.32, 0]] : [[0.12, 0.53, 0], [0.22, 0.6, 0], [0.2, 0.7, 0], [0.26, 0.78, 0]], 0.036), WHITE]);
  parts.push([egg(0.058, 0.045, 0.042, x, y, 0, { rz: lean }), WHITE], [egg(0.036, 0.036, 0.036, x + Math.cos(lean) * 0.035, y + Math.sin(lean) * 0.035), BLACK], spoonBill(x, y, lean), spoonTip(x, y, lean));
  for (const z of [-0.045, 0.045]) parts.push([rod([-0.02, 0.38, z], [0, 0.18, z], 0.012, 4), BLACK], [rod([0, 0.18, z], [-0.02, -0.02, z], 0.011, 4), BLACK]);
  return fuse(parts);
}
// 翅膀：左右各一片，往 z 方向張開
function wings(span, chord, sweep, color, tip = color) {
  const out = [];
  for (const s of [-1, 1]) {
    const quad = (z0, z1, c0, c1, x0, x1, c) => { const g = new THREE.BufferGeometry(); const p = [[x0 + c0 / 2, z0], [x0 - c0 / 2, z0], [x1 - c1 / 2, z1], [x1 + c1 / 2, z1]].map(([x, z]) => [x, 0, z * s]); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => p[i]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); return [g, c]; };
    out.push(quad(0, span * 0.5, chord, chord * 0.95, 0, sweep * 0.3, color), quad(span * 0.5, span, chord * 0.95, chord * 0.3, sweep * 0.3, -sweep, tip));
  }
  return out;
}
export function flyingEgret() {
  const parts = [[egg(0.21, 0.07, 0.07, 0, 0), WHITE], [egg(0.11, 0.05, 0.04, 0.2, 0.02), WHITE], [at(new THREE.ConeGeometry(0.014, 0.13, 5).rotateZ(-Math.PI / 2), 0.36, 0.02, 0), BEAK], ...wings(0.48, 0.24, 0.1, WHITE)];
  for (const z of [-0.02, 0.02]) parts.push([rod([-0.15, -0.01, z], [-0.46, -0.03, z], 0.009, 4), LEG]);
  return fuse(parts);
}
export const pigeonShape = () => fuse([[egg(0.15, 0.06, 0.06, 0, 0), 0xffffff], [egg(0.045, 0.04, 0.035, 0.16, 0.025), 0x8f9a9a], [at(new THREE.PlaneGeometry(0.14, 0.11).rotateX(-Math.PI / 2), -0.18, 0, 0), 0xd0d4d4], ...wings(0.33, 0.15, 0.09, 0xffffff, 0xb9bec0)]);

const clock = { value: 0 };
function flapping(pace, lift) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    softLeaf(s); // 翅膀兩面受光一樣
    s.uniforms.birdClock = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float birdClock;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        float own = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453) * 6.28;
        float wing = max(0.0, abs(position.z) - 0.05);
        float beat = sin(birdClock * ${pace.toFixed(1)} + own - wing * 2.0) * ${lift.toFixed(2)} + 0.12;
        transformed.y += wing * sin(beat);
        transformed.z = sign(position.z) * (min(abs(position.z), 0.05) + wing * cos(beat));`);
  };
  m.customProgramCacheKey = () => `bird${pace}`;
  return m;
}
const PIGEONS = [0xa9b1b6, 0x7f898f, 0xe9e9e4, 0x5d666b].map((c) => new THREE.Color(c));

export class Animals {
  constructor(parent, { small = false } = {}) {
    this.egrets = new Egrets();
    this.reach = small ? 110 : 190;
    const make = (geometry, material, cap) => { const m = new THREE.InstancedMesh(geometry, material, cap); m.frustumCulled = false; m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -60, 0)); parent.add(m); return { mesh: m, cap }; };
    const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.stand = make(standingEgret(), plain, small ? 20 : 60);
    this.spoons = [false, true].map((feeding) => make(standingSpoonbill(feeding), plain, small ? 14 : 40));
    this.fly = make(flyingEgret(), flapping(13, 0.75), small ? 12 : 30);
    this.flock = make(pigeonShape(), flapping(27, 0.8), small ? 30 : 64);
    this.flock.mesh.setColorAt(0, PIGEONS[0]);
    this.stand.mesh.castShadow = !small;
    this.t = 0;
  }

  // town(x, y)：那裡是不是市區。dark 為真時鳥都回窩了
  update(car, dt, { dark = false, wet = false, town = () => false } = {}) {
    this.t += dt;
    clock.value = this.t % 1000;
    const pose = new THREE.Object3D();
    pose.rotation.order = 'YZX';
    const fill = ({ mesh, cap }, list, place) => {
      const n = Math.min(cap, list.length);
      for (let i = 0; i < n; i++) { pose.scale.setScalar(1); pose.rotation.set(0, 0, 0); place(list[i], i); pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix); }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    };
    const birds = dark ? [] : this.egrets.update(car, dt, this.reach);
    const near = (b) => Math.hypot(b.x - car.x, b.y - car.y);
    const still = birds.filter((b) => b.state === 'stand' && b.kind === 'egret');
    const size = (b) => Math.min(1, (this.reach - near(b)) / 15);
    for (const [k, set] of this.spoons.entries()) fill(set, birds.filter((b) => b.state === 'stand' && b.kind === 'spoon' && b.n % 2 === k), (b) => { pose.position.set(...to3(b.x, b.y, b.z)); pose.rotation.y = b.facing + Math.sin(this.t * 1.7 + b.n * 2.1) * (k ? 0.35 : 0.05); pose.scale.setScalar(size(b) * (0.95 + (b.n % 7) * 0.03)); });
    if (still.length > this.stand.cap) still.sort((a, b) => near(a) - near(b));
    // 遠一點的慢慢變小，才不會突然冒出來
    fill(this.stand, still, (b) => { pose.position.set(...to3(b.x, b.y, b.z)); pose.rotation.y = b.facing; pose.scale.setScalar(size(b) * (0.9 + (b.n % 5) * 0.06)); });
    fill(this.fly, birds.filter((b) => b.state === 'fly'), (b) => { pose.position.set(...to3(b.x, b.y, b.z + 0.5)); pose.rotation.set(0, b.facing, Math.max(0, 0.5 - b.t * 0.15)); });
    fill(this.flock, dark || wet ? [] : flocks(car.x, car.y, this.t, town), (b, i) => { pose.position.set(...to3(b.x, b.y, b.z)); pose.rotation.set(-b.bank, b.heading, 0); this.flock.mesh.setColorAt(i, PIGEONS[Math.floor(b.own * 4)]); });
    this.flock.mesh.instanceColor.needsUpdate = true;
  }
}

// 趴著的狗，頭朝 +x。毛色另外上
export function dogShape() {
  const fur = 0xffffff;
  const body = loft([[-0.37, 0.09, 0.04, 0.05], [-0.32, 0.12, 0.1, 0.12], [-0.2, 0.135, 0.125, 0.155], [-0.02, 0.135, 0.12, 0.135], [0.12, 0.155, 0.13, 0.13], [0.23, 0.19, 0.105, 0.1], [0.32, 0.235, 0.08, 0.072], [0.4, 0.28, 0.06, 0.055]].map(([x, y, h, w]) => oval(x, y, h, w, 12, 2)));
  const parts = [[body, fur], [egg(0.1, 0.085, 0.08, 0.42, 0.28), fur], [egg(0.075, 0.042, 0.045, 0.52, 0.25), fur], [egg(0.018, 0.016, 0.02, 0.595, 0.262), 0x1a1a1a]];
  for (const z of [-1, 1]) parts.push([at(new THREE.ConeGeometry(0.035, 0.09, 5), 0.39, 0.375, z * 0.05, { rx: z * 0.15 }), 0xc8c0b4], [limb([0.17, 0.06, z * 0.1], [0.43, 0.03, z * 0.1], 0.032), fur], [limb([-0.24, 0.08, z * 0.15], [-0.08, 0.05, z * 0.17], 0.055), fur], [limb([-0.14, 0.03, z * 0.19], [0.06, 0.028, z * 0.19], 0.027), fur], [egg(0.011, 0.012, 0.01, 0.49, 0.305, z * 0.052), 0x17110c]);
  parts.push([tube([[-0.34, 0.09, 0], [-0.46, 0.04, 0.05], [-0.49, 0.03, 0.16], [-0.42, 0.03, 0.26]], 0.02, 8), fur]);
  return fuse(parts);
}
