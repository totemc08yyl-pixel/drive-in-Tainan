// 號誌的外觀：燈桿、橫臂、燈箱、停止線與行穿線。位置是依路口推算的，實際桿位可能不同。
import * as THREE from 'three';
import { Solid, to3 } from './geometry.js';
import { box } from './journey.js';
import { lightAt } from './signals.js';
import { finish } from './textures.js';

const OFF = { red: 0x3a1210, yellow: 0x3a2c0c, green: 0x0d3320 };
const ON = { red: 0xff2b1c, yellow: 0xffc21a, green: 0x1dff8a };
const ORDER = ['red', 'yellow', 'green']; // 台灣橫式號誌，駕駛看過去由左到右
const LAMP_H = 5.35;

const metal = finish.add(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45 }), 0.7);
const grey = new THREE.Color(0x8b9396);
const black = new THREE.Color(0x1c2123);
const bulb = new THREE.CircleGeometry(0.25, 20);

// white 是這個分塊的白色標線；回傳依時間更新燈號的函式
export function addSignals(group, signals, origin, white) {
  if (!signals.length) return () => {};
  const solid = new Solid(origin, metal);
  for (const g of signals) {
    const u = [Math.cos(g.facing), Math.sin(g.facing)];
    solid.prism(box(g.pole, u, 0.11, 0.11), 0, 5.95, grey);
    const reach = [g.head[0] - g.pole[0], g.head[1] - g.pole[1]];
    const len = Math.hypot(...reach);
    solid.prism(box([g.pole[0] + reach[0] / 2, g.pole[1] + reach[1] / 2], reach.map((v) => v / len), len / 2 + 0.6, 0.07), 5.72, 5.86, grey);
    solid.prism(box([g.head[0] - u[0] * 0.2, g.head[1] - u[1] * 0.2], u, 0.12, 0.92), LAMP_H - 0.34, LAMP_H + 0.34, black);

    // 停止線只畫在自己這一側；行穿線橫跨整條路
    const at = (s, d) => [g.stop[0] + u[0] * s - u[1] * d, g.stop[1] + u[1] * s + u[0] * d];
    white.ribbon([at(0.2, g.lo - 0.3), at(0.2, g.hi - 0.1)], 0.2);
    if (g.back > 6) for (let d = -g.half + 0.5; d < g.half - 0.2; d += 0.8) white.ribbon([at(1.8, d), at(4.8, d)], 0.2);
  }
  group.add(solid.mesh());

  const lamps = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({ toneMapped: false }), signals.length * 3);
  lamps.frustumCulled = false;
  lamps.position.set(...to3(...origin));
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  signals.forEach((g, i) => {
    const [ux, uy] = [Math.cos(g.facing), Math.sin(g.facing)];
    ORDER.forEach((_, k) => {
      const side = (1 - k) * 0.58;
      pose.position.set(...to3(g.head[0] - origin[0] - ux * 0.34 - uy * side, g.head[1] - origin[1] - uy * 0.34 + ux * side, LAMP_H));
      pose.rotation.y = Math.atan2(-ux, uy);
      pose.updateMatrix();
      lamps.setMatrixAt(i * 3 + k, pose.matrix);
    });
  });
  group.add(lamps);

  const shown = [];
  return (t) => {
    let dirty = false;
    signals.forEach((g, i) => {
      let light = lightAt(g, t);
      if (light === 'blink') light = t % 1 < 0.5 ? 'yellow' : 'off';
      if (shown[i] === light) return;
      shown[i] = light;
      dirty = true;
      ORDER.forEach((name, k) => lamps.setColorAt(i * 3 + k, color.setHex(name === light ? ON[name] : OFF[name]).multiplyScalar(name === light ? Math.max(1, finish.glow() * 0.6) : 1)));
    });
    if (dirty) lamps.instanceColor.needsUpdate = true;
  };
}
