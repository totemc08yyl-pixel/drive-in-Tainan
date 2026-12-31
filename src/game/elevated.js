// 高架橋。OSM 只有上下層關係，沒有高度，所以從接地處以 6% 坡度往上推，最高 5.5 公尺。
// 路線 A 不走高架橋，因此橋只當作景物與障礙，不能開上去。
const TOP = 5.5;
const SLOPE = 0.06;
const key = (p) => `${p[0]},${p[1]}`;
const length = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

export function elevated(roads, track) {
  const route = new Set(track.segments.map((s) => s.wayId));
  const high = roads.filter((r) => r.layer > 0 && r.highway !== 'service' && !route.has(r.id));

  // 相連的橋合成一座；總長不到 100 公尺的是過河的平面橋，當一般道路畫
  const group = new Map(high.map((r) => [r, r]));
  const root = (r) => { while (group.get(r) !== r) r = group.get(r); return r; };
  const owner = new Map();
  for (const r of high) for (const p of [r.points[0], r.points.at(-1)]) {
    if (owner.has(key(p))) group.set(root(r), root(owner.get(key(p)))); else owner.set(key(p), r);
  }
  const total = new Map();
  for (const r of high) total.set(root(r), (total.get(root(r)) ?? 0) + length(r.points));
  const bridges = high.filter((r) => total.get(root(r)) >= 100);
  const lifted = new Set(bridges.map((r) => r.id));
  const ground = roads.filter((r) => !lifted.has(r.id) && (r.layer === 0 || (r.layer > 0 && r.highway !== 'service') || route.has(r.id)));
  const groundPoints = new Set(ground.flatMap((r) => r.points.map(key)));

  // 每 6 公尺一個取樣點，算出離接地處多遠
  const nodes = new Map();
  const node = (p) => {
    const k = key(p);
    if (!nodes.has(k)) nodes.set(k, { p, next: [], d: Infinity });
    return nodes.get(k);
  };
  const lines = bridges.map((r) => {
    const half = r.widthM / 2;
    const pts = [];
    r.points.forEach((p, i) => {
      if (i) {
        const a = r.points[i - 1];
        const n = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 6);
        for (let k = 1; k < n; k++) pts.push(node([a[0] + ((p[0] - a[0]) * k) / n, a[1] + ((p[1] - a[1]) * k) / n]));
      }
      pts.push(node(p));
    });
    for (const n of pts) {
      const near = track.nearest(n.p[0], n.p[1]);
      // 太靠近行車路線的部分留在地面，橋才不會壓到車道
      if (near.d < half + track.segmentAt(near.s).road.widthM / 2 + 1) n.d = 0;
    }
    for (const n of [pts[0], pts.at(-1)]) if (groundPoints.has(key(n.p))) n.d = 0;
    for (let i = 1; i < pts.length; i++) {
      const w = Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1]);
      pts[i].next.push([pts[i - 1], w]);
      pts[i - 1].next.push([pts[i], w]);
    }
    return { half, pts };
  });
  const queue = [...nodes.values()].filter((n) => n.d === 0);
  while (queue.length) {
    const n = queue.shift();
    for (const [m, w] of n.next) if (n.d + w < m.d - 1e-6) { m.d = n.d + w; queue.push(m); }
  }

  const solids = [];
  const decks = lines.map(({ half, pts }) => {
    const points = pts.map((n) => [...n.p, Math.min(TOP, n.d * SLOPE)]);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      if (Math.max(a[2], b[2]) < 0.35 || Math.min(a[2], b[2]) > 4) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [(-(b[1] - a[1]) / len) * half, ((b[0] - a[0]) / len) * half];
      solids.push([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]);
    }
    return { half, points };
  });
  return { decks, solids, ground };
}
