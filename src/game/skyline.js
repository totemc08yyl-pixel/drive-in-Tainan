// 遠山的稜線：站在某個位置往四周看，每個方位的山有多高。只算數字，畫在 sky.js 的天空裡。
// 台南附近用真實的高程資料（ridges.json）；範圍外的高山只有山頭的位置和海拔是真的，形狀是推算的。
export const BINS = 1024;
export const LAYERS = [9000, 30000, Infinity]; // 近山、中山、遠山的分界（公尺）
const EARTH = 2 * 6371000 * 1.15; // 地球是圓的，遠山會往下沉一點
const TURN = Math.PI * 2;
// 這麼近的山由 hills.js 做成立體的山坡，這裡慢慢淡出
const NEAR = [2600, 4200];

// 一座山自己的起伏，固定不動
function rough(v, seed) {
  const i = Math.floor(v);
  const f = v - i;
  const r = (n) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); };
  return r(i) + (r(i + 1) - r(i)) * f * f * (3 - 2 * f) - 0.5;
}

// 結果放進 out：每個方位三個數字（近、中、遠），是仰角的正切。方位從北邊順時針算
// 可以只算其中一段山頭（from 到 to），分好幾格慢慢算完。eye 是觀看的人所在地的海拔
export function skyline(peaks, x, y, out = new Float32Array(BINS * 3), from = 0, to = peaks.length, eye = 0) {
  if (!from) out.fill(0);
  for (let i = from; i < to; i += 3) {
    const [dx, dy, high] = [peaks[i] - x, peaks[i + 1] - y, peaks[i + 2]];
    const d = Math.hypot(dx, dy);
    if (d < NEAR[0]) continue;
    const top = high - eye - (d * d) / EARTH;
    if (top < d * 0.002) continue;
    const k = Math.min(1, (d - NEAR[0]) / (NEAR[1] - NEAR[0]));
    const layer = d < LAYERS[0] ? 0 : d < LAYERS[1] ? 1 : 2;
    const wide = Math.min(high * 3.4, d * 0.8);
    const at = (Math.atan2(dx, dy) / TURN) * BINS;
    const span = (Math.atan(wide / d) / TURN) * BINS;
    for (let b = Math.ceil(at - span); b <= at + span; b++) {
      const side = Math.tan(((b - at) / BINS) * TURN) * d;
      const s = Math.abs(side) / wide;
      // 山頂圓、山腳緩
      const shape = (1 - s) * (1 - s * 0.35) + rough(side / (wide * 0.16), i) * 0.13 * Math.min(1, s * 6) * (1 - s);
      const t = ((high * shape - eye - (d * d) / EARTH) / d) * k * k * (3 - 2 * k);
      const n = (((b % BINS) + BINS) % BINS) * 3 + layer;
      if (t > out[n]) out[n] = t;
    }
  }
  return out;
}

// ---------- 高程資料 ----------
export function readRidges({ text, ...grid }) {
  const v = new Float32Array(grid.w * grid.h);
  for (let n = 0, last = 0; n < v.length; n++) { if (n % grid.w === 0) last = 0; const c = text.charCodeAt(n) - 48; last += c & 1 ? -(c + 1) / 2 : c / 2; v[n] = last * 4; }
  return { ...grid, v };
}
// 高程範圍外的山頭才需要推算
export const outside = ({ x0, y0, w, h, step }, peaks) => peaks.filter((_, i) => { const [x, y] = [peaks[i - (i % 3)], peaks[i - (i % 3) + 1]]; return x < x0 || y < y0 || x > x0 + (w - 1) * step || y > y0 + (h - 1) * step; });

// 每個方位往外一步一步看過去，記下最高的仰角。from 到 to 是要算的方位
export function terrain({ x0, y0, w, h, step, v }, x, y, out, from = 0, to = BINS, eye = 0) {
  for (let b = from; b < to; b++) {
    const a = (b / BINS) * TURN;
    const [ux, uy] = [Math.sin(a) / step, Math.cos(a) / step];
    const [px, py] = [(x - x0) / step, (y - y0) / step];
    for (let d = NEAR[0]; d < 70000; d += Math.max(130, d * 0.012)) {
      const [u, q] = [px + ux * d, py + uy * d];
      if ((u < 0 && ux <= 0) || (q < 0 && uy <= 0) || (u >= w - 1 && ux >= 0) || (q >= h - 1 && uy >= 0)) break;
      if (u < 0 || q < 0 || u >= w - 1 || q >= h - 1) continue;
      const i = u | 0;
      const j = q | 0;
      const f = u - i;
      const g = q - j;
      const n = j * w + i;
      const high = (v[n] * (1 - f) + v[n + 1] * f) * (1 - g) + (v[n + w] * (1 - f) + v[n + w + 1] * f) * g - eye - (d * d) / EARTH;
      if (high < d * 0.002) continue;
      const k = Math.min(1, (d - NEAR[0]) / (NEAR[1] - NEAR[0]));
      const layer = d < LAYERS[0] ? 0 : d < LAYERS[1] ? 1 : 2;
      const s = (high / d) * k * k * (3 - 2 * k);
      if (s > out[b * 3 + layer]) out[b * 3 + layer] = s;
    }
  }
  return out;
}
