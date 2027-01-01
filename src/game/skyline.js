// 遠山的稜線：站在某個位置往四周看，每個方位的山有多高。只算數字，畫在 sky.js 的天空裡。
// 山頭的位置和海拔是真的；山坡的形狀、山頭之間的起伏是推算的。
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
// 可以只算其中一段山頭（from 到 to），分好幾格慢慢算完
export function skyline(peaks, x, y, out = new Float32Array(BINS * 3), from = 0, to = peaks.length) {
  if (!from) out.fill(0);
  for (let i = from; i < to; i += 3) {
    const [dx, dy, high] = [peaks[i] - x, peaks[i + 1] - y, peaks[i + 2]];
    const d = Math.hypot(dx, dy);
    if (d < NEAR[0]) continue;
    const top = high - (d * d) / EARTH;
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
      const t = ((high * shape - (d * d) / EARTH) / d) * k * k * (3 - 2 * k);
      const n = (((b % BINS) + BINS) % BINS) * 3 + layer;
      if (t > out[n]) out[n] = t;
    }
  }
  return out;
}
