// 汽車與機車的運動模型。單位：公尺、秒、弧度；heading 從 +x 逆時針量，steer 正值是左轉。
export const CAR = {
  length: 4.5, width: 1.8, wheelbase: 2.65,
  maxSteer: 0.6, // 約 34 度，低速迴轉半徑約 4.5 公尺
  grip: 4.5, // 高速時限制側向加速度，避免一按方向鍵就急轉
  steerIn: 2.6, steerBack: 4.5, // 相對於當下最大轉角，每秒打進與回正的比例
  accel: 3.2, powerPerKg: 50, topSpeed: 38.9, // 140 km/h
  reverseAccel: 1.8, reverseTop: 5.6, // 20 km/h
  brake: 7.5, engineBrake: 0.7, rolling: 0.15, drag: 0.0005,
  pedalRate: 5, // 踏板從放開到踩滿約 0.2 秒
};

// 125cc 機車含騎士。車身窄、轉得急，低速可以用腳慢慢往後退
export const MOTO = {
  length: 1.9, width: 0.75, wheelbase: 1.3,
  maxSteer: 0.6, grip: 5,
  steerIn: 3, steerBack: 5,
  accel: 3.4, powerPerKg: 38, topSpeed: 25, // 90 km/h
  reverseAccel: 0.8, reverseTop: 1.2,
  brake: 7, engineBrake: 0.8, rolling: 0.15, drag: 0.0012,
  pedalRate: 5,
};

export const createCar = (x, y, heading, spec = CAR) => ({
  spec, x, y, heading, speed: 0, steer: 0, throttle: 0, brake: 0,
  reversing: false, brakeReleased: true, braking: false,
});

const approach = (value, target, step) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));
export const steerLimit = (speed, spec) => Math.min(spec.maxSteer, Math.atan((spec.grip * spec.wheelbase) / Math.max(speed * speed, 0.01)));

// input：throttle、brake 是 0 或 1，steer 是 -1（右）到 1（左）。直接修改並回傳 car。
export function stepCar(car, input, dt) {
  const S = car.spec;
  // 停下後放開煞車再踩一次才倒車，等紅燈踩著煞車不會往後退
  if (!input.brake) car.brakeReleased = true;
  if (car.speed === 0) {
    if (input.throttle) car.reversing = false;
    else if (input.brake && car.brakeReleased) car.reversing = true;
  }
  if (input.brake && !car.reversing) car.brakeReleased = false;

  const gas = car.reversing ? input.brake : input.throttle;
  const stop = car.reversing ? input.throttle : input.brake;
  car.throttle = approach(car.throttle, stop ? 0 : gas, S.pedalRate * dt);
  car.brake = approach(car.brake, stop, S.pedalRate * 1.6 * dt);
  car.braking = Boolean(stop);

  const v = Math.abs(car.speed);
  const push = car.throttle * (car.reversing ? S.reverseAccel : Math.min(S.accel, S.powerPerKg / Math.max(v, 0.1)));
  const resist = car.brake * S.brake + S.rolling + S.drag * v * v + (gas ? 0 : S.engineBrake);
  const top = car.reversing ? S.reverseTop : S.topSpeed;
  let next = v + push * dt;
  next = Math.max(0, next - Math.min(resist * dt, next));
  car.speed = Math.min(next, Math.max(top, v - resist * dt)) * (car.reversing ? -1 : 1) || 0;

  const limit = steerLimit(v, S);
  const target = input.steer * limit;
  const returning = input.steer === 0 || Math.sign(target) !== Math.sign(car.steer);
  car.steer = approach(car.steer, target, (returning ? S.steerBack : S.steerIn) * Math.max(limit, 0.05) * dt);
  car.steer = Math.max(-limit, Math.min(limit, car.steer));

  // 腳踏車模型，座標是車身中心
  const slip = Math.atan(Math.tan(car.steer) / 2);
  car.heading += ((car.speed * Math.cos(slip) * Math.tan(car.steer)) / S.wheelbase) * dt;
  car.x += car.speed * Math.cos(car.heading + slip) * dt;
  car.y += car.speed * Math.sin(car.heading + slip) * dt;
  return car;
}
