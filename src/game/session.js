// 一次遊玩的狀態：目前這一趟的路線、導航、違規、載客。只算狀態，不碰畫面。
import { Navigator } from './navigator.js';
import { Referee } from './referee.js';
import { LONG_TRIP_M, TRIP_M } from './taxi-settings.js';
import { DELIVERY, Shift, TAXI } from './taxi.js';

const FAR_M = 3000; // 超過這個距離就用比較快的找路方式，路線幾乎一樣短

export class Session {
  // goal 是駕駛練習或景點的終點 { edge, along, name }；沒有 goal 就是計程車模式
  constructor({ net, stops, goal = null, prefer = null, trips, random, moto = false, night = false, long = false, eager = 1 }) {
    Object.assign(this, { net, goal, moto, way: { prefer, eager, moto } });
    this.shift = goal ? null : new Shift(stops, (from, stop) => net.leg(from, stop, { moto, eager: Math.hypot(stop.x - from.x, stop.y - from.y) > FAR_M ? 2 : 1 }), { trips, random, night, reach: long && !moto ? LONG_TRIP_M : TRIP_M, job: moto ? DELIVERY : TAXI });
  }

  begin(car) {
    this.referee = null;
    this.lost = 0;
    if (this.shift) { this.shift.start(car); this.#follow(this.shift.leg); } else this.#follow(this.net.leg(car, this.goal, this.way));
  }

  #follow(leg) {
    if (!leg) return;
    this.leg = leg;
    this.guide = new Navigator(leg);
    if (this.referee) this.referee.follow(leg); else this.referee = new Referee(leg, { moto: this.moto });
    this.lost = 0;
  }

  // 從目前位置重新算到同一個目的地
  reroute(car) {
    const leg = this.shift ? this.shift.reroute(car) : this.net.leg(car, this.goal, this.way);
    this.#follow(leg);
    return Boolean(leg);
  }

  relocate(s = null) { this.guide.reset(s); this.referee.relocate(); this.shift?.relocate(); this.lost = 0; }

  get stop() {
    const target = this.shift?.target;
    return target ? { atM: target.atM, text: this.shift.job.stop[this.shift.state](target.name) } : null;
  }

  // extra 是這一刻的碰撞紀錄。回傳導航、規則判定和載客事件
  update(car, lamp, clock, dt, extra = []) {
    let nav = this.guide.update(car, dt, this.stop);
    // 開離路線，或在雙向道路上掉頭：重新規劃。逆向開進單行道時不規劃，只提醒
    this.lost = nav.off || nav.wrongWay ? this.lost + dt : 0;
    let rerouted = false;
    if (this.lost > (nav.off ? 1.2 : 0.2)) {
      const at = this.net.locate(car.x, car.y, car.heading, car.z);
      if (at && at.d < 12 && Math.cos(this.net.edges[at.id].angle - car.heading) > 0.6 && this.reroute(car)) {
        rerouted = true;
        nav = this.guide.update(car, 0, this.stop);
      } else this.lost = 0.5;
    }
    this.referee.stopZone = this.stop?.atM ?? null;
    const rules = this.referee.update(car, nav.here, lamp, clock, dt);
    const taxi = this.shift?.update(car, nav.here, [...extra, ...rules.fresh], dt) ?? null;
    if (taxi && this.shift.leg !== this.leg) this.#follow(this.shift.leg);
    return { nav, rules, taxi, rerouted };
  }
}
