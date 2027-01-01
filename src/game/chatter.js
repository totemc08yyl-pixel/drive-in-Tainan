// 乘客在車上說的話：經過景點時指給你看，路程中間聊一兩句。只是氣氛，不影響車資和評價。
import { SIGHTS } from './journal.js';

const TALK = {
  elder: ['以前這條路沒有這麼多車。', '你開車很穩，這樣很好。', '我兒子也在開計程車。', '最近早晚比較涼，要多穿一件。'],
  student: ['最近報告好多，快寫不完了。', '等一下想去喝杯冬瓜茶。', '昨天太晚睡了。', '司機，你們一天要開多久啊？'],
  office: ['不好意思，我回個訊息。', '今天會議好多。', '下班還想去吃碗鱔魚意麵。', '終於快到週末了。'],
  traveller: ['台南有什麼一定要吃的嗎？', '我昨天吃了三碗牛肉湯。', '台南的巷子好漂亮。', '這裡的太陽好大。'],
  shopper: ['今天虱目魚很新鮮。', '水果又變貴了。', '東西買太多，差點提不動。', '晚上要煮一桌菜。'],
  adult: ['今天路上車還好。', '這附近變好多。', '你是台南人嗎？', '好久沒經過這裡了。'],
};
const WET = ['雨下成這樣，還好有叫到車。', '路很滑，慢慢開就好。'];
const NIGHT = ['這麼晚還在跑車，辛苦了。', '晚上的台南好安靜。'];
const POINT = {
  traveller: (side, name) => `${side}那是${name}嗎？我明天要去。`, student: (side, name) => `${side}是${name}，我們校外教學去過。`, elder: (side, name) => `${side}就是${name}，我從小看到大。`,
  other: (side, name) => `${side}就是${name}，很有名喔。`,
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 景點在車子的哪一邊
export function sideOf(car, s) {
  const a = wrap(Math.atan2(s.y - car.y, s.x - car.x) - car.heading);
  if (Math.abs(a) < 0.5) return '前面';
  return Math.abs(a) > 2.2 ? null : a > 0 ? '左邊' : '右邊';
}

export class Chatter {
  // who 是乘客；names 是這一趟的起點和終點，不用再介紹
  board(who, names, { wet = false, night = false, long = false } = {}) {
    const list = [...(wet ? WET : []), ...(night ? NIGHT : []), ...(TALK[who.kind] ?? TALK.adult)];
    const first = (who.look ?? 0) % list.length;
    const count = Math.min(list.length, long ? 3 : 1);
    const lines = Array.from({ length: count }, (_, i) => list[(first + i) % list.length]);
    Object.assign(this, { who, names, lines, total: count, points: long ? 3 : 1, told: new Set() });
  }
  leave() { this.who = null; }

  // progress 是這趟開了幾成。有話要說就回傳一句。短程最多兩句，長途最多六句
  update(car, progress) {
    if (!this.who) return null;
    if (this.told.size < this.points && Math.abs(car.speed) > 2) for (const s of SIGHTS) {
      if (this.told.has(s.name)) continue;
      if (Math.hypot(s.x - car.x, s.y - car.y) > s.r || this.names.some((n) => n.includes(s.name) || s.name.includes(n))) continue;
      const side = sideOf(car, s);
      if (!side) continue;
      this.told.add(s.name);
      return (POINT[this.who.kind] ?? POINT.other)(side, s.name);
    }
    // 平均分在路程中間說
    const due = this.total === 1 ? 0.45 : 0.2 + ((this.total - this.lines.length) / this.total) * 0.7;
    if (this.lines.length && progress > due && progress < 0.88) return this.lines.shift();
    return null;
  }
}
