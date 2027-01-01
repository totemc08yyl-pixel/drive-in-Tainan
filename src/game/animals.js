// 田邊的白鷺鷥、市區上空的鴿群、門口趴著的狗。這裡只算位置和動作，不碰畫面；都不是障礙物，也不會跑到馬路上。
import { Grid, gap2, within } from './houses.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';

const FIELDS = new Set(['rice', 'ripe', 'veg', 'bare', 'fish', 'pond']);
const SCARE_M = 24; // 車子這麼近就飛走
const BACK_M = 130; // 離開這麼遠之後才會回來
const FLY_S = 9;
const area = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;

// 這個分塊裡白鷺鷥站的地方：[x, y, 腳的高度, 面向]。田裡和魚塭的土堤上，離馬路三公尺以上
export function egretSpots(data, [cx, cy], size, taken = () => false) {
  const random = seeded((Math.imul(cx | 0, 4241) ^ Math.imul(cy | 0, 7331)) >>> 1 || 1);
  const roads = data.roads.flatMap((r) => { const p = pairs(r.p); return p.slice(1).map((b, i) => ({ a: p[i], b, far: r.l * 1.5 + 3.5 })); });
  const solid = [...data.buildings, ...data.filler].map((b) => pairs(b.p));
  const out = [];
  for (const a of data.areas) {
    if (!FIELDS.has(a.t)) continue;
    const p = pairs(a.p);
    const wet = a.t === 'fish' || a.t === 'pond';
    const [xs, ys] = [p.map((q) => q[0]), p.map((q) => q[1])];
    const want = Math.min(7, Math.round(area(p) / 5200 + random() * 0.8));
    for (let n = 0, tries = 0; n < want && tries < want * 5; tries++) {
      let [x, y] = [Math.min(...xs) + random() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + random() * (Math.max(...ys) - Math.min(...ys))];
      if (wet) { // 站在水邊
        const i = Math.floor(random() * p.length);
        const [q, r] = [p[i], p[(i + 1) % p.length]];
        const t = random();
        const len = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
        [x, y] = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
        const side = [(r[1] - q[1]) / len, -(r[0] - q[0]) / len];
        const k = within([x + side[0] * 0.5, y + side[1] * 0.5], p) ? -1 : 1;
        x += side[0] * k; y += side[1] * k;
      }
      const facing = random() * Math.PI * 2;
      if (Math.abs(x - cx) > size / 2 || Math.abs(y - cy) > size / 2 || within([x, y], p) === wet || taken(x, y)) continue;
      if (roads.some((s) => gap2([x, y], s.a, s.b) < s.far ** 2) || solid.some((h) => within([x, y], h))) continue;
      out.push([x, y, a.t === 'rice' || a.t === 'ripe' ? 0.16 : 0, facing]);
      n++;
    }
  }
  return out;
}

// 黑面琵鷺：只在七股曾文溪口一帶的魚塭和潟湖，一群一群站在靠岸的淺水裡
const SPOON = { x: [-19500, -11500], y: [11500, 24500] };
const SHALLOW = new Set(['fish', 'pond', 'water', 'salt']);
export function spoonSpots(data, [cx, cy], size, taken = () => false) {
  if (cx < SPOON.x[0] || cx > SPOON.x[1] || cy < SPOON.y[0] || cy > SPOON.y[1]) return [];
  const random = seeded((Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 5231)) >>> 1 || 1);
  const roads = data.roads.flatMap((r) => { const p = pairs(r.p); return p.slice(1).map((b, i) => ({ a: p[i], b, half: r.l * 1.5 + 0.5 })); });
  const solid = [...data.buildings, ...data.filler].map((b) => pairs(b.p));
  const gap = (q) => roads.reduce((m, s) => Math.min(m, Math.sqrt(gap2(q, s.a, s.b)) - s.half), Infinity);
  const out = [];
  for (const a of data.areas) {
    if (!SHALLOW.has(a.t) && !a.k) continue;
    const p = pairs(a.p);
    if (area(p) < 900) continue;
    // 挑一段離馬路近、開車經過看得到的岸邊，往水裡走幾公尺當這一群的中心
    let best = null;
    for (let tries = 0; tries < 14; tries++) {
      const i = Math.floor(random() * p.length);
      const [q, r] = [p[i], p[(i + 1) % p.length]];
      const len = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
      const t = random();
      const n = [(r[1] - q[1]) / len, -(r[0] - q[0]) / len];
      const at = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t];
      const k = within([at[0] + n[0] * 3, at[1] + n[1] * 3], p) ? 1 : -1;
      const c = [at[0] + n[0] * k * 9, at[1] + n[1] * k * 9];
      if (!within(c, p)) continue;
      const g = gap(c);
      if (g > 16 && g < 70 && (!best || g < best.g)) best = { g, c };
    }
    if (!best || random() < 0.35) continue;
    const facing = random() * Math.PI * 2; // 同一群大致朝同一個方向
    const want = 7 + Math.floor(random() * 11);
    for (let n = 0, tries = 0; n < want && tries < want * 5; tries++) {
      const [d, t] = [Math.sqrt(random()) * 8, random() * Math.PI * 2];
      const q = [best.c[0] + Math.cos(t) * d, best.c[1] + Math.sin(t) * d * 0.6];
      if (Math.abs(q[0] - cx) > size / 2 || Math.abs(q[1] - cy) > size / 2 || !within(q, p) || taken(...q) || gap(q) < 6 || solid.some((h) => within(q, h)) || out.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 0.9)) continue;
      out.push([...q, -0.06, facing + (random() - 0.5) * 1.6, 'spoon']);
      n++;
    }
  }
  return out;
}

// 趴在門口的狗：[x, y, 面向, 毛色]。貼著店面的角落，不在人行道中間
export function* dogSpots(data, blocked = () => false) {
  const segs = new Grid();
  for (const r of data.roads) { const p = pairs(r.p); const far = r.l * 1.5 + 0.5 + 2.8; for (let i = 1; i < p.length; i++) segs.add([p[i - 1], p[i]], { a: p[i - 1], b: p[i], far }, far); }
  yield;
  const homes = data.filler.map((b) => pairs(b.p));
  const near = new Grid();
  for (const p of homes) near.add(p, p);
  yield;
  const out = [];
  for (const [n, p] of homes.entries()) {
    if (n % 40 === 39) yield;
    const random = seeded(Math.round(Math.abs(p[0][0] * 17 + p[0][1] * 41)) + 23);
    random();
    if (random() > 0.07) continue;
    const [a, b, c] = p;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const k = (c[0] - b[0]) * u[1] - (c[1] - b[1]) * u[0] > 0 ? -1 : 1; // 朝外的一邊
    const s = len * (0.3 + random() * 0.4);
    const spot = [a[0] + u[0] * s + u[1] * k * 0.55, a[1] + u[1] * s - u[0] * k * 0.55];
    if (segs.at(spot).some((e) => gap2(spot, e.a, e.b) < e.far ** 2) || blocked(spot) || near.at(spot).some((h) => h !== p && within(spot, h))) continue;
    out.push([...spot, Math.atan2(u[1], u[0]) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.5, Math.floor(random() * 4)]);
  }
  return out;
}

// 白鷺鷥的狀態：站著、飛走、不在。車子靠近才飛
export class Egrets {
  constructor({ random = Math.random } = {}) { Object.assign(this, { tiles: new Map(), random }); }
  set(key, spots) { if (spots.length) this.tiles.set(key, spots.map(([x, y, z, facing, kind = 'egret'], n) => ({ x, y, z, facing, kind, home: [x, y, z, facing], n, state: 'stand', t: 0 }))); }
  drop(key) { this.tiles.delete(key); }

  // 回傳附近看得到的鳥
  update(car, dt, reach) {
    const out = [];
    for (const list of this.tiles.values()) for (const b of list) {
      const d = Math.hypot(b.home[0] - car.x, b.home[1] - car.y);
      if (b.state === 'gone') { if (d > BACK_M) { const [x, y, z, facing] = b.home; Object.assign(b, { x, y, z, facing, state: 'stand', t: 0 }); } continue; }
      if (b.state === 'stand') {
        if (d > reach) continue;
        if (d < SCARE_M && Math.abs(car.speed) > 2) { const away = Math.atan2(b.y - car.y, b.x - car.x) + (this.random() - 0.5) * 1.2; Object.assign(b, { state: 'fly', t: 0, away }); }
      } else if (dt > 0) {
        b.t += dt;
        const turn = Math.atan2(Math.sin(b.away - b.facing), Math.cos(b.away - b.facing));
        b.facing += Math.max(-3 * dt, Math.min(3 * dt, turn));
        const speed = Math.min(8, 1.5 + b.t * 3.5);
        b.x += Math.cos(b.facing) * speed * dt;
        b.y += Math.sin(b.facing) * speed * dt;
        b.z += Math.min(3, 1.2 + b.t) * dt;
        if (b.t > FLY_S) b.state = 'gone';
      }
      out.push(b);
    }
    return out;
  }
}

// 鴿群：一群一起繞圈飛。哪裡有鴿群由地點決定，隨時間繞圈
const FLOCK_CELL = 700;
export function flocks(x, y, t, town, reach = 420) {
  const out = [];
  const c = (v) => Math.floor(v / FLOCK_CELL);
  for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) {
    const random = seeded(((Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 1) % 2147483646 + 1);
    random();
    if (random() < 0.4) continue;
    const [px, py] = [(i + 0.25 + random() * 0.5) * FLOCK_CELL, (j + 0.25 + random() * 0.5) * FLOCK_CELL];
    if (Math.hypot(px - x, py - y) > reach || !town(px, py)) continue;
    const [r, h, speed, phase, size] = [45 + random() * 35, 30 + random() * 14, 11, random() * 7, 9 + Math.floor(random() * 8)];
    const way = random() < 0.5 ? 1 : -1;
    for (let n = 0; n < size; n++) {
      const [dr, da, dh, own] = [(random() - 0.5) * 9, random() * 0.24, (random() - 0.5) * 4, random()];
      const a = phase + way * ((t * speed) / r - da);
      const wide = r + dr + Math.sin(t * 0.3 + phase) * 8;
      out.push({ x: px + Math.cos(a) * wide, y: py + Math.sin(a) * wide * 0.75, z: h + dh + Math.sin(a * 2 + own) * 2, heading: Math.atan2(Math.cos(a) * way * 0.75, -Math.sin(a) * way), bank: way * 0.45, own });
    }
  }
  return out;
}
