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

// 低畫質時，跟不上每秒 60 張就逐步節省：先降低解析度，最低降到 1 倍；還是不夠，再把路邊小物和樹的距離縮短，共兩段。
// 全部省完也沒有變快，代表是手機把畫面鎖在每秒 30 張（例如 iPhone 的低耗電模式），就全部復原，不白白變糊。
const CHECK_FRAMES = 45;
const SKIP_FRAMES = 8; // 剛調整完的幾幀不準
const SLOW_MS = 18.5;
export const THRIFT = 2;
export class Resolution {
  constructor() { this.ratio = 1; this.thrift = 0; this.count = 0; this.total = 0; }

  reset(level) {
    this.level = level;
    this.ratio = Math.min(devicePixelRatio, level.ratio);
    this.thrift = 0;
    this.first = this.capped = null;
    this.count = this.total = 0;
  }

  // 每一幀呼叫，回傳 true 表示解析度或節省段數變了。切換分頁造成的長停頓不算
  frame(ms) {
    if (!this.level.adaptive || ms > 100) return false;
    if (++this.count <= SKIP_FRAMES) return false;
    this.total += ms;
    if (this.count < CHECK_FRAMES + SKIP_FRAMES) return false;
    const mean = this.total / CHECK_FRAMES;
    this.count = this.total = 0;
    if (mean < SLOW_MS) return false;
    // 已經知道是鎖在這個速度；除非明顯變得更慢，不然不動
    if (this.capped) { if (mean < this.capped * 1.25) return false; this.capped = this.first = null; }
    this.first ??= mean;
    if (this.ratio > 1) this.ratio = Math.max(1, this.ratio - 0.15);
    else if (this.thrift < THRIFT) this.thrift++;
    else if (mean > this.first * 0.93) { const { level } = this; this.reset(level); this.capped = mean; } else return false;
    return true;
  }
}
