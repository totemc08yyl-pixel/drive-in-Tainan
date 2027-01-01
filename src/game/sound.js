// 所有聲音都由程式算出來，沒有音檔。只聽車子的狀態，不影響駕駛。
import { seeded } from './textures.js';

const KEY = 'tainan-taxi-sound';
export const VOLUMES = { on: 0.8, soft: 0.35, off: 0 };
export function savedSound() { try { const v = localStorage.getItem(KEY); return v in VOLUMES ? v : 'on'; } catch { return 'on'; } }
function save(v) { try { localStorage.setItem(KEY, v); } catch { /* 存不了就只在這次有效 */ } }

const RATE = 24000;
// ---------- 先把波形算好，出發時才不會停頓 ----------
// 引擎：一次次點火，每次都是幾個共鳴的衰減加上一點排氣聲。整段首尾相接，可以一直循環
function engineWave({ fires, perSecond, tones, hiss, uneven }) {
  const length = Math.round((fires / perSecond) * RATE);
  const out = new Float32Array(length);
  const random = seeded(fires * 31);
  for (let i = 0; i < fires; i++) {
    const at = Math.round(((i + (random() - 0.5) * 0.05) / fires) * length);
    const size = 1 - random() * uneven - (i % 4 === 1 ? uneven * 0.4 : 0);
    for (let k = 0; k < RATE * 0.09; k++) {
      const t = k / RATE;
      let v = 0;
      for (const [hz, gain, fade] of tones) v += Math.sin(t * hz * Math.PI * 2) * gain * Math.exp(-t * fade);
      v += (random() * 2 - 1) * hiss * Math.exp(-t * 120);
      out[(((at + k) % length) + length) % length] += v * size;
    }
  }
  return level(out, 0.5);
}
function noiseWave(seconds, soft) {
  const length = Math.round(seconds * RATE);
  const out = new Float32Array(length);
  const random = seeded(Math.round(seconds * 97));
  let low = 0;
  for (let i = 0; i < length; i++) { low += (random() * 2 - 1 - low) * soft; out[i] = low; }
  // 頭尾交疊，循環時聽不出接縫
  const join = Math.round(RATE * 0.2);
  for (let i = 0; i < join; i++) { const k = i / join; out[i] = out[i] * Math.sqrt(k) + out[length - join + i] * Math.sqrt(1 - k); }
  return level(out.subarray(0, length - join), 0.5);
}
function level(wave, top) { let m = 0; for (const v of wave) m = Math.max(m, Math.abs(v)); return wave.map((v) => (v / m) * top); }

const ENGINES = {
  // 每秒點火次數 = 轉速（千轉）× 1000 ÷ 60 × 每轉點火次數
  car: { ref: 2, wave: { fires: 48, perSecond: 2000 / 60 * 2, tones: [[105, 1, 26], [215, 0.75, 34], [440, 0.45, 55], [820, 0.2, 90]], hiss: 0.14, uneven: 0.25 }, gain: 0.5, cut: [480, 2100] },
  moto: { ref: 5, wave: { fires: 42, perSecond: 5000 / 60 / 2, tones: [[150, 1, 42], [310, 0.7, 60], [720, 0.35, 90]], hiss: 0.45, uneven: 0.2 }, gain: 0.45, cut: [900, 2800] },
};

// 垃圾車的音樂：貝多芬〈給愛麗絲〉開頭，[頻率, 幾個十六分音符]。曲子早已是公共財
const NOTE = { C: -9, D: -7, 'D#': -6, E: -5, 'G#': -1, A: 0, B: 2 };
const pitch = (name) => 440 * 2 ** ((NOTE[name.slice(0, -1)] + (name.at(-1) - 4) * 12) / 12);
const TURN = 'E5 D#5 E5 D#5 E5 B4 D5 C5 A4:2 - C4 E4 A4 B4:2 - E4';
export const TUNE = `${TURN} G#4 B4 C5:2 - E4 ${TURN} C5 B4 A4:4 -:6`.split(' ').map((w) => { const [name, beats = 1] = w.split(':'); return [name === '-' ? 0 : pitch(name), Number(beats)]; });

export class Sound {
  constructor() {
    this.choice = savedSound();
    this.waves = { car: engineWave(ENGINES.car.wave), moto: engineWave(ENGINES.moto.wave), road: noiseWave(2.2, 0.16), air: noiseWave(1.7, 1) };
    Object.assign(this, { ctx: null, rpm: 1, lit: null, honking: false, ride: 'car', speed: 0, active: false });
  }

  // 瀏覽器規定要使用者按過按鈕才能出聲，所以在「出發」時才呼叫
  start(ctx = null) {
    if (!this.ctx) {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      try { this.ctx = ctx ?? new Context({ latencyHint: 'interactive' }); } catch { return; } // 沒有聲音也能玩
      this.#wire();
    }
    this.active = true;
    if (this.choice !== 'off') this.ctx.resume?.()?.catch?.(() => {});
    this.#volume(0.15);
  }

  pause() { this.active = false; this.horn(false); this.#volume(0.04); clearTimeout(this.timer); this.timer = setTimeout(() => { if (!this.active) this.ctx?.suspend?.()?.catch?.(() => {}); }, 300); }

  set(choice) {
    this.choice = choice;
    save(choice);
    if (this.active && choice !== 'off') this.ctx?.resume?.()?.catch?.(() => {});
    this.#volume(0.05);
  }

  #volume(slow) { if (this.ctx) this.master.gain.setTargetAtTime(this.active ? VOLUMES[this.choice] : 0, this.ctx.currentTime, slow); }

  #wire() {
    const { ctx } = this;
    const node = (make, set = {}, to = null) => { const n = ctx[make](); for (const [k, v] of Object.entries(set)) { if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v; } if (to) n.connect(to); return n; };
    this.node = node;
    const limiter = node('createDynamicsCompressor', { threshold: -12, ratio: 8, attack: 0.003, release: 0.2 }, ctx.destination);
    this.master = node('createGain', { gain: 0 }, limiter);
    // 在車裡時，外面的聲音變悶
    this.cabin = node('createBiquadFilter', { type: 'lowpass', frequency: 12000, Q: 0.3 }, this.master);
    this.buffers = Object.fromEntries(Object.entries(this.waves).map(([k, w]) => { const b = ctx.createBuffer(1, w.length, RATE); b.copyToChannel(w, 0); return [k, b]; }));
    const loop = (name, to, rate = 1) => { const s = node('createBufferSource', { buffer: this.buffers[name], loop: true, playbackRate: rate }, to); s.start(0, Math.random() * 0.5); return s; };
    const voice = (name, filter, to = this.cabin) => { const gain = node('createGain', { gain: 0 }, to); const cut = node('createBiquadFilter', filter, gain); return { gain, cut, source: loop(name, cut) }; };
    this.engine = { car: voice('car', { type: 'lowpass', frequency: 400, Q: 0.7 }), moto: voice('moto', { type: 'lowpass', frequency: 900, Q: 0.7 }) };
    this.road = voice('road', { type: 'lowpass', frequency: 500, Q: 0.3 });
    this.wind = voice('air', { type: 'bandpass', frequency: 900, Q: 0.5 });
    this.brake = voice('air', { type: 'bandpass', frequency: 2300, Q: 5 });
    this.skid = voice('air', { type: 'bandpass', frequency: 950, Q: 9 });
    this.rain = voice('air', { type: 'highpass', frequency: 1900, Q: 0.3 });
    this.patter = voice('air', { type: 'bandpass', frequency: 1100, Q: 0.6 }, this.master);
    this.town = voice('road', { type: 'lowpass', frequency: 320, Q: 0.2 });
    this.train = voice('road', { type: 'lowpass', frequency: 260, Q: 0.5 });
    // 身邊最近的兩輛車
    this.others = [0, 1].map(() => { const pan = ctx.createStereoPanner ? node('createStereoPanner', {}, this.cabin) : this.cabin; return { ...voice('road', { type: 'bandpass', frequency: 420, Q: 0.4 }, pan), pan: pan.pan ?? null }; });
    const horn = this.hornGain = node('createGain', { gain: 0 }, this.cabin);
    this.hornCut = node('createBiquadFilter', { type: 'lowpass', frequency: 2600, Q: 0.6 }, horn);
    this.hornTones = [0, 1].map(() => { const o = node('createOscillator', { type: 'sawtooth', frequency: 420 }, this.hornCut); o.start(); return o; });
  }

  // ---------- 一次性的聲音 ----------
  #tone(hz, at, seconds, gain, type = 'sine', slide = 1) {
    const t = this.ctx.currentTime + at;
    const g = this.node('createGain', { gain: 0 }, this.master);
    const o = this.node('createOscillator', { type, frequency: hz }, g);
    o.frequency.setValueAtTime(hz, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(hz * slide, t + seconds);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.start(t); o.stop(t + seconds + 0.02);
  }
  #puff(hz, q, at, seconds, gain, type = 'bandpass') {
    const t = this.ctx.currentTime + at;
    const g = this.node('createGain', { gain: 0 }, this.master);
    const f = this.node('createBiquadFilter', { type, frequency: hz, Q: q }, g);
    const s = this.node('createBufferSource', { buffer: this.buffers.air, loop: true }, f);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    s.start(t, Math.random()); s.stop(t + seconds + 0.02);
  }
  get on() { return this.ctx && this.active && this.choice !== 'off'; }
  tick(high) { if (this.on) { this.#puff(high ? 3100 : 2300, 4, 0, 0.03, 0.5); this.#tone(high ? 1250 : 900, 0, 0.025, 0.05); } }
  hit(kmh) { if (!this.on) return; const k = Math.min(1, 0.25 + kmh / 40); this.#tone(95, 0, 0.3, 0.8 * k, 'sine', 0.45); this.#puff(420, 0.6, 0, 0.28, 1.1 * k, 'lowpass'); this.#puff(2600, 2, 0.02, 0.16, 0.35 * k); }
  door() { if (this.on) for (const [at, k] of [[0, 0.35], [0.75, 1]]) { this.#tone(110, at, 0.16, 0.4 * k, 'sine', 0.6); this.#puff(700, 0.7, at, 0.09, 0.5 * k); } }
  coin() { if (this.on) for (const [hz, at] of [[1318, 0], [1760, 0.1], [2637, 0.1]]) this.#tone(hz, at, 0.5, 0.1); }
  horn(down) {
    if (!this.ctx || down === this.honking || (down && !this.on)) return;
    this.honking = down;
    const base = this.ride === 'moto' ? [480, 485] : [415, 523];
    this.hornTones.forEach((o, i) => o.frequency.setValueAtTime(base[i], this.ctx.currentTime));
    this.hornGain.gain.setTargetAtTime(down ? 0.16 : 0, this.ctx.currentTime, down ? 0.008 : 0.03);
  }

  // ---------- 每一幀 ----------
  update(dt, { car, ride, rpm, lit, inside, others, wet, train = 0, bell = 0, tune = 0 }) {
    if (!this.on || !dt) return;
    if (ride !== this.ride) this.horn(false);
    this.ride = ride;
    const now = this.ctx.currentTime;
    const to = (param, v, slow = 0.06) => param.setTargetAtTime(v, now, slow);
    const v = Math.abs(car.speed);
    const slowing = Math.max(0, (Math.abs(this.speed) - v) / dt); // 公尺每秒平方
    this.speed = v;
    this.rpm += (rpm - this.rpm) * (1 - Math.exp(-dt * 7));
    for (const [id, e] of Object.entries(this.engine)) {
      const { ref, gain, cut } = ENGINES[id];
      const mine = id === ride;
      to(e.gain.gain, mine ? gain * (0.5 + car.throttle * 0.5) : 0);
      if (!mine) continue;
      to(e.source.playbackRate, Math.max(0.2, this.rpm / ref), 0.03);
      to(e.cut.frequency, cut[0] + (cut[1] - cut[0]) * (0.25 * Math.min(1, v / 22) + 0.75 * car.throttle));
    }
    const fast = Math.min(1, v / 25);
    to(this.road.gain.gain, 0.5 * fast ** 0.8);
    to(this.road.cut.frequency, 260 + 700 * fast);
    to(this.wind.gain.gain, (ride === 'moto' ? 0.3 : inside ? 0.05 : 0.11) * fast ** 1.8);
    to(this.brake.gain.gain, car.braking && v > 0.4 && v < 7 ? 0.045 : 0, 0.08);
    to(this.skid.gain.gain, car.braking && slowing > 5.5 && v > 3 ? Math.min(0.5, (slowing - 5.5) * 0.25) : 0, 0.03);
    to(this.town.gain.gain, 0.1, 0.5);
    to(this.rain.gain.gain, wet ? 0.085 : 0, 0.4);
    to(this.patter.gain.gain, wet && inside && ride === 'car' ? 0.07 : 0, 0.15);
    to(this.cabin.frequency, inside && ride === 'car' ? 1700 : 12000, 0.1);
    to(this.train.gain.gain, train * 1.1, 0.15);
    to(this.train.cut.frequency, 180 + train * 420, 0.2);
    // 平交道的噹噹聲
    if (bell > 0.02 && (this.bellAt = (this.bellAt ?? 0) - dt) <= 0) { this.bellAt = 0.42; this.bellHigh = !this.bellHigh; this.#tone(this.bellHigh ? 720 : 620, 0, 0.38, 0.12 * bell, 'triangle'); this.#tone(this.bellHigh ? 1830 : 1570, 0, 0.2, 0.05 * bell); }
    // 垃圾車的音樂：照著譜一個音一個音放，越近越大聲
    if (tune > 0.02 && (this.tuneAt = (this.tuneAt ?? 0) - dt) <= 0) {
      const [hz, beats] = TUNE[this.note = ((this.note ?? -1) + 1) % TUNE.length];
      this.tuneAt += beats * 0.17;
      if (this.tuneAt < -0.3) this.tuneAt = 0;
      const loud = tune ** 1.6 * (inside && ride === 'car' ? 0.55 : 1);
      if (hz) { this.#tone(hz, 0, 0.16 + beats * 0.16, 0.05 * loud, 'square'); this.#tone(hz * 2, 0, 0.12 + beats * 0.1, 0.035 * loud, 'triangle'); }
    }
    const near = others.map((o) => ({ o, d: Math.hypot(o.x - car.x, o.y - car.y) })).sort((a, b) => a.d - b.d);
    this.others.forEach((voice, i) => {
      const it = near[i];
      const loud = it && it.d < 45 ? (1 - it.d / 45) ** 2 * (0.12 + Math.min(0.5, Math.abs(it.o.speed) / 25)) : 0;
      to(voice.gain.gain, loud * 0.7, 0.12);
      if (!loud) return;
      to(voice.cut.frequency, it.o.moto ? 760 : 380, 0.1);
      const side = Math.sin(Math.atan2(it.o.y - car.y, it.o.x - car.x) - car.heading);
      if (voice.pan) to(voice.pan, -side * 0.8, 0.1);
    });
    if (lit !== this.lit) { this.tick(Boolean(lit)); this.lit = lit; }
  }
}
