// 火車：沿真實的鐵軌行駛，只在玩家附近出現。接近平交道時柵欄會放下，前方有車就煞停。只算狀態，不碰畫面。
import { overlaps } from './traffic.js';

export const TRAINS = {
  tra: { cars: 8, length: 20, width: 2.9, speed: 25, wait: [18, 50] },
  hsr: { cars: 10, length: 25, width: 3.35, speed: 70, wait: [15, 45] },
};
const WARN_S = 13; // 火車到之前幾秒放下柵欄
const cellKey = (k, i, j) => (k * 4096 + i + 2048) * 4096 + j + 2048;
const AHEAD = 760; // 從霧外開進來

export class Rail {
  constructor(data, { random = Math.random } = {}) {
    Object.assign(this, { data, random, trains: [], ids: 0, clock: 0 });
    this.runs = data.runs.map((r) => {
      const n = r.p.length / 3;
      const cum = new Float64Array(n);
      for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(r.p[i * 3] - r.p[i * 3 - 3], r.p[i * 3 + 1] - r.p[i * 3 - 2]);
      return { kind: r.k, p: r.p, n, cum, rest: this.random() * 15, gates: [] };
    });
    // 每 200 公尺一格、每條鐵軌分開記，快速找到附近的那幾段
    this.cells = new Map();
    this.runs.forEach((r, k) => { for (let i = 1; i < r.n; i++) { const key = cellKey(k, Math.floor(r.p[i * 3] / 200), Math.floor(r.p[i * 3 + 1] / 200)); if (!this.cells.has(key)) this.cells.set(key, []); this.cells.get(key).push(i); } });
    this.ground = new Set();
    for (const l of data.lines) for (let i = 3; i < l.p.length; i += 3) {
      if (l.p[i + 2] > 2) continue;
      const d = Math.hypot(l.p[i] - l.p[i - 3], l.p[i + 1] - l.p[i - 2]);
      for (let s = 0; s <= d; s += 1) { const [x, y] = [0, 1].map((c) => l.p[i - 3 + c] + ((l.p[i + c] - l.p[i - 3 + c]) * s) / d); this.ground.add(Math.floor(x / 2) * 1e6 + Math.floor(y / 2)); }
    }
    this.gates = data.gates.map((g, id) => ({ ...g, id, shut: 0, closed: false, runs: [] }));
    for (const g of this.gates) {
      if (!g.live) continue;
      for (const [k, r] of this.runs.entries()) {
        if (r.kind !== 'tra') continue;
        const at = this.nearest(k, g.x, g.y, 30);
        if (at && at.d < g.r + 3) { g.runs.push([k, at.s]); r.gates.push([g, at.s]); }
      }
    }
  }

  // 站在鐵軌上（行人不會走進去）
  onTrack(x, y) { const [i, j] = [Math.floor(x / 2), Math.floor(y / 2)]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.ground.has((i + a) * 1e6 + j + b)) return true; return false; }

  at(k, s) {
    const { p, cum, n } = this.runs[k];
    let [lo, hi] = [1, n - 1];
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < s) lo = m + 1; else hi = m; }
    const f = Math.max(0, Math.min(1, (s - cum[lo - 1]) / (cum[lo] - cum[lo - 1] || 1)));
    const [a, b] = [lo * 3 - 3, lo * 3];
    return { x: p[a] + (p[b] - p[a]) * f, y: p[a + 1] + (p[b + 1] - p[a + 1]) * f, z: p[a + 2] < 0 || p[b + 2] < 0 ? -20 : p[a + 2] + (p[b + 2] - p[a + 2]) * f };
  }

  nearest(k, x, y, reach) {
    const { p, cum } = this.runs[k];
    let best = null;
    const c = (v) => Math.floor(v / 200);
    for (let i = c(x - reach - 20); i <= c(x + reach + 20); i++) for (let j = c(y - reach - 20); j <= c(y + reach + 20); j++) for (const m of this.cells.get(cellKey(k, i, j)) ?? []) {
      const [ax, ay, bx, by] = [p[m * 3 - 3], p[m * 3 - 2], p[m * 3], p[m * 3 + 1]];
      const d2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const f = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (d2 || 1)));
      const d = Math.hypot(ax + (bx - ax) * f - x, ay + (by - ay) * f - y);
      if (d <= reach && (!best || d < best.d)) best = { d, s: cum[m - 1] + f * Math.sqrt(d2) };
    }
    return best;
  }

  clear() { this.trains = []; for (const g of this.gates) Object.assign(g, { shut: 0, closed: false }); }

  // cars 是其他車輛
  update(player, dt, cars = []) {
    if (dt <= 0) return;
    this.clock += dt;
    for (const [k, r] of this.runs.entries()) {
      r.rest -= dt;
      if (r.rest > 0 || this.trains.some((t) => t.k === k)) continue;
      const here = this.nearest(k, player.x, player.y, 420);
      if (!here) { r.rest = 2; continue; }
      const spec = TRAINS[r.kind];
      const s = Math.max(0, here.s - AHEAD);
      // 起點在看得到的地方就先不發車（路線的盡頭）
      r.rest = spec.wait[0] + this.random() * (spec.wait[1] - spec.wait[0]);
      if (here.s - s < 500) continue;
      this.trains.push({ id: this.ids++, k, kind: r.kind, spec, s, speed: spec.speed, cars: [] });
    }
    for (const t of this.trains) this.#drive(t, player, cars, dt);
    this.trains = this.trains.filter((t) => !t.gone);
    for (const g of this.gates) {
      if (!g.live) continue;
      g.closed = g.runs.some(([k, s]) => this.trains.some((t) => t.k === k && s - t.s < t.speed * WARN_S + 12 && s - t.s > -t.spec.cars * t.spec.length - 6));
      g.shut = Math.max(0, Math.min(1, g.shut + (g.closed ? dt / 3.5 : -dt / 3)));
    }
  }

  #drive(t, player, cars, dt) {
    const r = this.runs[t.k];
    let room = Infinity;
    if (t.kind === 'tra') {
      for (const [g, s] of r.gates) {
        const d = s - t.s;
        if (d < 0 || d > 420) continue;
        // 平交道上有車，就停在前面
        for (const o of [player, ...cars]) if (Math.abs(o.x - g.x) + Math.abs(o.y - g.y) < 30 && (o.z ?? 0) < 2 && (this.nearest(t.k, o.x, o.y, 12)?.d ?? 99) < 1.6 + o.spec.length / 2) room = Math.min(room, d - 9);
      }
      const me = (player.z ?? 0) < 2 ? this.nearest(t.k, player.x, player.y, 8) : null;
      if (me && me.d < 1.6 + player.spec.length / 2 && me.s > t.s && this.at(t.k, me.s).z < 2) room = Math.min(room, me.s - t.s - 7);
    }
    const need = room === Infinity ? 0 : (t.speed * t.speed) / (2 * Math.max(0.1, room));
    t.braking = need > 0.6 || room < 4;
    if (room < 0.8) t.speed = 0;
    else if (t.braking) t.speed = Math.max(room < 4 ? 0.4 : 0, t.speed - Math.min(12, need * 1.15) * dt); else t.speed = Math.min(t.spec.speed, t.speed + 1.2 * dt);
    t.s += t.speed * dt;
    const { length, width } = t.spec;
    const tail = t.s - t.spec.cars * length;
    if (tail > r.cum.at(-1)) { t.gone = true; return; }
    t.cars = [];
    for (let i = 0; i < t.spec.cars; i++) {
      const front = t.s - i * length;
      if (front > r.cum.at(-1) || front - length < 0) continue;
      const [a, b] = [this.at(t.k, front - length * 0.16), this.at(t.k, front - length * 0.84)];
      if (a.z < -1 || b.z < -1) continue; // 在地下
      t.cars.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, heading: Math.atan2(a.y - b.y, a.x - b.x), tilt: Math.atan2(a.z - b.z, length * 0.68), end: i === 0 ? 1 : i === t.spec.cars - 1 ? -1 : 0, spec: { length: length - 0.5, width }, speed: t.speed });
    }
    const near = this.at(t.k, Math.max(tail, Math.min(t.s, this.nearest(t.k, player.x, player.y, 500)?.s ?? t.s)));
    t.near = near.z < -1 ? Infinity : Math.hypot(near.x - player.x, near.y - player.y);
    const gap = Math.max(0, tail - (this.nearest(t.k, player.x, player.y, 900)?.s ?? -Infinity));
    if (gap > 800 || (!t.cars.length && t.s > 3000 && t.near === Infinity && gap > 400)) t.gone = true;
    if (!this.nearest(t.k, player.x, player.y, 1100)) t.gone = true;
  }

  // 放下的柵欄：只擋往平交道開的方向。給車流和自動駕駛當成前方的障礙物
  barriers(o) {
    const out = [];
    for (const g of this.gates) {
      if (!g.closed || Math.abs(g.x - o.x) + Math.abs(g.y - o.y) > 90) continue;
      for (const way of [1, -1]) {
        const a = way > 0 ? g.a : g.a + Math.PI;
        if (Math.cos(a - o.heading) < 0.5) continue;
        out.push({ barrier: true, x: g.x - Math.cos(a) * g.r, y: g.y - Math.sin(a) * g.r, z: 0, heading: a, speed: 0, spec: { length: 0.6, width: g.h * 2 } });
      }
    }
    return out;
  }

  // 碰撞檢查，介面和 Obstacles 相同
  hitBox(pose, length, width) {
    for (const t of this.trains) for (const c of t.cars) if (Math.abs(c.x - pose.x) + Math.abs(c.y - pose.y) < 24 && Math.abs(c.z - (pose.z ?? 0)) < 3 && overlaps(pose, length, width, c, c.spec.length, c.spec.width)) return { kind: 'train' };
    return null;
  }
}
