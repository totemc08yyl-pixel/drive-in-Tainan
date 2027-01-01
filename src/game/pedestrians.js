// 行人：在人行道散步，或在斑馬線等車停了再過馬路。只在玩家附近出現。只算狀態，不碰畫面。
// 行人永遠讓車：過馬路前和過到一半都會看車，車子要來就停下或讓開，不會擋住守法的駕駛。
import { overlaps } from './traffic.js';

const WALK = 1.25; // 每秒公尺
const RUN = 3.4;
const ROOM = { length: 0.55, width: 0.55 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const halfOf = (w) => w.lanes * 1.5 + 0.5;

// 紅燈還剩幾秒；不是紅燈回傳 0
function redLeft(g, t) {
  if (g.blink) return 0;
  const phase = (((t - g.offset) % g.cycle) + g.cycle) % g.cycle;
  return phase < g.green + g.yellow + 1.5 ? 0 : g.cycle - phase;
}

export class Pedestrians {
  constructor(net, { count = 30, reach = 130, random = Math.random } = {}) {
    Object.assign(this, { net, count, reach, random, list: [], wait: 0, ids: 0, signalsAt: null, signals: [], last: null, yaw: 0 });
  }

  clear() { this.list = []; this.last = null; }
  clearNear(x, y, r = 8) { this.list = this.list.filter((p) => Math.hypot(p.x - x, p.y - y) > r); this.last = null; }

  // 走在馬路上的人，其他車子看到會停下來
  get onRoad() { return this.list.filter((p) => p.crossing); }

  // solid 用來避開建物
  update(player, clock, dt, { cars = [], path = null, solid }) {
    if (dt <= 0) return;
    if (this.last) this.yaw = wrap(player.heading - this.last) / dt;
    this.last = player.heading;
    if (path !== this.path) { this.path = path; this.pathS = null; }
    if (path) { const at = path.nearest(player.x, player.y, this.pathS); this.pathS = at.s; this.onPath = at.d < 4; }
    this.list = this.list.filter((p) => !p.gone && Math.hypot(p.x - player.x, p.y - player.y) < this.reach + 30);
    if (this.list.length < this.count && (this.wait -= dt) <= 0) { this.wait = 0.08; this.#spawn(player, clock, solid); }
    this.ways = null;
    for (const p of this.list) this.#step(p, player, cars, clock, dt, solid);
  }

  // off：人不會走上去的地方（分隔島）
  #free(x, y, solid) { return !this.off?.(x, y) && !solid.hitBox({ x, y, heading: 0, z: 0 }, 0.8, 0.8); }

  #person(x, y, heading, o) {
    return { id: this.ids++, x, y, z: 0, heading, speed: 0, pace: WALK * (0.85 + this.random() * 0.35), spec: ROOM, look: this.random(), step: this.random() * 6, crossing: false, scared: 0, ...o };
  }

  #spawn(player, clock, solid) {
    const { net } = this;
    const a = player.heading + (this.random() - 0.5) * (this.random() < 0.7 ? 1.8 : 6.28);
    const r = 35 + this.random() * (this.reach - 35);
    const [x, y] = [player.x + Math.cos(a) * r, player.y + Math.sin(a) * r];
    // 一半的人在附近的斑馬線等著過馬路
    if (this.random() < 0.5) {
      if (!this.signalsAt || Math.hypot(player.x - this.signalsAt[0], player.y - this.signalsAt[1]) > 40) {
        this.signalsAt = [player.x, player.y];
        this.signals = net.graph.signals.filter((g) => !g.blink && Math.hypot(g.stop[0] - player.x, g.stop[1] - player.y) < this.reach + 40);
      }
      const near = this.signals.filter((g) => { const d = Math.hypot(g.stop[0] - player.x, g.stop[1] - player.y); return d > 30 && d < this.reach; });
      const g = near[Math.floor(this.random() * near.length)];
      if (!g || this.list.filter((p) => p.g === g).length > 3) return;
      const side = this.random() < 0.5 ? 1 : -1;
      const s = 2 + this.random() * 2.6; // 斑馬線的寬度內
      const [c, n] = [Math.cos(g.facing), Math.sin(g.facing)];
      const at = (d) => [g.stop[0] + c * s - n * d, g.stop[1] + n * s + c * d];
      const edge = g.half + 0.9 + this.random() * 0.6;
      const [from, to] = [at(side * edge), at(-side * edge)];
      // 等的地方不能在別條路上，往外退一步也不行
      if ([at(side * edge), at(side * (edge + 1.2)), at(-side * edge)].some((q) => net.roadGap(...q) < 0.6 || !this.#free(...q, solid))) return;
      this.list.push(this.#person(...from, Math.atan2(to[1] - from[1], to[0] - from[0]), { g, from, to, state: 'wait', need: (edge * 2) / WALK + 3 }));
      return;
    }
    const at = net.locate(x, y, this.random() * 6.28, 0, 45);
    if (!at || at.d > 45) return;
    const p = this.#person(0, 0, 0, { state: 'walk', side: this.random() < 0.5 ? 1 : -1, off: 1.7 + this.random() * 0.7 });
    if (!this.#follow(p, at.id, at.along, solid)) return;
    if (Math.hypot(p.x - player.x, p.y - player.y) < 30) return;
    this.list.push(p);
  }

  // 沿著一段路的路邊走。走得通才回傳 true
  #follow(p, id, along, solid) {
    const { net } = this;
    const e = net.edges[id];
    const w = net.ways[e.way];
    if (net.heightOn(e, along) > 0.3 || w.highway.endsWith('_link')) return false;
    const a = net.xy(e.from);
    const d = (halfOf(w) + p.off) * p.side;
    const [c, s] = [Math.cos(e.angle), Math.sin(e.angle)];
    const spot = (k) => [a[0] + c * k - s * d, a[1] + s * k + c * d];
    // 路口前停步，不會走進橫向的馬路
    const busy = net.meets(e.to).length > 0;
    const end = e.length - (busy ? 9 : 0);
    if (end - along < 2) return false;
    let far = along;
    for (let k = along; k <= end; k += 1.5) { const q = spot(k); if (!this.#free(...q, solid) || net.roadGap(...q) < 0.9) break; far = k; }
    if (far - along < 4) return false;
    if (!p.to) [p.x, p.y] = spot(along); else if (Math.hypot(p.x - spot(along)[0], p.y - spot(along)[1]) > 6) return false;
    Object.assign(p, { edge: id, to: spot(far), from: spot(along), ends: far >= end - 1.5 && !busy });
    p.heading = Math.atan2(p.to[1] - p.y, p.to[0] - p.x);
    return true;
  }

  #next(p, solid) {
    if (p.ends) for (const j of this.net.out[this.net.edges[p.edge].to]) {
      const turn = Math.abs(wrap(this.net.edges[j].angle - this.net.edges[p.edge].angle));
      if (turn < 0.7 && this.#follow(p, j, 0, solid)) return;
    }
    // 走不下去就回頭
    [p.to, p.from] = [p.from, p.to];
    p.ends = false;
    if (Math.hypot(p.to[0] - p.x, p.to[1] - p.y) < 2) p.gone = true;
  }

  // 附近的車接下來幾秒會經過的位置
  #coming(player, cars) {
    if (this.ways) return this.ways;
    this.ways = [];
    for (const o of [player, ...cars]) {
      if (Math.hypot(o.x - player.x, o.y - player.y) > this.reach + 20) continue;
      const v = Math.abs(o.speed);
      const pts = [];
      const still = v < 0.3;
      const far = still ? o.spec.length / 2 + 1.5 : Math.max(7, v * 4.5);
      const front = o.spec.length / 2;
      const add = (x, y, h, d, more = 0) => pts.push({ x, y, h, more, t: Math.max(0, d - front) / Math.max(v, 1.2) });
      if (o === player) {
        // 玩家可能照導航走，也可能照現在的方向盤走
        const way = Math.sign(o.speed) || 1;
        let [x, y, h] = [o.x, o.y, o.heading];
        const bend = v > 0.5 ? Math.max(-0.3, Math.min(0.3, this.yaw / v)) : 0;
        for (let d = 0; d < far; d += 1) { add(x, y, h, d); x += Math.cos(h) * way; y += Math.sin(h) * way; h += bend; }
      }
      const path = o.path ?? (this.onPath ? this.path : null);
      const s = o.path ? o.s : this.pathS;
      if (path) {
        // 轉彎時後輪會往內切，玩家的車要多留一點寬度，剛踏出路緣的人才不會被車側擦到
        const last = path.cum.at(-1) - 0.01;
        const turn = (m) => path.at(Math.max(0.01, Math.min(last, m))).heading;
        const cut = (m) => (o === player ? Math.min(1.3, (Math.abs(wrap(turn(m + 3) - turn(m - 3))) / 6) * o.spec.length ** 2 * 0.5) : 0);
        for (let d = 0; d < far && s + d < last; d += 1) { const q = path.at(Math.max(0.01, s + d)); add(q.x, q.y, q.heading, d, cut(s + d)); }
      }
      this.ways.push({ o, pts, half: o.spec.width / 2 });
    }
    return this.ways;
  }

  // 幾秒後會有車經過這一點；沒有就是 Infinity
  #danger(x, y, player, cars, room = 0.9) {
    let soon = Infinity;
    let from = null;
    for (const { o, pts, half } of this.#coming(player, cars)) {
      if (Math.abs(o.x - x) + Math.abs(o.y - y) > 70) continue;
      const wide = half + room;
      for (const q of pts) if (q.t < soon && Math.abs(q.x - x) < wide + q.more && Math.abs(q.y - y) < wide + q.more && Math.hypot(q.x - x, q.y - y) < wide + q.more) { soon = q.t; from = q; }
    }
    return { soon, from };
  }

  // 在斑馬線上遇到來車：往前或往回，挑比較快離開車道的那一邊，決定了就不改
  #escape(p, player, cars) {
    const on = Math.atan2(p.to[1] - p.y, p.to[0] - p.x);
    const back = Math.atan2(p.from[1] - p.y, p.from[0] - p.x);
    const cost = (h, far) => {
      for (let k = 0.3; k < far + 0.3; k += 0.3) {
        const t = k / RUN;
        const { soon } = this.#danger(p.x + Math.cos(h) * k, p.y + Math.sin(h) * k, player, cars, 0.55);
        if (soon > 4.5) return k;
        if (soon < t + 0.15 && k > 0.6) return 50 + k; // 會迎面撞上
      }
      return far;
    };
    const go = cost(on, Math.hypot(p.to[0] - p.x, p.to[1] - p.y));
    const turn = cost(back, Math.hypot(p.from[0] - p.x, p.from[1] - p.y));
    p.flee = (go + (p.flee === -1 ? 0.8 : 0) <= turn + (p.flee === 1 ? 0.8 : 0)) ? 1 : -1;
    return p.flee === 1 ? on : back;
  }

  #step(p, player, cars, clock, dt, solid) {
    const near = Math.hypot(p.x - player.x, p.y - player.y);
    const watch = p.crossing || p.state === 'wait' || near < 30;
    let speed = 0;
    let way = p.heading;
    p.scared = Math.max(0, p.scared - dt);
    // 被碰到的人跑回路邊，這段時間不再碰撞
    if (p.hurry > 0) {
      p.hurry -= dt;
      const q = p.to && p.from && Math.hypot(p.to[0] - p.x, p.to[1] - p.y) < Math.hypot(p.from[0] - p.x, p.from[1] - p.y) ? p.to : p.from;
      const d = Math.hypot(q[0] - p.x, q[1] - p.y);
      if (d < 0.3 || p.hurry <= 0) { p.gone = p.hurry <= 0 && d > 2; p.hurry = 0; p.to = q; } else { p.heading = Math.atan2(q[1] - p.y, q[0] - p.x); p.speed = RUN; p.x += Math.cos(p.heading) * RUN * dt; p.y += Math.sin(p.heading) * RUN * dt; p.step += RUN * dt; }
      return;
    }
    // 站著休息的人，玩家走遠就離開
    if (p.state === 'rest') { p.speed = 0; if ((p.rest = (p.rest ?? 0) + dt) > 15 && near > 40) p.gone = true; return; }
    if (watch) {
      const here = this.#danger(p.x, p.y, player, cars, 0.55);
      // 車子要開過來了：往旁邊讓開
      if (p.crossing ? here.soon < 3.4 : here.soon < 1.1 && Math.abs(player.speed) > 1) {
        const { from } = here;
        if (p.crossing) { way = this.#escape(p, player, cars); speed = way === null ? 0 : RUN; way ??= p.heading; }
        else {
        const left = -(p.x - from.x) * Math.sin(from.h) + (p.y - from.y) * Math.cos(from.h);
        way = from.h + (left >= 0 ? Math.PI / 2 : -Math.PI / 2);
        // 等著過馬路的人一定往人行道退
        if (p.state === 'wait') way = Math.atan2(p.from[1] - p.to[1], p.from[0] - p.to[0]);
        speed = p.state === 'wait' && Math.hypot(p.from[0] - p.x, p.from[1] - p.y) > 1.2 ? 0 : RUN;
        p.scared = 0.4;
        }
      } else p.flee = 0;
    }
    if (!speed && !p.scared) {
      if (p.state === 'wait') {
        const left = redLeft(p.g, clock);
        const d = Math.hypot(p.to[0] - p.x, p.to[1] - p.y);
        let ok = left > p.need && Math.hypot(p.from[0] - p.x, p.from[1] - p.y) < 0.5;
        for (let k = 0; ok && k < d; k += 1.2) {
          const t = k / p.pace;
          const q = this.#danger(p.x + ((p.to[0] - p.x) * k) / d, p.y + ((p.to[1] - p.y) * k) / d, player, cars, 1);
          if (t < 6 && Math.abs(q.soon - t) < 3.2) ok = false;
        }
        if (ok && (p.patience = (p.patience ?? this.random()) - dt) <= 0) Object.assign(p, { state: 'cross', crossing: true, since: 0 });
      }
      const astray = p.state === 'wait' ? Math.hypot(p.from[0] - p.x, p.from[1] - p.y) : 0;
      if (astray > 0.3) { way = Math.atan2(p.from[1] - p.y, p.from[0] - p.x); speed = p.pace; }
      if (p.state !== 'wait') {
        const [dx, dy] = [p.to[0] - p.x, p.to[1] - p.y];
        const d = Math.hypot(dx, dy);
        way = Math.atan2(dy, dx);
        speed = p.pace;
        if (p.state === 'cross') {
          p.since += dt;
          // 快變綠燈了就走快一點
          if (redLeft(p.g, clock) < d / p.pace + 1) speed = Math.max(speed, 2.6);
          // 前面兩步有車要過或停著車，先站住
          for (const k of [0.6, 1.2, 1.8, 2.4]) if (k < d + 0.5 && this.#danger(p.x + Math.cos(way) * k, p.y + Math.sin(way) * k, player, cars, 0.85).soon < 2.4 + k) speed = 0;
        }
        if (d < 0.25) { this.#arrive(p, solid); return; }
      }
    }
    p.speed = speed;
    if (speed) {
      const closer = (o, x, y) => Math.hypot(o.x - x, o.y - y) < Math.hypot(o.x - p.x, o.y - p.y);
      const [x, y] = [p.x + Math.cos(way) * speed * dt, p.y + Math.sin(way) * speed * dt];
      const body = { x, y, heading: way };
      const blocked = [player, ...cars].some((o) => Math.abs(o.x - x) + Math.abs(o.y - y) < 9 && overlaps(body, 0.5, 0.5, o, o.spec.length + 0.3, o.spec.width + 0.5) && closer(o, x, y));
      if (blocked || (p.scared && !this.#free(x, y, solid))) { p.speed = 0; p.stuck = (p.stuck ?? 0) + dt; } else { p.x = x; p.y = y; p.stuck = 0; }
    }
    p.step += p.speed * dt;
    p.heading += wrap(way - p.heading) * Math.min(1, dt * 7);
    // 散步的人被車擋住太久就離開
    if (!p.crossing && p.stuck > 12) p.gone = true;
  }

  // 過完馬路：沿著路邊走開
  #arrive(p, solid) {
    if (p.state === 'walk') { this.#next(p, solid); return; }
    p.crossing = false;
    const at = this.net.locate(p.x, p.y, p.g.facing + (this.random() < 0.5 ? 0 : Math.PI), 0, 12);
    const e = at && this.net.edges[at.id];
    Object.assign(p, { state: 'walk', g: null, off: 1.7 + this.random() * 0.7 });
    if (e) { const a = this.net.xy(e.from); p.side = -(p.x - a[0]) * Math.sin(e.angle) + (p.y - a[1]) * Math.cos(e.angle) > 0 ? 1 : -1; }
    if (!e || !this.#follow(p, at.id, at.along, solid)) { p.to = [p.x, p.y]; p.from = [p.x - Math.cos(p.heading) * 0.1, p.y]; p.state = 'rest'; }
  }

  bump(p) { p.hurry = 5; p.crossing = false; }

  // 玩家的碰撞檢查，介面和 Obstacles 相同
  hitBox(pose, length, width) {
    for (const p of this.list) if (!p.hurry && Math.abs(p.x - pose.x) + Math.abs(p.y - pose.y) < 9 && Math.abs(pose.z ?? 0) < 2 && overlaps(pose, length, width, p, ROOM.length, ROOM.width)) return { kind: 'person', person: p };
    return null;
  }
}
