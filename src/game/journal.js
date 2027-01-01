// 行車日誌：累計跑過的趟數、里程、營業額，和開車經過的景點。只存在玩家自己的瀏覽器裡，不會傳出去。
const KEY = 'tainan-journal';

// 名稱、行政區、位置（東、北公尺）、開到多近算經過。位置來自 OpenStreetMap
export const SIGHTS = [
  ['臺南火車站', '東區', -1317, 8493, 150], ['赤崁樓', '中西區', -2345, 8536, 110], ['祀典武廟', '中西區', -2389, 8425, 90], ['臺南孔廟', '中西區', -2180, 7746, 120], ['林百貨', '中西區', -2338, 7888, 70],
  ['國立臺灣文學館', '中西區', -2145, 7897, 90], ['神農街', '中西區', -2999, 8551, 90], ['吳園', '中西區', -1965, 8211, 110], ['臺南大南門', '中西區', -2236, 7354, 110], ['臺南大東門', '東區', -825, 7368, 90],
  ['開元寺', '北區', -330, 10051, 140], ['花園夜市', '北區', -2554, 10065, 140], ['竹溪寺', '南區', -1737, 6281, 150], ['藍晒圖文創園區', '南區', -2868, 7366, 100],
  ['安平古堡', '安平區', -6640, 8960, 150], ['安平樹屋', '安平區', -6723, 9220, 130], ['億載金城', '安平區', -6837, 7413, 220], ['林默娘公園', '安平區', -7000, 8060, 220],
  ['四草綠色隧道', '安南區', -9172, 10953, 180], ['鹿耳門天后宮', '安南區', -10321, 12941, 160], ['正統鹿耳門聖母廟', '安南區', -10063, 16360, 220], ['國立臺灣歷史博物館', '安南區', 1005, 15333, 280],
  ['奇美博物館', '仁德區', 114, 1513, 320], ['七股鹽山', '七股區', -12967, 25796, 300], ['井仔腳瓦盤鹽田', '北門區', -12005, 37674, 250], ['南鯤鯓代天府', '北門區', -8390, 40627, 250],
  ['學甲慈濟宮', '學甲區', -4602, 34852, 110], ['蕭壠文化園區', '佳里區', -4718, 28055, 200], ['總爺藝文中心', '麻豆區', 4359, 29350, 200], ['鹽水武廟', '鹽水區', 4131, 44870, 120],
  ['虎頭埤', '新化區', 11694, 12063, 200], ['水道博物館', '山上區', 13803, 19611, 250], ['左鎮化石園區', '左鎮區', 16811, 15991, 200],
  ['芒果故事館', '楠西區', 27065, 29297, 200], ['黑面琵鷺生態展示館', '七股區', -16711, 17845, 250], ['菁寮老街', '後壁區', 11290, 50960, 160], ['橋南老街', '鹽水區', 4361, 43990, 120], ['新化老街', '新化區', 8488, 12782, 150], ['關子嶺水火同源', '白河區', 26640, 44675, 200],
].map(([name, area, x, y, r]) => ({ name, area, x, y, r }));

const number = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

export class Journal {
  constructor(storage) {
    this.storage = storage;
    let old = null;
    try { old = JSON.parse(storage.getItem(KEY)); } catch { /* 讀不到或壞掉就從頭記 */ }
    const names = new Set(SIGHTS.map((s) => s.name));
    Object.assign(this, { trips: number(old?.trips), metres: number(old?.metres), income: number(old?.income), seen: new Set((Array.isArray(old?.seen) ? old.seen : []).filter((n) => names.has(n))) });
    this.saved = this.metres;
  }

  save() {
    this.saved = this.metres;
    try { this.storage.setItem(KEY, JSON.stringify({ trips: this.trips, metres: Math.round(this.metres), income: this.income, seen: [...this.seen] })); } catch { /* 存不了就只在這次有效 */ }
  }

  trip({ fare }) { this.trips++; this.income += fare; this.save(); }

  // 每一幀呼叫。第一次經過景點時回傳那個景點
  drive(car, metres) {
    this.metres += metres;
    if (this.metres - this.saved > 500) this.save();
    for (const s of SIGHTS) {
      if (Math.abs(s.x - car.x) > s.r || Math.abs(s.y - car.y) > s.r || this.seen.has(s.name) || Math.hypot(s.x - car.x, s.y - car.y) > s.r) continue;
      this.seen.add(s.name);
      this.save();
      return s;
    }
    return null;
  }
}
