// 物理加碰撞的一步。撞到就停在剛好碰到的位置，所以車子不會卡進牆裡，也一定能倒車離開。
import { stepCar } from './physics.js';

export const STEP = 1 / 120;

export function driveStep(car, input, obstacles) {
  const from = { x: car.x, y: car.y, heading: car.heading };
  stepCar(car, input, STEP);
  const hit = obstacles.hitBox(car, car.spec.length, car.spec.width);
  if (!hit) return null;

  // 二分找出這一步中還沒碰到的最遠位置；不這樣做，高速時會停在牆前幾十公分，再往前又撞一次
  const to = { x: car.x, y: car.y, heading: car.heading };
  const poseAt = (t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, heading: from.heading + (to.heading - from.heading) * t, z: car.z ?? 0 });
  let free = 0;
  let blocked = 1;
  for (let i = 0; i < 9; i++) {
    const mid = (free + blocked) / 2;
    if (obstacles.hitBox(poseAt(mid), car.spec.length, car.spec.width)) blocked = mid; else free = mid;
  }
  const impact = Math.abs(car.speed);
  Object.assign(car, poseAt(free), { speed: 0, throttle: 0 });
  // 抵著牆繼續踩油門不算新的碰撞
  return impact > 0.5 ? { ...hit, impactKmh: impact * 3.6 } : null;
}
