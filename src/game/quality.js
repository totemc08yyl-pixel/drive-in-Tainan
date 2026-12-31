// 畫質高低。只影響畫面，不影響駕駛、規則和路線。
const KEY = 'tainan-taxi-quality';

export const LEVELS = {
  high: { id: 'high', shadowMap: 4096, shadowReach: 80, shadowBias: 0.04, ratio: 2, adaptive: false, rich: true },
  low: { id: 'low', shadowMap: 1024, shadowReach: 45, shadowBias: 0.08, ratio: 1.5, adaptive: true, rich: false },
};

// 沒選過時，手機用低、電腦用高。瀏覽器不給存檔（例如無痕模式）也能玩
export function savedLevel(phone) {
  let id = null;
  try { id = localStorage.getItem(KEY); } catch { /* 讀不到就用預設 */ }
  return LEVELS[id] ?? (phone ? LEVELS.low : LEVELS.high);
}
export function saveLevel(level) {
  try { localStorage.setItem(KEY, level.id); } catch { /* 存不了就只在這次有效 */ }
}

// 低畫質時，跟不上每秒 60 張就逐步降低解析度，最低降到 1 倍
const CHECK_FRAMES = 45;
const SLOW_MS = 18.5;
export class Resolution {
  constructor() { this.ratio = 1; this.count = 0; this.total = 0; }

  reset(level) {
    this.level = level;
    this.ratio = Math.min(devicePixelRatio, level.ratio);
    this.count = this.total = 0;
  }

  // 每一幀呼叫，回傳 true 表示解析度變了。切換分頁造成的長停頓不算
  frame(ms) {
    if (!this.level.adaptive || ms > 100) return false;
    this.total += ms;
    if (++this.count < CHECK_FRAMES) return false;
    const mean = this.total / this.count;
    this.count = this.total = 0;
    if (mean < SLOW_MS || this.ratio <= 1) return false;
    this.ratio = Math.max(1, this.ratio - 0.15);
    return true;
  }
}
