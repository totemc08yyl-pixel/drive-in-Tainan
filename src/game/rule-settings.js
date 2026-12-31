// 階段 4 的可調數字都在這裡。扣分與寬限值來自 SPEC.md；號誌秒數是推定的預設值。
export const POINTS = { red: 30, speed: 10, turn: 5, lane: 5, hit: 20, hook: 20, inner: 10 };
export const START_SCORE = 100;
export const PASS_SCORE = 60;

export const SPEEDING_S = 3; // 連續超速幾秒才扣分；降回速限內之後再犯才會再扣
export const DRIFT_S = 3; // 壓線或開出車道幾秒才扣分
export const TURN_SIGNAL_M = 30; // 轉彎前這段距離內要打方向燈
export const INNER_S = 2; // 機車在禁行機車道停留幾秒才扣分
export const HIT_GAP_S = 3; // 幾秒內的連續碰撞算同一次

// 個別路口的秒數填在 data/overrides-a.json 的 timing，格式是 [綠, 黃, 紅]
export const TIMING = [40, 3, 32]; // 紅燈 32 秒＝全紅 2＋橫向綠燈 25＋橫向黃燈 3＋全紅 2
export const WAVE_KMH = 45; // 同一公里內的號誌依這個速度連鎖
export const WAVE_BREAK_S = 29; // 每過一公里錯開的秒數，避免一路綠燈
