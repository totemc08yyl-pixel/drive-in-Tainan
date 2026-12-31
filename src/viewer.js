// 路線 A 的 2D 檢視頁：畫出路線與周邊，並列出缺漏資料。
const $ = (sel) => document.querySelector(sel);
const canvas = $('#map');
const ctx = canvas.getContext('2d');
const css = getComputedStyle(document.documentElement);
const color = Object.fromEntries(['ink', 'ok', 'miss', 'minor', 'focus', 'land'].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));

const load = async (name) => {
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`讀不到 data/${name}.json（${res.status}）`);
  return res.json();
};
let route, around, gapFile, filler;
try {
  [route, around, gapFile, filler] = await Promise.all(['route-a', 'surroundings-a', 'gaps-a', 'filler-a'].map(load));
} catch (err) {
  $('#route-info').textContent = `${err.message}。請先執行 npm run fetch 和 npm run build，再用 npm start 開啟。`;
  throw err;
}
const { gaps, summary } = gapFile;

const km = (m) => (m / 1000).toFixed(2);
const segKnown = (field) => (s) => !['missing', 'assumed'].includes(s[field].source);
const TABS = {
  signals: {
    label: '號誌待確認', count: summary.signals.missing,
    summary: `沿線 ${summary.signals.total} 個路口或號誌點，${summary.signals.known} 個有號誌資料，${summary.signals.missing} 個待確認，其中 ${summary.signals.highPriority} 個優先。OSM 也沒有任何路口的燈號秒數。`,
    legend: [['ok', '有號誌'], ['miss', '優先確認', 'ring'], ['minor', '次要待確認', 'ring']],
    filter: '只看優先確認', lists: [[null, gaps.signals]],
  },
  maxspeed: {
    label: '缺速限', count: summary.maxspeed.missing, field: 'maxspeed',
    summary: `${summary.maxspeed.total} 段中缺 ${summary.maxspeed.missing} 段，共 ${km(summary.maxspeed.missingM)} 公里。推定值依道路交通安全規則第 93 條，仍要以現場標誌為準。`,
    legend: [['ok', '有速限', 'bar'], ['miss', '缺速限，使用推定值', 'bar']], lists: [[null, gaps.maxspeed]],
  },
  lanes: {
    label: '缺車道數', count: summary.lanes.missing, field: 'lanes',
    summary: `${summary.lanes.total} 段中缺 ${summary.lanes.missing} 段車道數，共 ${km(summary.lanes.missingM)} 公里。禁行機車車道則是 ${summary.motorcycleBan.missing} 段都沒有資料。`,
    legend: [['ok', '有車道數', 'bar'], ['miss', '缺車道數', 'bar']], lists: [['缺車道數', gaps.lanes], ['缺禁行機車車道', gaps.motorcycleBan]],
  },
  buildings: {
    label: '建物缺高度', count: summary.buildings.missingHeight,
    summary: `路線兩側 ${around.buildingRadiusM} 公尺內有 ${summary.buildings.total} 棟，${summary.buildings.missingHeight} 棟沒有高度。另有 ${summary.buildings.emptyStretches} 段路旁完全沒有建物，可能是空地，也可能是 OSM 還沒畫。遊戲在市區空白處補了 ${filler.buildings.length} 棟示意方塊屋，不是真實建物。`,
    legend: [['ok', '有高度或樓層'], ['miss', '缺高度'], ['minor', '路旁沒有建物', 'bar'], ['ink', '示意方塊屋（虛線框）', 'ring']], lists: [['路旁沒有建物的路段', gaps.buildingEmpty], ['缺高度的建物', gaps.buildingHeight]],
  },
};

const state = { tab: 'signals', selected: null, onlyHigh: false };
const view = { x: 0, y: 0, scale: 0.1 }; // 畫面中心的世界座標，以及每公尺幾個 CSS 像素
let size = { w: 0, h: 0 };

// ---------- 座標 ----------
const toScreen = ([x, y]) => [(x - view.x) * view.scale + size.w / 2, size.h / 2 - (y - view.y) * view.scale];
const toWorld = (sx, sy) => [(sx - size.w / 2) / view.scale + view.x, (size.h / 2 - sy) / view.scale + view.y];
const boundsOf = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const routeBounds = boundsOf(route.line);
for (const item of [...around.roads, ...around.buildings, ...filler.buildings]) item.bounds = boundsOf(item.points);

const cum = [0];
for (let i = 1; i < route.line.length; i++) cum.push(cum[i - 1] + Math.hypot(route.line[i][0] - route.line[i - 1][0], route.line[i][1] - route.line[i - 1][1]));
function sliceLine(fromM, toM) {
  const at = (s) => {
    const i = Math.min(Math.max(1, cum.findIndex((c) => c >= s)), cum.length - 1);
    const t = Math.min(1, Math.max(0, (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
    return [0, 1].map((k) => route.line[i - 1][k] + t * (route.line[i][k] - route.line[i - 1][k]));
  };
  return [at(fromM), ...route.line.filter((_, i) => cum[i] > fromM && cum[i] < toM), at(Math.min(toM, cum.at(-1)))];
}

// ---------- 繪圖 ----------
const ROAD_WIDTH = { primary: 14, secondary: 12, tertiary: 10, unclassified: 7, residential: 6, living_street: 5, service: 4 };
const trace = (pts) => {
  ctx.beginPath();
  pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](...toScreen(p)));
};
const stroke = (pts, style, width) => { trace(pts); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke(); };

function draw() {
  const dpr = devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = color.land;
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.lineCap = ctx.lineJoin = 'round';
  const [x0, y1] = toWorld(0, 0);
  const [x1, y0] = toWorld(size.w, size.h);
  const visible = (b) => b[2] > x0 && b[0] < x1 && b[3] > y0 && b[1] < y1;

  for (const r of around.roads) {
    if (!visible(r.bounds)) continue;
    stroke(r.points, '#ffffff', Math.max(1, (ROAD_WIDTH[r.highway.replace('_link', '')] ?? 5) * view.scale));
  }
  const byHeight = state.tab === 'buildings';
  for (const b of around.buildings) {
    if (!visible(b.bounds)) continue;
    trace(b.points);
    ctx.closePath();
    ctx.fillStyle = byHeight ? (b.heightM || b.levels ? color.ok : color.miss) : '#c3ccca';
    ctx.globalAlpha = byHeight ? 0.65 : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (byHeight && view.scale > 0.25) {
    ctx.setLineDash([4, 3]);
    for (const b of filler.buildings) if (visible(b.bounds)) stroke([...b.points, b.points[0]], '#5a6a70', 1.2);
    ctx.setLineDash([]);
  }

  const width = Math.max(4, 9 * view.scale);
  stroke(route.line, '#ffffff', width + 4);
  const { field } = TABS[state.tab];
  if (field) for (const s of route.segments) stroke(route.line.slice(s.fromIndex, s.toIndex + 1), segKnown(field)(s) ? color.ok : color.miss, width);
  else stroke(route.line, state.tab === 'signals' ? '#6f8790' : color.ink, width);
  if (byHeight) for (const g of gaps.buildingEmpty) stroke(offset(sliceLine(g.fromM, g.toM), g.key.startsWith('left') ? 1 : -1, width / 2 + 5), color.minor, 4);

  if (state.selected?.toM) stroke(sliceLine(state.selected.fromM, state.selected.toM), color.focus, width + 5);
  if (state.tab === 'signals') drawJunctions();
  if (view.scale > 0.6) drawRoadNames(visible);
  endpoint(route.start, '起點 嘉藥');
  endpoint(route.end, '終點 火車站前站');
  if (state.selected) {
    const [x, y] = toScreen(state.selected.position);
    ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.strokeStyle = color.focus; ctx.lineWidth = 4; ctx.stroke();
  }
  drawScale();
}

// 把折線往左（1）或往右（-1）平移固定像素
function offset(pts, side, px) {
  const d = (px / view.scale) * side;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] - ((b[1] - a[1]) / len) * d, p[1] + ((b[0] - a[0]) / len) * d];
  });
}

const junctionStyle = (j) => (j.signal.source === 'missing' ? (j.major ? 'miss' : 'minor') : 'ok');
const showJunction = (j) => !state.onlyHigh || junctionStyle(j) === 'miss';
function drawJunctions() {
  const r = Math.min(9, Math.max(3.5, 4 + view.scale * 3));
  for (const kind of ['minor', 'ok', 'miss']) {
    for (const j of route.junctions) {
      if (junctionStyle(j) !== kind || !showJunction(j)) continue;
      const [x, y] = toScreen(j.position);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = kind === 'ok' ? color.ok : '#fff';
      ctx.fill();
      ctx.lineWidth = kind === 'ok' ? 1.5 : 3;
      ctx.strokeStyle = kind === 'ok' ? '#fff' : color[kind];
      ctx.stroke();
    }
  }
}

const labelFont = (px, weight = 400) => `${weight} ${px}px "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif`;
function text(str, x, y, px, weight, fill = color.ink) {
  ctx.font = labelFont(px, weight);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgb(255 255 255 / .9)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}
function drawRoadNames(visible) {
  const placed = [];
  ctx.textAlign = 'center';
  for (const r of around.roads) {
    if (!r.name || !visible(r.bounds) || (r.highway === 'service' && view.scale < 2)) continue;
    const [x, y] = toScreen(r.points[Math.floor(r.points.length / 2)]);
    if (placed.some((p) => Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 20) || placed.some((p) => p.name === r.name && Math.hypot(p.x - x, p.y - y) < 260)) continue;
    placed.push({ x, y, name: r.name });
    text(r.name, x, y, 12);
  }
  ctx.textAlign = 'left';
}
function endpoint(p, label) {
  const [x, y] = toScreen(p.position);
  ctx.fillStyle = color.ink;
  ctx.fillRect(x - 7, y - 7, 14, 14);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(x - 7, y - 7, 14, 14);
  text(label, x + 14, y + 5, 14, 600);
}
function drawScale() {
  const m = [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5].find((v) => v * view.scale <= 120) ?? 5;
  const el = $('#scale');
  el.style.width = `${m * view.scale}px`;
  el.firstElementChild.textContent = m >= 1000 ? `${m / 1000} km` : `${m} m`;
}

let queued = false;
const redraw = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; draw(); });
};

// ---------- 視角 ----------
function fit() {
  const [a, b, c, d] = routeBounds;
  view.x = (a + c) / 2; view.y = (b + d) / 2;
  view.scale = Math.min((size.w - 140) / (c - a), (size.h - 80) / (d - b));
  redraw();
}
function zoomAt(sx, sy, factor) {
  const before = toWorld(sx, sy);
  view.scale = Math.min(12, Math.max(0.02, view.scale * factor));
  const after = toWorld(sx, sy);
  view.x += before[0] - after[0]; view.y += before[1] - after[1];
  redraw();
}
function focusOn(gap) {
  [view.x, view.y] = gap.position;
  const length = gap.toM ? gap.toM - gap.fromM : 0;
  view.scale = Math.min(2.2, length ? (Math.min(size.w, size.h) * 0.75) / length : 2.2);
  redraw();
}

let first = true;
new ResizeObserver(() => {
  size = { w: canvas.clientWidth, h: canvas.clientHeight };
  canvas.width = size.w * (devicePixelRatio || 1);
  canvas.height = size.h * (devicePixelRatio || 1);
  if (first && size.w) { first = false; fit(); }
  draw();
}).observe(canvas);

// ---------- 操作：滑鼠、觸控、鍵盤 ----------
const pointers = new Map();
let moved = 0;
const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, local(e));
  if (pointers.size === 1) moved = 0;
  canvas.classList.add('dragging');
  hideTip();
});
canvas.addEventListener('pointermove', (e) => {
  const now = local(e);
  const last = pointers.get(e.pointerId);
  if (!last) return hover(now);
  if (pointers.size === 1) {
    view.x -= (now[0] - last[0]) / view.scale;
    view.y += (now[1] - last[1]) / view.scale;
    moved += Math.hypot(now[0] - last[0], now[1] - last[1]);
    redraw();
  } else {
    const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
    const d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    moved += 100;
    zoomAt((now[0] + other[0]) / 2, (now[1] + other[1]) / 2, d(now) / (d(last) || 1));
  }
  pointers.set(e.pointerId, now);
});
const release = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  if (!pointers.size) canvas.classList.remove('dragging');
  if (e.type === 'pointerup' && !pointers.size && moved < 6) click(local(e));
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', hideTip);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); hideTip(); zoomAt(...local(e), Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
canvas.addEventListener('keydown', (e) => {
  const step = 80 / view.scale;
  const act = {
    ArrowLeft: () => { view.x -= step; }, ArrowRight: () => { view.x += step; }, ArrowUp: () => { view.y += step; }, ArrowDown: () => { view.y -= step; },
    '+': () => zoomAt(size.w / 2, size.h / 2, 1.4), '=': () => zoomAt(size.w / 2, size.h / 2, 1.4), '-': () => zoomAt(size.w / 2, size.h / 2, 1 / 1.4),
  }[e.key];
  if (!act) return;
  e.preventDefault(); act(); redraw();
});
$('#zoom-in').onclick = () => zoomAt(size.w / 2, size.h / 2, 1.6);
$('#zoom-out').onclick = () => zoomAt(size.w / 2, size.h / 2, 1 / 1.6);
$('#fit').onclick = fit;

// ---------- 地圖上的點選與提示 ----------
const SOURCE = { osm: 'OSM', manual: '人工補正', assumed: '推定' };
const SIGNAL = { signal: '有紅綠燈', blink: '閃光號誌', none: '沒有號誌' };
const tag = (v, unit = '') => (v.value === null ? '缺資料' : `${v.value}${unit}（${SOURCE[v.source]}）`);
function hit([sx, sy]) {
  if (state.tab === 'signals') {
    let best = null;
    for (const j of route.junctions) {
      const [x, y] = toScreen(j.position);
      const d = Math.hypot(x - sx, y - sy);
      if (showJunction(j) && d < 16 && d < (best?.d ?? 99)) best = { d, j };
    }
    if (best) return { key: String(best.j.id), text: `${best.j.name}\n${km(best.j.atM)} km，${best.j.signal.value ? `${SIGNAL[best.j.signal.value]}（${SOURCE[best.j.signal.source]}）` : '號誌待確認'}` };
  }
  const p = toWorld(sx, sy);
  if (state.tab === 'buildings') {
    const b = around.buildings.find((item) => inside(p, item));
    if (!b && filler.buildings.some((item) => inside(p, item))) return { key: null, text: '示意方塊屋\n程式補上的，不是真實建物' };
    if (b) return { key: b.id, text: `${b.name ?? '未命名建物'}\n${b.heightM ? `高 ${b.heightM} 公尺` : b.levels ? `${b.levels} 層` : '缺高度'}` };
  }
  let best = null;
  for (const s of route.segments) {
    for (let i = s.fromIndex; i < s.toIndex; i++) {
      const [a, b] = [route.line[i], route.line[i + 1]];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) * view.scale;
      if (d < 12 && d < (best?.d ?? 99)) best = { d, s };
    }
  }
  return best && { key: String(best.s.wayId), text: `${best.s.name}，${km(best.s.fromM)}–${km(best.s.toM)} km\n速限 ${tag(best.s.maxspeed)}，車道 ${tag(best.s.lanes)}` };
}
function inside([x, y], b) {
  if (x < b.bounds[0] || x > b.bounds[2] || y < b.bounds[1] || y > b.bounds[3]) return false;
  let odd = false;
  for (let i = 0, j = b.points.length - 1; i < b.points.length; j = i++) {
    const [xi, yi] = b.points[i];
    const [xj, yj] = b.points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}
function showTip(p, content) {
  const tip = $('#tip');
  tip.innerText = content;
  tip.hidden = false;
  tip.style.left = `${Math.max(4, Math.min(p[0] + 14, size.w - tip.offsetWidth - 8))}px`;
  tip.style.top = `${Math.max(4, Math.min(p[1] + 14, size.h - tip.offsetHeight - 8))}px`;
}
function hideTip() { $('#tip').hidden = true; }
function hover(p) {
  const h = hit(p);
  if (h) showTip(p, h.text); else hideTip();
}
function click(p) {
  const h = hit(p);
  if (!h) { hideTip(); return; }
  showTip(p, h.text);
  const gap = TABS[state.tab].lists.flatMap(([, items]) => items).find((g) => g.key === h.key);
  if (gap) select(gap, false);
}

// ---------- 側邊清單 ----------
const el = (name, className, content) => {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const buttons = new Map();
function select(gap, move = true) {
  state.selected = gap;
  for (const [g, b] of buttons) b.setAttribute('aria-current', String(g === gap));
  if (move) focusOn(gap); else buttons.get(gap)?.scrollIntoView({ block: 'nearest' });
  redraw();
}
function renderPanel() {
  const tab = TABS[state.tab];
  for (const b of $('#tabs').children) {
    const active = b.id === `tab-${state.tab}`;
    b.setAttribute('aria-selected', String(active));
    b.tabIndex = active ? 0 : -1;
  }
  $('#panel').setAttribute('aria-labelledby', `tab-${state.tab}`);
  $('#summary').textContent = tab.summary;
  $('#legend').replaceChildren(...tab.legend.map(([name, label, shape = '']) => {
    const item = el('span');
    const dot = el('i', shape);
    dot.style.background = color[name];
    dot.style.setProperty('--c', color[name]);
    item.append(dot, label);
    return item;
  }));
  $('#filter').hidden = !tab.filter;
  $('#filter span').textContent = tab.filter ?? '';

  buttons.clear();
  const rows = [];
  for (const [title, items] of tab.lists) {
    const shown = items.filter((g) => !(tab.filter && state.onlyHigh) || g.priority === 'high');
    if (title) { const li = el('li'); li.append(el('h2', '', `${title}（${shown.length}）`)); rows.push(li); }
    if (!shown.length) rows.push(el('li', 'empty', '這一類沒有缺漏。'));
    for (const g of shown) {
      const li = el('li', g.priority === 'high' ? 'high' : '');
      const b = el('button');
      b.type = 'button';
      b.append(el('span', 'km', g.toM ? `${km(g.fromM)}–${km(g.toM)}` : `${km(g.atM)} km`), el('span', 'name', g.name), el('span', 'detail', g.detail));
      b.onclick = () => select(g);
      buttons.set(g, b);
      li.append(b);
      rows.push(li);
    }
  }
  $('#list').replaceChildren(...rows);
  $('#list').scrollTop = 0;
}
function openTab(name) {
  state.tab = name;
  state.selected = null;
  hideTip();
  renderPanel();
  redraw();
}

for (const [name, tab] of Object.entries(TABS)) {
  const b = el('button');
  b.type = 'button';
  b.id = `tab-${name}`;
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-controls', 'panel');
  b.append(el('strong', '', tab.count), tab.label);
  b.onclick = () => openTab(name);
  $('#tabs').append(b);
}
$('#tabs').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  const names = Object.keys(TABS);
  const next = names[(names.indexOf(state.tab) + step + names.length) % names.length];
  openTab(next);
  $(`#tab-${next}`).focus();
});
$('#filter input').onchange = (e) => { state.onlyHigh = e.target.checked; state.selected = null; renderPanel(); redraw(); };

const updated = route.meta.osmTimestamp ? new Date(route.meta.osmTimestamp).toLocaleDateString('zh-TW') : '不明';
$('#route-info').textContent = `嘉藥二仁路側校門到火車站前站，${km(route.lengthM)} 公里。OSM 資料日期 ${updated}。`;
renderPanel();
