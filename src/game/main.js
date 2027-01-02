import * as THREE from 'three';
import { createCarModel } from './car-model.js';
import { createCockpit } from './cockpit.js';
import { driveStep, STEP } from './drive.js';
import { createFareScene } from './fare-scene.js';
import { Tall } from './tall.js';
import { to3 } from './geometry.js';
import { Indicator } from './indicator.js';
import { Glow } from './glow.js';
import { Chatter } from './chatter.js';
import { blockZoom, createInput } from './input.js';
import { Journal, SIGHTS } from './journal.js';
import { Medians } from './medians.js';
import { FINISH_BEFORE_M } from './journey.js';
import { createFullscreen } from './fullscreen.js';
import { createMinimap } from './minimap.js';
import { clockText, FLOW, LampMap, light, moodAt, moodOf, MOODS, rainy, savedTime, saveTime, savedWeather, saveWeather } from './mood.js';
import { createMotoModel } from './moto-model.js';
import { distanceText } from './navigator.js';
import { BusScene } from './bus-scene.js';
import { BusStops } from './buses.js';
import { Rail } from './trains.js';
import { Freeway } from './freeway.js';
import { fetchPack } from './pack.js';
import { PACKED } from './packed.js';
import { Crowd } from './parks.js';
import { RailScene } from './rail-scene.js';
import { legsByTile } from './platforms.js';
import { Pedestrians } from './pedestrians.js';
import { createPeopleScene } from './people-scene.js';
import { Particles } from './particles.js';
import { CAR, createCar, MOTO } from './physics.js';
import { Probe } from './probe.js';
import { Rain } from './rain.js';
import { Resolution, LEVELS, savedLevel, saveLevel } from './quality.js';
import { RoadNet } from './roadnet.js';
import { RoadSigns } from './road-signs.js';
import { Session } from './session.js';
import { Sound } from './sound.js';
import { createReflection, createSky, HORIZON, SUN } from './sky.js';
import { isNightFare } from './taxi-settings.js';
import { finish } from './textures.js';
import { clearBehind } from './chase.js';
import { Traffic } from './traffic.js';
import { createTrafficScene } from './traffic-scene.js';
import { Airfield } from './airport.js';
import { World } from './world.js';

const $ = (sel) => document.querySelector(sel);
const debug = new URLSearchParams(location.search).has('debug');
// 主要用手指操作的裝置：顯示觸控按鈕，畫面也畫得省一點
const phone = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
document.body.classList.toggle('touch', phone);
// 手機沒有 R 鍵，回到車道的按鈕在暫停選單裡
const RESET = phone ? '按暫停選「回到車道」' : '按 R';

// 開場下載的進度，顯示在「出發」按鈕上
const coming = new Map();
function progress(name, got, total) {
  coming.set(name, [got, total]);
  const [a, b] = [...coming.values()].reduce((s, v) => [s[0] + v[0], s[1] + v[1]], [0, 0]);
  const button = $('#go');
  if (button.disabled && b) button.textContent = a < b ? `載入中 ${Math.floor((a / b) * 100)}%` : '準備地圖…';
}
async function load(name) {
  if (PACKED.includes(name) && 'DecompressionStream' in window) {
    try { return await fetchPack(`data/${name}.pack`, (got, total) => progress(name, got, total)); } catch (err) { console.warn(`${name}.pack 讀取失敗，改讀 JSON`, err); }
  }
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`讀不到 data/${name}.json`);
  return res.json();
}

async function start() {
  const [info, graph, { stops }, railData, busData, places, rails, civic, freewayData, parks, peaks, shops, hillTiles, ridges, rural, tall, campus, sightStops, boats, solar, covers, plots, airport, fields, islands, clearings, builtup, courts, isles, works] = await Promise.all(['net/index', 'net/graph', 'net/stops', 'net/rail', 'net/bus', 'net/places', 'net/rails', 'net/civic', 'net/freeway', 'net/parks', 'net/peaks', 'net/shops', 'net/hills', 'net/ridges', 'net/rural', 'net/tall', 'net/campus', 'net/sights', 'net/boats', 'net/solar', 'net/covers', 'net/plots', 'net/airport', 'net/fields', 'net/medians', 'net/clearings', 'net/builtup', 'net/courts', 'net/isles', 'net/works'].map(load));
  const net = new RoadNet(graph);
  const { practice } = info;
  const starts = [...info.starts, ...(info.more ?? [])];
  // 練習用 starts 的順序；載客從市區開始比較快接到人
  const STARTS = { practice: info.starts.map((s, i) => [s.label, i]), taxi: [['火車站前', 3], ['東門圓環', 2], ['大同路二段', 1], ['嘉藥校門', 0], ...(info.more ?? []).map((s, i) => [s.label, info.starts.length + i])] };
  STARTS.tour = STARTS.taxi;
  const goalAt = net.locate(practice.end.x, practice.end.y, practice.end.heading);
  const goal = { edge: goalAt.id, along: goalAt.along, name: '台南火車站', x: practice.end.x, y: practice.end.y };

  // ---------- 場景 ----------
  const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  const scene = new THREE.Scene();
  const sky = createSky(scene, renderer);
  sky.setPeaks(peaks, ridges);
  sky.setRich(savedLevel(phone).rich);
  const SIGHT_M = phone ? 420 : 650;
  scene.fog = new THREE.Fog(HORIZON, SIGHT_M * 0.22, SIGHT_M);
  const dome = new THREE.HemisphereLight(0xd3e0ea, 0x9a8f7c, 1.75);
  scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffead0, 3.5);
  sun.castShadow = true;
  sun.shadow.bias = -0.0002;
  scene.add(sun, sun.target);
  // 陰影範圍跟著車走。先對齊陰影圖的格子，移動時邊緣才不會抖動
  const [sunRight, sunUp] = [new THREE.Vector3(), new THREE.Vector3()];
  const spot = new THREE.Vector3();
  function aimSun(x, z) {
    const step = (level.shadowReach * 2) / level.shadowMap;
    spot.set(x, 0, z);
    for (const axis of [sunRight, sunUp]) { const d = spot.dot(axis); spot.addScaledVector(axis, Math.round(d / step) * step - d); }
    sun.target.position.copy(spot);
    sun.position.copy(spot).addScaledVector(SUN, 170);
  }

  const lamp = new Indicator();
  const world = new World(info, SIGHT_M, { small: phone });
  scene.add(world.object);
  const lampMap = new LampMap(world.props, { small: phone });
  const roadSigns = new RoadSigns(net, renderer, scene, world.props, { small: phone });
  const drawMinimap = createMinimap($('#minimap'), world.tiles);
  const fareScene = createFareScene(scene);
  world.places = places;
  world.rails = rails;
  world.civic = civic;
  world.shops = shops;
  world.rural = rural;
  world.solar = solar;
  world.covers = covers;
  world.clearings = clearings;
  world.builtup = builtup;
  world.courts = courts;
  world.works = works;
  world.isles = isles;
  world.railLegs = legsByTile(railData, info.tile);
  world.airport = airport;
  world.fields = fields;
  world.medians = new Medians(islands);
  const airfield = new Airfield(world.object, airport, { small: phone });
  world.land.plots = plots;
  world.boats.set(boats.boats);
  world.quays = world.land.quays = boats.quays;
  world.spots = stops;
  world.parks = parks;
  world.campus = campus;
  world.hills.set(hillTiles);
  const crowd = new Crowd(parks);
  world.freeways = freewayData.tiles;
  world.tall = new Tall(world.object, tall, { small: phone, sight: SIGHT_M, hills: world.hills });
  world.tall.onTops = (tops) => world.beacons.set('tall', tops);
  // 海岸離市區遠，不必等它
  load('net/coast').then((c) => world.coast.set(c)).catch((err) => console.warn('海岸資料沒有載入', err));
  const busStops = world.stops = new BusStops(busData);
  const BUSES = phone ? 1 : 2;
  const traffic = new Traffic(net, { count: phone ? 7 : 15, stops: busStops, buses: BUSES });
  const trafficScene = createTrafficScene(scene, { small: phone, buses: BUSES });
  const busScene = new BusScene(scene, renderer, busStops, world.city, { small: phone, buses: BUSES });
  const PEOPLE = phone ? 16 : 36;
  const walkers = new Pedestrians(net, { count: PEOPLE, reach: phone ? 105 : 140 });
  walkers.off = (x, y) => world.medians.at(x, y, 0.4);
  const peopleScene = createPeopleScene(scene, { max: PEOPLE + (phone ? 12 : 34), small: phone });
  // 建物和車流都要檢查碰撞
  const rail = new Rail(railData);
  world.freeway = new Freeway(world.object, freewayData, world.look, { small: phone, sight: SIGHT_M, size: info.tile });
  world.tracks = rail;
  world.rail = new RailScene(world.object, rail, world.look, { small: phone, sight: SIGHT_M });
  const solid = { hitBox: (...pose) => world.city.hitBox(...pose) ?? traffic.hitBox(...pose) ?? walkers.hitBox(...pose) ?? rail.hitBox(...pose) };
  const walkable = { hitBox: (pose, ...size) => (rail.onTrack(pose.x, pose.y) ? { kind: 'rail' } : world.city.hitBox(pose, ...size)) };
  const models = { car: createCarModel(), moto: createMotoModel() };
  scene.add(models.car.object, models.moto.object);
  const cockpits = { car: createCockpit('car', models.car), moto: createCockpit('moto', models.moto) };
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 4600);
  let first = savedView(); // 第一人稱
  const particles = new Particles(scene);
  const sound = new Sound();
  const rain = new Rain(scene, { small: phone });
  let glow = null; // 泛光和即時反射只在高畫質建立
  let probe = null;

  // ---------- 畫質 ----------
  let level = savedLevel(phone);
  const resolution = new Resolution();
  function setLevel(next) {
    level = next;
    resolution.reset(level);
    renderer.setPixelRatio(resolution.ratio);
    const { shadow } = sun;
    shadow.mapSize.setScalar(level.shadowMap);
    shadow.map?.dispose();
    shadow.map = null;
    const r = level.shadowReach;
    Object.assign(shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 340 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = level.shadowBias;
    finish.setRich(level.rich);
    sky.setRich(level.rich);
    particles.setLevel(level);
    if (level.rich) { glow ??= new Glow(renderer); probe ??= new Probe(renderer, scene, sky); }
    world.setLevel(level);
    world.setThrift(0);
    $('#quality').value = level.id;
  }
  $('#quality').onchange = () => { setLevel(LEVELS[$('#quality').value]); saveLevel(level); resize(); };
  setLevel(level);

  // ---------- 時間 ----------
  let reflection = null;
  let time = savedTime();
  let mood = MOODS.day;
  let weather = savedWeather();
  let hour = FLOW.from; // 「時間會走」時現在幾點
  const flow = { age: 0, street: -1, lit: null };
  function setTime(choice, sort = weather) {
    if (choice === 'flow' && time !== 'flow') hour = FLOW.from;
    time = choice;
    weather = sort;
    applyMood(true);
    $('#time').value = time;
    $('#weather').value = weather;
  }
  // 時間往前走，每半秒更新一次光線；反射圖比較花時間，變化夠多才重算
  function passTime(dt) {
    if (time !== 'flow') return;
    hour = (hour + (dt * FLOW.minutesPerS) / 60) % 24;
    flow.age += dt;
    if (flow.age < 0.5) return;
    flow.age = 0;
    applyMood(false);
    session.shift?.setNight(isNightFare('flow', hour));
  }
  function applyMood(full) {
    mood = time === 'flow' ? moodAt(hour) : MOODS[moodOf(time)];
    const dark = mood.lamps;
    if (weather === 'rain') mood = rainy(mood);
    light.wetness.value = mood.wet ?? 0;
    light.wetLow.value.setHex(mood.horizon); light.wetHigh.value.setHex(mood.middle);
    rain.set(weather === 'rain', dark);
    models.moto.rain(weather === 'rain');
    scene.fog.near = SIGHT_M * (mood.wet ? 0.1 : 0.22);
    scene.fog.far = SIGHT_M * (mood.wet ? 0.86 : 1);
    sky.setMood(mood);
    scene.fog.color.setHex(mood.horizon);
    sun.color.setHex(mood.sunColor); sun.intensity = mood.sunPower;
    dome.color.setHex(mood.sky); dome.groundColor.setHex(mood.ground); dome.intensity = mood.skyPower;
    renderer.toneMappingExposure = mood.exposure;
    sunRight.set(0, 1, 0).cross(SUN).normalize();
    sunUp.copy(SUN).cross(sunRight);
    light.nightAmount.value = mood.lamps; light.signGlow.value = mood.signs; light.bounceLight.value = mood.bounce;
    roadSigns.face.emissiveIntensity = 0.06 + mood.lamps * 0.34;
    if (full || flow.lit !== mood.lamps > 0) { flow.lit = mood.lamps > 0; world.props.setNight(flow.lit); lampMap.at = null; }
    world.rail.setNight(mood.signs);
    fareScene.setNight(mood.lamps);
    particles.setBright(mood.street);
    if (!full && Math.abs(mood.street - flow.street) < 0.07) return;
    flow.street = mood.street;
    const old = reflection;
    reflection = createReflection(renderer, sky, mood.street);
    finish.setReflection(reflection.texture);
    old?.dispose();
    if (probe) probe.ready = false;
  }
  $('#time').onchange = () => { setTime($('#time').value); saveTime(time); };
  $('#weather').onchange = () => { setTime(time, $('#weather').value); saveWeather(weather); };

  // ---------- 車輛狀態 ----------
  const journal = new Journal({ getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) });
  let here = null; // 剛抵達的景點，可以從這裡接著開
  const startAt = () => ($('#from').value === 'here' ? here : starts[Number($('#from').value)]);
  let ride = 'car'; // car 或 moto
  const spawn = (p) => ({ ...createCar(p.x, p.y, p.heading, ride === 'moto' ? MOTO : CAR), z: p.z ?? 0 });
  const goalOf = {
    taxi: () => ({}), practice: () => ({ goal, prefer: new Set(practice.via) }),
    tour: () => ({ goal: sightStops.find((s) => s.name === $('#to').value), eager: 1.5 }),
  };
  const newSession = () => new Session({ net, stops, moto: ride === 'moto', night: isNightFare($('#time').value, time === 'flow' ? hour : new Date().getHours()), trips: Number($('#quota').value), long: $('#range').value === 'far', ...goalOf[$('#play').value]() });
  function fillStarts() {
    const list = STARTS[$('#play').value];
    $('#from').replaceChildren(...($('#play').value === 'tour' && here ? [new Option(`${here.name}（現在的位置）`, 'here')] : []), ...list.map(([label, i]) => new Option(label, String(i))));
  }
  // 去過的景點打勾
  function fillSights(pick = $('#to').value) {
    const areas = Map.groupBy ? Map.groupBy(SIGHTS, (s) => s.area) : SIGHTS.reduce((m, s) => m.set(s.area, [...(m.get(s.area) ?? []), s]), new Map());
    $('#to').replaceChildren(...[...areas].map(([area, list]) => { const g = document.createElement('optgroup'); g.label = area; g.append(...list.map((s) => new Option(`${s.name}${journal.seen.has(s.name) ? ' ✓' : ''}`, s.name))); return g; }));
    $('#to').value = pick || '赤崁樓';
  }
  // 抵達後，起點換成現在的位置，並挑最近、還沒去過的下一個景點
  function arrived() {
    const at = session.goal.name;
    here = { name: at, x: car.x, y: car.y, z: car.z, heading: car.heading };
    fillStarts();
    const far = (s) => Math.hypot(s.x - car.x, s.y - car.y) + (journal.seen.has(s.name) ? 1e6 : 0) + (s.name === at ? 1e7 : 0);
    fillSights(SIGHTS.reduce((a, b) => (far(b) < far(a) ? b : a)).name);
  }
  fillStarts();
  fillSights();
  let car = spawn(startAt());
  let previous = { ...car };
  let camYaw = car.heading;
  let camReach = 1;
  let camTail = 1; // 後面有公車或貨車時，鏡頭拉近到剩幾成
  let mode = 'start'; // start、driving、paused、finished
  let finished = false;
  let clock = 0;
  let session = newSession();
  session.begin(car);
  let nav = session.guide.update(car, 0);
  let taxi = true; // 目前這一趟是不是載客模式
  let closing = 0; // 最後一位乘客下車後，幾秒後結算

  // s 是新位置在路線上的公尺數。路線可能折返同一條街，不能只看哪段最近
  const place = (next, s = session.leg.startM ?? null) => {
    car = next;
    previous = { ...car };
    camYaw = car.heading;
    camReach = camTail = 1;
    session.relocate(s);
    world.follow(car.x, car.y);
    traffic.clearNear(car.x, car.y);
    walkers.clearNear(car.x, car.y);
    lamp.off();
  };

  // ---------- 介面 ----------
  let toastTimer = 0;
  let toastKept = false;
  // keep：顯示期間不會被導航提示蓋掉
  function toast(message, { keep = false, seconds = 3, title = '' } = {}) {
    toastKept = keep;
    $('#toast strong').textContent = title;
    $('#toast span').textContent = message;
    $('#toast').hidden = false;
    toastTimer = seconds;
  }
  const MENU = {
    paused: ['暫停', phone ? '按「繼續」回到駕駛。' : '按 Esc 或「繼續」回到駕駛。', '繼續'],
    finished: ['抵達台南火車站', '', '再開一次'],
  };
  const TITLE = { tour: ['開車去景點', '選一個台南景點，照導航開過去。到了可以從那裡接著去下一個。'], taxi: ['台南計程車', '在台南接客、送客。開得穩又守規則，評價才會高。'], delivery: ['台南機車外送', '在台南取餐、送餐。兩車道以上的路要走外側車道，左轉要兩段式。'], practice: ['嘉藥到台南火車站', `路線 A，走臺一線與大同路，全程 8.7 公里，約 15 分鐘。遵守交通規則開到終點。`] };
  const WORDS = {
    taxi: { help: '開進黃色停車區停妥，乘客就會上車。到目的地再停妥一次，乘客付錢並給評價。', count: '載客', lost: '位', board: '乘客上車', to: (n) => `到${n}，麻煩了。`, next: (n) => `下一位在${n}。`, none: '附近沒有乘客了。', missed: '開過頭，乘客離開了', riding: (n) => `載客中，到${n}`, empty: '空車，前往接客', idle: '沒有下一位乘客', goal: '乘客' },
    delivery: { help: '騎進黃色停車區停妥，就會拿到餐點。送到目的地再停妥一次，客人付錢並給評價。', count: '外送', lost: '單', board: '取餐完成', to: (n) => `送到${n}，麻煩了。`, next: (n) => `下一單在${n}取餐。`, none: '附近沒有訂單了。', missed: '騎過頭，訂單取消了', riding: (n) => `送餐中，到${n}`, empty: '前往取餐', idle: '沒有下一張訂單', goal: '取餐點' },
  };
  function showIntro() {
    const moto = $('#ride').value === 'moto';
    $('#play').options[0].textContent = moto ? '機車外送' : '計程車載客';
    [$('#menu-title').textContent, $('#menu-text').textContent] = TITLE[$('#play').value === 'taxi' && moto ? 'delivery' : $('#play').value];
    $('#taxi-help').textContent = WORDS[moto ? 'delivery' : 'taxi'].help;
    $('#taxi-help').hidden = $('#quota-row').hidden = $('#play').value !== 'taxi';
    $('#range-row').hidden = $('#play').value !== 'taxi' || moto;
    const takes = $('#range').value === 'far' && !moto ? { 1: 20, 3: 55, 5: 90 } : { 1: 8, 3: 25, 5: 40 };
    for (const o of $('#quota').options) o.textContent = `跑 ${o.value} 趟，約 ${takes[o.value]} 分鐘`;
    $('#to-row').hidden = $('#play').value !== 'tour';
  }
  const minutes = (t) => `${Math.floor(t / 60)} 分 ${String(Math.floor(t % 60)).padStart(2, '0')} 秒`;
  // 營業額、載客紀錄與全部違規紀錄
  function showResult(next) {
    const { referee, shift } = session;
    const { log } = referee;
    $('#result').hidden = next === 'start' || (!taxi && !log.length);
    $('#income').hidden = $('#trips').hidden = !taxi;
    if (taxi) {
      $('#income-total').textContent = `${shift.income} 元`;
      $('#income-note').textContent = `${WORDS[shift.job.id].count} ${shift.trips.length} 趟${shift.average === null ? '' : `，平均 ★${shift.average.toFixed(1)}`}${shift.missed ? `，錯過 ${shift.missed} ${WORDS[shift.job.id].lost}` : ''}`;
      $('#trips').replaceChildren(...shift.trips.map((t) => {
        const li = document.createElement('li');
        const line = (tag, text) => { const el = document.createElement(tag); el.textContent = text; li.append(el); };
        line('b', `★${t.stars.toFixed(1)}`);
        line('strong', `${t.from} → ${t.to}`);
        line('small', `${t.fare} 元`);
        line('p', t.notes.length ? `「${t.quote}」${t.notes.join('、')}` : `「${t.quote}」`);
        return li;
      }));
      $('#trips').hidden = !shift.trips.length;
    }
    $('#violations').replaceChildren(...log.map((v, i) => {
      const li = document.createElement('li');
      const line = (tag, text) => { const el = document.createElement(tag); el.textContent = text; li.append(el); };
      line('b', String(i + 1));
      line('strong', v.title);
      line('small', `${minutes(v.clock)}，${v.road}`);
      line('p', `${v.reason}。${v.fix}。`);
      return li;
    }));
    $('#violations').hidden = !log.length;
    $('#records').hidden = !log.length && !(taxi && shift.trips.length);
  }
  // ---------- 行車日誌 ----------
  const chatter = new Chatter();
  let talk = null; // 乘客想說的話，也等其他提示消失
  let passing = null; // 剛經過的景點，等其他提示消失再說
  function showJournal(on) {
    $('#menu > div').classList.toggle('reading', on);
    $('#journal').hidden = !on;
    if (!on) { $('#journal-open').focus({ preventScroll: true }); return; }
    $('#journal-total').textContent = `累計 ${journal.trips} 趟，開了 ${(journal.metres / 1000).toFixed(1)} 公里，營業額 ${journal.income} 元`;
    $('#journal-count').textContent = `經過的景點 ${journal.seen.size}／${SIGHTS.length}`;
    $('#sights').replaceChildren(...SIGHTS.map((s) => {
      const li = document.createElement('li');
      const area = document.createElement('small');
      area.textContent = s.area;
      li.classList.toggle('seen', journal.seen.has(s.name));
      li.setAttribute('aria-label', `${s.name}，${s.area}，${journal.seen.has(s.name) ? '已經過' : '還沒去'}`);
      li.append(s.name, area);
      return li;
    }));
    $('#sights').scrollTop = 0;
    $('#menu').scrollTop = 0;
    $('#journal-back').focus({ preventScroll: true });
  }
  $('#journal-open').onclick = () => showJournal(true);
  $('#journal-back').onclick = () => showJournal(false);
  function openMenu(next) {
    journal.save();
    if (!$('#journal').hidden) showJournal(false);
    mode = next;
    sound.pause();
    $('#toast').hidden = true;
    input.clear();
    const [title, text, go] = MENU[next];
    $('#menu-title').textContent = next !== 'finished' ? title : taxi ? '收班' : `抵達${session.goal.name}`;
    $('#menu-text').textContent = next === 'finished' ? `行車時間 ${minutes(clock)}，${session.referee.log.length ? `違規 ${session.referee.log.length} 次` : '全程沒有違規'}。` : text;
    showResult(next);
    $('#keys').hidden = next === 'finished' || !$('#records').hidden;
    $('#taxi-help').hidden = true;
    $('#pick').hidden = next === 'paused';
    $('#go').textContent = next === 'finished' && session.way.eager > 1 ? '去下一個' : go;
    $('#restart').hidden = next !== 'paused';
    $('#close').hidden = next !== 'paused' || !taxi;
    $('#back').hidden = next !== 'paused' || !phone;
    $('#touch').hidden = true;
    $('#menu').hidden = false;
    $('#menu').classList.toggle('side', next === 'finished');
    $('#hud').classList.toggle('dim', next === 'finished');
    // 小螢幕上先看到結算，不要捲到按鈕
    $('#go').focus({ preventScroll: true });
    $('#menu').scrollTop = 0;
  }
  function drive({ fresh }) {
    if (fresh) {
      taxi = $('#play').value === 'taxi';
      ride = $('#ride').value;
      session = newSession();
      car = spawn(startAt());
      session.begin(car);
      place(car);
      Object.keys(shown).forEach((k) => delete shown[k]);
      particles.clear();
      traffic.clear(); walkers.clear(); rail.clear(); finished = false; clock = 0; closing = 0; owed = 0;
      nav = session.guide.update(car, 0, session.stop);
      fareScene.clear();
      chatter.leave(); talk = passing = null;
      $('#trip').hidden = !taxi;
    }
    mode = 'driving';
    sound.start();
    $('#menu').hidden = true;
    $('#toast').hidden = true;
    $('#hud').hidden = false;
    $('#touch').hidden = !phone;
    $('#hud').classList.remove('dim');
    document.activeElement?.blur();
  }
  blockZoom();
  const input = createInput({
    isActive: () => mode === 'driving',
    onPause: () => { if (mode === 'driving') openMenu('paused'); else if (!$('#journal').hidden) showJournal(false); else if (mode === 'paused') drive({ fresh: false }); },
    onSignal: (side) => signal(side),
    onReset: () => backToLane(),
    onHorn: (down) => sound.horn(down),
    onMute: () => setSound(sound.choice === 'off' ? 'on' : 'off'),
  });
  function backToLane() {
    const { track, targetM } = session.leg;
    const s = Math.min(targetM - (taxi ? 0 : FINISH_BEFORE_M + 5), track.nearest(car.x, car.y, session.guide.s).s);
    place(spawn(track.lane(Math.max(1, s))), Math.max(1, s));
    toast('已回到車道', { seconds: 1.5 });
  }
  $('#back').onclick = () => { drive({ fresh: false }); backToLane(); };
  function setSound(choice) { sound.set(choice); $('#sound').value = choice; }
  $('#sound').value = sound.choice;
  $('#sound').onchange = () => setSound($('#sound').value);
  const signal = (side) => lamp.toggle(side, car.heading);
  $('#play').onchange = () => { fillStarts(); showIntro(); $('#from').onchange(); };
  $('#ride').onchange = () => { ride = $('#ride').value; showIntro(); $('#from').onchange(); };
  showIntro();
  $('#from').onchange = () => { car = spawn(startAt()); session = newSession(); session.begin(car); place(car); nav = session.guide.update(car, 0); };
  $('#to').onchange = () => $('#from').onchange();
  $('#range').onchange = () => { showIntro(); $('#from').onchange(); };
  $('#close').onclick = () => { session.shift.close(); finished = true; openMenu('finished'); };
  $('#go').onclick = () => drive({ fresh: mode !== 'paused' });
  $('#restart').onclick = () => drive({ fresh: true });
  createFullscreen({ auto: phone, button: $('#full'), help: $('#full-help'), starters: [$('#go'), $('#restart'), $('#back')] });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'driving') openMenu('paused'); });

  function onHit(hit) {
    const what = { gate: '校門', pole: '號誌桿', bridge: '橋墩或引道', filler: '建物（示意）', works: '工地的機具或材料', car: '其他車輛', moto: '其他機車', person: '行人', train: '火車', bus: '公車', hill: '山坡', fence: '圍籬', board: '看板', solar: '太陽能板', plane: '飛機', campus: '圍牆', stall: '攤子', hut: '農舍小屋', tiller: '搬運車', bike: '公共自行車站', statue: '雕像', stele: '紀念碑', post: '郵筒', lighthouse: '燈塔' }[hit.kind] ?? (hit.name ? `建物（${hit.name}）` : '建物');
    if (hit.impactKmh > 6) particles.burst({ x: car.x + Math.cos(car.heading) * Math.sign(car.speed || 1) * car.spec.length * 0.5, y: car.y + Math.sin(car.heading) * Math.sign(car.speed || 1) * car.spec.length * 0.5, z: car.z }, hit.impactKmh);
    if (hit.person) walkers.bump(hit.person);
    if (hit.impactKmh > 2) sound.hit(hit.impactKmh);
    const [charged] = session.referee.collide(what, hit.impactKmh, nav.here, clock);
    if (charged) { charges.push(charged); notice(charged.title); } else session.shift?.relocate();
  }
  // 違規、急煞、急轉只用小提示寫名稱，原因和改正方法留在暫停與收班的紀錄
  const notice = (text) => toast(text, { keep: true, seconds: 2 });
  let charges = []; // 這一幀的違規，乘客評價也要用
  function onTaxi({ events, hint }) {
    const { shift } = session;
    const words = WORDS[shift.job.id];
    for (const e of events) {
      if (e.type === 'board') sound.door();
      if (e.type === 'pay') { sound.door(); sound.coin(); }
      if (e.type === 'board') toast(`${words.to(e.name)}${shift.job.id === 'taxi' ? fareScene.who.say ?? '' : ''}`, { keep: true, seconds: 4, title: words.board });
      if (e.type === 'board' && shift.job.id === 'taxi') chatter.board(fareScene.who, [shift.from.name, shift.to.name], { wet: weather === 'rain', night: shift.rate.times > 1, long: shift.direct > 3500 });
      if (e.type === 'missed') toast(shift.target ? words.next(shift.target.name) : words.none, { keep: true, seconds: 5, title: words.missed });
      if (e.type === 'passed') toast(`開過${e.name}了，已重新規劃路線`, { keep: true });
      if (e.type === 'fault' && e.kind === 'brake') notice('急煞');
      if (e.type === 'fault' && e.kind === 'swerve') notice('急轉');
      if (e.type === 'pay') {
        if (shift.job.id === 'taxi') fareScene.alight(car);
        toast(`「${e.trip.quote}」`, { keep: true, seconds: 5, title: `收 ${e.trip.fare} 元　★${e.trip.stars.toFixed(1)}` });
        chatter.leave(); talk = null;
        journal.trip(e.trip);
        if (e.last) closing = 4;
      }
    }
    if (shift.state === 'ride') talk = chatter.update(car, shift.metres / shift.direct) ?? talk;
    if (hint && !toastKept) toast(hint, { seconds: 0.4 });
    const riding = shift.state === 'ride';
    $('#trip').classList.toggle('riding', riding);
    setText('#trip-state', riding ? words.riding(shift.to.name) : shift.target ? words.empty : words.idle);
    setText('#trip-fare', riding ? `${shift.fare} 元` : `${shift.income} 元`);
    setText('#trip-note', riding ? `★${shift.stars.toFixed(1)}${shift.rate.times > 1 ? '　夜間' : ''}` : `已跑 ${shift.trips.length}／${shift.quota} 趟`);
  }
  function showRules({ limit, over }) {
    $('#limit').classList.toggle('none', limit === null);
    if (limit !== null) setText('#limit', String(limit));
    $('#speed').classList.toggle('over', over);
    gauges.limit = limit; gauges.over = over;
    for (const side of ['left', 'right']) { $(`#lamp-${side}`).classList.toggle('lit', lamp.lit === side); $(`#turn-${side}`).classList.toggle('lit', lamp.lit === side); }
  }

  // ---------- 導航面板 ----------
  // 箭頭朝上是直行；偏離時改指向路線的方向
  const TURN = { stop: 45, back: 180, straight: 0, right: 90, left: -90, roundabout: 45, arrive: 0 };
  const shown = {};
  const setText = (sel, value) => { if (shown[sel] !== value) { shown[sel] = value; $(sel).textContent = value; } };
  function showNav() {
    const angle = nav.off ? Math.round((-nav.backBearing * 180) / Math.PI) : TURN[nav.next.type];
    if (shown.angle !== angle) { shown.angle = angle; $('#nav-arrow').style.transform = `rotate(${angle}deg)`; }
    $('#nav').classList.toggle('off', nav.off);
    $('#nav').classList.toggle('stop', !nav.off && (nav.next.type === 'stop' || nav.next.type === 'back'));
    setText('#nav-distance', distanceText(nav.off ? nav.here.d : nav.toNext));
    setText('#nav-text', nav.off ? '回到路線' : nav.next.text);
    const { shift } = session;
    const target = shift?.target;
    setText('#remaining', target ? `${shift.state === 'ride' ? '目的地' : WORDS[shift.job.id].goal} ${distanceText(Math.abs(target.atM - nav.here.s))}` : `剩餘 ${distanceText(nav.remaining)}`);
  }

  // ---------- 每一幀 ----------
  function resize() {
    // 手機直拿時把整個畫面轉成橫的。IG 這類瀏覽器鎖在直向，也能這樣玩
    const turned = phone && innerHeight > innerWidth;
    const [w, h] = turned ? [innerHeight, innerWidth] : [innerWidth, innerHeight];
    const { classList, style } = document.documentElement;
    classList.toggle('turned', turned);
    for (const [name, v] of [['--w', w], ['--h', h]]) if (turned) style.setProperty(name, `${v}px`); else style.removeProperty(name);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const look = new THREE.Vector3();

  // 選單開著時的展示鏡頭：出發前看校門，抵達後看火車站。資料座標加高度。
  const { gate } = info;
  const g = [Math.cos(gate.heading), Math.sin(gate.heading)];
  const station = info.station.reduce((s, p) => [s[0] + p[0] / info.station.length, s[1] + p[1] / info.station.length], [0, 0]);
  const VIEWS = {
    start: { from: [gate.x + g[0] * 17 + g[1] * 5, gate.y + g[1] * 17 - g[0] * 5, 3.2], to: [gate.x, gate.y, 4] },
    finished: { from: [station[0] - 50, station[1] - 10, 7], to: [station[0] - 14, station[1] + 2, 5] },
  };
  function showcase() {
    const view = mode === 'start' && startAt() === starts[0] ? VIEWS.start : (mode === 'start' && startAt() === starts[3]) || (mode === 'finished' && Math.hypot(car.x - station[0], car.y - station[1]) < 400) ? VIEWS.finished : null;
    if (!view) return;
    camera.position.set(...to3(...view.from));
    camera.lookAt(look.set(...to3(...view.to)));
    // 選單在左邊，把畫面主體推到右側
    if (innerWidth > 900) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight);
    aimSun(view.to[0], -view.to[1]);
  }

  let shownRoad = '';
  // ---------- 視角 ----------
  const gauges = { limit: null, over: false };
  function setView(next) {
    first = next;
    saveView(first);
    $('#view-pick').value = first ? 'first' : 'chase';
    document.body.classList.toggle('first', first);
  }
  $('#view-pick').onchange = () => setView($('#view-pick').value === 'first');
  $('#eye').addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'driving') setView(!first); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && mode === 'driving') setView(!first); });
  setView(first);

  // 自排變速箱的轉速，只給儀表看，不影響駕駛
  function engineRpm() {
    const v = Math.abs(car.speed) * 3.6;
    const tops = [0, 18, 38, 62, 92, 128, 200];
    const g = Math.max(1, tops.findIndex((t) => v < t));
    return 0.8 + (v < 1 ? 0 : 1.1 + ((v - tops[g - 1]) / (tops[g] - tops[g - 1])) * 1.7) + car.throttle * 0.5;
  }
  const scooterRpm = () => { const v = Math.abs(car.speed) * 3.6; return v < 1 ? 1.7 + car.throttle * 1.6 : 3 + Math.min(3, v / 26) + car.throttle * 1.5; };
  const eyeAt = new THREE.Vector3();
  const eyeTurn = new THREE.Quaternion();
  const lookSide = new THREE.Quaternion();
  const forward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0);
  function firstPerson(model, dt) {
    model.object.updateMatrixWorld(true);
    camera.position.copy(model.body.localToWorld(eyeAt.copy(model.eye)));
    // 頭會保持大致水平，並往彎內看一點
    glance += ((ride === 'moto' ? 0.45 : 0.32) * car.steer - glance) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    model.object.getWorldQuaternion(eyeTurn);
    if (ride === 'moto') eyeTurn.multiply(lookSide.setFromAxisAngle(new THREE.Vector3(1, 0, 0), model.body.rotation.x * 0.55));
    camera.quaternion.copy(eyeTurn).multiply(lookSide.setFromAxisAngle(up, glance)).multiply(forward).multiply(lookSide.setFromAxisAngle(new THREE.Vector3(1, 0, 0), ride === 'moto' ? -0.13 : -0.075));
  }
  let glance = 0;
  // 玩家的車改映出周圍真實的街景
  function reflect(model) {
    const fresh = probe.step(model.object.position, model.object);
    if (fresh) for (const m of Object.values(models)) m.object.traverse((o) => { if (o.material?.envMap && o.material.userData.own !== false) o.material.envMap = fresh; });
  }

  function render(pose, dt) {
    if (camera.view?.enabled) camera.clearViewOffset();
    const model = models[ride];
    models.car.object.visible = ride === 'car';
    models.moto.object.visible = ride === 'moto';
    model.object.position.set(...to3(pose.x, pose.y, pose.z));
    model.object.rotation.set(0, pose.heading, pose.pitch, 'YXZ');
    model.update(car, dt, lamp.lit, session.shift?.state !== 'ride');

    const inside = first && mode !== 'start' && mode !== 'finished';
    for (const k of Object.keys(cockpits)) cockpits[k].show(inside && k === ride);
    const { shift } = session;
    if (inside) {
      const riding = shift?.state === 'ride';
      cockpits[ride].update({ speed: Math.round(Math.abs(car.speed) * 3.6), rpm: Math.round(engineRpm() * 10) / 10, gear: car.reversing ? 'R' : 'D', lamp: lamp.lit, brake: car.braking, ...gauges, fare: taxi ? `${riding ? shift.fare : shift.income} 元` : '練習', note: taxi ? (riding ? '載客中' : '空車　本班營業額') : '前往台南火車站', road: shownRoad }, car, dt, { wet: weather === 'rain', dark: mood.lamps });
    }

    // 跟車鏡頭：方向稍微落後車身，後方有建物時拉近
    camYaw += wrap(pose.heading - camYaw) * (1 - Math.exp(-dt * 4.5));
    const back = (ride === 'moto' ? 5.6 : 7.6) + Math.min(2, Math.abs(car.speed) * 0.07);
    const dir = [Math.cos(camYaw), Math.sin(camYaw)];
    const clear = world.city.castRay([pose.x, pose.y], [pose.x - dir[0] * (back + 0.6), pose.y - dir[1] * (back + 0.6)], pose.z);
    const reach = Math.max(0.3, clear < 1 ? clear - 0.08 : 1);
    camReach = reach < camReach ? reach : lerp(camReach, reach, 1 - Math.exp(-dt * 3));
    const tail = Math.max(0.3, clearBehind(pose, [-dir[0] * back, -dir[1] * back], traffic.cars, trafficScene.tall));
    camTail = lerp(camTail, tail, 1 - Math.exp(-dt * (tail < camTail ? 9 : 3)));
    const shown = Math.min(camReach, camTail);
    const d = back * shown;
    camera.position.set(...to3(pose.x - dir[0] * d, pose.y - dir[1] * d, pose.z + (ride === 'moto' ? 2.8 : 3.1) + (1 - shown) * 1.6));
    look.set(...to3(pose.x + dir[0] * 7, pose.y + dir[1] * 7, pose.z + 1));
    camera.lookAt(look);
    if (inside) firstPerson(model, dt);
    const near = inside ? 0.07 : 0.3;
    // 自己的車頭燈
    const front = ride === 'moto' ? 1 : 2.05;
    light.beamAt.value.set(model.object.position.x + Math.cos(pose.heading) * front, model.object.position.y + 0.72, model.object.position.z - Math.sin(pose.heading) * front, mood.lamps * 16);
    light.beamDir.value.set(Math.cos(pose.heading), pose.pitch - 0.045, -Math.sin(pose.heading)).normalize();
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    const fov = inside ? (ride === 'moto' ? 66 : 64) + Math.min(5, Math.abs(car.speed) * 0.2) : 58 + Math.min(12, Math.abs(car.speed) * 0.45);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }

    const ahead = level.shadowReach * 0.55;
    aimSun(model.object.position.x + dir[0] * ahead, model.object.position.z - dir[1] * ahead);
    showcase();
    sky.look(car.x, car.y, world.hills.base(car.x, car.y));
    sky.update(skyTime += dt || 1 / 240);
    if (level.rich) glow.render(scene, camera, weather === 'rain' ? mood.lamps : 0); else { light.wetMirror.value = 0; renderer.render(scene, camera); }
    if (level.rich && mode === 'driving') reflect(model);
    // 先畫主畫面，陰影圖已經更新，後照鏡直接沿用
    if (inside) cockpits[ride].renderMirrors(renderer, scene, level.rich);
  }

  world.props.prepare();
  setTime(time);
  // 每種車、兩種視角和特效都先在地底畫一次，開車途中才不會因為第一次出現而停頓
  roadSigns.update(car.x, car.y, true);
  busScene.update(car.x, car.y, [], true);
  world.warm(() => {
    const under = { x: car.x, y: car.y, z: -60, heading: 0, speed: 0, braking: false, side: null };
    trafficScene.update([{ ...under, bus: true, route: ['紅1', ''], color: 0 }, ...[0, 0.002, 0.0075].map((color) => ({ ...under, moto: false, color })), { ...under, moto: true, color: 0 }, { ...under, moto: true, color: 0.0035 }], 0, 0, true);
    peopleScene.update([{ ...under, look: 0.3, step: 0 }], { wet: true });
    particles.emit([car.x, -60, -car.y], [0, 0, 0], {});
    particles.update(0, { car, z: 0, moto: false, off: false, trees: [], height: 100 });
    const draw = () => (level.rich ? glow.render(scene, camera, 1) : renderer.render(scene, camera));
    if (level.rich) for (let i = 0; i < 14; i++) reflect(models[ride]);
    // 乘客、停車區標示這些還沒出現的東西也一起準備
    const [hidden, culled] = [[], []];
    scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    draw();
    // 車子自己的零件照平常的顯示方式；其他東西留著，連後照鏡裡的版本也準備好
    const vehicle = (o) => { for (; o; o = o.parent) if (Object.values(models).some((m) => m.object === o)) return true; return false; };
    for (const o of hidden) if (vehicle(o)) o.visible = false;
    draw();
    for (const k of Object.keys(cockpits)) { cockpits[k].show(true); draw(); for (let i = 0; i < 3; i++) cockpits[k].renderMirrors(renderer, scene, true); draw(); cockpits[k].show(false); }
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    particles.clear();
    trafficScene.update([], 0);
    peopleScene.update([]);
  });

  let skyTime = 0;
  let last = performance.now();
  let owed = 0;
  let waiting = false;
  // 車身高度與前後傾斜，跟著坡道平順變化
  let shownZ = car.z;
  let tilt = 0;
  function height(dt) {
    const [ux, uy] = [Math.cos(car.heading) * 1.3, Math.sin(car.heading) * 1.3];
    const slope = Math.atan2(net.surface(car.x + ux, car.y + uy, car.z) - net.surface(car.x - ux, car.y - uy, car.z), 2.6);
    const k = Math.abs(car.z - shownZ) > 1 ? 1 : 1 - Math.exp(-dt * 12);
    shownZ += (car.z - shownZ) * k;
    tilt += (slope - tilt) * k;
    return shownZ;
  }
  let trees = [];
  let treesAt = [1e9, 0];
  const frames = [];
  function advance(dt) {
    world.follow(car.x, car.y);
    world.build(mode !== 'driving');
    // 開得比載入還快時先停下來等，不會開進還沒有建物的地方
    waiting = mode === 'driving' && !world.ready(car.x, car.y);
    if (waiting) toast(world.offline ? (window.local ? '連不到遊戲伺服器。請重新執行「開始遊戲.cmd」，連上後會自動繼續' : '網路斷了，連上後會自動繼續') : '地圖載入中…', { seconds: 0.4 });
    if (mode === 'driving' && !waiting) {
      owed += dt;
      const command = input.read();
      while (owed >= STEP) {
        owed -= STEP;
        previous = { x: car.x, y: car.y, z: car.z, heading: car.heading };
        const hit = driveStep(car, command, solid);
        car.z = net.surface(car.x, car.y, car.z);
        if (hit) onHit(hit);
      }
      clock += dt;
      passTime(dt);
      passing = journal.drive(car, Math.abs(car.speed) * dt) ?? passing;
      traffic.update(car, clock, dt, { path: session.leg.track.lanePath(), side: lamp.side, people: walkers.onRoad, gates: (c) => rail.barriers(c) });
      rail.update(car, dt, traffic.cars);
      walkers.count = Math.round(PEOPLE * (mood.lamps === 1 ? 0.6 : 1) * (mood.wet ? 0.7 : 1)); // 夜裡和雨天人比較少
      walkers.update(car, clock, dt, { cars: traffic.cars, path: session.leg.track.lanePath(), solid: walkable });
      lamp.update(car, dt);
      const { nav: guide, rules, taxi: job, rerouted } = session.update(car, lamp.side, clock, dt, charges);
      charges = [];
      nav = guide;
      const { here } = nav;
      if (rules.changed) lamp.laneChanged(rules.changed);
      if (rerouted) toast('已重新規劃路線', { seconds: 2 });
      if (rules.fresh.length) notice(rules.fresh.map((v) => v.title).join('、'));
      showRules(rules);
      if (job) onTaxi(job);
      if (closing > 0 && (closing -= dt) <= 0) { finished = true; openMenu('finished'); }
      if (toastTimer > 0 && (toastTimer -= dt) <= 0) { $('#toast').hidden = true; toastKept = false; }
      if (passing && !toastKept) { toast(`已記到行車日誌（${journal.seen.size}／${SIGHTS.length}）`, { keep: true, seconds: 3, title: `經過${passing.name}` }); passing = null; }
      else if (talk && !toastKept) { toast(`「${talk}」`, { keep: true, seconds: 3.5, title: '乘客' }); talk = null; }
      if (!toastKept) {
        if (rules.hint) toast(rules.hint, { seconds: 0.4 });
        if (nav.off) toast(`偏離路線了，照箭頭開回去，或${RESET}`, { seconds: 0.4 });
        else if (nav.wrongWay) toast(`開反方向了，請找安全的地方迴轉，或${RESET}`, { seconds: 0.4 });
      }
      showNav();
      if (!finished && !taxi && here.s >= session.leg.targetM - FINISH_BEFORE_M && here.d < 14) { finished = true; if (session.way.eager > 1) arrived(); openMenu('finished'); }
      const street = here.d < 12 ? session.leg.track.segmentAt(here.s).name.replace('無名道路', '') : '';
      const road = time === 'flow' ? `${clockText(hour)}${street && '　'}${street}` : street;
      if (road !== shownRoad) { shownRoad = road; $('#road').textContent = road; }
      $('#road').hidden = !road;
      $('#speed strong').textContent = Math.round(Math.abs(car.speed) * 3.6);
      $('#gear').textContent = car.reversing ? 'R' : 'D';
    }
    world.updateSignals(clock);
    roadSigns.update(car.x, car.y, mode !== 'driving');
    busScene.update(car.x, car.y, traffic.cars.filter((c) => c.bus), mode !== 'driving');
    trafficScene.update([...traffic.cars, ...world.freeway.cars(car.x, car.y, clock, phone ? 5 : 12)], clock, mode === 'driving' && !waiting ? dt : 0, weather === 'rain');
    lampMap.update(car.x, car.y);
    world.beacons.update(clock, mood.signs > 0.5, renderer.domElement.height / 900);
    airfield.update(car.x, car.y, clock, mood.signs > 0.5, renderer.domElement.height / 900);
    world.animals.update(car, mode === 'driving' && !waiting ? dt : 0, { dark: mood.signs > 0.5, wet: weather === 'rain', town: (x, y) => world.isTown(x, y) });
    peopleScene.update([...walkers.list, ...crowd.around(car.x, car.y, clock, phone ? 12 : 34, mood.signs > 0.2)], { wet: weather === 'rain', sunny: weather !== 'rain' && mood.lamps < 0.1 });
    fareScene.update(taxi && mode !== 'start' ? session.shift : null, car, clock, mode === 'driving' ? dt : 0, weather === 'rain');
    models.car.carry(ride === 'car' ? fareScene.rider : null, ride === 'car' && fareScene.ajar, mode === 'driving' ? dt : 0);
    if (Math.hypot(car.x - treesAt[0], car.y - treesAt[1]) > 15) { treesAt = [car.x, car.y]; trees = world.props.trees(car.x, car.y); }
    particles.update(mode === 'driving' && !waiting ? dt : 0, { car, z: car.z, moto: ride === 'moto', off: nav.off, trees, height: renderer.domElement.height, wet: weather === 'rain' });
    if (mode !== 'paused' && !waiting) { light.rainTime.value = (light.rainTime.value + dt) % 600; rain.update(dt, { car, z: car.z, inside: first && mode === 'driving', moto: ride === 'moto', height: renderer.domElement.height }); }
    if (mode === 'driving' && !waiting) sound.update(dt, { train: Math.max(0, ...rail.trains.map((t) => (t.near < 160 ? (1 - t.near / 160) ** 1.5 * Math.min(1, t.speed / 20) : 0))), bell: Math.max(0, ...rail.gates.map((g) => (g.closed ? 1 - Math.hypot(g.x - car.x, g.y - car.y) / 110 : 0))), tune: Math.max(0, ...traffic.cars.map((c) => (trafficScene.bin(c) ? 1 - Math.hypot(c.x - car.x, c.y - car.y) / 130 : 0))), car, ride, rpm: ride === 'moto' ? scooterRpm() : engineRpm(), lit: lamp.lit, inside: first, others: traffic.cars, wet: weather === 'rain' });
    const t = owed / STEP;
    if (!$('#hud').hidden) drawMinimap(car, session.leg, dt, session.shift?.target?.atM);
    render({
      x: lerp(previous.x, car.x, t), y: lerp(previous.y, car.y, t), z: height(dt), pitch: tilt,
      heading: previous.heading + wrap(car.heading - previous.heading) * t,
    }, mode === 'driving' ? dt : 0);
  }
  const showFps = createFps(renderer, () => level);
  function frame(now) {
    if (mode === 'driving' && resolution.frame(now - last)) { renderer.setPixelRatio(resolution.ratio); world.setThrift(resolution.thrift); resize(); }
    showFps(now - last);
    advance(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (debug) { frames.push(now); if (frames.length > 120) frames.shift(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 自動試駕檢查用，只有網址加 ?debug 時才有
  if (debug) {
    window.game = { airfield, cockpits, fareScene, models, peopleScene,
      net, world, traffic, trafficScene, walkers, rail, busStops, busScene, renderer, scene, camera, roadSigns, sound, setTime, advance, lamp, get hour() { return hour; }, set hour(h) { hour = h; applyMood(true); }, get session() { return session; }, get leg() { return session.leg; }, get referee() { return session.referee; }, get shift() { return session.shift; },
      get clock() { return clock; }, set clock(t) { clock = t; }, get nav() { return nav; }, get car() { return car; }, get mode() { return mode; }, place: (p) => place(spawn(p), null), get frames() { return frames; },
      get fps() { return ((frames.length - 1) * 1000) / (frames.at(-1) - frames[0]); },
    };
  }
  if (debug) window.game.auto = (await import('./debug.js')).createAuto(window.game);
  $('#go').disabled = false;
  $('#go').textContent = '出發';
  $('#go').focus();
}

// 記住上次用的視角
const VIEW_KEY = 'tainan-taxi-view';
function savedView() { try { return localStorage.getItem(VIEW_KEY) === 'first'; } catch { return false; } }
function saveView(on) { try { localStorage.setItem(VIEW_KEY, on ? 'first' : 'chase'); } catch { /* 存不了就只在這次有效 */ } }

// 網址加 ?fps 時，在畫面上顯示每秒張數、最慢的一幀和目前解析度
function createFps(renderer, level) {
  if (!new URLSearchParams(location.search).has('fps')) return () => {};
  const box = document.createElement('div');
  box.id = 'fps';
  document.body.append(box);
  let times = [];
  return (ms) => {
    times.push(ms);
    if (times.length < 60) return;
    const mean = times.reduce((s, t) => s + t, 0) / times.length;
    box.textContent = `${Math.round(1000 / mean)} FPS　最慢 ${Math.max(...times).toFixed(0)} 毫秒　解析度 ${renderer.getPixelRatio().toFixed(2)}　繪製 ${renderer.info.render.calls} 次`;
    box.title = level().id;
    times = [];
  };
}

start().then(() => { try { sessionStorage.removeItem('fresh'); } catch { /* 無痕模式 */ } }).catch(async (err) => {
  console.error(err);
  if (!/WebGL/.test(err.message) && await window.freshen?.()) return;
  $('#menu-title').textContent = '無法載入遊戲';
  $('#menu-text').textContent = /WebGL/.test(err.message) ? '這個瀏覽器無法使用 WebGL，請更新瀏覽器或開啟硬體加速。' : err instanceof TypeError && /fetch|network/i.test(err.message) ? window.OFFLINE : `${err.message}。請確認地圖資料已用 npm run build:net 建立。`;
  $('#go').hidden = true;
});
