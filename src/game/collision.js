// 障礙物是多邊形的邊，存進格子以便快速查詢。info 可以帶 z0、z1，表示只擋這個高度範圍。
const CAR_H = 1.5;
const apart = (info, z) => info?.z0 !== undefined && (z + CAR_H <= info.z0 || z >= info.z1);

// 長方形的四個角：中心、方向、長、寬
export const rect = (x, y, a, l, w) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [x + (Math.cos(a) * u * l - Math.sin(a) * v * w) / 2, y + (Math.sin(a) * u * l + Math.cos(a) * v * w) / 2]);

export class Obstacles {
  #cells = new Map();
  #size = 12;

  add(points, info) {
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      const edge = { a, b, info };
      this.#each(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), (key) => {
        if (!this.#cells.has(key)) this.#cells.set(key, []);
        this.#cells.get(key).push(edge);
      });
    }
  }

  #each(x0, y0, x1, y1, visit) {
    const c = (v) => Math.floor(v / this.#size);
    for (let i = c(x0); i <= c(x1); i++) for (let j = c(y0); j <= c(y1); j++) visit(`${i},${j}`);
  }

  near(x0, y0, x1, y1) {
    const found = new Set();
    this.#each(x0, y0, x1, y1, (key) => { for (const e of this.#cells.get(key) ?? []) found.add(e); });
    return found;
  }

  // 車身矩形是否碰到任何一條邊；回傳被撞物的 info，沒撞到回傳 null
  hitBox({ x, y, heading, z = 0 }, length, width) {
    const r = Math.hypot(length, width) / 2;
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const local = (p) => [(p[0] - x) * cos + (p[1] - y) * sin, -(p[0] - x) * sin + (p[1] - y) * cos];
    for (const e of this.near(x - r, y - r, x + r, y + r)) {
      if (apart(e.info, z)) continue;
      if (segmentInBox(local(e.a), local(e.b), length / 2, width / 2)) return e.info;
    }
    return null;
  }

  // 從 from 往 to 看，被擋住的位置（0 到 1）；沒擋到回傳 1
  castRay(from, to, z = 0) {
    let best = 1;
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    for (const { a, b, info } of this.near(Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.max(from[0], to[0]), Math.max(from[1], to[1]))) {
      if (apart(info, z + 1)) continue;
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
      const det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9) continue;
      const [wx, wy] = [a[0] - from[0], a[1] - from[1]];
      const t = (wx * ey - wy * ex) / det;
      const u = (wx * dy - wy * dx) / det;
      if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  }
}

// 線段裁切（Liang–Barsky）：線段有任何一部分在以原點為中心的矩形內就算碰到
function segmentInBox(a, b, hx, hy) {
  let t0 = 0;
  let t1 = 1;
  for (const [k, h] of [[0, hx], [1, hy]]) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(a[k]) > h) return false;
      continue;
    }
    const n = (-h - a[k]) / d;
    const f = (h - a[k]) / d;
    t0 = Math.max(t0, Math.min(n, f));
    t1 = Math.min(t1, Math.max(n, f));
    if (t0 > t1) return false;
  }
  return true;
}
