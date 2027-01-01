// 車流裡每台車長什麼樣子：由車子的亂數 color（0 到 1）決定，同一台車永遠一樣。只影響外觀。
export const CAR_PAINTS = [0xe4e4df, 0xaeb4b8, 0x6c747a, 0x16191c, 0x7a1418, 0x173a66, 0xe4e4df, 0x5a5848];
export const TAXI_PAINT = 0xe0a000;
// 小貨車：藍色最多，再來是白色
export const TRUCK_PAINTS = [0x1f4f8c, 0x1f4f8c, 0xe6e6e0, 0xe6e6e0, 0x2c6b55];

export const VAN_PAINTS = [0xe8e8e3, 0xe8e8e3, 0xaab0b4, 0x35505f, 0x8f8a7c];
const BIN_PAINT = 0xe8b923;

export function lookOf(color, small = false) {
  const r = (k) => (color * k) % 1;
  const pick = (list, k) => list[Math.floor(r(k) * list.length)];
  const kind = r(97);
  // 每八輛小貨車有一輛是垃圾車，會放音樂
  if (kind < 0.15 && r(617) < 0.125) return { type: 'truck', paint: BIN_PAINT, bin: true };
  if (kind < 0.15) return { type: 'truck', paint: pick(TRUCK_PAINTS, 389), box: r(211) < 0.4 };
  if (kind < 0.25) return { type: 'sedan', paint: TAXI_PAINT, taxi: true };
  if (kind < 0.36) return { type: 'van', paint: pick(VAN_PAINTS, 433) };
  // 手機只用一種轎車，少畫幾次
  return { type: small || kind < 0.56 ? 'sedan' : kind < 0.77 ? 'hatch' : 'suv', paint: pick(CAR_PAINTS, 1) };
}
