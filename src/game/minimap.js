// 小地圖：車頭朝上，每秒更新約 20 次。只畫已經載入的分塊。
import { pairs } from './tiles.js';

const SCALE = 0.55; // 每公尺幾個像素

export function createMinimap(canvas, tiles) {
  const ctx = canvas.getContext('2d');
  const size = canvas.clientWidth || 190;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = canvas.height = size * dpr;

  const trace = (path, pts, close) => {
    pts.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](p[0], p[1]));
    if (close) path.closePath();
  };
  const drawn = new WeakMap();
  const paths = (data) => {
    if (!drawn.has(data)) {
      const c = { minor: new Path2D(), major: new Path2D(), buildings: new Path2D(), green: new Path2D(), water: new Path2D(), free: new Path2D() };
      for (const s of data.free ?? []) trace(c.free, [s.a, s.b]);
      for (const r of data.roads) trace(r.c === 2 ? c.major : c.minor, pairs(r.p));
      for (const b of [...data.buildings, ...data.filler]) trace(c.buildings, pairs(b.p), true);
      for (const a of data.areas) trace(a.k ? c.water : c.green, pairs(a.p), true);
      drawn.set(data, c);
    }
    return drawn.get(data);
  };
  let leg = null;
  let route = null;
  let wait = 0;
  // goalM 是計程車目前要去的位置，沒有就標示路線終點
  return (car, current, dt, goalM = null) => {
    if ((wait -= dt) > 0) return;
    wait = 0.05;
    if (leg !== current) { leg = current; route = new Path2D(); trace(route, leg.track.line.filter((_, i) => leg.track.cum[i] >= leg.startM - 60 && leg.track.cum[i] <= leg.targetM + 40)); }
    const half = size / 2;
    const focus = half * 1.3; // 車子放在中央偏下，前方看得比較遠
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(half, half, half - 2, 0, 7); ctx.clip();
    ctx.fillStyle = '#dcdcd2'; ctx.fillRect(0, 0, size, size);
    ctx.translate(half, focus);
    ctx.rotate(car.heading - Math.PI / 2);
    ctx.scale(SCALE, -SCALE);
    ctx.translate(-car.x, -car.y);
    ctx.lineCap = ctx.lineJoin = 'round';
    const near = [...tiles.values()].filter((t) => t.data).map((t) => paths(t.data));
    ctx.fillStyle = '#b9cca0'; for (const c of near) ctx.fill(c.green);
    ctx.fillStyle = '#9cc0d2'; for (const c of near) ctx.fill(c.water);
    ctx.fillStyle = '#c1c1b8'; for (const c of near) ctx.fill(c.buildings);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6; for (const c of near) ctx.stroke(c.minor);
    ctx.lineWidth = 13; for (const c of near) ctx.stroke(c.major);
    // 國道畫成橘色，只供辨認位置
    ctx.strokeStyle = '#e0a04a'; ctx.lineWidth = 9; for (const c of near) ctx.stroke(c.free);
    ctx.strokeStyle = '#1c5fc4'; ctx.lineWidth = 9; ctx.stroke(route);
    ctx.restore();

    const goal = leg.track.at(goalM ?? leg.targetM);
    // 終點：在範圍外時貼在邊緣，指出方向
    const [dx, dy] = [goal.x - car.x, goal.y - car.y];
    const a = car.heading;
    let gx = (dx * Math.sin(a) - dy * Math.cos(a)) * SCALE;
    let gy = -(dx * Math.cos(a) + dy * Math.sin(a)) * SCALE + (focus - half);
    const reach = Math.hypot(gx, gy);
    const max = half - 11;
    if (reach > max) { gx *= max / reach; gy *= max / reach; }
    ctx.beginPath(); ctx.arc(half + gx, half + gy, 6.5, 0, 7);
    ctx.fillStyle = '#c8401f'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();

    ctx.beginPath(); ctx.moveTo(half, focus - 10); ctx.lineTo(half + 7, focus + 8); ctx.lineTo(half, focus + 4); ctx.lineTo(half - 7, focus + 8); ctx.closePath();
    ctx.fillStyle = '#f0a500'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1d2a2f'; ctx.stroke();
    ctx.beginPath(); ctx.arc(half, half, half - 2, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
  };
}
