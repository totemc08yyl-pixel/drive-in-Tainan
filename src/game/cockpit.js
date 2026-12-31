// 第一人稱：汽車的儀表板、方向盤、車室和三面後照鏡，以及機車的儀表和兩支後照鏡。
import * as THREE from 'three';
import { drawDials } from './cockpit-dials.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { finish } from './textures.js';

const V = (...p) => new THREE.Vector3(...p);

// 後照鏡：在鏡子的位置往後拍一張，左右相反貼到鏡面上。每次只更新一面，負擔才小
class Mirror {
  // eye 是拍攝位置（車身座標），turn 是往外側偏的角度
  constructor({ geometry, eye, turn = 0, tilt = -0.03, fov, aspect, size, parent, frame }) {
    this.target = new THREE.WebGLRenderTarget(Math.round(size * aspect), size, { type: THREE.HalfFloatType, samples: 2 });
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.25, 420);
    this.camera.position.copy(eye);
    this.camera.rotation.set(tilt, Math.PI / 2 + turn, 0, 'YXZ');
    this.live = new THREE.MeshBasicMaterial({ map: this.target.texture });
    this.still = finish.metal(0x9fb0b8, { roughness: 0.12, metalness: 1 });
    this.mesh = new THREE.Mesh(geometry, this.still);
    (frame ?? parent).add(this.mesh);
    parent.add(this.camera);
  }

  render(renderer, scene) {
    this.mesh.material = this.live;
    this.mesh.visible = false;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    this.mesh.visible = true;
  }
}
// 鏡面：圓角的平面，左右翻轉的貼圖座標。面向 -x（車尾方向）
function pane(w, h, r = 0.02) {
  const s = new THREE.Shape();
  const [a, b] = [w / 2, h / 2];
  s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
  const g = new THREE.ShapeGeometry(s, 6);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 1 - (p.getX(i) / w + 0.5), p.getY(i) / h + 0.5);
  return g.rotateY(-Math.PI / 2);
}

function dials(width, height, kind) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  let shown = '';
  return {
    texture,
    // 數字有變才重畫
    update(state) {
      const key = JSON.stringify(state);
      if (key === shown) return;
      shown = key;
      drawDials(canvas.getContext('2d'), kind, state);
      texture.needsUpdate = true;
    },
  };
}

function carCockpit(body) {
  const group = new THREE.Group();
  const [soft, dark, lining, metal] = [0x24272a, 0x111315, 0x7b7871, 0xb7bdc0];
  const parts = [
    // 儀表台：上緣往前擋下延伸，下半往駕駛這側收
    [at(roundBox(0.62, 0.12, 1.5, 0.055, 3), 0.76, 0.93, 0, { rz: -0.05 }), soft], [at(roundBox(0.3, 0.3, 1.46, 0.08, 3), 0.62, 0.8, 0, { rz: 0.18 }), dark],
    [at(roundBox(0.16, 0.035, 0.44, 0.016, 2), 0.482, 1.052, -0.36, { rz: 0.1 }), dark], // 儀表遮光罩
    [at(roundBox(0.06, 0.17, 0.44, 0.025, 2), 0.463, 0.955, -0.36, { rz: 0.28 }), dark],
    [at(roundBox(0.03, 0.17, 0.3, 0.012, 2), 0.41, 1.0, 0.02, { rz: 0.2 }), dark], // 中控螢幕
    [at(roundBox(0.7, 0.2, 0.2, 0.05, 2), 0.2, 0.6, 0.0), dark], [rod([0.2, 0.7, 0], [0.18, 0.8, 0], 0.014), metal], [at(new THREE.SphereGeometry(0.03, 14, 10), 0.18, 0.82, 0), dark],
    // 防火牆、地板、前座椅背
    [at(roundBox(0.1, 0.66, 1.5, 0.03, 1), 0.82, 0.62, 0), dark], [at(roundBox(2.2, 0.03, 1.5, 0.01, 1), -0.25, 0.33, 0), dark], [at(roundBox(0.7, 0.34, 0.24, 0.05, 2), 0.2, 0.5, 0.0), dark],
    // 車頂內襯、A 柱、門上緣
    [at(roundBox(1.3, 0.02, 1.14, 0.009, 1), -0.45, 1.43, 0), lining], [at(roundBox(0.1, 0.016, 1.1, 0.007, 1), 0.2, 1.418, 0, { rz: -0.35 }), lining],
    [at(roundBox(0.02, 0.012, 0.36, 0.005, 1), 0.1, 1.41, -0.34), soft], [at(roundBox(0.02, 0.012, 0.36, 0.005, 1), 0.1, 1.41, 0.34), soft], // 遮陽板
  ];
  for (const z of [-1, 1]) {
    parts.push([rod([1.02, 0.93, z * 0.735], [0.19, 1.41, z * 0.575], 0.021, 12), lining], [rod([0.2, 1.415, z * 0.575], [-1.0, 1.415, z * 0.575], 0.016, 8), lining], [rod([-0.41, 0.93, z * 0.775], [-0.41, 1.405, z * 0.585], 0.034, 8), lining]);
    parts.push([at(roundBox(1.5, 0.05, 0.09, 0.022, 2), 0.1, 0.925, z * 0.765), soft], [at(roundBox(1.4, 0.5, 0.05, 0.02, 1), 0.1, 0.66, z * 0.8), dark]);
    // 出風口
    for (const dz of z < 0 ? [0.67] : [0.67, 0.24]) parts.push([at(roundBox(0.03, 0.065, 0.13, 0.014, 2), 0.49, 0.93, z * dz, { rz: 0.18 }), dark], [at(roundBox(0.012, 0.007, 0.115, 0.003, 1), 0.475, 0.93, z * dz), metal], [at(roundBox(0.012, 0.007, 0.115, 0.003, 1), 0.479, 0.91, z * dz), metal], [at(roundBox(0.012, 0.007, 0.115, 0.003, 1), 0.471, 0.95, z * dz), metal]);
  }
  parts.push([rod([0.34, 1.4, 0], [0.24, 1.36, 0], 0.012), dark], [at(roundBox(0.04, 0.085, 0.27, 0.026, 3), 0.26, 1.335, 0, { rz: -0.1, ry: -0.17 }), dark]);
  const interior = finish.carbon({ userData: { own: false } });
  interior.envMapIntensity = 0.22; // 車內比較暗，不映出整片天空
  const inside = new THREE.Mesh(fuse(parts), finish.trim({ roughness: 0.78 }));
  group.add(inside);
  group.add(new THREE.Mesh(fuse([[at(roundBox(0.02, 0.05, 0.62, 0.008, 1), 0.468, 0.865, 0.42, { rz: 0.18 }), 0xffffff], [at(roundBox(0.6, 0.012, 0.18, 0.005, 1), 0.2, 0.705, 0), 0xffffff]]), interior));

  const cluster = dials(768, 288, 'car');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135).rotateY(-Math.PI / 2).rotateZ(0.28), new THREE.MeshBasicMaterial({ map: cluster.texture, toneMapped: false }));
  face.position.set(0.424, 0.963, -0.36);
  const screen = dials(384, 224, 'screen');
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.145).rotateY(-Math.PI / 2).rotateZ(0.2), new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }));
  panel.position.set(0.3935, 0.998, 0.02);
  group.add(face, panel);

  // 方向盤：往駕駛傾斜，跟著轉向轉
  const column = new THREE.Group();
  column.position.set(0.2, 0.845, -0.36);
  column.rotation.z = 0.36;
  const wheel = new THREE.Group();
  column.add(wheel);
  const spoke = (a, r = 0.165) => rod([0.02, 0, 0], [0.004, Math.sin(a) * r, Math.cos(a) * r], 0.012, 6);
  wheel.add(new THREE.Mesh(fuse([[new THREE.TorusGeometry(0.174, 0.0145, 12, 48).rotateY(Math.PI / 2), dark], [at(new THREE.SphereGeometry(0.062, 24, 16), 0.012, -0.006, 0, { s: [0.42, 0.95, 1.15] }), dark], [spoke(0), soft], [spoke(Math.PI), soft], [spoke(-Math.PI / 2), metal], [at(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 20).rotateZ(Math.PI / 2), -0.004, 0, 0), metal]]), finish.trim({ roughness: 0.55 })));
  group.add(column);
  body.add(group);

  const mirrors = [
    new Mirror({ geometry: at(pane(0.245, 0.062, 0.018), 0.2385, 1.333, -0.0035, { rz: -0.1, ry: -0.17 }), eye: V(-1.9, 1.24, 0), fov: 15, aspect: 3.95, size: 144, tilt: -0.035, parent: body, frame: group }),
    new Mirror({ geometry: at(pane(0.18, 0.098, 0.03), 0.763, 1.02, -0.985), eye: V(0.72, 1.02, -1.02), turn: -0.14, fov: 24, aspect: 1.84, size: 160, tilt: -0.06, parent: body }),
    new Mirror({ geometry: at(pane(0.18, 0.098, 0.03), 0.763, 1.02, 0.985), eye: V(0.72, 1.02, 1.02), turn: 0.14, fov: 24, aspect: 1.84, size: 160, tilt: -0.06, parent: body }),
  ];
  return {
    group, mirrors,
    update(state, car, dt) {
      wheel.rotation.x += (-car.steer * 6.5 - wheel.rotation.x) * (dt ? 1 - Math.exp(-dt * 14) : 1);
      cluster.update(state);
      screen.update({ fare: state.fare, note: state.note, road: state.road });
    },
  };
}

function motoCockpit(front, lean) {
  const group = new THREE.Group();
  const [dark, metal] = [0x141618, 0xaab0b3];
  // front 群組的原點在龍頭轉軸，零件要扣掉這段距離
  const base = front.position.x;
  group.position.x = -base;
  group.add(new THREE.Mesh(fuse([[at(roundBox(0.13, 0.04, 0.24, 0.018, 3), 0.365, 1.092, 0, { rz: 0.5 }), dark], [at(new THREE.TorusGeometry(0.008, 0.004, 6, 10), 0.36, 1.1, 0.09), metal]]), finish.trim()));
  const cluster = dials(512, 288, 'moto');
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.105).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).rotateZ(0.5), new THREE.MeshBasicMaterial({ map: cluster.texture, toneMapped: false }));
  face.position.set(0.355, 1.1135, 0);
  group.add(face);
  front.add(group);
  const glass = new THREE.Group();
  glass.position.x = -base;
  front.add(glass);
  const mirrors = [-1, 1].map((z) => new Mirror({ geometry: at(pane(0.108, 0.08, 0.036), 0.326, 1.23, z * 0.338), eye: V(0.1, 1.28, z * 0.52), turn: z * 0.1, fov: 26, aspect: 1.4, size: 160, tilt: -0.05, parent: lean, frame: glass }));
  return { group, mirrors, update(state) { cluster.update(state); } };
}

export function createCockpit(kind, model) {
  const { group, mirrors, update } = kind === 'car' ? carCockpit(model.body) : motoCockpit(model.front, model.body);
  group.visible = false;
  let turn = 0;
  let on = false;
  return {
    show(next) {
      if (next === on) return;
      on = next;
      group.visible = on;
      model.inside(on);
    },
    update,
    // 高畫質每幀更新一面；低畫質每三幀更新一面，而且只更新最常看的
    renderMirrors(renderer, scene, rich) {
      turn += 1;
      if (!rich && turn % 3) return;
      const list = rich || kind === 'moto' ? mirrors : mirrors.slice(0, 1);
      const pick = list[(rich ? turn : turn / 3) % list.length];
      const auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      model.inside(false);
      group.visible = false;
      const mine = model.hideInMirror ?? [];
      for (const m of mine) m.visible = false;
      pick.render(renderer, scene);
      for (const m of mine) m.visible = true;
      group.visible = true;
      model.inside(true);
      renderer.shadowMap.autoUpdate = auto;
    },
  };
}
