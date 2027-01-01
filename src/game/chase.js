// 車外視角：後面跟著公車或貨車時，鏡頭不能跑進它的車廂裡。

// 從自己的車往後看 [dx, dy]（公尺），多遠會碰到高的車。回傳 0 到 1 的比例，沒碰到就是 1
export function clearBehind(from, [dx, dy], cars, isTall, margin = 0.45) {
  let best = 1;
  for (const c of cars) {
    const [rx, ry] = [from.x - c.x, from.y - c.y];
    if (Math.abs(rx) + Math.abs(ry) > 30 || Math.abs((from.z ?? 0) - (c.z ?? 0)) > 3 || !isTall(c)) continue;
    const [cos, sin] = [Math.cos(c.heading), Math.sin(c.heading)];
    // 換成以那輛車為中心的座標，再算線段什麼時候進到車身的長方形
    const at = [rx * cos + ry * sin, ry * cos - rx * sin];
    const way = [dx * cos + dy * sin, dy * cos - dx * sin];
    const half = [c.spec.length / 2 + margin, c.spec.width / 2 + margin];
    let [enter, leave] = [0, 1];
    for (let k = 0; k < 2; k++) {
      if (Math.abs(way[k]) < 1e-9) { if (Math.abs(at[k]) > half[k]) leave = -1; continue; }
      const t = [(-half[k] - at[k]) / way[k], (half[k] - at[k]) / way[k]];
      enter = Math.max(enter, Math.min(...t));
      leave = Math.min(leave, Math.max(...t));
    }
    if (enter <= leave && enter < best) best = enter;
  }
  return best;
}
