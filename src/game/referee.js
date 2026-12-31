// 交通規則判定與扣分。輸入是車子狀態與路線資料，不碰畫面。
import { DRIFT_S, HIT_GAP_S, INNER_S, PASS_SCORE, POINTS, SPEEDING_S, START_SCORE, TURN_SIGNAL_M } from './rule-settings.js';
import { lightAt, pastStop, roundOf } from './signals.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SIDE = { left: '左', right: '右' };

export class Referee {
  constructor(leg, { moto = false } = {}) {
    this.moto = moto;
    this.lineM = moto ? 0.3 : 0.7; // 車身中心離標線多近算壓線，大約是車寬的一半
    this.reset();
    this.follow(leg);
  }

  // 換一條行車路線。分數和違規紀錄保留，判定改用新的路線
  follow({ track, spans, signals, steps }) {
    Object.assign(this, { track, spans, signals, signalled: new Set(), entered: new Set() });
    const all = steps.filter((s) => s.type === 'right' || s.type === 'left');
    // 緊接在上一個轉彎後面的，來不及再打一次燈，不判定
    this.turns = all.filter((s, i) => !i || s.atM - all[i - 1].atM > 25);
    // 車道判定暫停的範圍：路線轉彎、圓環，以及車道數改變的前後（標線會位移，不是駕駛的錯）
    const winding = steps.flatMap((s, i) => (s.type === 'roundabout' ? [[s.atM - 20, (steps[i + 1] ?? s).atM + 25]] : all.includes(s) ? [[s.atM - 15, s.atM + 25]] : []));
    // 很急的彎道，車身一定會壓到一點線
    const bends = track.cum.filter((s) => s > 8 && s < track.cum.at(-1) - 8 && Math.abs(wrap(track.at(s + 8).heading - track.at(s - 8).heading)) > 0.45).map((s) => [s - 12, s + 18]);
    const changes = track.segments.slice(1).flatMap((g, i) => {
      const [a, b] = [track.segments[i], g].map((x) => [x.road.lanes, x.oneway, x.road.ownLanes].join());
      return a === b ? [] : [[g.fromM - 35, g.fromM + 60]];
    });
    this.winding = winding;
    this.noLane = [...winding, ...changes, ...bends];
    this.gaps = [...spans.map((j) => [j.nearM - 2, j.farM + 2]), ...signals.map((g) => [g.stopM, g.farM + 2])];
    this.stopZone = null; // 計程車的停車區附近不判車道偏移，靠邊停車本來就會貼線
    this.relocate();
  }

  reset() {
    Object.assign(this, { score: START_SCORE, log: [], odometer: 0, lampAt: { left: -Infinity, right: -Infinity }, caught: new Map(), signalled: new Set(), entered: new Set(), hitAt: -Infinity, waitedAt: -Infinity, waiting: null, speeding: 0, speedCharged: false });
    this.relocate();
  }

  // 車子被瞬間移動（按 R）後，不能拿移動前的位置來判定
  relocate() { Object.assign(this, { front: null, s: null, lane: null, drift: 0, driftCharged: false, steady: 0, left: false, inner: 0, innerCharged: false }); }

  get passed() { return this.score >= PASS_SCORE; }

  #charge(code, title, reason, fix, here, clock) {
    this.score = Math.max(0, this.score - POINTS[code]);
    const item = { code, points: POINTS[code], title, reason, fix, clock, atM: here.s, road: this.track.segmentAt(here.s).name.replace(/[（）]/g, '') };
    this.log.push(item);
    this.fresh.push(item);
  }

  collide(what, kmh, here, clock) {
    this.fresh = [];
    if (clock - this.hitAt >= HIT_GAP_S) this.#charge('hit', '碰撞', `以時速 ${Math.max(1, Math.round(kmh))} 公里撞到${what}`, '保持車距和安全速度，看清楚再轉彎', here, clock);
    this.hitAt = clock;
    return this.fresh;
  }

  // 回傳這一刻新增的違規，以及給畫面用的狀態
  update(car, here, lamp, clock, dt) {
    this.fresh = [];
    this.odometer += Math.abs(car.speed) * dt;
    if (lamp) this.lampAt[lamp] = this.odometer;
    const road = this.track.lanesAt(here.s);
    const lean = wrap(car.heading - this.track.at(here.s).heading);
    const onRoad = here.d < road.half + 5;
    const limit = onRoad ? this.track.segmentAt(here.s).maxspeed.value : null;

    this.#redLight(car, here, clock);
    const over = this.#speed(car, here, limit, clock, dt);
    const hint = this.moto ? this.#waitBox(car, here, clock) : null;
    this.#routeTurn(here, lean, lamp, clock);
    this.#leaveTurn(car, here, road, lean, clock);
    const changed = this.#lanes(car, here, road, lean, lamp, clock, dt);
    if (this.moto) this.#innerLane(car, here, road, lean, clock, dt);
    this.s = here.s;
    return { fresh: this.fresh, limit, over, changed, hint };
  }

  #lampWithin(side, metres) { return this.odometer - this.lampAt[side] <= metres; }

  #redLight(car, here, clock) {
    const front = [car.x + (Math.cos(car.heading) * car.spec.length) / 2, car.y + (Math.sin(car.heading) * car.spec.length) / 2];
    const from = this.front;
    this.front = front;
    if (from === null || car.speed <= 0 || Math.hypot(front[0] - from[0], front[1] - from[1]) > 12) return;
    for (const g of this.signals) {
      if (Math.abs(g.stop[0] - front[0]) + Math.abs(g.stop[1] - front[1]) > 40 || Math.cos(car.heading - g.facing) < 0.3) continue;
      const now = pastStop(g, ...front);
      if (now.over < 0 || pastStop(g, ...from).over >= 0 || now.side > g.half + 1) continue;
      const round = roundOf(g, clock);
      if (lightAt(g, clock) !== 'red' || this.caught.get(g.id) === round) continue;
      this.caught.set(g.id, round); // 倒車後又往前，同一次紅燈不重複扣
      this.#charge('red', '闖紅燈', '紅燈時車頭越過停止線', '看到黃燈就準備停車，紅燈時停在停止線前', here, clock);
    }
  }

  #speed(car, here, limit, clock, dt) {
    // 和儀表顯示的整數比較，畫面顯示剛好等於速限時不會被扣分
    const kmh = Math.round(Math.abs(car.speed) * 3.6);
    if (limit === null || kmh <= limit) { this.speeding = 0; this.speedCharged = false; return false; }
    this.speeding += dt;
    if (this.speeding >= SPEEDING_S && !this.speedCharged) {
      this.speedCharged = true;
      this.#charge('speed', '超速', `速限 ${limit}，以時速 ${kmh} 公里持續超過 ${SPEEDING_S} 秒`, `放開油門，降到 ${limit} 公里以下`, here, clock);
    }
    return true;
  }

  // 路線指定的轉彎：進彎前 30 公尺內要打過燈
  #routeTurn(here, lean, lamp, clock) {
    for (const t of this.turns) {
      if (here.d < 15 && here.s >= t.atM - TURN_SIGNAL_M && here.s <= t.atM + 1) {
        this.entered.add(t);
        if (lamp === t.type) this.signalled.add(t);
      }
      if (this.entered.has(t) && here.s > t.atM + 6 && here.s < t.atM + 40 && here.d < 10 && Math.cos(lean) > 0.6) {
        if (t.wait) this.#directLeft(here, clock);
        else if (!this.signalled.has(t)) this.#noLamp(`${SIDE[t.type]}轉`, t.type, here, clock);
        this.entered.delete(t);
        this.signalled.delete(t);
      }
    }
  }

  // 自己轉進路線以外的路口
  #leaveTurn(car, here, road, lean, clock) {
    if (here.d < road.half && Math.abs(lean) < 0.35) this.left = false;
    if (this.left || car.speed < 1 || here.d < road.half + 2 || Math.abs(lean) < 0.8) return;
    this.left = true;
    if (here.d > 30 || this.winding.some(([a, b]) => here.s > a - 20 && here.s < b + 20)) return;
    if (!this.spans.some((j) => j.crossRoads.length && here.s > j.nearM - 8 && here.s < j.farM + 8)) return;
    const side = lean > 0 ? 'left' : 'right';
    if (side === 'left' && this.signals.some((g) => g.wait && here.s > g.stopM && here.s < g.farM + 15)) { this.#directLeft(here, clock); return; }
    if (!this.#lampWithin(side, TURN_SIGNAL_M + 20)) this.#noLamp(`${SIDE[side]}轉`, side, here, clock);
  }

  #directLeft(here, clock) {
    if (this.odometer - this.waitedAt > 60) this.#charge('hook', '機車未兩段式左轉', '這個路口要兩段式左轉，卻直接左轉', '綠燈時先直行到右前方的待轉格停妥，等橫向綠燈再走', here, clock);
  }

  // 機車待轉：停進待轉格、等橫向綠燈。回傳給騎士看的提示
  #waitBox(car, here, clock) {
    const at = (w) => { const [c, s] = [Math.cos(w.facing), Math.sin(w.facing)]; const [dx, dy] = [car.x - w.x, car.y - w.y]; return { along: dx * c + dy * s, side: Math.abs(dy * c - dx * s) }; };
    for (const { wait } of this.signals) {
      if (!wait || Math.abs(car.x - wait.x) + Math.abs(car.y - wait.y) > 6) continue;
      const p = at(wait);
      if (Math.abs(p.along) < 2 && p.side < 2 && Math.abs(car.speed) < 0.5) { this.waiting = wait; this.waitedAt = this.odometer; }
    }
    const now = this.waiting;
    if (now) {
      const p = at(now);
      const light = lightAt(now.light, clock);
      if (p.along > 3 || p.side > 5 || p.along < -5) {
        this.waiting = null;
        if (p.along > 3 && p.side <= 5 && light === 'red') this.#charge('red', '闖紅燈', '待轉時橫向還是紅燈就起步', '在待轉格等橫向號誌變綠再走', here, clock);
      } else if (Math.abs(car.speed) < 2) return light === 'green' ? '綠燈了，往前走' : '在待轉格等綠燈';
    }
    const next = this.turns.find((s) => s.wait && s.atM > here.s - 4 && s.atM - here.s < 55);
    return next && this.odometer - this.waitedAt > 60 ? '兩段式左轉：直行到右前方的待轉格停妥' : null;
  }

  // 同向兩車道以上時，內側車道禁行機車
  #innerLane(car, here, road, lean, clock, dt) {
    const s = here.s;
    const inside = road.count >= 2 && here.offset > road.hi - 3 + this.lineM && here.offset < road.hi;
    if (!inside || Math.cos(lean) < 0.8) { this.inner = 0; this.innerCharged = false; return; }
    if (car.speed < 1 || [...this.noLane, ...this.gaps].some(([a, b]) => s > a && s < b)) return;
    this.inner += dt;
    if (this.inner <= INNER_S || this.innerCharged) return;
    this.innerCharged = true;
    this.#charge('inner', '機車騎禁行機車道', `在內側車道騎了超過 ${INNER_S} 秒`, '打右方向燈，換到右邊的車道', here, clock);
  }

  #noLamp(action, side, here, clock) {
    this.#charge('turn', `${action}未打方向燈`, `${action}前沒有打${SIDE[side]}方向燈`, `${action}前 30 公尺先按 ${side === 'left' ? 'Q' : 'E'} 打${SIDE[side]}方向燈`, here, clock);
  }

  // 回傳剛完成變換車道的方向
  #lanes(car, here, road, lean, lamp, clock, dt) {
    const s = here.s;
    if (this.noLane.some(([a, b]) => s > a && s < b) || here.d > road.half + 5) { this.lane = null; this.drift = 0; this.driftCharged = false; return null; }
    if (this.stopZone !== null && Math.abs(s - this.stopZone) < 25) { this.lane = null; this.drift = 0; return null; }
    if (this.gaps.some(([a, b]) => s > a && s < b)) { this.drift = 0; return null; }
    if (car.speed < 1 || Math.cos(lean) < 0.8) return null; // 路口內沒有標線，先不計時

    const at = here.offset;
    const outside = at > road.hi + this.lineM || at < road.lo - this.lineM;
    const near = Math.round((at - road.lo) / 3) * 3 + road.lo;
    const onLine = !outside && Math.abs(at - near) < this.lineM;
    if (outside || onLine) {
      this.steady = 0;
      if (outside) this.lane = null;
      if (!outside && lamp) { this.drift = 0; return null; }
      this.drift += dt;
      if (this.drift < DRIFT_S || this.driftCharged) return null;
      this.driftCharged = true;
      const oncoming = !road.oneway && at > road.hi;
      if (outside && oncoming) this.#charge('lane', '車道偏移', `在對向車道行駛超過 ${DRIFT_S} 秒`, '靠右回到自己的車道，不要跨越分向線', here, clock);
      else if (outside) this.#charge('lane', '車道偏移', `開出車道外超過 ${DRIFT_S} 秒`, '回到路面邊線以內的車道', here, clock);
      else this.#charge('lane', '車道偏移', `沒打方向燈，壓線超過 ${DRIFT_S} 秒`, '保持在車道中央，要換車道先打方向燈', here, clock);
      return null;
    }
    const lane = Math.floor((at - road.lo) / 3); // 0 是最右側車道
    const before = this.lane;
    const wasCharged = this.driftCharged;
    this.steady += dt;
    if (this.steady < 0.3) return null; // 只是壓線邊緣晃動
    Object.assign(this, { lane, drift: 0, driftCharged: false });
    if (before === null || before === lane) return null;
    const side = lane > before ? 'left' : 'right';
    // 這次壓線已經扣過車道偏移，就不再加扣未打燈
    if (!wasCharged && !this.#lampWithin(side, 45)) this.#noLamp(`往${SIDE[side]}變換車道`, side, here, clock);
    return side;
  }
}
