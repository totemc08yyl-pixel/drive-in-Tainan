// 只有網址加 ?debug 時才載入：用真的按鍵事件自動開車，並記錄提示與耗時。加 ?touch 時改按畫面上的觸控鈕。
import { autopilot } from './autopilot.js';
import { isTurned } from './input.js';

export function createAuto(game) {
  let leg = null;
  let drive = null;
  const down = new Set();
  const touch = document.body.classList.contains('touch');
  // 每個動作用一根手指：按鈕、手指編號、按在按鈕的哪個位置
  const FINGER = { KeyW: ['#gas', 101, 0.5], KeyS: ['#stop', 102, 0.5], KeyA: ['#steer', 103, 0.2], KeyD: ['#steer', 104, 0.8], KeyQ: ['#turn-left', 105, 0.5], KeyE: ['#turn-right', 106, 0.5] };
  const finger = (code, type) => {
    const [sel, pointerId, x] = FINGER[code];
    const box = document.querySelector(sel).getBoundingClientRect();
    document.querySelector(sel).dispatchEvent(new PointerEvent(type, { pointerId, ...(isTurned() ? { clientX: box.left + box.width / 2, clientY: box.top + box.height * x } : { clientX: box.left + box.width * x, clientY: box.top + box.height / 2 }), bubbles: true, cancelable: true }));
  };
  const press = (code, on) => {
    if (Boolean(on) === down.has(code)) return;
    if (on) down.add(code); else down.delete(code);
    if (touch) { finger(code, on ? 'pointerdown' : 'pointerup'); return; }
    dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code }));
  };
  const lamp = { get side() { return game.lamp.side; }, toggle(side) { const code = side === 'right' ? 'KeyE' : 'KeyQ'; if (touch) finger(code, 'pointerdown'); else dispatchEvent(new KeyboardEvent('keydown', { code })); } };
  return async (minutes, until = () => false) => {
    const toasts = [];
    const cost = [];
    let last = '';
    for (let i = 0; i < minutes * 3600 && game.mode === 'driving' && !until(); i++) {
      if (leg !== game.leg) { leg = game.leg; drive = autopilot(leg, { traffic: game.traffic }); }
      const c = drive(game.car, game.clock, lamp, game.shift?.target ?? null);
      press('KeyW', c.throttle); press('KeyS', c.brake); press('KeyA', c.steer > 0); press('KeyD', c.steer < 0);
      if (i % 30 === 0) await new Promise((r) => setTimeout(r)); // 讓分塊有機會下載
      const t0 = performance.now();
      game.advance(1 / 60);
      cost.push(performance.now() - t0);
      const toast = document.querySelector('#toast');
      const text = toast.hidden ? '' : toast.innerText.replace(/\n+/g, '｜');
      if (text && text !== last) toasts.push(text);
      last = text;
    }
    for (const code of [...down]) press(code, false);
    cost.sort((a, b) => a - b);
    return { mode: game.mode, minutes: (game.clock / 60).toFixed(1), violations: game.referee.log.length, state: game.shift?.state, trips: game.shift?.trips.length, income: game.shift?.income, average: game.shift?.average, toasts, ms99: cost[Math.floor(cost.length * 0.99)], msMax: cost.at(-1), tiles: game.world.tiles.size };
  };
}
