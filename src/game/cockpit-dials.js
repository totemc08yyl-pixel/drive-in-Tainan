// 儀表畫面：時速、轉速、檔位、方向燈和車資。只畫圖，數值都由外面給。
const FONT = '"Noto Sans TC", "Microsoft JhengHei", sans-serif';
const ARROW = [[0, 0], [22, -20], [22, -9], [44, -9], [44, 9], [22, 9], [22, 20]];

function arrow(g, x, y, k, lit) {
  g.fillStyle = lit ? '#37f08a' : '#26302f';
  g.beginPath();
  for (const [px, py] of ARROW) g.lineTo(x + px * k, y + py);
  g.fill();
}
// 圓形指針錶，value 是 0 到 1
function gauge(g, x, y, r, value, { max, step, label, red = 2 }) {
  const angle = (t) => Math.PI * (0.8 + 1.4 * t);
  const ring = g.createRadialGradient(x, y, r * 0.5, x, y, r);
  ring.addColorStop(0, '#0d1214'); ring.addColorStop(0.92, '#161d20'); ring.addColorStop(1, '#5d696d');
  g.fillStyle = ring; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let v = 0; v <= max; v += step / 2) {
    const [a, big] = [angle(v / max), v % step === 0];
    g.strokeStyle = v / max >= red ? '#ff5340' : '#dfe7e6'; g.lineWidth = big ? 4 : 2;
    g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); g.lineTo(x + Math.cos(a) * r * (big ? 0.78 : 0.83), y + Math.sin(a) * r * (big ? 0.78 : 0.83)); g.stroke();
    if (big) { g.fillStyle = '#dfe7e6'; g.font = `600 ${r * 0.155}px ${FONT}`; g.fillText(String(v), x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62); }
  }
  g.fillStyle = '#94a3a3'; g.font = `500 ${r * 0.13}px ${FONT}`; g.fillText(label, x, y + r * 0.62);
  const a = angle(Math.min(1, Math.max(0, value)));
  g.strokeStyle = '#ff6a2a'; g.lineWidth = r * 0.045; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - Math.cos(a) * r * 0.12, y - Math.sin(a) * r * 0.12); g.lineTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76); g.stroke();
  g.fillStyle = '#20282a'; g.beginPath(); g.arc(x, y, r * 0.11, 0, 7); g.fill();
}

export function drawDials(g, kind, s) {
  const { width: w, height: h } = g.canvas;
  g.fillStyle = '#070a0b'; g.fillRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (kind === 'screen') {
    g.fillStyle = '#0f2a24'; g.fillRect(0, 0, w, 46);
    g.fillStyle = '#eaf4f0'; g.font = `700 25px ${FONT}`; g.fillText(s.road || '台南市', w / 2, 24);
    g.fillStyle = '#ffd045'; g.font = `800 74px ${FONT}`; g.fillText(s.fare, w / 2, 112);
    g.fillStyle = '#b9c8c4'; g.font = `500 24px ${FONT}`; g.fillText(s.note, w / 2, 182);
    return;
  }
  if (kind === 'moto') {
    g.fillStyle = '#122022'; g.fillRect(14, 14, w - 28, h - 28);
    g.fillStyle = s.over ? '#ff6a55' : '#e8fff6'; g.font = `800 150px ${FONT}`; g.fillText(String(s.speed), w / 2, 134);
    g.fillStyle = '#9fb5b0'; g.font = `500 32px ${FONT}`; g.fillText('km/h', w / 2, 232);
    arrow(g, 34, 64, 1, s.lamp === 'left'); arrow(g, w - 34, 64, -1, s.lamp === 'right');
    g.fillStyle = '#e8fff6'; g.font = `700 32px ${FONT}`; g.fillText(s.limit ? `限${s.limit}` : '', 76, 232);
    g.fillStyle = s.brake ? '#ff5340' : '#2b3534'; g.beginPath(); g.arc(w - 72, 230, 15, 0, 7); g.fill();
    return;
  }
  gauge(g, 150, 150, 128, s.speed / 160, { max: 160, step: 20, label: 'km/h' });
  gauge(g, w - 150, 150, 128, s.rpm / 8, { max: 8, step: 1, label: 'x1000 rpm', red: 0.8 });
  g.fillStyle = s.over ? '#ff6a55' : '#ffffff'; g.font = `800 82px ${FONT}`; g.fillText(String(s.speed), w / 2, 128);
  g.fillStyle = '#9fb5b0'; g.font = `500 22px ${FONT}`; g.fillText('km/h', w / 2, 182);
  g.fillStyle = '#dfe7e6'; g.font = `700 38px ${FONT}`; g.fillText(s.gear, w / 2, 234);
  arrow(g, w / 2 - 92, 50, 1, s.lamp === 'left'); arrow(g, w / 2 + 92, 50, -1, s.lamp === 'right');
  if (s.limit) { g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, 50, 27, 0, 7); g.fill(); g.strokeStyle = '#c8201a'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#14191b'; g.font = `800 26px ${FONT}`; g.fillText(String(s.limit), w / 2, 52); }
}
