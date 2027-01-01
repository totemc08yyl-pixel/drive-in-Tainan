// 少量車流：沿車道行駛、守速限、停紅燈、跟車保持距離，不超車。只在玩家附近出現。只算狀態，不碰畫面。
import { capAhead } from './autopilot.js';
import { BUS, DWELL_S } from './buses.js';
import { CAR, MOTO } from './physics.js';
import { RANK } from './roadnet.js';
import { lightAt } from './signals.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ROUTE_M = 700; // 一次先排多長的路
const NEAR_M = 170; // 車頭方向不在比這更近的地方憑空出現
const BEHIND_M = 80;
const SCAN = 1.5;

// 兩個矩形是否重疊
export function overlaps(a, al, aw, b, bl, bw) {
  const axes = [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2];
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  return axes.every((t) => {
    const reach = (h, l, w) => Math.abs(Math.cos(t - h)) * (l / 2) + Math.abs(Math.sin(t - h)) * (w / 2);
    return Math.abs(dx * Math.cos(t) + dy * Math.sin(t)) < reach(a.heading, al, aw) + reach(b.heading, bl, bw);
  });
}

// 沿路徑往前看，最近的車離多遠（保險桿到車身），以及它同方向的速度
export function gapAhead(path, s, me, others, reach, margin = 0.5) {
  const end = path.cum.at(-1) - 0.01;
  const close = others.filter((o) => o !== me && Math.abs(o.x - me.x) + Math.abs(o.y - me.y) < reach * 1.5 && Math.abs((o.z ?? 0) - (me.z ?? 0)) < 2.5);
  if (!close.length) return null;
  const front = me.spec.length / 2;
  for (let d = front; d <= reach && s + d < end; d += SCAN) {
    const p = path.at(s + d);
    // 用一小段車身寬的方塊沿路徑掃過去
    for (const o of close) {
      if (Math.abs(o.x - p.x) + Math.abs(o.y - p.y) > Math.max(9, o.spec.length + 4) || !overlaps(p, SCAN, me.spec.width + margin, o, o.spec.length, o.spec.width)) continue;
      // 後面的車不算
      if ((o.x - me.x) * Math.cos(me.heading) + (o.y - me.y) * Math.sin(me.heading) < 0) continue;
      return { gap: Math.max(0, d - front - SCAN / 2), speed: o.speed * Math.cos(o.heading - p.heading), other: o };
    }
  }
  return null;
}

export class Traffic {
  constructor(net, { count = 15, reach = 330, random = Math.random, stops = null, buses = 2 } = {}) {
    // stops 是公車站牌；有給的話，車流裡會有幾輛公車
    Object.assign(this, { net, count, reach, random, stops, buses, cars: [], wait: 0, ids: 0 });
  }

  clear() { this.cars = []; }
  // 玩家被放到新位置時，把那裡的車移開
  clearNear(x, y, r = 14) { this.cars = this.cars.filter((c) => Math.hypot(c.x - x, c.y - y) > r); }

  #fits(e, bus = false) {
    const w = this.net.ways[e.way];
    // 公車只走大一點的路
    if (bus && (RANK[w.highway.replace('_link', '')] < 3 || w.widthM < 7)) return false;
    // 單線雙向的巷子會車困難，車流不走
    return this.net.routable(e) && RANK[w.highway.replace('_link', '')] >= 2 && !(w.lanes === 1 && !w.oneway);
  }

  // 沿著道路隨機往前排路線。多車道道路上，外側車道不左轉、內側車道只直行
  #wander(list, metres, lane, bus = false) {
    const { net } = this;
    let left = metres;
    while (left > 0) {
      const e = net.edges[list.at(-1)];
      const w = net.ways[e.way];
      const own = w.oneway ? w.lanes : e.forward ? w.forward : w.lanes - w.forward;
      const all = net.out[e.to].filter((j) => {
        const b = net.edges[j];
        const turn = wrap(b.angle - e.angle);
        return this.#fits(b, bus) && net.allowed(e, b) && Math.abs(turn) < 1.9 && !(turn > 0.6 && own > 1) && !list.includes(j);
      }).map((j) => { const turn = Math.abs(wrap(net.edges[j].angle - e.angle)); return { j, turn, k: (turn < 0.6 ? 5 : 1) * (net.edges[j].way === e.way ? 2 : 1) }; });
      const straight = lane && own > 1 ? all.filter((o) => o.turn < 0.6) : all;
      const options = straight.length ? straight : all;
      if (!options.length) return list;
      let pick = this.random() * options.reduce((sum, o) => sum + o.k, 0);
      const { j } = options.find((o) => (pick -= o.k) <= 0) ?? options[0];
      list.push(j);
      left -= net.edges[j].length;
    }
    return list;
  }

  #route(car, list, x, y) {
    const leg = this.net.assemble(list);
    const path = leg.track.lanePath(car.lane);
    const { s, d } = path.nearest(x, y);
    if (car.path && d > 1) return false; // 接不順就不換
    Object.assign(car, { list, leg, path, s, gate: null });
    if (car.bus) car.visits = this.stops.along(path, leg).filter((v) => !car.served.has(v.stop) && v.s > s + 12);
    return true;
  }

  #spawn(player, clock) {
    const { net } = this;
    const ahead = this.random() < 0.75;
    const a = player.heading + (ahead ? (this.random() - 0.5) * 2 : this.random() * Math.PI * 2);
    const near = Math.abs(wrap(a - player.heading)) < 1.1 ? NEAR_M : BEHIND_M;
    const r = near + this.random() * (this.reach - 20 - near);
    const at = net.locate(player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, this.random() * Math.PI * 2, 0, 60);
    if (!at || !this.#fits(net.edges[at.id])) return;
    const bus = this.stops && this.cars.filter((c) => c.bus).length < this.buses && this.random() < 0.4 && this.#fits(net.edges[at.id], true);
    const moto = !bus && this.random() < 0.4;
    const p = net.xy(net.edges[at.id].from);
    const e = net.edges[at.id];
    const [x, y] = [p[0] + Math.cos(e.angle) * at.along, p[1] + Math.sin(e.angle) * at.along];
    const car = { id: this.ids++, moto, spec: bus ? BUS : moto ? MOTO : CAR, lane: !bus && !moto && this.random() < 0.5 ? 1 : 0, color: this.random(), speed: 0, stuck: 0, side: null, braking: false, why: null, look: 0, hold: false, ...(bus ? { bus: true, served: new Set(), dwell: 0, out: 0 } : {}) };
    if (!this.#route(car, this.#wander([at.id], ROUTE_M, car.lane, bus), x, y)) return;
    if (bus) {
      // 只在真的有公車站的路上出現；路線號碼用前方那一站的真實路線
      const first = car.visits.find((v) => v.stop.r.length);
      if (!first) return;
      car.route = this.stops.routes[first.stop.r[Math.floor(this.random() * first.stop.r.length)]];
    }
    const here = car.path.toRoute(car.s);
    // 不在路口裡或停止線前後出現
    if (car.path.cum.at(-1) - car.s < 80 || car.leg.spans.some((j) => here > j.nearM - 12 && here < j.farM + 8)) return;
    // 紅燈前煞不住的位置也不要
    const light = car.leg.signals.find((g) => g.stopM > here);
    if (light && light.stopM - here < 45 && lightAt(light, clock) !== 'green') return;
    this.#pose(car, true);
    if (Math.hypot(car.x - player.x, car.y - player.y) < near - 10 || this.cars.some((o) => Math.hypot(o.x - car.x, o.y - car.y) < (bus || o.bus ? 22 : 16))) return;
    car.speed = car.leg.track.segmentAt(here).maxspeed.value / 3.6 * 0.6;
    this.cars.push(car);
  }

  // 前輪沿軌跡走，後輪跟著被拖過去，轉彎時車身自然轉向
  #pose(car, fresh = false) {
    const { path, spec } = car;
    const end = path.cum.at(-1) - 0.01;
    const half = spec.wheelbase / 2;
    let [fx, fy] = [0, 0];
    for (const d of [-3, -1.5, 0, 1.5, 3]) { const p = path.at(Math.max(0.01, Math.min(end, car.s + half + d))); fx += p.x / 5; fy += p.y / 5; }
    if (fresh) { const h = path.at(car.s).heading; car.rear = [fx - Math.cos(h) * spec.wheelbase, fy - Math.sin(h) * spec.wheelbase]; }
    const [dx, dy] = [fx - car.rear[0], fy - car.rear[1]];
    const n = Math.hypot(dx, dy) || 1;
    const next = { rear: [fx - (dx / n) * spec.wheelbase, fy - (dy / n) * spec.wheelbase], heading: Math.atan2(dy, dx) };
    Object.assign(car, next, { x: (fx + next.rear[0]) / 2, y: (fy + next.rear[1]) / 2, z: car.leg.track.at(path.toRoute(car.s)).z ?? 0 });
  }

  // path 是玩家導航路線的行車軌跡，side 是玩家的方向燈（都可以不給）
  update(player, clock, dt, { path = null, side = null, people = [], gates = null } = {}) {
    this.gates = gates; // 給一輛車，回傳它前方放下的平交道柵欄
    this.playerSide = side;
    this.people = people; // 正在過馬路的行人，車子會停下來讓
    if (dt <= 0) return;
    if (path !== this.playerPath) { this.playerPath = path; this.playerS = null; }
    if (path) { const at = path.nearest(player.x, player.y, this.playerS); this.playerS = at.s; if (at.d > 6) this.playerS = path.nearest(player.x, player.y).s; }
    this.cars = this.cars.filter((c) => !c.gone && Math.hypot(c.x - player.x, c.y - player.y) < this.reach + 40);
    if (this.cars.length < this.count && (this.wait -= dt) <= 0) { this.wait = 0.15; this.#spawn(player, clock); }
    const all = [...this.cars, player];
    for (const c of this.cars) this.#drive(c, all, player, clock, dt);
  }

  #drive(car, all, player, clock, dt) {
    const { path, leg, spec } = car;
    const end = path.cum.at(-1);
    const here = path.toRoute(car.s);
    // 快到排好的路尾時往下接
    if (end - car.s < 140 && !car.last) {
      const i = Math.max(0, leg.track.cum.findIndex((c) => c > here) - 1);
      const list = car.list.slice(Math.max(0, i - 2));
      const before = list.length;
      this.#wander(list, ROUTE_M, car.lane, car.bus);
      if (list.length === before || !this.#route(car, list, path.at(car.s).x, path.at(car.s).y)) car.last = true;
      return;
    }
    if (end - car.s < 8) { car.gone = true; return; }

    const v = car.speed;
    const top = capAhead(path, leg.track, car.s) * (car.moto ? 0.96 : 0.9);
    let push = 1.8 * (1 - (v / Math.max(0.5, top)) ** 4);
    let why = null;
    // 和前方障礙物保持距離（IDM 跟車模型）
    const keep = (gap, speed) => { const want = 2 + v * 1.2 + (v * Math.max(-2, v - speed)) / 4.2; return 1.8 * (1 - (v / Math.max(0.5, top)) ** 4 - (Math.max(1, want) / Math.max(0.3, gap)) ** 2); };
    const g = leg.signals.find((x) => x.stopM > here + spec.length / 2 - 0.3);
    if (g && g.stopM - here < 60) {
      const room = g.stopM - here - spec.length / 2;
      const light = lightAt(g, clock);
      if (light === 'red' || (light === 'yellow' && room > (v * v) / 7)) { const a = keep(room + 1.2, 0); if (a < push) { push = a; why = 'light'; } }
    }
    const front = gapAhead(path, car.s, car, this.people.length || this.gates ? [...all, ...this.people, ...(this.gates?.(car) ?? [])] : all, Math.min(42, 10 + v * 3));
    if (front) { const a = keep(front.gap, Math.max(0, front.speed)); if (a < push) { push = a; why = Math.cos(front.other.heading - car.heading) > 0.4 ? 'follow' : 'yield'; } }
    // 公車靠站：停好、開門等幾秒再走
    const visit = car.bus ? car.visits[0] : null;
    if (car.out > 0) car.out -= dt;
    if (visit && visit.s - car.s < 60) {
      const gap = visit.s - car.s;
      if (gap < 2.5 && v < 0.3) { car.dwell += dt; push = -3; why = 'stop'; } else { const a = keep(gap + 0.6, 0); if (a < push) { push = a; if (gap < 4) why = 'stop'; } }
      if (car.dwell > DWELL_S || gap < -3) { car.served.add(visit.stop); car.visits.shift(); car.dwell = 0; car.out = 3; }
    }
    // 玩家打燈要切過來，而且車身在前面，就讓他先走
    if (this.playerSide && Math.cos(player.heading - car.heading) > 0.8 && Math.abs((player.z ?? 0) - car.z) < 2.5) {
      const [dx, dy] = [player.x - car.x, player.y - car.y];
      const along = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
      const left = -dx * Math.sin(car.heading) + dy * Math.cos(car.heading);
      if (along > 0 && along < 14 && Math.abs(left) < 4.5 && Math.sign(left) === (this.playerSide === 'left' ? -1 : 1)) { const a = keep(Math.max(0.5, along - (spec.length + player.spec.length) / 2), Math.max(0, player.speed)); if (a < push) { push = a; why = 'follow'; } }
    }
    // 進路口前先看有沒有要讓的車；要讓就停在路口外，不停在路口中間
    const j = leg.spans.find((x) => x.nearM > here + spec.length / 2 - 0.5);
    const room = j ? j.nearM - here - spec.length / 2 : Infinity;
    if (room < 8 + (v * v) / 4) {
      if ((car.look -= dt) <= 0 || car.gate?.j !== j) { car.look = 0.1; car.hold = this.#mustWait(car, j, room, all, player); }
      if (car.hold && room > (v * v) / 14 - 0.5) { const a = keep(room + 1.2, 0); if (a < push) { push = a; why = 'gate'; } }
    } else car.hold = false;
    car.why = why;
    push = Math.max(-7, push);
    car.speed = Math.max(0, v + push * dt);
    if (car.speed < 0.05 && push < 0) car.speed = 0;
    car.braking = push < -0.6 || car.speed === 0;
    // 卡太久就離開，不會一直擋路
    car.stuck = car.speed < 0.2 && why !== 'light' && why !== 'stop' && !front?.other.barrier ? car.stuck + dt : 0;
    if (car.stuck > (why === 'follow' ? 70 : 15)) { car.gone = true; return; }

    const before = { s: car.s, rear: car.rear, x: car.x, y: car.y, z: car.z, heading: car.heading };
    car.s += car.speed * dt;
    this.#pose(car);
    const bump = (o) => o !== car && Math.abs(car.x - o.x) + Math.abs(car.y - o.y) < 12 + (car.bus || o.bus ? 7 : 0) && Math.abs(car.z - (o.z ?? 0)) < 2 && overlaps(car, spec.length, spec.width, o, o.spec.length, o.spec.width);
    if (all.some(bump) || this.people.some(bump)) Object.assign(car, before, { speed: 0 });
    const turn = leg.steps.find((t) => t.atM > here - 6 && t.atM < here + 32);
    car.side = turn && (turn.type === 'left' || turn.type === 'right') ? turn.type : car.out > 0 ? 'left' : car.bus && car.visits[0]?.s - car.s < 32 ? 'right' : null;
  }

  // 路口裡會不會和別的車搶道，而且該讓對方先走
  #mustWait(car, j, room, all, player) {
    const { path, leg } = car;
    if (car.gate?.j !== j) {
      const pts = [];
      for (let q = car.s; q < path.cum.at(-1) - 0.01 && path.toRoute(q) < j.farM + 3; q += 2) if (path.toRoute(q) > j.nearM - 1) pts.push({ ...path.at(q), q });
      const road = leg.track.segmentAt(Math.max(0, j.nearM - 1));
      const left = leg.steps.some((s) => s.type === 'left' && s.atM > j.nearM - 6 && s.atM < j.farM + 6);
      car.gate = { j, pts, first: RANK[road.highway.replace('_link', '')] * 2 - (left ? 1 : 0) };
    }
    const { pts, first } = car.gate;
    if (!pts.length) return false;
    const mid = pts[pts.length >> 1];
    for (const o of all) {
      if (o === car || Math.abs((o.z ?? 0) - car.z) > 2.5 || Math.hypot(o.x - mid.x, o.y - mid.y) > 55 || Math.cos(o.heading - car.heading) > 0.7) continue;
      if (Math.abs(o.speed) < 0.5 && (o === player || o.why === 'light' || o.why === 'gate' || o.why === 'stop')) continue; // 對方也停著等
      for (const { x, y, d } of this.#comingWay(o, player)) {
        const near = (o.spec.width + car.spec.width) / 2 + 0.7;
        const hit = pts.find((p) => Math.hypot(p.x - x, p.y - y) < near);
        if (!hit) continue;
        const theirs = Math.max(0, d - (o.bus ? 7 : 4)) / Math.max(Math.abs(o.speed), 1.5);
        const mine = (room + hit.q - pts[0].q + (car.bus ? 10 : 4)) / Math.max(car.speed, car.bus ? 3 : 4);
        const ahead = o === player || d < 14 || (o.gate && (o.gate.first > first || (o.gate.first === first && o.id < car.id)));
        if (ahead && o.why !== 'light' && theirs < mine + 1.5) return true;
        break;
      }
    }
    return false;
  }

  // 對方接下來會經過的位置。玩家用目前方向推，有導航路線時也看路線
  * #comingWay(o, player) {
    const far = Math.max(12, Math.abs(o.speed) * 5);
    if (o === player) {
      const way = Math.sign(o.speed) || 1;
      for (let d = 0; d < far; d += 2) yield { x: o.x + Math.cos(o.heading) * d * way, y: o.y + Math.sin(o.heading) * d * way, d };
    }
    const path = o.path ?? this.playerPath;
    if (!path) return;
    const s = o.path ? o.s : this.playerS;
    for (let d = 0; d < far && s + d < path.cum.at(-1) - 0.01; d += 2) { const p = path.at(Math.max(0.01, s + d)); yield { x: p.x, y: p.y, d }; }
  }

  // 玩家的碰撞檢查，介面和 Obstacles 相同
  hitBox(pose, length, width) {
    for (const c of this.cars) {
      if (Math.abs(c.x - pose.x) + Math.abs(c.y - pose.y) > (c.bus ? 19 : 12) || Math.abs(c.z - (pose.z ?? 0)) > 2) continue;
      if (overlaps(pose, length, width, c, c.spec.length, c.spec.width)) return { kind: c.bus ? 'bus' : c.moto ? 'moto' : 'car' };
    }
    return null;
  }
}
