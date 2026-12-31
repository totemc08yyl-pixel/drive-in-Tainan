// 導航狀態：下一個指示、剩餘距離、是否偏離或逆向。
const OFF_ROUTE_M = 25;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Navigator {
  constructor({ track, steps, startM = null }) {
    Object.assign(this, { track, steps, total: steps.at(-1).atM, wrongFor: 0, s: startM });
  }

  // 車子被瞬間移動後呼叫；s 是新位置在路線上的公尺數
  reset(s = null) { this.wrongFor = 0; this.s = s; }

  // stop 是計程車目前要去的上下車點 { atM, text }，比路線指示近就先顯示
  update(car, dt, stop = null) {
    const here = this.track.nearest(car.x, car.y, this.s);
    this.s = here.s;
    let next = this.steps.find((s) => s.atM > here.s + 1) ?? this.steps.at(-1);
    if (stop && stop.atM <= next.atM) next = here.s > stop.atM + 8 ? { type: 'back', atM: stop.atM, text: '停車區在後面，倒車回去' } : { type: 'stop', atM: stop.atM, text: stop.text };
    const off = here.d > OFF_ROUTE_M;
    const ahead = this.track.at(here.s);
    // 路口轉彎途中，車頭和路線方向本來就會差很多
    const turning = this.steps.some((s) => Math.abs(s.atM - here.s) < 20);
    const against = !off && !turning && car.speed > 1.5 && Math.cos(car.heading - ahead.heading) < -0.35;
    this.wrongFor = against ? this.wrongFor + dt : 0;
    return {
      here, next, off,
      wrongWay: this.wrongFor > 1.5,
      toNext: Math.abs(next.atM - here.s),
      remaining: Math.max(0, this.total - here.s),
      // 路線在車子的哪個方向，正值是左邊
      backBearing: wrap(Math.atan2(ahead.y - car.y, ahead.x - car.x) - car.heading),
    };
  }
}

export function distanceText(m) {
  if (m >= 1000) return `${(m / 1000).toFixed(1)} 公里`;
  if (m >= 100) return `${Math.round(m / 50) * 50} 公尺`.replace(/^1000 公尺$/, '1.0 公里');
  return `${Math.max(0, Math.round(m / 10) * 10)} 公尺`;
}
