// 路口要掛哪些牌子：路名牌、方向指示牌、速限標誌。路名來自地圖，桿位依路口推算。只算資料，不碰畫面。
import { RANK } from './roadnet.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const CELL = 250;
const rank = (w) => RANK[w.highway.replace('_link', '')];
const BOARD_BACK_M = 45; // 方向指示牌在停止線前多遠
const LIMIT_AFTER_M = 26; // 速限標誌在路口後多遠
// 導航也把這個角度以內當成直行
const STRAIGHT = (38 * Math.PI) / 180;
const SHARP = (150 * Math.PI) / 180;
const ALLEY = /[巷弄]$/;

export class SignPlan {
  constructor(net) {
    this.net = net;
    this.cells = new Map();
    this.nodesOf = new Map();
    for (const [n, c] of Object.entries(net.graph.clusterOf ?? {})) { if (!this.nodesOf.has(c)) this.nodesOf.set(c, []); this.nodesOf.get(c).push(Number(n)); }
    for (const g of net.graph.signals ?? []) {
      const k = this.#cell(g.stop[0], g.stop[1]);
      if (!this.cells.has(k)) this.cells.set(k, []);
      this.cells.get(k).push(g);
    }
    this.made = new Map();
  }

  #cell(x, y) { return `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`; }

  // 附近路口的所有牌子
  around(x, y, reach) {
    const out = [];
    const c = (v) => Math.floor(v / CELL);
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) for (const g of this.cells.get(`${i}_${j}`) ?? []) {
      if (!this.made.has(g.id)) this.made.set(g.id, this.at(g));
      for (const s of this.made.get(g.id)) if (Math.hypot(s.x - x, s.y - y) < reach) out.push(s);
    }
    if (this.made.size > 3000) this.made.clear();
    return out;
  }

  // 離開路口的每一條路：往左、直行、往右各取最主要的一條
  exits(g) {
    const { net } = this;
    const nodes = new Set(this.nodesOf.get(g.cluster) ?? [g.n]);
    nodes.add(g.n);
    const best = {};
    for (const n of nodes) for (const i of net.out[n]) {
      const e = net.edges[i];
      const w = net.ways[e.way];
      if (nodes.has(e.to) || e.to === g.u || !w.name || w.highway === 'service' || !net.routable(e)) continue;
      // 轉角常有一小段弧線，看開出去十幾公尺後的方向
      const far = net.extend([i], 14).at(-1);
      const turn = wrap(net.edges[far].angle - g.facing);
      const dir = Math.abs(turn) < STRAIGHT ? 'up' : Math.abs(turn) > SHARP ? null : turn > 0 ? 'left' : 'right';
      const off = dir === 'up' ? Math.abs(turn) : Math.abs(Math.abs(turn) - Math.PI / 2);
      const score = rank(w) - off;
      if (dir && (!best[dir] || score > best[dir].score)) best[dir] = { name: w.name, rank: rank(w), edge: i, score };
    }
    return best;
  }

  // 橫向道路的名字，單行道只有開進來的方向也要算
  crossName(g, own, exits) {
    for (const d of ['right', 'left']) if (exits[d] && exits[d].name !== own && !ALLEY.test(exits[d].name)) return exits[d].name;
    const { net } = this;
    let best = null;
    for (const n of new Set([...(this.nodesOf.get(g.cluster) ?? []), g.n])) for (const i of [...net.into[n], ...net.out[n]]) {
      const e = net.edges[i];
      const w = net.ways[e.way];
      if (!w.name || w.name === own || w.highway === 'service' || Math.abs(Math.sin(e.angle - g.facing)) < 0.6) continue;
      if (!best || rank(w) > rank(best)) best = w;
    }
    return best?.name ?? exits.right?.name ?? exits.left?.name ?? null;
  }

  at(g) {
    const { net } = this;
    const out = [];
    const id = net.edgeBetween(g.u, g.n);
    if (id === undefined || net.heights[g.n] || net.heights[g.u]) return out;
    const way = net.ways[net.edges[id].way];
    const exits = this.exits(g);
    const face = { facing: g.facing };

    // 路名牌掛在號誌橫臂上，寫橫向道路的名字
    const name = this.crossName(g, way.name, exits);
    const reach = [g.head[0] - g.pole[0], g.head[1] - g.pole[1]];
    const len = Math.hypot(...reach);
    if (name && len > 2.4) {
      const room = len - 1.15;
      const k = Math.max(0.2 + 0.5 * Math.min(room, 2.1), room * 0.5) / len;
      out.push({ kind: 'name', text: name, wide: Math.min(room - 0.15, 2.1), x: g.pole[0] + reach[0] * k, y: g.pole[1] + reach[1] * k, z: 5.38, ...face });
    }

    // 主要道路在路口前立方向指示牌
    const ways = ['left', 'up', 'right'].filter((d) => exits[d] && !ALLEY.test(exits[d].name));
    if (rank(way) >= 3 && ways.some((d) => d !== 'up' && exits[d].rank >= 3)) {
      const p = this.#before(id, g.back + BOARD_BACK_M);
      if (p) out.push({ kind: 'board', text: ways.map((d) => `${d}:${exits[d].name}`).join('|'), ...p });
    }

    // 主要道路離開路口後，隔幾個路口立一面速限標誌
    const ahead = exits.up;
    if (ahead?.rank >= 3) {
      const e = net.edges[ahead.edge];
      const w = net.ways[e.way];
      if (w.speed !== 50 || g.n % 3 === 0) {
        const p = this.#after(ahead.edge, LIMIT_AFTER_M);
        if (p) out.push({ kind: 'limit', text: String(w.speed), ...p });
      }
    }
    return out;
  }

  #beside(e, along, gap) {
    const { net } = this;
    const [ax, ay] = net.xy(e.from);
    const [ux, uy] = [Math.cos(e.angle), Math.sin(e.angle)];
    const half = net.ways[e.way].widthM / 2;
    const d = half + gap;
    return { x: ax + ux * along + uy * d, y: ay + uy * along - ux * d, z: 0, facing: e.angle, half };
  }

  // 從路口節點往回走 metres 公尺；途中遇到別的號誌路口就不立牌
  #before(id, metres) {
    const { net } = this;
    const list = net.extend([id], metres + 10, true);
    let left = metres;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = net.edges[list[i]];
      if (i < list.length - 1 && net.approach.has(`${e.from}>${e.to}`)) return null;
      if (net.heights[e.from] || net.heights[e.to] || Math.abs(wrap(e.angle - net.edges[id].angle)) > 0.35) return null;
      if (e.length >= left) return this.#beside(e, e.length - left, 0.95);
      left -= e.length;
    }
    return null;
  }

  #after(id, metres) {
    const { net } = this;
    let left = metres;
    for (const i of net.extend([id], metres + 5)) {
      const e = net.edges[i];
      if (net.heights[e.from] || net.heights[e.to] || net.approach.has(`${e.from}>${e.to}`)) return null;
      if (e.length >= left) return this.#beside(e, left, 0.6);
      left -= e.length;
    }
    return null;
  }
}
