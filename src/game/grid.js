// 平面格子索引：快速找出某個範圍附近的東西。
export class Grid {
  constructor(size = 50) { this.size = size; this.cells = new Map(); }
  #each([x0, y0, x1, y1], visit) {
    const c = (v) => Math.floor(v / this.size);
    for (let i = c(x0); i <= c(x1); i++) for (let j = c(y0); j <= c(y1); j++) visit(i * 1e5 + j);
  }
  add(box, item) { this.#each(box, (k) => { const l = this.cells.get(k); if (l) l.push(item); else this.cells.set(k, [item]); }); }
  near(box) { const out = new Set(); this.#each(box, (k) => { for (const i of this.cells.get(k) ?? []) out.add(i); }); return out; }
}
export const boxOf = (pts, pad = 0) => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
};
