// 計程車玩法的可調數字。車資是台南市 2022 年起的日間費率：
// 1.25 公里 85 元，之後每 200 公尺 5 元，時速 5 公里以下每 100 秒 5 元。
export const FARE = { base: 85, baseM: 1250, stepM: 200, step: 5, slowKmh: 5, slowS: 100 };
// 夜間（23 時到翌晨 6 時）依日間運價加 2 成
export const NIGHT_FARE = { ...FARE, times: 1.2 };
// choice 是選單的時間；「依現在時間」和「時間會走」才看幾點
export const isNightFare = (choice, hour) => (choice === 'now' || choice === 'flow' ? hour >= 23 || hour < 6 : choice === 'night');

// 機車外送的跑單費是遊戲設定，不是任何平台的實際費率
export const DELIVERY_FARE = { base: 45, baseM: 1000, stepM: 250, step: 5, slowKmh: 0, slowS: 100 };

export const ZONE_M = 7; // 停車區從中心往前後各幾公尺
export const HOLD_S = 2.5; // 停妥後乘客上下車要幾秒
export const PASSED_M = 45; // 開過停車區多遠算錯過
export const TRIPS = 3; // 一個班次預設載幾趟
export const PICKUP_M = [150, 700]; // 下一位乘客離車子的直線距離
export const TRIP_M = [700, 2200]; // 一趟的直線距離
export const LONG_TRIP_M = [4000, 10000]; // 選「跨區長途」時一趟的直線距離

export const BRAKE = { dropKmh: 25, withinS: 1 }; // 1 秒內降速這麼多算急煞
export const SWERVE = { accel: 4, forS: 0.8, aboveKmh: 25 }; // 時速 25 公里以上，側向加速度持續這麼久算急轉

// 每次扣幾顆星
export const STARS = { red: 1.5, hit: 1.5, speed: 0.5, turn: 0.3, lane: 0.3, brake: 0.3, swerve: 0.3, hook: 1, inner: 0.5, detour: 1, passed: 1, late: 0.5 };
