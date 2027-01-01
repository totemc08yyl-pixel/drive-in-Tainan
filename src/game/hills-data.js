// 近山高度資料的格式。建置程式和遊戲共用。
export const BLOCK = 3200; // 一塊的邊長（公尺）
export const STEP = 25; // 點的間距
export const N = BLOCK / STEP;
export const COARSE = 400; // 路的平均海拔，400 公尺一個點
// 某個位置附近的路平均海拔多少；範圍外取邊緣的值
export function groundAt({ x0, y0, w, v }, x, y) {
  const at = (q, n) => Math.max(0, Math.min(n - 1.001, q / COARSE));
  const [a, b] = [at(x - x0, w), at(y - y0, v.length / w)];
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const [f, g] = [a - i, b - j];
  const n = j * w + i;
  return (v[n] * (1 - f) + v[n + 1] * f) * (1 - g) + (v[n + w] * (1 - f) + v[n + w + 1] * f) * g;
}

// 高度存成 0 到 255：低的地方刻度細，高的地方刻度粗。0、1 都是平地，1 可以種樹
export const heightOf = (code) => (code < 2 ? 0 : ((code - 1) / 6) ** 2);
export const codeOf = (h) => (h < 0.02 ? 0 : Math.max(2, Math.min(255, Math.round(Math.sqrt(h) * 6) + 1)));

// 存「和左邊、下面推測值的差」，大多是很小的數字，壓縮後檔案小很多
const guess = (v, i, j) => { const w = N + 1; const n = j * w + i; const [a, b, c] = [i ? v[n - 1] : 0, j ? v[n - w] : 0, i && j ? v[n - w - 1] : 0]; return Math.max(0, Math.min(255, i && j ? a + b - c : a + b)); };
export function encode(v) {
  let out = '';
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const d = v[j * (N + 1) + i] - guess(v, i, j); out += String.fromCharCode(48 + (d < 0 ? -d * 2 - 1 : d * 2)); }
  return out;
}
export function decode(text) {
  const v = new Uint8Array((N + 1) ** 2);
  for (let j = 0, n = 0; j <= N; j++) for (let i = 0; i <= N; i++, n++) { const c = text.charCodeAt(n) - 48; v[n] = guess(v, i, j) + (c & 1 ? -(c + 1) / 2 : c / 2); }
  return v;
}
