// 計程車的一個班次：派客、上下車、跳表、評價。只算狀態，不碰畫面。
import { BRAKE, DELIVERY_FARE, FARE, HOLD_S, NIGHT_FARE, PASSED_M, PICKUP_M, STARS, SWERVE, TRIP_M, TRIPS, ZONE_M } from './taxi-settings.js';

const REASON = { red: '闖紅燈', hit: '發生碰撞', speed: '超速', turn: '沒打方向燈', lane: '車道偏移', brake: '急煞', swerve: '急轉', hook: '沒有兩段式左轉', inner: '騎禁行機車道', detour: '繞路', passed: '坐過頭', late: '太晚到' };
const QUOTE = {
  red: '紅燈就別趕了，我會怕。', hit: '撞到東西了，下次請小心。', speed: '開太快了，我不趕時間。', turn: '轉彎記得打燈。', lane: '車子一直壓線，坐得不太安心。',
  brake: '煞車可以再輕一點。', swerve: '轉彎晃得有點厲害。', detour: '好像繞了一點路。', passed: '目的地開過頭了。', late: '比我想的久。',
};

const DELIVERY_QUOTE = {
  ...QUOTE, red: '不用闖紅燈趕路，安全最重要。', hit: '袋子好像撞到了，路上小心。', speed: '慢慢來就好，我不趕。', lane: '路上騎穩一點比較安全。', brake: '湯有點灑出來了。', swerve: '餐點都歪一邊了。',
  hook: '左轉記得要待轉。', inner: '那條車道機車不能騎喔。', detour: '好像繞了一點路。', passed: '你騎過頭了。', late: '餐點有點涼了。',
};

// 兩種工作共用同一套流程，只差費率和說法
export const TAXI = {
  id: 'taxi', fare: FARE, quote: QUOTE, good: '開得很穩，謝謝！',
  stop: { pickup: (name) => `到${name}接乘客`, ride: (name) => `到${name}靠右停車` },
};
export const DELIVERY = {
  id: 'delivery', fare: DELIVERY_FARE, quote: DELIVERY_QUOTE, good: '送得又快又穩，謝謝！',
  stop: { pickup: (name) => `到${name}取餐`, ride: (name) => `送到${name}` },
};

export const fareFor = (metres, slowS, fare = FARE) => Math.round((fare.base + fare.step * (Math.ceil(Math.max(0, metres - fare.baseM) / fare.stepM) + Math.floor(slowS / fare.slowS))) * (fare.times ?? 1));

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Shift {
  // plan(從哪裡, 停靠點) 回傳行車路線 leg，到不了就回傳 null
  constructor(stops, plan, { trips = TRIPS, random = Math.random, job = TAXI, night = false, reach = TRIP_M } = {}) {
    Object.assign(this, { stops, plan, quota: trips, random, job, reach, rate: night && job === TAXI ? NIGHT_FARE : job.fare });
  }

  // 時間會走的時候，車資看乘客上車那一刻是不是夜間
  setNight(on) { if (this.job === TAXI && this.state !== 'ride') this.rate = on ? NIGHT_FARE : TAXI.fare; }

  start(car) {
    Object.assign(this, { trips: [], missed: 0, visited: new Set(), state: 'idle', from: null, to: null, leg: null, faults: [] });
    this.#call(car);
    this.relocate();
  }

  // 車子被瞬間移動或撞停後，舊的速度紀錄不能拿來判斷急煞
  relocate() { Object.assign(this, { hold: 0, speeds: [], swerving: 0, swerved: false }); }

  get goal() { return this.state === 'pickup' ? this.from : this.state === 'ride' ? this.to : null; }
  get target() { return this.goal && { ...this.goal, atM: this.leg.targetM }; }
  get fare() { return fareFor(this.metres, this.slow, this.rate); }
  get stars() { return Math.max(1, Math.round((5 - this.faults.reduce((sum, f) => sum + STARS[f], 0)) * 10) / 10); }
  get income() { return this.trips.reduce((sum, t) => sum + t.fare, 0); }
  get average() { return this.trips.length ? this.trips.reduce((sum, t) => sum + t.stars, 0) / this.trips.length : null; }

  // 直線距離在範圍內的停靠點，隨機順序；都沒有就由近到遠。
  // 這一班去過的地方排到後面，地點稀少的郊區才不會一直往返同兩處
  #around(p, [min, max], not = null) {
    const all = this.stops.filter((s) => s !== not && far(s, p) >= min).map((s) => ({ s, k: (far(s, p) <= max ? this.random() : 1 + far(s, p)) + (this.visited.has(s) ? 8000 : 0) }));
    return all.sort((a, b) => a.k - b.k).map((x) => x.s);
  }

  // 找一個開得到、不用原地迴轉、也不會繞太遠的停靠點
  #reach(from, options) {
    let spare = null;
    for (const stop of options.slice(0, 8)) {
      const leg = this.plan(from, stop);
      if (!leg) continue;
      const length = leg.targetM - leg.startM;
      if (!leg.steps.some((s) => s.uturn) && length < far(stop, from) * 2.2 + 300) return { stop, leg };
      if (!spare || length < spare.length) spare = { stop, leg, length };
    }
    return spare;
  }

  // 山區附近沒有夠遠的停靠點時，長途改派短一點的，免得繞好幾十公里
  #span(p) {
    const [min, max] = this.reach;
    return this.stops.some((s) => far(s, p) >= min && far(s, p) <= max) ? this.reach : [TRIP_M[0], max];
  }

  // 派下一位乘客
  #call(car) {
    const pickup = this.#reach(car, this.#around(car, PICKUP_M));
    const trip = pickup && this.#reach({ ...pickup.stop, id: pickup.stop.edge }, this.#around(pickup.stop, this.#span(pickup.stop), pickup.stop));
    if (!trip) { Object.assign(this, { state: 'done', from: null, to: null }); return; }
    Object.assign(this, { state: 'pickup', from: pickup.stop, to: trip.stop, leg: pickup.leg, hold: 0 });
    this.visited.add(pickup.stop).add(trip.stop);
  }

  reroute(car) {
    const leg = this.goal && this.plan(car, this.goal);
    if (leg) this.leg = leg;
    return leg;
  }

  // charges 是這一刻的違規紀錄。回傳發生的事件
  update(car, here, charges, dt) {
    const events = [];
    if (this.state === 'ride') this.#ride(car, charges, dt, events);
    const { target } = this;
    if (!target) return { events, hint: null };

    const road = this.leg.track.lanesAt(here.s);
    const inZone = Math.abs(here.s - target.atM) <= ZONE_M && here.d < road.half + 3;
    const inLane = here.offset < road.lo + 2.8;
    const stopped = Math.abs(car.speed) < 0.3;
    if (inZone && inLane && stopped) {
      this.hold += dt;
      if (this.hold >= HOLD_S) {
        if (this.state === 'pickup') this.#board(car, events);
        else this.#pay(car, events);
      }
      return { events, hint: null };
    }
    this.hold = 0;
    if (here.s > target.atM + PASSED_M && here.d < 20) {
      if (this.state === 'pickup') {
        this.missed++;
        events.push({ type: 'missed', name: target.name });
        this.#call(car);
      } else {
        if (!this.faults.includes('passed')) this.#fault('passed', events);
        this.reroute(car);
        events.push({ type: 'passed', name: target.name });
      }
    }
    return { events, hint: !inZone ? null : !inLane ? '請靠到最右側車道再停' : '停車區到了，請停妥' };
  }

  // 提早收班，車上的乘客不計
  close() { this.state = 'done'; }

  #board(car, events) {
    const leg = this.plan(car, this.to);
    if (leg) this.leg = leg;
    Object.assign(this, { state: 'ride', hold: 0, metres: 0, slow: 0, seconds: 0, faults: [], speeds: [], swerving: 0, swerved: false });
    this.direct = this.leg.targetM - this.leg.startM;
    // 合理時間：平均時速 20 公里，加上每個號誌平均等 18 秒
    this.fair = this.direct / 5.5 + 60 + this.leg.signals.length * 18;
    events.push({ type: 'board', name: this.to.name });
  }

  #pay(car, events) {
    if (this.metres > this.direct * 1.15 + 150) this.#fault('detour', events);
    if (this.seconds > this.fair) this.#fault('late', events);
    const counts = {};
    for (const f of this.faults) counts[f] = (counts[f] ?? 0) + 1;
    const worst = Object.keys(counts).sort((a, b) => STARS[b] * counts[b] - STARS[a] * counts[a]);
    const trip = {
      from: this.from.name, to: this.to.name, metres: this.metres, seconds: this.seconds, fare: this.fare, stars: this.stars,
      notes: worst.map((f) => REASON[f] + (counts[f] > 1 ? ` ${counts[f]} 次` : '')), quote: worst.length ? this.job.quote[worst[0]] : this.job.good,
    };
    this.trips.push(trip);
    if (this.trips.length >= this.quota) this.state = 'done'; else this.#call(car);
    events.push({ type: 'pay', trip, last: this.state === 'done' });
  }

  #fault(kind, events) {
    this.faults.push(kind);
    events.push({ type: 'fault', kind, reason: REASON[kind] });
  }

  #ride(car, charges, dt, events) {
    const v = Math.abs(car.speed);
    this.seconds += dt;
    this.metres += v * dt;
    if (v * 3.6 < this.job.fare.slowKmh) this.slow += dt;
    for (const c of charges) this.#fault(c.code, events);

    // 急煞：和 1 秒內的最高速比較。碰撞造成的驟停已經另外扣過
    this.speeds = this.speeds.filter((x) => (x.age += dt) <= BRAKE.withinS);
    if (charges.some((c) => c.code === 'hit')) this.speeds = [];
    this.speeds.push({ age: 0, v });
    if ((Math.max(...this.speeds.map((x) => x.v)) - v) * 3.6 >= BRAKE.dropKmh) { this.speeds = []; this.#fault('brake', events); }

    const side = v * 3.6 < SWERVE.aboveKmh ? 0 : Math.abs((v * v * Math.tan(car.steer)) / car.spec.wheelbase);
    if (side >= SWERVE.accel) this.swerving += dt;
    else if (side < SWERVE.accel / 2) { this.swerving = 0; this.swerved = false; }
    if (this.swerving >= SWERVE.forS && !this.swerved) { this.swerved = true; this.#fault('swerve', events); }
  }
}
