// 地圖資料裡有些田和林地互相重疊（同一塊地被畫了兩次）。重疊的地方讓小的那塊優先：
// 小的標成 inner，大的標成 over，大的遇到 inner 就讓開，才不會兩種作物和樹長在一起。
const LAND = new Set(['rice', 'ripe', 'veg', 'pine', 'bare', 'fruit', 'wood', 'scrub', 'palm']);
const areaOf = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
const within = (x, y, p) => { let odd = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd; return odd; };

// 小塊裡面取一些點，看有幾個落在大塊裡
function share(small, big) {
  const [x0, x1, y0, y1] = small.box;
  let [n, hit] = [0, 0];
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const [x, y] = [x0 + ((i + 0.5) / 9) * (x1 - x0), y0 + ((j + 0.5) / 9) * (y1 - y0)];
    if (!within(x, y, small.p)) continue;
    n++;
    if (within(x, y, big.p)) hit++;
  }
  return n ? hit / n : 0;
}
export function layered(areas) {
  const list = areas.filter((a) => LAND.has(a.t)).map((a) => ({ a, p: a.p, size: areaOf(a.p), box: [0, 1].flatMap((c) => [Math.min(...a.p.map((q) => q[c])), Math.max(...a.p.map((q) => q[c]))]) })).sort((a, b) => a.size - b.size);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [s, b] = [list[i], list[j]];
    if (b.a.inner || s.box[0] >= b.box[1] || s.box[1] <= b.box[0] || s.box[2] >= b.box[3] || s.box[3] <= b.box[2]) continue;
    if (s.a.over || share(s, b) < 0.12) continue; // 只處理兩層；共用邊界、只壓到一點點的不算
    s.a.inner = true; b.a.over = true;
  }
  return areas;
}
