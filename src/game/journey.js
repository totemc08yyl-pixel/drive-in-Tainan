// 路線 A 全程的共用設定：起點、終點，以及哪些東西會擋車。畫面和自動測試都用這一份。
import { elevated } from './elevated.js';

// 練習用的起點，公尺數是沿路線的距離
export const STARTS = [
  { label: '嘉藥校門（全程）', atM: 3 },
  { label: '大同路二段，進市區前', atM: 4850 },
  { label: '東門圓環前', atM: 7560 },
  { label: '火車站前 500 公尺', atM: 8240 },
];
export const FINISH_BEFORE_M = 14;
export const STATION_ID = 'relation/6477070';
export const CANOPY_ID = 'relation/6477069';

export const placed = (b) => (b.shift ? b.points.map((p) => [p[0] + b.shift[0], p[1] + b.shift[1]]) : b.points);
// 罩棚（building=roof）下方是空的，不擋車
export const isSolid = (b) => b.kind !== 'roof';

export const box = (c, u, hx, hy) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [c[0] + u[0] * hx * i - u[1] * hy * j, c[1] + u[1] * hx * i + u[0] * hy * j]);

// 校門：兩支門柱和兩側矮牆。用來定位起點，外觀是示意
export const gateParts = (track) => gateAt(track.at(0.01));
export function gateAt(p) {
  const u = [Math.cos(p.heading), Math.sin(p.heading)];
  const at = (side) => [p.x - u[1] * side, p.y + u[0] * side];
  return {
    ...p,
    pillars: [4.2, -4.2].map((d) => box(at(d), u, 0.5, 0.5)),
    walls: [8.2, -8.2].map((d) => box(at(d), u, 0.2, 3.5)),
  };
}

export function buildSolids(track, around, filler, signals = []) {
  const solids = [];
  for (const b of around.buildings) if (isSolid(b)) solids.push({ points: placed(b).slice(0, -1), info: { kind: 'building', name: b.name } });
  for (const b of filler.buildings) solids.push({ points: b.points, info: { kind: 'filler' } });
  const gate = gateParts(track);
  for (const points of [...gate.pillars, ...gate.walls]) solids.push({ points, info: { kind: 'gate' } });
  for (const g of signals) solids.push({ points: box(g.pole, [1, 0], 0.13, 0.13), info: { kind: 'pole' } });
  const bridges = elevated(around.roads, track);
  for (const points of bridges.solids) solids.push({ points, info: { kind: 'bridge' } });
  return { solids, bridges };
}
