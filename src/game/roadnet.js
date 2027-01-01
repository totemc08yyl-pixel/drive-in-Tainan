// 道路網：找出車子在哪條路上、算路，並把算出的路整理成一趟行車路線（leg）。瀏覽器和建置程式共用。
import { buildLegSignals, junctionSpans } from './signals.js';
import { Track } from './track.js';
import { boxOf, Grid } from './grid.js';

const COST = { primary: 1, secondary: 1.1, tertiary: 1.25, unclassified: 1.6, residential: 1.8, living_street: 2.6, service: 9 };
export const RANK = { primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1, service: 0 };
const kind = (h) => h.replace('_link', '');
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const baseName = (name) => name.replace(/[一二三四五六七八九十]段$/, '');
export const widthOf = (lanes) => lanes * 3 + 1;
const CELL = 100;

export class RoadNet {
  // nodes 是 [x, y, x, y, …]；ways 的 p 是節點編號，依可行駛方向排列
  constructor(graph) {
    Object.assign(this, { graph, ways: graph.ways, nodes: graph.nodes, main: graph.main ?? null });
    const count = graph.nodes.length / 2;
    this.edges = [];
    // 長度和角度用到時才算；全市有幾十萬段，每段少存兩個數字差很多
    const net = this;
    this.Edge = class {
      constructor(from, to, way, forward) { this.from = from; this.to = to; this.way = way; this.forward = forward; }
      get length() { return net.dist(this.from, this.to); }
      get angle() { return net.angle(this.from, this.to); }
    };
    // 先數好每個節點有幾段，陣列才不會多佔空間
    const [outs, intos] = [new Uint8Array(count), new Uint8Array(count)];
    for (const w of this.ways) for (let i = 1; i < w.p.length; i++) { outs[w.p[i - 1]]++; intos[w.p[i]]++; if (!w.oneway) { outs[w.p[i]]++; intos[w.p[i - 1]]++; } }
    this.out = Array.from(outs, (n) => new Array(n));
    this.into = Array.from(intos, (n) => new Array(n));
    this.left = [outs, intos];
    this.ways.forEach((w, way) => {
      w.widthM = widthOf(w.lanes);
      for (let i = 1; i < w.p.length; i++) {
        this.#edge(w.p[i - 1], w.p[i], way, true);
        if (!w.oneway) this.#edge(w.p[i], w.p[i - 1], way, false);
      }
    });
    delete this.left;
    this.banned = new Set((graph.banned ?? []).map((b) => b.join()));
    this.only = new Map((graph.only ?? []).map(([a, n, b]) => [`${a},${n}`, b]));
    // 進入號誌路口的有向邊
    this.approach = new Map((graph.signals ?? []).map((g) => [`${g.u}>${g.n}`, g]));
    this.heights = graph.z ?? {};
    this.high = new Grid(40);
    for (const e of this.edges) if (e.forward && (this.heights[e.from] || this.heights[e.to])) this.high.add(boxOf([this.xy(e.from), this.xy(e.to)], this.ways[e.way].widthM / 2 + 2), e);
    this.cells = new Map();
    this.edges.forEach((e, i) => {
      if (!this.routable(e)) return;
      const [a, b] = [this.xy(e.from), this.xy(e.to)];
      const c = (v) => Math.floor(v / CELL);
      for (let x = c(Math.min(a[0], b[0])); x <= c(Math.max(a[0], b[0])); x++) for (let y = c(Math.min(a[1], b[1])); y <= c(Math.max(a[1], b[1])); y++) {
        const k = x * 1e5 + y;
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(i);
      }
    });
  }

  #edge(from, to, way, forward) {
    const [outs, intos] = this.left;
    this.out[from][this.out[from].length - outs[from]--] = this.edges.length;
    this.into[to][this.into[to].length - intos[to]--] = this.edges.length;
    this.edges.push(new this.Edge(from, to, way, forward));
  }

  // 每個節點的路口資料用到時才算，全部先算好會吃掉太多記憶體
  waysAt(n) { return new Set([...this.out[n], ...this.into[n]].map((i) => this.edges[i].way)); }
  degree(n) { return new Set([...this.out[n].map((i) => this.edges[i].to), ...this.into[n].map((i) => this.edges[i].from)]).size; }
  // 從這個節點伸出去的每一段路：半寬和方向
  meets(n) {
    const arm = (e, m) => ({ half: this.ways[e.way].widthM / 2, angle: this.angle(n, m) });
    return [...this.out[n].map((i) => this.edges[i]).filter((e) => e.forward).map((e) => arm(e, e.to)), ...this.into[n].map((i) => this.edges[i]).filter((e) => e.forward).map((e) => arm(e, e.from))];
  }

  xy(n) { return [this.nodes[n * 2], this.nodes[n * 2 + 1]]; }
  dist(a, b) { return Math.hypot(this.nodes[b * 2] - this.nodes[a * 2], this.nodes[b * 2 + 1] - this.nodes[a * 2 + 1]); }
  angle(a, b) { return Math.atan2(this.nodes[b * 2 + 1] - this.nodes[a * 2 + 1], this.nodes[b * 2] - this.nodes[a * 2]); }
  // 只在互相連通的主要道路網裡派車，不會開進出不來的地方
  routable(e) { return !this.main || (this.main[e.from] === '1' && this.main[e.to] === '1'); }

  allowed(a, b) {
    if (b.to === a.from) return false; // 原地迴轉
    // 分隔島尖端的急迴轉，車子轉不過去
    if (a.way !== b.way && Math.abs(wrap(b.angle - a.angle)) > 2.6) return false;
    const must = this.only.get(`${a.way},${a.to}`);
    if (must !== undefined && b.way !== must && b.way !== a.way) return false;
    return !this.banned.has(`${a.way},${a.to},${b.way}`);
  }

  heightOn(e, along) { const [a, b] = [this.heights[e.from] ?? 0, this.heights[e.to] ?? 0]; return a + (b - a) * (along / (e.length || 1)); }

  // 車子腳下的路面高度：不高過目前高度 0.6 公尺的路面中，取最高的一個
  surface(x, y, z = 0) {
    let best = 0;
    for (const e of this.high.near([x, y, x, y])) {
      const a = this.xy(e.from);
      const along = Math.max(0, Math.min(e.length, (x - a[0]) * Math.cos(e.angle) + (y - a[1]) * Math.sin(e.angle)));
      if (Math.hypot(x - a[0] - Math.cos(e.angle) * along, y - a[1] - Math.sin(e.angle) * along) > this.ways[e.way].widthM / 2 + 1.2) continue;
      const h = this.heightOn(e, along);
      if (h > best && h <= z + 0.6) best = h;
    }
    return best;
  }

  // 離這個位置最近、方向和高度最符合車子的有向邊
  locate(x, y, heading, z = 0, reach = 60) {
    let best = null;
    const c = (v) => Math.floor(v / CELL);
    const seen = new Set();
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) for (const id of this.cells.get(i * 1e5 + j) ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const e = this.edges[id];
      const a = this.xy(e.from);
      const along = Math.max(0, Math.min(e.length, (x - a[0]) * Math.cos(e.angle) + (y - a[1]) * Math.sin(e.angle)));
      const d = Math.hypot(x - a[0] - Math.cos(e.angle) * along, y - a[1] - Math.sin(e.angle) * along);
      const turn = heading === undefined ? 0 : 1 - Math.cos(e.angle - heading);
      const gap = Math.abs(this.heightOn(e, along) - z);
      const score = d + turn * 14 + gap * 8;
      if (gap < 2.5 && d <= reach && (!best || score < best.score)) best = { id, along, d, score };
    }
    if (!best && reach < 1500) return this.locate(x, y, heading, z, reach * 5);
    return best;
  }

  // 離最近的路面邊緣幾公尺，負值是在路面上。高架不算
  roadGap(x, y, reach = 14) {
    const c = (v) => Math.floor(v / CELL);
    let best = reach;
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) for (const id of this.cells.get(i * 1e5 + j) ?? []) {
      const e = this.edges[id];
      const a = this.xy(e.from);
      const along = Math.max(0, Math.min(e.length, (x - a[0]) * Math.cos(e.angle) + (y - a[1]) * Math.sin(e.angle)));
      const d = Math.hypot(x - a[0] - Math.cos(e.angle) * along, y - a[1] - Math.sin(e.angle) * along) - this.ways[e.way].lanes * 1.5 - 0.5;
      if (d < best && this.heightOn(e, along) < 2.5) best = d;
    }
    return best;
  }

  // 從有向邊 start 的 along 處開到 goal 邊的 goalAlong 處，回傳邊的編號
  path(start, along, goal, goalAlong, { prefer, eager = 1 } = {}) {
    if (start === goal && along < goalAlong - 5) return [start];
    const cost = new Map([[start, 0]]);
    const prev = new Map();
    const heap = new Heap();
    // A*：用到目的地的直線距離當下限，少看很多不相干的路
    const [gx, gy] = this.xy(this.edges[goal].from);
    // eager 大於 1 時偏向直接往目的地找，跨區的長途快很多，路線可能不是最短
    const least = (prefer ? 0.5 : 1) * eager;
    const guess = (i) => { const n = this.edges[i].to; return i === goal ? 0 : Math.hypot(this.nodes[n * 2] - gx, this.nodes[n * 2 + 1] - gy) * least; };
    const done = new Set();
    heap.push(0, start);
    while (heap.size) {
      const [, i] = heap.pop();
      if (done.has(i)) continue;
      done.add(i);
      const c = cost.get(i);
      if (i === goal && prev.has(i)) break;
      const a = this.edges[i];
      for (const j of this.out[a.to]) {
        if (!this.routable(this.edges[j]) || !this.allowed(a, this.edges[j])) continue;
        const b = this.edges[j];
        const w = this.ways[b.way];
        const turn = Math.abs(wrap(b.angle - a.angle));
        const step = c + b.length * COST[kind(w.highway)] * (/[巷弄]$/.test(w.name ?? '') ? 1.6 : 1) * (prefer?.has(w.name) ? 0.5 : 1) + (turn > 2 ? 1500 : turn > 0.8 ? 25 : 0);
        // 目標邊就是出發邊時，要繞一圈回來才算到
        if (j === start ? j === goal && !prev.has(j) : step < (cost.get(j) ?? Infinity)) { cost.set(j, step); prev.set(j, i); heap.push(step + guess(j), j); if (j === start) done.delete(j); }
      }
    }
    if (!prev.has(goal)) return null;
    const out = [goal];
    for (let i = prev.get(goal); i !== undefined; i = i === start ? undefined : prev.get(i)) out.unshift(i);
    return out;
  }

  // 從一條邊出發能開到（back：能開來）的所有邊，不含原地迴轉
  reach(start, back = false) {
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const a = queue.pop();
      const e = this.edges[a];
      for (const b of back ? this.into[e.from] : this.out[e.to]) {
        if (seen.has(b) || !this.routable(this.edges[b]) || !(back ? this.allowed(this.edges[b], e) : this.allowed(e, this.edges[b]))) continue;
        seen.add(b);
        queue.push(b);
      }
    }
    return seen;
  }

  // 沿著最直的方向往前（或往後）延伸
  extend(list, metres, back = false) {
    let left = metres;
    const used = new Set(list);
    while (left > 0) {
      const e = this.edges[back ? list[0] : list.at(-1)];
      const options = (back ? this.into[e.from] : this.out[e.to]).filter((j) => { const b = this.edges[j]; return !used.has(j) && (back ? b.from !== e.to : b.to !== e.from) && Math.abs(wrap(b.angle - e.angle)) < 1; });
      if (!options.length) return list;
      const best = options.reduce((m, j) => (Math.abs(wrap(this.edges[j].angle - e.angle)) < Math.abs(wrap(this.edges[m].angle - e.angle)) ? j : m));
      used.add(best);
      if (back) list.unshift(best); else list.push(best);
      left -= this.edges[best].length;
    }
    return list;
  }

  // 一趟的行車路線：位置計算、路口、號誌、導航指示和目的地在路線上的公尺數
  leg(from, stop, options = {}) {
    let at = typeof from.id === 'number' ? from : this.locate(from.x, from.y, from.heading, from.z);
    let core = at && this.path(at.id, at.along, stop.edge, stop.along, options);
    if (!core && at && from.heading !== undefined) {
      // 車頭朝著死路：改從反方向出發，由駕駛自己掉頭
      const back = this.locate(from.x, from.y, from.heading + Math.PI, from.z);
      core = back && this.path(back.id, back.along, stop.edge, stop.along, options);
      if (core) at = back;
    }
    if (!core) return null;
    const lead = core.length;
    this.extend(core, 40, true);
    const before = core.length - lead;
    const goalIndex = core.length - 1;
    this.extend(core, 90);
    const leg = this.assemble(core, { goalIndex, goalAlong: stop.along, name: stop.name });
    const startM = this.#lengthOf(core, before) + at.along;
    const steps = leg.steps.filter((s) => s.atM > startM);
    if (options.moto) {
      for (const g of leg.signals) if (g.hook) { const light = this.approach.get(g.hook); g.wait = { x: light.box[0], y: light.box[1], facing: light.facing, light }; }
      for (const s of steps) {
        const g = s.type === 'left' && !s.uturn && leg.signals.findLast((x) => x.stopM < s.atM && s.atM - x.stopM < 45);
        // 待轉格要在轉進的那條路上；複雜路口對不起來時，不要求兩段式
        const after = leg.track.at(Math.min(leg.track.cum.at(-1) - 0.01, s.atM + 12)).heading;
        if (g?.wait && Math.cos(after - g.wait.facing) > 0.7 && Math.hypot(...[g.wait.x, g.wait.y].map((v, i) => v - this.xy(leg.ids[leg.track.cum.findIndex((c) => c >= s.atM - 0.01)])[i])) < 16) Object.assign(s, { wait: g.wait, text: `兩段式${s.text}` });
      }
    }
    return { ...leg, steps, startM, stop };
  }

  #lengthOf(list, count) { return list.slice(0, count).reduce((s, i) => s + this.edges[i].length, 0); }

  edgeBetween(u, n) { return this.out[u].find((i) => this.edges[i].to === n); }

  assemble(list, { goalIndex = list.length - 1, goalAlong = null, name = '' } = {}) {
    const ids = [this.edges[list[0]].from, ...list.map((i) => this.edges[i].to)];
    const segments = [];
    let m = 0;
    for (const i of list) {
      const e = this.edges[i];
      const w = this.ways[e.way];
      const last = segments.at(-1);
      if (last?.way === e.way) last.toM += e.length;
      else {
        const own = w.oneway ? w.lanes : Math.max(1, e.forward ? w.forward : w.lanes - w.forward);
        segments.push({ way: e.way, wayId: w.id, name: w.name ?? '無名道路', highway: w.highway, oneway: w.oneway, roundabout: Boolean(w.roundabout), fromM: m, toM: m + e.length, maxspeed: { value: w.speed }, road: { lanes: w.lanes, ownLanes: own, widthM: w.widthM } });
      }
      m += e.length;
    }
    const track = new Track(ids.map((n) => this.xy(n)), segments, ids.some((n) => this.heights[n]) ? ids.map((n) => this.heights[n] ?? 0) : null);
    const targetM = goalAlong === null ? null : track.cum[goalIndex] + goalAlong;
    const junctions = this.#junctions(track, ids);
    const spans = junctionSpans(track, junctions, (i) => this.meets(ids[i]));
    return { track, ids, spans, targetM, signals: buildLegSignals(track, ids, spans, this.approach), steps: this.#steps(track, junctions, targetM, name) };
  }

  // 相近的路口節點合併；分隔道路的兩個節點算同一個路口
  #junctions(track, ids) {
    const groups = [];
    ids.forEach((n, i) => {
      if (this.degree(n) < 3 && !(i && this.approach.has(`${ids[i - 1]}>${n}`))) return;
      const last = groups.at(-1);
      const cluster = this.graph.clusterOf?.[n];
      if (last && (track.cum[i] - last.toM <= 15 || (cluster !== undefined && cluster === last.cluster))) { last.toM = track.cum[i]; last.nodes.push(n); } else groups.push({ fromM: track.cum[i], toM: track.cum[i], nodes: [n], cluster });
    });
    return groups.map((g) => {
      const mine = new Set(track.segments.filter((s) => s.toM >= g.fromM - 1 && s.fromM <= g.toM + 1).map((s) => s.name));
      const cross = [...new Set(g.nodes.flatMap((n) => [...this.waysAt(n)].map((w) => this.ways[w].name ?? '無名道路')))].filter((x) => !mine.has(x));
      return { ...g, id: g.nodes[0], atM: (g.fromM + g.toM) / 2, crossRoads: cross, name: `${[...mine].join('／')}${cross.length ? ` × ${cross.join('、')}` : ''}` };
    });
  }

  #steps(track, junctions, targetM, goalName) {
    const total = track.cum.at(-1);
    const heading = (s) => track.at(Math.min(total - 0.01, Math.max(0.01, s))).heading;
    const steps = [];
    const { segments } = track;
    for (const g of junctions) {
      const before = track.segmentAt(Math.max(0, g.fromM - 0.5));
      const after = segments.find((s) => g.toM + 0.5 < s.toM) ?? segments.at(-1);
      if (g.fromM < 0.5 || g.toM > total - 1) continue;
      const title = after.name === '無名道路' ? '' : `進入${after.name}`;
      // 轉彎點取路口裡方向變化最大的節點。同一個路口可能經過兩次，只看這一次的範圍
      let atM = g.atM;
      let most = 0;
      for (const s of track.cum.filter((c) => c >= g.fromM - 0.01 && c <= g.toM + 0.01)) { const d = Math.abs(wrap(heading(s + 0.1) - heading(s - 0.1))); if (d > most) { most = d; atM = s; } }
      if (after.roundabout) { if (!before.roundabout) steps.push({ atM, type: 'roundabout', text: `靠右${title || '進入圓環'}` }); continue; }
      if (before.roundabout) { steps.push({ atM, type: 'right', text: `離開圓環，右轉${title}` }); continue; }
      const change = wrap(heading(g.toM + 12) - heading(g.fromM - 12));
      const angle = (change * 180) / Math.PI;
      if (Math.abs(angle) < 38 || (Math.abs(angle) < 55 && baseName(before.name) === baseName(after.name))) {
        if (baseName(before.name) !== baseName(after.name) && title) steps.push({ atM: g.toM, type: 'straight', text: `直行${title}` });
      } else if (Math.abs(angle) > 150) steps.push({ atM, type: angle > 0 ? 'left' : 'right', uturn: true, text: '迴轉' });
      else steps.push({ atM, ...(Math.abs(angle) > 120 ? { uturn: true } : {}), type: angle > 0 ? 'left' : 'right', text: `${angle > 0 ? '左' : '右'}轉${title}` });
    }
    const end = targetM ?? total;
    return [...steps.filter((s) => s.atM < end), { atM: end, type: 'arrive', text: goalName ? `抵達${goalName}` : '抵達' }];
  }
}

export class Heap {
  #a = [];
  get size() { return this.#a.length; }
  push(key, value) {
    const a = this.#a;
    a.push([key, value]);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.#a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && a[c][0] < a[m][0]) m = c;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}
