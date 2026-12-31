// 路口範圍、停止線、號誌桿位置與燈號週期。只算位置和時間，不碰畫面，建置程式和測試也用這一份。
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ZEBRA_M = 3;

// 每個路口在路線上佔的範圍：nearM 是進入橫向道路的位置，farM 是離開的位置。
// meetsAt(i) 回傳路線第 i 個點上各道路的半寬與方向
export function junctionSpans(track, junctions, meetsAt) {
  return junctions.map((j) => {
    let nearM = j.fromM - 1;
    let farM = j.toM + 1;
    track.cum.forEach((s, i) => {
      if (s < j.fromM - 0.05 || s > j.toM + 0.05) return;
      const reach = (heading) => Math.max(1, ...meetsAt(i).map(({ half, angle }) => {
        const across = Math.abs(Math.sin(angle - heading));
        return across < 0.35 ? 0 : half / Math.max(0.6, across); // 幾乎平行的是同一條路的延續
      }));
      nearM = Math.min(nearM, s - reach(track.at(Math.max(0.01, s - 0.1)).heading));
      farM = Math.max(farM, s + reach(track.at(s + 0.1).heading));
    });
    return { ...j, nearM: Math.max(0, nearM), farM: Math.min(track.cum.at(-1), farM) };
  });
}

// 建置時用：算出一個方向的停止線、燈桿與燈箱。isClear(p, 半徑) 判斷該點有沒有壓到道路或建物
export function placeSignal(track, span, isClear) {
  const total = track.cum.at(-1);
  const stopM = Math.max(0.5, span.nearM - ZEBRA_M - 3);
  const stop = track.at(stopM);
  const right = (s, gap) => { const p = track.at(s); const d = track.lanesAt(s).half + gap; return [p.x + Math.sin(p.heading) * d, p.y - Math.cos(p.heading) * d]; };
  // 燈桿立在路口對面的右側人行道；路線在路口轉彎時改立在停止線旁，駕駛才看得到，右轉也不會擦到
  const turns = Math.abs(wrap(track.at(Math.min(total, span.farM + 5)).heading - stop.heading)) > 0.6;
  const nearby = [stopM + 1, stopM, stopM - 1.5, stopM - 3].filter((s) => s > 0);
  const spots = turns ? nearby : [1.5, 3, 5, 7, 10, 13, 16].map((d) => span.farM + d).filter((s) => s < total).concat(nearby);
  let poleM = null;
  let pole = null;
  for (const gap of [1.7, 1.2, 0.8]) { poleM = spots.find((s) => isClear(right(s, gap), 0.35)) ?? null; if (poleM !== null) { pole = right(poleM, gap); break; } }
  if (poleM === null) return null;
  const p = track.at(poleM);
  const { lo, hi } = track.lanesAt(poleM);
  const mid = (lo + hi) / 2;
  const own = track.lanesAt(stopM);
  return {
    stopM, stop: [stop.x, stop.y], facing: stop.heading, lo: own.lo, hi: own.hi, half: own.half,
    pole, head: [p.x - Math.sin(p.heading) * mid, p.y + Math.cos(p.heading) * mid],
  };
}

// 這趟路線會經過的號誌，位置換算成路線上的公尺數
export function buildLegSignals(track, ids, spans, approach) {
  const out = [];
  for (let i = 1; i < ids.length; i++) {
    const g = approach.get(`${ids[i - 1]}>${ids[i]}`);
    if (!g) continue;
    const s = track.cum[i];
    const span = spans.find((j) => s >= j.fromM - 0.1 && s <= j.toM + 0.1) ?? { nearM: s - 3, farM: s + 5, name: '' };
    // 號誌只有燈箱位置的，也照樣判定；停止線在路線起點之前就不用管
    if (s - g.back > 0.5) out.push({ ...g, name: span.name, stopM: s - g.back, nearM: Math.max(s - g.back + 1, span.nearM), farM: Math.max(s, span.farM) });
  }
  return out;
}

// 某個點超過停止線多少公尺（負值是還沒到），以及偏離這條車道的橫向距離
export function pastStop(g, x, y) {
  const [ux, uy] = [Math.cos(g.facing), Math.sin(g.facing)];
  const [dx, dy] = [x - g.stop[0], y - g.stop[1]];
  return { over: dx * ux + dy * uy, side: Math.abs(dy * ux - dx * uy) };
}

// t 是出發後的秒數。回傳 green、yellow、red 或 blink
export function lightAt(signal, t) {
  if (signal.blink) return 'blink';
  const phase = (((t - signal.offset) % signal.cycle) + signal.cycle) % signal.cycle;
  return phase < signal.green ? 'green' : phase < signal.green + signal.yellow ? 'yellow' : 'red';
}
export const roundOf = (signal, t) => Math.floor((t - signal.offset) / signal.cycle);
