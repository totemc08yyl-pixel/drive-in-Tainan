// 大廟的格局：地圖把整座廟畫成一塊時，不蓋成一個大屋頂，改成前殿、天井、正殿、後殿和兩側廂房。
// 平面安排是示意，範圍不超出地圖上的外框。

const inside = (q, x, y) => { let hit = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > y !== q[j][1] > y && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) hit = !hit; return hit; };

// 外框裡放得下的最大長方形，方向和廟的正面一致。回傳 { a, d, L, W }：中心離 f 中心多遠、長和深
export function roomIn(p, f, n = 32) {
  const q = p.map(([x, y]) => [(x - f.c[0]) * f.u[0] + (y - f.c[1]) * f.u[1], (x - f.c[0]) * f.v[0] + (y - f.c[1]) * f.v[1]]);
  const [x0, x1, y0, y1] = [Math.min(...q.map((a) => a[0])), Math.max(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[1]))];
  const [dx, dy] = [(x1 - x0) / n, (y1 - y0) / n];
  const up = new Array(n).fill(0);
  let best = { area: 0 };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) up[i] = [0.03, 0.97].every((s) => [0.03, 0.97].every((t) => inside(q, x0 + (i + s) * dx, y0 + (j + t) * dy))) ? up[i] + 1 : 0;
    for (let i = 0; i < n; i++) for (let k = i, low = Infinity; k < n && up[k]; k++) {
      low = Math.min(low, up[k]);
      const area = (k - i + 1) * dx * low * dy;
      if (area > best.area) best = { area, a: x0 + ((i + k + 1) / 2) * dx, d: y0 + (j + 1 - low / 2) * dy, L: (k - i + 1) * dx, W: low * dy };
    }
  }
  return best;
}

// 長 L、深 W 的廟，每一座殿放哪裡。front 是正面，turn 是 1 或 -1 時廂房面向中間
export function planOf(L, W) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wing = clamp(L * 0.14, 4.5, 8);
  const front = clamp(W * 0.2, 7, 12);
  const back = W > 42 ? clamp(W * 0.18, 8, 13) : 0;
  const mid = Math.min(L * 0.52, 26);
  const side = (L - mid) / 2;
  const tower = side > 9 ? 6.5 : 0;
  const list = [{ role: 'front', a: 0, d: W / 2 - front / 2, L: mid, W: front, eave: 4.6, name: true, tiers: front > 9 ? 2 : 1 }];
  for (const s of [1, -1]) {
    list.push({ role: 'flank', a: s * (mid / 2 + (side - tower) / 2), d: W / 2 - front / 2 - 0.6, L: side - tower, W: front - 1.2, eave: 3.9 });
    if (tower) list.push({ role: 'tower', a: s * (L / 2 - tower / 2), d: W / 2 - tower / 2, L: tower, W: tower, eave: 4, tiers: 3, hipped: true });
    const long = W - front - back;
    list.push({ role: 'wing', a: s * (L / 2 - wing / 2), d: W / 2 - front - long / 2, L: long, W: wing, eave: 3.6, turn: s });
  }
  // 正殿四周留出天井，後面沒有後殿時靠近後牆
  const room = W - front - back;
  const main = { role: 'main', L: Math.min(L - wing * 2 - 5, 30), W: clamp(room * 0.5, 7, 22), base: 1, eave: 5.8, tiers: 2, hipped: true };
  const yard = room - main.W;
  list.push({ ...main, a: 0, d: W / 2 - front - yard * 0.62 - main.W / 2 });
  if (back) list.push({ role: 'back', a: 0, d: -W / 2 + back / 2, L: Math.min(L * 0.8, 46), W: back, base: 0.8, eave: 6.4, tiers: back > 9 ? 2 : 1 });
  return list;
}
export const fits = (room, area) => room.area > 560 && room.area > area * 0.5 && Math.min(room.L, room.W) > 21;

// kit 是 heritage.js 的零件
export function compound({ p, whole, part, hall, fence, cap, block, area, C, P, add }) {
  const room = roomIn(p, whole);
  if (!fits(room, area)) return false;
  const f = part(whole, room.a, room.d, room.L, room.W);
  cap(p, 0.04, C.stone);
  // 外框比長方形多出來的部分圍矮牆
  const at = ([x, y]) => [(x - f.c[0]) * f.u[0] + (y - f.c[1]) * f.u[1], (x - f.c[0]) * f.v[0] + (y - f.c[1]) * f.v[1]];
  const apart = ([x, y]) => Math.max(Math.abs(x) - f.L / 2, Math.abs(y) - f.W / 2);
  const edges = p.map((a, i) => [a, p[(i + 1) % p.length]]);
  fence(p, 2.4, C.red, (i) => {
    const [m, k] = edges[i].map(at);
    if (apart([(m[0] + k[0]) / 2, (m[1] + k[1]) / 2]) < 1.2) return false;
    // 廟前的廣場只圍矮石欄，從路上看得到正面
    const len = Math.hypot(k[0] - m[0], k[1] - m[1]);
    if (!(Math.min(m[1], k[1]) > f.W / 2 - 1) || Math.abs(k[1] - m[1]) > len * 0.8 || len < 1) return true;
    const u = [(edges[i][1][0] - edges[i][0][0]) / len, (edges[i][1][1] - edges[i][0][1]) / len];
    const g = { c: [(edges[i][0][0] + edges[i][1][0]) / 2, (edges[i][0][1] + edges[i][1][1]) / 2], u, v: [u[1], -u[0]] };
    block(g, 0, -0.15, -0.3, len, 0.16, 0.62, C.stone); block(g, 0, -0.15, 0.6, len, 0.2, 0.14, C.stone);
    const n = Math.max(1, Math.round(len / 2.4));
    for (let s = 0; s <= n; s++) block(g, (s / n - 0.5) * (len - 0.3), -0.15, -0.3, 0.3, 0.3, 1.25, C.stone);
    return false;
  });
  // 前後兩段沒有殿的地方補上牆
  const plan = planOf(f.L, f.W);
  if (!plan.some((h) => h.role === 'back' && h.L > f.L - 1)) block(f, 0, -f.W / 2 + 0.25, -0.3, f.L, 0.5, 3, C.red);
  for (const { turn, a, d, L, W, ...how } of plan) {
    const g = part(f, a, d, L, W);
    hall(turn ? { ...g, u: f.v.map((v) => v * -turn), v: f.u.map((v) => v * -turn) } : g, { out: turn || how.role === 'flank' ? 0.7 : 1.1, ...how });
  }
  // 夜裡照亮正殿和兩側廂房外牆
  const main = plan.find((h) => h.role === 'main');
  for (const [a, d] of [[0, main.d + main.W / 2 + 2.5], [f.L / 2 + 2.5, 0], [-f.L / 2 - 2.5, 0]]) add('flood', P(f, a, d, 0), 0, { rank: 0 });
  return f;
}
