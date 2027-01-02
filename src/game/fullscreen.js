// 全螢幕。Android 和電腦按一下就能全螢幕；iPhone 的瀏覽器不開放這個功能，只有「加入主畫面」再打開才沒有網址列。
const page = globalThis.document;
const root = page?.documentElement;
const ask = root?.requestFullscreen ?? root?.webkitRequestFullscreen;
const active = () => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);

// 這支手機該怎麼做才會全螢幕。回傳 { text, link }，不需要說明時是 null
export function helpFor(agent) {
  const apple = /iPhone|iPod|iPad/.test(agent);
  if (/\bLine\//i.test(agent)) return { text: 'LINE 裡面沒辦法全螢幕，請改用手機的瀏覽器玩。', link: '用瀏覽器打開' };
  if (/Instagram|FBAN|FBAV|FB_IAB|Threads|Barcelona/i.test(agent)) return { text: `這裡沒辦法全螢幕。請按右上角「⋯」，選「在外部瀏覽器開啟」${apple ? '，再加入主畫面' : ''}。`, link: null };
  if (apple) return { text: 'iPhone 要全螢幕：按瀏覽器的「分享」（有些在「⋯」裡），選「加入主畫面」，再從主畫面的圖示打開。', link: null };
  return { text: '這個瀏覽器不支援全螢幕，請改用 Chrome 打開。', link: null };
}

// auto：手機按「出發」時自動進全螢幕。自己按過「離開全螢幕」就記住，不再自動進去
export function createFullscreen({ auto, button, help, starters }) {
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  const able = Boolean(ask) && (page.fullscreenEnabled ?? page.webkitFullscreenEnabled ?? false);
  const load = () => { try { return localStorage.getItem('fullscreen'); } catch { return null; } };
  const save = (v) => { try { localStorage.setItem('fullscreen', v); } catch { /* 無痕模式不能存 */ } };
  const show = () => { button.hidden = installed || !able; button.textContent = active() ? '離開全螢幕' : '全螢幕'; };
  async function enter() {
    if (installed || !able || active()) return;
    try {
      await ask.call(root, { navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch { /* 不給全螢幕或不能鎖橫向，照樣能玩 */ }
  }
  button.onclick = () => {
    if (active()) { save('off'); (page.exitFullscreen ?? page.webkitExitFullscreen).call(page); } else { save('on'); enter(); }
  };
  if (auto) for (const el of starters) el.addEventListener('click', () => { if (load() !== 'off') enter(); });
  for (const name of ['fullscreenchange', 'webkitfullscreenchange']) page.addEventListener(name, () => { show(); dispatchEvent(new Event('resize')); });
  show();
  const tip = auto && !installed && !able ? helpFor(navigator.userAgent) : null;
  help.hidden = !tip;
  if (tip) {
    const [text, link] = help.children;
    text.textContent = tip.text;
    link.hidden = !tip.link;
    // LINE 看到這個參數會改用手機的瀏覽器開
    if (tip.link) { const url = new URL(location.href); url.searchParams.set('openExternalBrowser', '1'); link.href = url; link.textContent = tip.link; }
  }
}
