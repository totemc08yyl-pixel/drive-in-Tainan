// 台灣馬路的路邊紅線、黃線和「慢」字。位置是依常見規則推出來的，不是實際標線；只影響畫面，不影響判定。
import { cut, lengths, shift } from './geometry.js';
import { pairs } from './tiles.js';

const STEP = 4;
const RED_M = 10; // 停止線前 10 公尺內畫紅線

// 路邊的線：[{ kind: 'red' 或 'yellow', p: 一串點 }]。spots 是乘客上下車的地方，那裡不畫紅線；town 是不是市鎮
export function curbs(roads, signals, spots, town) {
  const lights = signals.filter((g) => !g.blink).map((g) => ({ x: g.stop[0], y: g.stop[1], u: [Math.cos(g.facing), Math.sin(g.facing)], lo: g.lo }));
  const red = (x, y) => lights.some((g) => {
    const [dx, dy] = [x - g.x, y - g.y];
    const along = dx * g.u[0] + dy * g.u[1];
    return along > -RED_M - 1 && along < 0.5 && Math.abs(dy * g.u[0] - dx * g.u[1] - g.lo + 0.4) < 1.2;
  });
  const out = [];
  for (const r of roads) {
    if (!r.c || !r.m || r.z) continue;
    const points = pairs(r.p);
    const cum = lengths(points);
    const edge = r.l * 1.5 + 0.36;
    const plain = r.c === 2 && town ? 'yellow' : null;
    for (const [a, b] of r.m) {
      if (b - a < 6) continue;
      for (const side of [1, -1]) {
        let run = null;
        const n = Math.max(1, Math.round((b - a - 1) / STEP));
        for (let i = 0; i < n; i++) {
          const [s0, s1] = [0, 1].map((k) => a + 0.5 + ((b - a - 1) * (i + k)) / n);
          const piece = shift(cut(points, cum, s0, s1), side * edge);
          const [x, y] = [0, 1].map((c) => (piece[0][c] + piece.at(-1)[c]) / 2);
          const kind = red(x, y) && !spots.some((s) => Math.hypot(s.x - x, s.y - y) < 16) ? 'red' : plain;
          if (kind && run?.kind === kind) run.to = s1; else { run = kind ? { kind, from: s0, to: s1 } : null; if (run) out.push(Object.assign(run, { side, points, cum, edge })); }
        }
      }
    }
  }
  return out.map(({ kind, from, to, side, points, cum, edge }) => ({ kind, p: shift(cut(points, cum, from, to), side * edge) }));
}

// 沒有號誌的路口前寫「慢」。分塊邊界不是路口，要跳過
export function slows(roads, signals, tile) {
  const out = [];
  const border = ([x, y]) => [x, y].some((v) => Math.abs(v / tile - Math.round(v / tile)) * tile < 1.5);
  for (const r of roads) {
    if (!r.c || !r.m || r.z || r.l !== 2 || r.o) continue;
    const points = pairs(r.p);
    const cum = lengths(points);
    for (const [a, b] of r.m) for (const [end, way] of [[b, 1], [a, -1]]) {
      if (b - a < 60) continue;
      const s = end - way * 13;
      const [f, t] = [cut(points, cum, s - 5, s - 4), cut(points, cum, s + 4, s + 5)].map((l) => Math.atan2(l.at(-1)[1] - l[0][1], l.at(-1)[0] - l[0][0]));
      if (Math.cos(f - t) < 0.97) continue; // 彎道上不寫
      const line = cut(points, cum, s - 0.5, s + 0.5);
      const [p, q, e] = [line[0], line.at(-1), cut(points, cum, Math.max(0, end - 0.1), end + 0.1)[0]];
      if (border(e) || signals.some((g) => Math.hypot(g.stop[0] - e[0], g.stop[1] - e[1]) < 35)) continue;
      if (Math.abs(Math.sin(e[0] * 12.9898 + e[1] * 78.233) * 43758.5453) % 1 > 0.28) continue;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const u = [((q[0] - p[0]) / len) * way, ((q[1] - p[1]) / len) * way];
      out.push({ at: [p[0] + u[1] * 1.5, p[1] - u[0] * 1.5], u });
    }
  }
  return out;
}
