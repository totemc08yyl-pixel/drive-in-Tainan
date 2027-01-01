// 公車站牌：查附近的站牌，以及一條行車軌跡會經過哪些站。只算狀態，不碰畫面。
const CELL = 200;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 市區大客車：低地板，長 10.5 公尺
export const BUS = { length: 10.5, width: 2.45, wheelbase: 5.6 };
export const DWELL_S = 7;

export class BusStops {
  constructor({ routes, stops }) {
    Object.assign(this, { routes, stops, cells: new Map() });
    for (const s of stops) { const k = `${Math.floor(s.x / CELL)}_${Math.floor(s.y / CELL)}`; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(s); }
  }

  around(x, y, reach) {
    const c = (v) => Math.floor(v / CELL);
    const out = [];
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) for (const s of this.cells.get(`${i}_${j}`) ?? []) if (Math.hypot(s.x - x, s.y - y) <= reach) out.push(s);
    return out;
  }

  // 車子中心開到 s 時，車頭剛好在站牌旁。停下來車身會卡在路口的站就不停
  along(path, leg) {
    const found = new Map();
    const half = BUS.length / 2;
    const end = path.cum.at(-1);
    for (let d = 0; d < end; d += 60) {
      const p = path.at(d);
      for (const stop of this.around(p.x, p.y, 65)) {
        if (found.has(stop)) continue;
        const at = path.nearest(stop.x, stop.y, d);
        if (at.d > 4.2 || Math.abs(wrap(path.at(Math.min(end - 0.01, at.s)).heading - stop.a)) > 0.5) continue;
        const s = at.s - half + 0.6;
        const here = path.toRoute(Math.max(0, s));
        if (s < 1 || leg.spans.some((j) => here + half > j.nearM - 1 && here - half < j.farM + 1)) continue;
        found.set(stop, { s, stop });
      }
    }
    return [...found.values()].sort((a, b) => a.s - b.s);
  }
}
