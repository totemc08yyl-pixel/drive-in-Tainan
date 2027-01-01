// 沿路線取位置，以及把目前位置對回路線。
export class Track {
  #lanes = [];
  #last = 1; // 上次找到的那一段；多半是沿著路一路問下去，先從這裡看起
  #turn = []; // 每一段的方向，算過就記住

  // heights 是各點的路面高度，沒有高架時省略
  constructor(line, segments, heights = null) {
    this.line = line;
    this.heights = heights;
    this.segments = segments;
    this.cum = [0];
    for (let i = 1; i < line.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  }

  segmentAt(s) { return this.segments.find((g) => s <= g.toM) ?? this.segments.at(-1); }

  at(s) {
    const i = Math.max(1, Math.min(this.line.length - 1, this.#index(s)));
    const [a, b] = [this.line[i - 1], this.line[i]];
    const t = (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1]);
    const z = this.heights ? this.heights[i - 1] + (this.heights[i] - this.heights[i - 1]) * t : 0;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z, heading: (this.#turn[i] ??= Math.atan2(b[1] - a[1], b[0] - a[0])) };
  }

  // 行車方向最右側車道的中心。單行道的線在車道群中央，雙向道路的線在分向線上，兩者最右車道的位置相同。
  lane(s) {
    const { road } = this.segmentAt(s);
    const p = this.at(s);
    const right = Math.max(0, (road.lanes - 1) / 2) * 3;
    return { ...p, x: p.x + Math.sin(p.heading) * right, y: p.y - Math.cos(p.heading) * right };
  }

  // 最右車道的行車軌跡：車道數改變時漸漸靠過去，轉角取兩條車道線的交點。
  // 回傳另一條 Track，at(s).m 可以換回原路線的公尺數
  // index 是從右邊數來第幾條，0 是最右側；車道不夠時走最內側那條
  lanePath(index = 0) {
    if (this.#lanes[index]) return this.#lanes[index];
    const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
    const total = this.cum.at(-1);
    const side = (s) => { const { road, oneway } = this.segmentAt(s); return Math.max(0, (road.lanes - 1) / 2) * 3 - Math.min(index, (oneway ? road.lanes : road.ownLanes) - 1) * 3; };
    const corners = [];
    for (let i = 1; i < this.line.length - 1; i++) {
      const turn = wrap(this.at(this.cum[i] + 0.01).heading - this.at(this.cum[i] - 0.01).heading);
      if (Math.abs(turn) > 0.35) corners.push({ s: this.cum[i], turn: -turn });
    }
    const sections = [{ s: 0, turn: 0 }, ...corners, { s: total, turn: 0 }];
    // 只在同一段路裡漸變；轉進新的路就直接進最右車道
    const offset = (s, lo, hi) => { let r = Infinity; for (let k = -40; k <= 40; k += 4) { const q = s + k; if (q > lo && q < hi) r = Math.min(r, side(q) + Math.abs(k) * 0.11); } return r === Infinity ? side(s) : r; };
    const line = [];
    const at = [];
    for (let j = 1; j < sections.length; j++) {
      const [p, q] = [sections[j - 1], sections[j]];
      const half = (q.s - p.s) / 2;
      const right = (s) => offset(Math.min(q.s - 0.02, Math.max(p.s + 0.02, s)), p.s, q.s);
      // 兩條外側車道線的交點離路口中心多遠
      const cross = (c, out) => {
        if (!c.turn) return 0;
        const k = sections.indexOf(c);
        const [before, after] = [sections[k - 1], sections[k + 1]];
        const x = offset(c.s - 0.02, before.s, c.s);
        const y = offset(c.s + 0.02, c.s, after.s);
        const sin = Math.sign(Math.sin(c.turn)) * Math.max(0.35, Math.abs(Math.sin(c.turn)));
        return out ? (x - y * Math.cos(c.turn)) / sin : (x * Math.cos(c.turn) - y) / sin;
      };
      const from = p.s + Math.min(half, Math.max(-6, cross(p, true)));
      const to = q.s + Math.max(-half, Math.min(6, cross(q, false)));
      const n = Math.max(1, Math.ceil((to - from) / 3));
      for (let i = 0; i <= n; i++) {
        const s = from + ((to - from) * i) / n;
        const on = Math.min(q.s - 0.01, Math.max(p.s + 0.01, s));
        const c = this.at(on);
        const [ux, uy] = [Math.cos(c.heading), Math.sin(c.heading)];
        const r = right(on);
        const point = [c.x + ux * (s - on) + uy * r, c.y + uy * (s - on) - ux * r];
        const last = line.at(-1);
        if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.3) continue;
        line.push(point);
        at.push(on);
      }
    }
    const path = new Track(line, [{ toM: Infinity }]);
    path.origin = at;
    this.#lanes[index] = path;
    return path;
  }

  // lanePath 用：軌跡上的位置對應到原路線的公尺數，反過來也可以
  toRoute(s) { const i = Math.max(1, Math.min(this.cum.length - 1, this.#index(s))); const k = (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1]); return this.origin[i - 1] + (this.origin[i] - this.origin[i - 1]) * k; }

  #index(s) {
    const { cum } = this;
    for (let i = this.#last; i <= this.#last + 1 && i < cum.length; i++) if (cum[i] >= s && cum[i - 1] < s) return (this.#last = i);
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] >= s) hi = mid; else lo = mid + 1; }
    return (this.#last = Math.max(1, lo), lo);
  }

  // 行車方向這一側的車道範圍（橫向位置，正值在左）。車道等寬 3 公尺，整條路以路線為中心。
  lanesAt(s) {
    const { road, oneway } = this.segmentAt(s);
    const edge = road.lanes * 1.5;
    const count = oneway ? road.lanes : road.ownLanes;
    return { lo: -edge, hi: -edge + count * 3, count, oneway, half: road.widthM / 2 };
  }

  // near 是上一次的位置。路線可能繞回同一條街，先在附近找，離太遠才重新找全線
  nearest(x, y, near = null) {
    if (near !== null) { const here = this.#search(x, y, near - 15, near + 22); if (here.d < 12) return here; }
    return this.#search(x, y, -Infinity, Infinity);
  }

  #search(x, y, from, to) {
    let best = { d: Infinity, s: 0, offset: 0 };
    for (let i = 0; i < this.line.length - 1; i++) {
      if (this.cum[i + 1] < from) continue;
      if (this.cum[i] > to) break;
      const [a, b] = [this.line[i], this.line[i + 1]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
      const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
      // offset 是帶正負號的橫向距離，正值在路線左邊
      if (d < best.d) best = { d, s: this.cum[i] + t * (this.cum[i + 1] - this.cum[i]), offset: dx * (y - a[1]) - dy * (x - a[0]) >= 0 ? d : -d };
    }
    return best;
  }
}
