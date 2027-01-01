// 車流裡的機車騎士：外套、安全帽、後座乘客、外送箱，下雨時穿的雨衣。由車子的亂數 color（0 到 1）決定，同一台永遠一樣。
// 只影響外觀；長寬和碰撞範圍不變。箱子和衣服都沒有品牌。
import { at, loft, riderShape, roundBox } from './shapes.js';

const COATS = [0x4a5561, 0x2b3038, 0x8c3b34, 0x3f6b8a, 0xd8d4c8, 0x5d7a56, 0xc9a24a, 0x7a6a8c];
const HELMETS = [0xeeeeea, 0x1c1f22, 0xb3262a, 0x2f5f9a, 0xe0b020, 0xe39ab0, 0x8d9497];
const CAPES = [0xe2b81c, 0x2f6fb0, 0xc8466e, 0x2f8a63, 0x8f98a0, 0x5b4a8a];
const BOXES = [0xd8701f, 0x2b3034, 0x2f7f6a];
export const MATE = [-0.42, 0.05]; // 後座的人往後、往上多少
const COAT = 0x4a5561;

export function riderLook(color) {
  const r = (k) => (color * k) % 1;
  const pick = (list, k) => list[Math.floor(r(k) * list.length)];
  const mate = r(83) < 0.24;
  return { coat: pick(COATS, 131), helmet: pick(HELMETS, 257), cape: pick(CAPES, 401), box: !mate && r(307) < 0.26 ? pick(BOXES, 547) : null, mate: mate ? { coat: pick(COATS, 613), helmet: pick(HELMETS, 719), cape: pick(CAPES, 829) } : null };
}

// 衣服、安全帽和雨衣是白的，畫的時候再上色
export function riderLayers(detail = 0.6) {
  const r = riderShape({ detail, coat: COAT });
  const split = (parts, coat) => parts.filter(([, c]) => (c === COAT) === coat).map(([g, c]) => [g, coat ? 0xffffff : c]);
  const all = [...r.body, ...r.arms];
  const back = (parts) => parts.map(([g, c]) => [g.clone().translate(MATE[0], MATE[1], 0), c]);
  const hug = r.arms.map(([g, c]) => [g.clone().scale(1, 1, 0.72), c]); // 後座的人扶著前面的人
  const visor = r.visor.map(([g]) => [g, 0x1a2226]);
  const rear = [...r.body, ...hug];
  // 一件式雨衣：從脖子蓋到膝蓋，前面搭在把手上，後面留短才看得到煞車燈
  const n = 20;
  const rings = [[0.62, 0.05, 0.4, 0.34], [0.8, 0.04, 0.41, 0.35], [0.98, 0.04, 0.42, 0.37], [1.12, 0, 0.41, 0.36], [1.24, -0.09, 0.32, 0.32], [1.36, -0.16, 0.2, 0.25], [1.43, -0.17, 0.13, 0.16], [1.48, -0.16, 0.1, 0.11]];
  const cape = loft(rings.map(([y, x, rx, rz], k) => Array.from({ length: n }, (_, i) => { const a = -(i / n) * Math.PI * 2; const fold = 1 + (i % 2 ? 1 : -1) * 0.085 * Math.max(0, 1 - k / 4.5); return [x + Math.cos(a) * rx * fold, y, Math.sin(a) * rz * fold]; })));
  return {
    rest: [...split(all, false), ...visor], coat: split(all, true), helmet: r.helmet,
    mateRest: back([...split(rear, false), ...visor]), mateCoat: back(split(rear, true)),
    cape: [[cape, 0xffffff]],
    box: [[roundBox(0.42, 0.42, 0.44, 0.04, 1).translate(-0.74, 1.09, 0), 0xffffff], [at(roundBox(0.45, 0.05, 0.47, 0.02, 1), -0.74, 1.32, 0), 0xc9ccca], [at(roundBox(0.012, 0.04, 0.34, 0.005, 1), -0.955, 1.12, 0), 0xf4f4ee]],
  };
}
