// 方向燈。和真車一樣，轉完彎會自己跳掉；變換車道完成時也會關掉。
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Indicator {
  constructor() { this.off(); }

  off() { Object.assign(this, { side: null, time: 0, turned: 0, most: 0, heading: null }); }

  toggle(side, heading) {
    const same = this.side === side;
    this.off();
    if (!same) Object.assign(this, { side, heading });
  }

  update(car, dt) {
    if (!this.side) return;
    this.time += dt;
    this.turned += wrap(car.heading - this.heading);
    this.heading = car.heading;
    // 從轉向的反側極限算起，在圓環裡先左彎再右轉出去也算得到
    const toward = this.side === 'left' ? this.turned : -this.turned;
    this.most = Math.min(this.most, toward);
    if (toward - this.most > 0.7 && Math.abs(car.steer) < 0.04) this.off();
  }

  laneChanged(side) { if (this.side === side) this.off(); }

  get lit() { return this.side && this.time % 0.7 < 0.4 ? this.side : null; }
}
