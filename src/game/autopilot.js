// 測試與 ?debug 用的守法駕駛：沿行車軌跡開、看燈號和速限、進彎減速並打燈、在停車區停妥。
import { lightAt, pastStop } from './signals.js';
import { gapAhead } from './traffic.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 前方每一處的速限和彎道，都換算成現在最多能開多快（以每秒 3 公尺減速）
export function capAhead(path, track, s) {
  const end = path.cum.at(-1);
  let want = Infinity;
  for (let k = 0; k <= 48; k += 3) {
    const at = (d) => path.at(Math.max(0.01, Math.min(end, s + k + d))).heading;
    const bend = Math.abs(wrap(at(4) - at(-4)));
    const cap = Math.min(bend > 0.08 ? Math.max(3, Math.sqrt(14 / bend)) : Infinity, track.segmentAt(path.toRoute(Math.min(end, s + k))).maxspeed.value / 3.6);
    want = Math.min(want, Math.sqrt(cap * cap + 6 * Math.max(0, k - 5)));
  }
  return want;
}

export function autopilot({ track, signals, steps }, { traffic = null } = {}) {
  const path = track.lanePath();
  const end = path.cum.at(-1);
  let last = null;
  // 行車軌跡上離待轉格最近的位置
  const boxAt = ({ atM, wait }) => {
    let best = { d: Infinity };
    for (let q = 0; q < end; q += 0.5) { if (Math.abs(path.toRoute(q) - atM) > 25) continue; const p = path.at(q); const d = Math.hypot(p.x - wait.x, p.y - wait.y); if (d < best.d) best = { d, q }; }
    return best.q;
  };
  const waits = steps.filter((s) => s.wait).map((s) => ({ step: s, wait: s.wait, m: boxAt(s), state: null }));
  return (car, clock, lamp, target = null) => {
    const here = path.nearest(car.x, car.y, last);
    last = here.s;
    const s = path.toRoute(here.s);
    const v = Math.abs(car.speed);
    const { length } = car.spec;
    const w = waits.find((x) => x.state !== 'done' && s > x.step.atM - 60 && s < x.step.atM + 12);
    const ahead = w && w.m - here.s < 14 ? w.wait : path.at(Math.min(end - 0.01, here.s + 3 + v * 0.5));
    // 快到待轉格時保持直行，不要提早切過去
    const e = w && Math.hypot(ahead.x - car.x, ahead.y - car.y) < 2 ? 0 : wrap(Math.atan2(ahead.y - car.y, ahead.x - car.x) - car.heading);
    let want = capAhead(path, track, here.s) - 0.3;
    // 前方有車就保持距離
    // 除了照軌跡看，也看車頭正前方，以及側面來車 0.8 秒後的位置
    const ray = { cum: [0, 40], at: (d) => ({ x: car.x + Math.cos(car.heading) * d, y: car.y + Math.sin(car.heading) * d, heading: car.heading }) };
    const soon = (traffic?.cars ?? []).filter((c) => c.speed > 0.5 && Math.abs(Math.sin(c.heading - car.heading)) > 0.3).map((c) => ({ ...c, x: c.x + Math.cos(c.heading) * c.speed * 0.8, y: c.y + Math.sin(c.heading) * c.speed * 0.8 }));
    const fronts = traffic ? [gapAhead(path, here.s, car, traffic.cars, 14 + v * 3, 1), gapAhead(ray, 0, car, traffic.cars, length / 2 + 1.5 + v * v / 8, 0.3), gapAhead(path, here.s, car, soon, 8 + v * 1.5)] : [];
    if (traffic?.gates) fronts.push(gapAhead(path, here.s, car, traffic.gates(car), 20 + v * 4, 1));
    for (const front of fronts) if (front) want = Math.min(want, front.gap < 2.5 ? 0 : Math.sqrt(Math.max(0, front.speed) ** 2 + 5 * (front.gap - 2.5)));
    if (Math.abs(e) > 0.35) want = Math.min(want, Math.abs(e) > 0.8 ? 3 : 4.5); // 還沒轉正之前不加速
    const g = signals.find((x) => x.stopM > s + length / 2 - 0.2);
    // 靠近時直接量車頭到停止線的距離，彎道上才準
    const nose = g && pastStop(g, car.x + (Math.cos(car.heading) * length) / 2, car.y + (Math.sin(car.heading) * length) / 2);
    const room = g ? Math.min(g.stopM - s - length / 2, g.stopM - s < 40 && nose.over > -12 && nose.over < 0 ? -nose.over : Infinity) - 1 : Infinity;
    const light = g && lightAt(g, clock);
    if (g && light !== 'green' && light !== 'blink' && (light === 'red' || room > v ** 2 / 8 - 1)) want = Math.min(want, room <= 0.3 ? 0 : Math.sqrt(6 * room));
    if (target && target.atM > s - 5) want = Math.min(want, target.atM - s <= 0.5 ? 0 : Math.sqrt(5 * (target.atM - s)));
    // 機車兩段式左轉：直行停進待轉格，等橫向綠燈
    if (w) {
      const near = Math.hypot(car.x - w.wait.x, car.y - w.wait.y);
      if (near < 2 && v < 0.3) w.state = 'waiting';
      if (w.state === 'waiting' && lightAt(w.wait.light, clock) === 'green') w.state = 'done';
      else if (near < 45) want = Math.min(want, near < 0.8 || w.m - here.s < -1 ? 0 : Math.sqrt(5 * near));
    }
    const turn = steps.find((t) => (t.type === 'right' || t.type === 'left') && !t.wait && s > t.atM - 29 && s < t.atM);
    if (turn && lamp.side !== turn.type) lamp.toggle(turn.type, car.heading);
    return { throttle: car.speed < want ? 1 : 0, brake: car.speed > want + 0.8 || want === 0 ? 1 : 0, steer: Math.abs(e) < 0.02 ? 0 : Math.sign(e) };
  };
}
