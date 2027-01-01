// 空地看板的樣子：兩根柱子撐一面牌，四種文字。都是通用字樣，沒有電話和真實業者。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod } from './shapes.js';
import { finish } from './textures.js';
import { BOARD } from './vacant.js';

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

export function vacantShapes() {
  const { wide, high, up } = BOARD;
  const frame = fuse([
    ...[-1, 1].flatMap((k) => [[rod([-0.08, 0, k * wide * 0.36], [-0.08, up + high, k * wide * 0.36], 0.065, 8), 0x8b9295], [rod([-0.08, up * 0.9, k * wide * 0.36], [-1.5, 0, k * wide * 0.36], 0.035, 6), 0x8b9295]]),
    [at(new THREE.BoxGeometry(0.06, high + 0.1, wide + 0.1), -0.02, up + high / 2, 0), 0x6f777a],
  ]);
  const [metal, map] = [finish.trim(), poster()];
  const face = new THREE.MeshLambertMaterial({ map });
  return TEXTS.flatMap((_, i) => {
    const g = new THREE.PlaneGeometry(wide, high).rotateY(Math.PI / 2).translate(0.02, up + high / 2, 0);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / 2);
    return [{ kind: `land${i}`, part: 'frame', cap: 6, cast: 1, material: metal, geometry: frame }, { kind: `land${i}`, part: 'face', cap: 6, cast: 0, material: face, geometry: g }];
  });
}
