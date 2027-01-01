// 用 e.code（鍵盤位置）而不是 e.key，這樣開著注音輸入法時 WASD 也有效。
const KEYS = {
  ArrowUp: 'throttle', KeyW: 'throttle', ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

// iPhone 的 Safari 不理會網頁「不要放大」的設定，LINE 裡的瀏覽器也一樣會放大，所以連點和雙指都直接擋掉。
// 選單裡的按鈕、下拉選單和連結照常能點
export function blockZoom(page = document) {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  const options = { passive: false };
  for (const name of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) page.addEventListener(name, stop, options);
  const control = (e) => e.target.closest?.('a, button, select, input, label');
  const menu = (e) => e.target.closest?.('#menu');
  page.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && menu(e)) stop(e); else if (!menu(e) && !e.target.closest?.('a')) stop(e); }, options);
  page.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !menu(e)) stop(e); }, options);
  let last = -1e9;
  page.addEventListener('touchend', (e) => { if (e.timeStamp - last < 400 && menu(e) && !control(e)) stop(e); last = e.timeStamp; }, options);
}

// 畫面自己轉了 90 度時，畫面上的左右是手機的上下
export const isTurned = () => document.documentElement.classList.contains('turned');

export function createInput({ onPause, onReset, onSignal, onHorn, onMute, isActive }) {
  const held = new Set();
  const touched = new Map(); // 手指編號 → 按著的動作

  // 手機按鈕。每根手指各自記錄，可以同時踩油門和轉向
  const button = (el, actionOf) => {
    const set = (e) => { const a = actionOf(e); if (isActive() && a) touched.set(e.pointerId, a); else touched.delete(e.pointerId); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); set(e); try { el.setPointerCapture(e.pointerId); } catch { /* 手指已經離開 */ } });
    el.addEventListener('pointermove', (e) => { if (touched.has(e.pointerId)) set(e); });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(name, (e) => touched.delete(e.pointerId));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  const pad = document.querySelector('#steer');
  // 左右轉是同一塊，手指不用離開就能換邊
  button(pad, (e) => { const box = pad.getBoundingClientRect(); return (isTurned() ? e.clientY < box.top + box.height / 2 : e.clientX < box.left + box.width / 2) ? 'left' : 'right'; });
  button(document.querySelector('#gas'), () => 'throttle');
  button(document.querySelector('#stop'), () => 'brake');
  const tap = (id, run) => document.querySelector(id).addEventListener('pointerdown', (e) => { e.preventDefault(); if (isActive()) run(); });
  tap('#turn-left', () => onSignal('left'));
  tap('#turn-right', () => onSignal('right'));
  tap('#pause', onPause);
  tap('#horn', () => onHorn(true));
  for (const name of ['pointerup', 'pointercancel', 'pointerleave']) document.querySelector('#horn').addEventListener(name, () => onHorn(false));
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); onPause(); return; }
    if (!isActive()) return; // 選單開著時，方向鍵與 Enter 留給選單
    if (KEYS[e.code]) { e.preventDefault(); held.add(e.code); }
    if (e.repeat) return;
    if (e.code === 'KeyH') onHorn(true);
    if (e.code === 'KeyM') onMute();
    if (e.code === 'KeyR') onReset();
    if (e.code === 'KeyQ') onSignal('left');
    if (e.code === 'KeyE') onSignal('right');
  });
  addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'KeyH') onHorn(false); });
  // 切走視窗時收不到 keyup，先全部放開，免得車子自己一直加速
  addEventListener('blur', () => { held.clear(); touched.clear(); onHorn(false); });
  const on = (name) => ([...held].some((code) => KEYS[code] === name) || [...touched.values()].includes(name) ? 1 : 0);
  return {
    read() {
      const now = { throttle: on('throttle'), brake: on('brake'), steer: on('left') - on('right') };
      for (const [el, lit] of [['#gas', now.throttle], ['#stop', now.brake], ['#steer .l', now.steer > 0], ['#steer .r', now.steer < 0]]) document.querySelector(el).classList.toggle('held', Boolean(lit));
      return now;
    },
    clear: () => { held.clear(); touched.clear(); },
  };
}
