// 空地看板的樣子：兩根柱子撐一面牌，四種文字。都是通用字樣，沒有電話和真實業者。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { finish, seeded } from './textures.js';
import { BOARD, KIOSK } from './vacant.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const TEXTS = [['#f2c21a', '#b3161b', '售地', '地主自售　免仲介'], ['#f6f4ec', '#14488f', '建地出租', '面寬方正　可分租'], ['#b3161b', '#fff3c4', '吉地出售', '近大馬路　意者洽附近鄰長'], ['#1d6b45', '#fdfdf5', '月租停車', '尚有車位　請勿占用']];
const poster = () => canvasTexture(1024, 1024, (g) => {
  TEXTS.forEach(([paper, ink, big, small], i) => {
    const [x, y] = [(i % 2) * 512, Math.floor(i / 2) * 512];
    g.fillStyle = paper; g.fillRect(x, y, 512, 512);
    g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(x + 14, y + 14, 484, 484);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    // 牌面是橫的，畫的時候先壓扁，貼上去才是正的
    g.save(); g.translate(x + 256, y + 256); g.scale(BOARD.high / BOARD.wide, 1);
    const wide = (512 - 90) / (BOARD.high / BOARD.wide);
    g.font = `900 250px ${FONT}`; g.fillText(big, 0, -60, wide);
    g.font = `700 76px ${FONT}`; g.fillText(small, 0, 160, wide);
    g.restore();
  });
}, false);

// 檳榔攤：鐵皮小屋，正面和兩側是玻璃，屋頂一塊招牌、一圈霓虹燈。正面朝 +x
const NEON = [0x37ff6a, 0xff3b52, 0xffd23a];
const WALLS = 0.72; // 貼圖上面這一段是玻璃屋裡的樣子，下面是招牌
const booth = () => canvasTexture(1024, 512, (g) => {
  const h = 512 * WALLS;
  const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#f4fbf6'); f.addColorStop(0.45, '#cfe3da'); f.addColorStop(1, '#8fa79e');
  g.fillStyle = f; g.fillRect(0, 0, 1024, h);
  // 後面的貨架、冰箱、檯子和日光燈
  const random = seeded(41);
  for (let row = 0; row < 3; row++) { g.fillStyle = '#7c8a86'; g.fillRect(40, 96 + row * 62, 560, 6); for (let x = 46; x < 590; x += 17) { g.fillStyle = ['#c7362f', '#e9e4d4', '#2f5d96', '#d9a53a', '#3b7f58', '#f0efe8'][Math.floor(random() * 6)]; g.fillRect(x, 60 + row * 62, 14, 36); } }
  g.fillStyle = '#e8eeee'; g.fillRect(660, 40, 300, 250); g.fillStyle = '#25454f'; g.fillRect(676, 56, 130, 218); g.fillRect(816, 56, 130, 218);
  for (let row = 0; row < 4; row++) for (let x = 684; x < 936; x += 21) { if (x > 796 && x < 816) continue; g.fillStyle = ['#5fb35a', '#e0cf4e', '#d8605a', '#eef3f4', '#6fb7d6'][Math.floor(random() * 5)]; g.fillRect(x, 70 + row * 52, 13, 38); }
  g.fillStyle = '#5a6a66'; g.fillRect(0, h - 84, 1024, 84); g.fillStyle = '#dfe6e2'; g.fillRect(0, h - 92, 1024, 12);
  g.fillStyle = '#ffffff'; for (const x of [120, 430, 740]) g.fillRect(x, 14, 190, 12);
  g.fillStyle = '#c9252b'; g.font = `900 78px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('包葉　菁仔', 512, h - 40);
  // 窗框
  g.fillStyle = '#9aa4a6'; for (const x of [0, 334, 676, 1012]) g.fillRect(x, 0, 12, h); g.fillRect(0, 0, 1024, 8);
  g.fillStyle = '#0d6b36'; g.fillRect(0, h, 1024, 512 - h);
  g.strokeStyle = '#ffe14a'; g.lineWidth = 8; g.strokeRect(8, h + 8, 1008, 512 - h - 16);
  g.fillStyle = '#ffe14a'; g.font = `900 104px ${FONT}`; g.fillText('檳榔', 200, h + 76); g.fillStyle = '#ffffff'; g.font = `900 72px ${FONT}`; g.fillText('冷飲　礦泉水', 690, h + 76);
}, false);
function kiosk() {
  const [x1, z1] = [KIOSK.deep / 2, KIOSK.wide / 2];
  const block = (w, h, d, x, y, z, c, r = 0.02) => [at(roundBox(w, h, d, r, 1), x, y, z), c];
  const frame = fuse([
    block(KIOSK.deep, 0.3, KIOSK.wide, 0, 0.15, 0, 0x59615f), block(0.08, 2.4, KIOSK.wide, -x1 + 0.04, 1.45, 0, 0xb7c3c4), block(1, 2.4, 0.08, -x1 + 0.5, 1.45, z1 - 0.04, 0xb7c3c4), block(1, 2.4, 0.08, -x1 + 0.5, 1.45, -z1 + 0.04, 0xb7c3c4),
    block(KIOSK.deep + 0.9, 0.14, KIOSK.wide + 0.3, 0.32, 2.72, 0, 0xdfe3e1), block(0.1, 0.86, 3.3, 0.9, 3.28, 0, 0x3a4542),
    block(0.5, 0.06, 1.1, x1 + 0.2, 0.06, 0, 0x8d8f8c), ...[-1, 1].map((k) => [rod([x1 - 0.05, 0.3, k * (z1 - 0.05)], [x1 - 0.05, 2.7, k * (z1 - 0.05)], 0.05, 6), 0xa9b2b4]),
    [at(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 12), x1 + 0.35, 0.45, 1.25), 0xc43c32], [rod([x1 + 0.35, 0, 1.25], [x1 + 0.35, 0.3, 1.25], 0.03, 6), 0x777d7f],
  ]);
  // 玻璃面和招牌用同一張圖
  const pane = (w, h, v0, v1, u0, u1, place) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return place(g); };
  const low = 1 - WALLS;
  const faces = [
    pane(KIOSK.wide - 0.1, 2.35, low, 1, 0, 1, (g) => g.rotateY(Math.PI / 2).translate(x1 - 0.03, 1.48, 0)),
    pane(KIOSK.deep - 1, 2.35, low, 1, 0, 0.33, (g) => g.translate(0.5, 1.48, z1 - 0.03)), pane(KIOSK.deep - 1, 2.35, low, 1, 0.66, 1, (g) => g.rotateY(Math.PI).translate(0.5, 1.48, -z1 + 0.03)),
    pane(3.2, 0.78, 0, low, 0, 1, (g) => g.rotateY(Math.PI / 2).translate(0.96, 3.28, 0)), pane(3.2, 0.78, 0, low, 0, 1, (g) => g.rotateY(-Math.PI / 2).translate(0.84, 3.28, 0)),
  ].map((g) => g.toNonIndexed());
  const face = new THREE.BufferGeometry();
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) face.setAttribute(name, new THREE.Float32BufferAttribute(faces.flatMap((q) => [...q.attributes[name].array]), n));
  // 霓虹燈管：屋簷兩圈、門柱，屋頂一把扇形
  const tube = (a, b, c) => [rod(a, b, 0.028, 5), c];
  const [ex, ez] = [x1 + 0.78, z1 + 0.16];
  const neon = [];
  for (const [y, c] of [[2.66, NEON[0]], [2.78, NEON[1]]]) neon.push(tube([ex, y, -ez], [ex, y, ez], c), tube([-x1, y, ez], [ex, y, ez], c), tube([-x1, y, -ez], [ex, y, -ez], c));
  for (const k of [-1, 1]) neon.push(tube([x1 + 0.02, 0.35, k * (z1 - 0.05)], [x1 + 0.02, 2.6, k * (z1 - 0.05)], NEON[2]));
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; const [c, s] = [Math.cos(a), Math.sin(a)]; neon.push(tube([0.9, 3.78 + s * 0.22, c * 0.22], [0.9, 3.78 + s * 1.05, c * 1.05], NEON[i % 3])); }
  return { frame, face, neon: fuse(neon) };
}

export function vacantShapes() {
  const { wide, high, up } = BOARD;
  const frame = fuse([
    ...[-1, 1].flatMap((k) => [[rod([-0.08, 0, k * wide * 0.36], [-0.08, up + high, k * wide * 0.36], 0.065, 8), 0x8b9295], [rod([-0.08, up * 0.9, k * wide * 0.36], [-1.5, 0, k * wide * 0.36], 0.035, 6), 0x8b9295]]),
    [at(new THREE.BoxGeometry(0.06, high + 0.1, wide + 0.1), -0.02, up + high / 2, 0), 0x6f777a],
  ]);
  const [metal, map] = [finish.trim(), poster()];
  const face = new THREE.MeshLambertMaterial({ map });
  const betel = kiosk();
  const glow = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });
  const shop = [
    { kind: 'betel', part: 'frame', cap: 6, cast: 1, material: metal, geometry: betel.frame },
    { kind: 'betel', part: 'glass', glow: [0xa9aeaa, 0xc4cbc6], cap: 6, cast: 0, material: glow({ map: booth() }), geometry: betel.face },
    { kind: 'betel', part: 'neon', glow: [0x7c7c7a, 0xffffff], cap: 6, cast: 0, material: glow({ vertexColors: true }), geometry: betel.neon },
  ];
  return shop.concat(TEXTS.flatMap((_, i) => {
    const g = new THREE.PlaneGeometry(wide, high).rotateY(Math.PI / 2).translate(0.02, up + high / 2, 0);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / 2);
    return [{ kind: `land${i}`, part: 'frame', cap: 6, cast: 1, material: metal, geometry: frame }, { kind: `land${i}`, part: 'face', cap: 6, cast: 0, material: face, geometry: g }];
  }));
}
