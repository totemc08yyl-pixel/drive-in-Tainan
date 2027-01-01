// 3D 世界：依車子位置載入和卸下分塊。每一幀只做一小段工作，開車時才不會卡頓。
import * as THREE from 'three';
import { canvasTexture, cut, Decals, Flat, lengths, shift, Skirt, to3 } from './geometry.js';
import { heritageOf } from './heritage.js';
import { HUBS, hubHeight, hubOf } from './hubs.js';
import { legObstacles } from './platforms.js';
import { museumHeight } from './museums.js';
import { OFFICES, officeOf, officeSize } from './offices.js';
import { PUBLICS, publicOf, publicSize } from './publics.js';
import { shoulderMesh, shoulders } from './shoulders.js';
import { floorsOf, STORES, storeHeight, storeOf } from './stores.js';
import { Hills } from './hills.js';
import { addOldHouses, onWalk, walksAt } from './old-street.js';
import { planeBoxes } from './airport.js';
import { Boats } from './boats.js';
import { fieldBoxes, fieldProps } from './fields.js';
import { solarAt, solarMeshes, solarObstacles } from './solar.js';
import { coverBoxes, coverThings } from './covers.js';
import { medianObstacles } from './medians.js';
import { canopyPosts, isCanopy, postBoxes, shedOf } from './sheds.js';
import { lowShops, Wonders } from './wonders.js';
import { addLandmarks } from './landmarks.js';
import { CROPS, groundTile, Land, wildAt } from './land.js';
import { addSignals } from './signal-models.js';
import { Coast, railMesh } from './coast.js';
import { corridor, freewaySigns } from './freeway.js';
import { parkGround, parkProps } from './parks.js';
import { courtGround, courtObstacles, courtProps } from './courts.js';
import { workFences, workGround, workObstacles, workProps, workYards } from './works.js';
import { parkedAt, parkedObstacles, parkedProps, underCar } from './parked.js';
import { dogSpots, egretSpots, spoonSpots } from './animals.js';
import { Animals } from './animals-scene.js';
import { Beacons, roofLights } from './beacons.js';
import { Campus, campusObstacles } from './campus.js';
import { Obstacles } from './collision.js';
import { boardProps, byFence, vacantLots, vacantObstacles } from './vacant.js';
import { covers, pads, parkObstacles, placeObstacles } from './places.js';
import { placeGround, placeProps } from './places-scene.js';
import { FLOOR, within } from './houses.js';
import { curbs, slows } from './road-paint.js';
import { buildStreet, Props, streetLooks } from './street.js';
import { finish, grounded, groundMaterial, groundTextures } from './textures.js';
import { WALL, WALL_LIGHTS, WALL_SWAPS, wallShine, wallTexture } from './walls.js';
import { homesColor, officeColor, SCHOOL_WALLS } from './towers.js';
import { byWayside, waysideObstacles, waysideProps, waysides } from './wayside.js';
import { City, pairs, tileKey, tileObstacles, tilesAround } from './tiles.js';

const LANE = 3;
const Y = { ground: -0.06, area: -0.04, pavement: 0, asphalt: 0.03, paint: 0.05 };
const BUDGET_MS = 4;

export class World {
  // sight 是霧的盡頭，看不到的地方不用載入
  constructor(info, sight, { small = false } = {}) {
    this.sight = sight;
    this.object = new THREE.Group();
    this.info = info;
    this.known = new Set(info.tiles);
    this.city = new City();
    this.tiles = new Map(); // key → { data, group, updateSignals, state }
    this.work = [];
    const { asphalt, paver, wear, soil } = groundTextures(small);
    const ground = (color, layer, options) => groundMaterial({ color, layer, detail: asphalt, wear, ...options });
    // 泥土、草地、沙和水面沒有補丁和人孔蓋
    const natural = (color, layer, options) => ground(color, layer, { wear: soil, ...options });
    const size = small ? 1024 : 2048;
    // 同一種牆有兩個版本：rich 的窗戶會反光，simple 給低畫質
    this.walls = {
      rich: grounded(finish.add(new THREE.MeshStandardMaterial({ map: wallTexture(size, true), ...wallShine(size), vertexColors: true, color: 0xe2ded8, roughness: 1, metalness: 1 }), 0.6), 'window', WALL_LIGHTS, WALL_SWAPS),
      simple: grounded(new THREE.MeshLambertMaterial({ map: wallTexture(size, false), vertexColors: true }), 'window', WALL_LIGHTS, WALL_SWAPS),
    };
    this.look = {
      open: natural(0xffffff, 0.5, { yard: true, grain: 0.8, stain: 0.7, bump: 1.4, vertexColors: true }),
      green: natural(0x71874f, 1, { grain: 0.95, stain: 0.7, bump: 2 }),
      forest: natural(0x5d663f, 1, { grain: 1, stain: 0.95, bump: 2.2 }),
      isle: natural(0x71874f, 3, { grain: 0.95, stain: 0.7, bump: 2 }),
      grove: natural(0x5d663f, 3, { grain: 1, stain: 0.95, bump: 2.2 }),
      water: finish.add(natural(0x2f5563, 2, { grain: 0.1, stain: 0.2, period: 10, bump: 0.12, roughness: 0.12 }), 1),
      pan: finish.add(natural(0x8a9698, 2, { grain: 0.25, stain: 0.5, period: 9, bump: 0.2, roughness: 0.2 }), 0.8),
      sea: finish.add(natural(0x2a5b6c, 2, { grain: 0.1, stain: 0.25, period: 14, bump: 0.2, roughness: 0.1 }), 1),
      sand: natural(0xcdb98f, 3, { grain: 0.5, stain: 0.4, bump: 0.9 }),
      foam: natural(0xe6eeec, 4, { grain: 0.5, stain: 0.5, bump: 0.3, roughness: 0.6, transparent: true, opacity: 0.6, depthWrite: false }),
      pavement: ground(0xb3aba0, 3, { detail: paver, period: 2.5, grain: 0.62, stain: 0.35, bump: 0.9, roughness: 0.88 }),
      flags: ground(0xb9aa95, 3, { detail: paver, period: 4.2, grain: 0.55, stain: 0.6, bump: 0.8, roughness: 0.9 }),
      court: ground(0xffffff, 3, { grain: 0.35, stain: 0.5, bump: 0.5, roughness: 0.85, vertexColors: true }),
      courtTop: ground(0xffffff, 4, { grain: 0.35, stain: 0.5, bump: 0.5, roughness: 0.85, vertexColors: true }),
      turf: natural(0x6f9146, 3, { grain: 0.75, stain: 0.4, bump: 1.6 }), lawn: natural(0x7ea552, 4, { grain: 0.5, stain: 0.25, bump: 1 }), dirt: natural(0xa9734c, 3.5, { grain: 0.5, stain: 0.5, bump: 0.7 }), mound: natural(0xb07a52, 4.5, { grain: 0.5, stain: 0.4, bump: 0.7 }), bunker: natural(0xd9cba6, 3.5, { grain: 0.4, stain: 0.3, bump: 0.8 }),
      earth: natural(0x857159, 3, { grain: 0.8, stain: 0.8, bump: 1.6 }),
      slab: ground(0x9b9a93, 3, { grain: 0.5, stain: 0.6, bump: 0.6, roughness: 0.88 }),
      shoulder: natural(0x8c8271, 4.5, { rim: true, grain: 0.9, stain: 0.5, bump: 1.6, transparent: true, depthWrite: false }),
      asphalt: ground(0x565858, 4, { grain: 0.6, stain: 0.62, bump: 1.1, roughness: 0.9 }),
      white: ground(0xe9e9e2, 5, { grain: 0.22, stain: 0.3, bump: 0.4, roughness: 0.7 }), yellow: ground(0xe0a51d, 5, { grain: 0.22, stain: 0.3, bump: 0.4, roughness: 0.7 }), red: ground(0xb8281e, 5, { grain: 0.22, stain: 0.3, bump: 0.4, roughness: 0.7 }),
      real: this.walls.simple,
      text: ground(0xffffff, 6, { map: roadText(), transparent: true, depthWrite: false, grain: 0.2, stain: 0.3, bump: 0.3, roughness: 0.7 }),
      concrete: new THREE.MeshStandardMaterial({ color: 0xa9aaa4, roughness: 0.9, side: THREE.DoubleSide }),
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), natural(0x989181, 0, { grain: 0.7, stain: 0.7, bump: 1.4 }));
    this.ground.receiveShadow = true;
    this.object.add(this.ground);
    addLandmarks(this.object, info);
    this.small = small;
    this.land = new Land(this.object, { small });
    this.props = new Props(this.object, { small });
    this.hills = this.land.hills = new Hills(this.object, { small, load: async (name) => { const res = await fetch(`data/${name}.json`); if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); } });
    this.coast = new Coast(this.object, this.look, { small, sight });
    this.animals = new Animals(this.object, { small });
    this.beacons = new Beacons(this.object);
    this.wonders = new Wonders(this.object, { small, sight });
    this.boats = new Boats(this.object, { small });
  }

  // 切換畫質：路面凹凸和窗戶反光。已經建好的分塊也一起換
  // 開場時先畫一次街景用到的材質，開車途中才不會因為編譯和上傳貼圖而停頓
  warm(draw) {
    this.props.prepare();
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(16).fill(1), 4));
    const samples = new THREE.Group();
    for (const m of [...Object.values(this.look), ...Object.values(streetLooks(this.small))]) { const s = m.isLineBasicMaterial ? new THREE.LineSegments(g, m) : new THREE.Mesh(g, m); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.position.y = -60; samples.add(s); }
    // 號誌和牆腳陰影也各放一個樣品
    const at = { pole: [0, 0], head: [1, 0], stop: [0, 0], lo: 0, hi: 1, half: 1, back: 0, facing: 0 };
    const below = new THREE.Group();
    below.position.y = -60;
    addSignals(below, [at], [0, 0], { ribbon() {} });
    const skirt = new Skirt([0, 0], 0);
    skirt.add([[0, 0], [1, 0], [1, 1], [0, 1]]);
    below.add(skirt.mesh(), railMesh([[0, 0, 1, 0]], [0, 0], this.look.concrete));
    samples.add(below);
    const free = this.land.sample(samples);
    this.object.add(samples);
    const done = this.rail?.sample(samples);
    const cleared = this.freeway?.sample(samples);
    const level = this.hills.sample(samples);
    draw();
    free();
    done?.();
    cleared?.();
    level();
    samples.removeFromParent();
    g.dispose();
  }

  // 手機跟不上時的節省段數：只影響路邊小物和樹畫多遠，號誌、標誌、車和人都不變
  setThrift(thrift) { if (thrift === this.thrift) return; this.thrift = thrift; this.props.setLevel({ rich: this.level?.rich, thrift }); this.land.setThrift(thrift); }
  setLevel(level) {
    const { rich } = level;
    this.level = level;
    this.props.setLevel(level);
    for (const m of [...Object.values(this.look), this.ground.material]) {
      if (m.customProgramCacheKey() !== 'ground') continue;
      if (rich) m.defines.GROUND_BUMP = ''; else delete m.defines.GROUND_BUMP;
      m.needsUpdate = true;
    }
    this.look.real = rich ? this.walls.rich : this.walls.simple;
    const other = rich ? this.walls.simple : this.walls.rich;
    for (const { group } of this.tiles.values()) group?.traverse((m) => { if (m.material === other) m.material = this.look.real; });
  }

  // 依位置安排要載入和卸下的分塊
  follow(x, y) {
    this.ground.position.set(...to3(Math.round(x / 50) * 50, Math.round(y / 50) * 50, Y.ground));
    for (const key of tilesAround(x, y, this.sight, this.info.tile, this.known)) if (!this.tiles.has(key)) this.#load(key);
    const keep = new Set(tilesAround(x, y, this.sight + 300, this.info.tile, this.known));
    for (const key of this.tiles.keys()) if (!keep.has(key)) this.#drop(key);
    this.props.update(x, y);
    this.rail?.update(x, y, performance.now() / 1000);
    this.freeway?.update(x, y);
    this.coast.update(x, y);
    this.hills.update(x, y);
    this.wonders.update(x, y, performance.now() / 1000);
    this.boats.update(x, y, performance.now() / 1000);
    this.tall?.update(x, y);
    this.land.update(x, y, performance.now() / 1000);
    this.#hideFar(x, y);
  }

  // 整個都在濃霧後面的網格就不畫，看起來完全一樣；30 公尺以上的會在天邊露出剪影，照樣畫。
  // 開近時一次只放幾個出來，不會同時上傳很多而停頓
  #hideFar(x, y) {
    if (this.hidAt && !this.hidMore && !this.work.length && Math.hypot(x - this.hidAt[0], y - this.hidAt[1]) < 10) return;
    this.hidAt = [x, y];
    this.hidMore = false;
    let room = 2;
    for (const { group } of this.tiles.values()) for (const m of group?.children ?? []) {
      if (!m.isMesh || m.isInstancedMesh || !m.frustumCulled) continue;
      if (!m.userData.ball) { m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere(); m.updateMatrixWorld(); m.userData.ball = m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld); m.userData.ball.tall = m.geometry.boundingBox.max.y + m.position.y > 30; }
      const { center, radius, tall } = m.userData.ball;
      if (tall) continue;
      const d = Math.hypot(center.x - x, center.z + y) - radius;
      if (d > this.sight + 60) m.visible = false;
      else if (!m.visible) { if (d < this.sight + 20 || room-- > 0) m.visible = true; else this.hidMore = true; }
    }
  }

  async #load(key) {
    const entry = { data: null, group: null, state: 'loading', updateSignals: null };
    this.tiles.set(key, entry);
    try {
      const res = await fetch(`data/net/tiles/${key}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const [west, south] = key.split('_').map((v) => Number(v) * this.info.tile);
      await this.hills.ready(west - 50, south - 50, west + this.info.tile + 50, south + this.info.tile + 50);
      this.offline = false;
      if (this.tiles.get(key) !== entry) return; // 載入途中已經開遠了
      addOldHouses(key, data);
      // 大賣場和大廠房前面的示意街屋拿掉；n 是原本的編號，掛店名要用
      const gone = new Set(this.clearings?.[key]);
      data.cleared = data.filler.filter((_, n) => gone.has(n)).map((b) => pairs(b.p));
      if (gone.size) data.filler = data.filler.map((b, n) => ({ ...b, n })).filter((b) => !gone.has(b.n));
      if (key === '-26_51' || key === '-26_52') lowShops(data.buildings);
      // 地圖上標成草地、現在蓋滿房子的街廓不鋪草皮
      const built = this.builtup?.[key];
      if (built) data.areas = data.areas.filter((a, n) => !built.includes(n));
      entry.data = data;
      // 標成建物的碼頭其實是平的水泥地
      const deck = (b) => this.covers?.[b.id] === 'deck';
      data.decks = data.buildings.filter(deck);
      if (data.decks.length) data.buildings = data.buildings.filter((b) => !deck(b));
      this.city.set(key, tileObstacles(data));
      const places = this.#placesAt(key);
      const rails = this.rails?.[key];
      const walls = this.freeways?.[key]?.w;
      data.free = corridor(this.freeways?.[key]);
      const park = this.parks?.[key];
      const school = this.campus?.[key];
      const court = this.courts?.[key];
      data.trails = park?.f;
      data.pools = park?.z;
      data.pads = places ? pads(places) : [];
      data.stone = [...(court?.c ?? []), ...(park?.g ?? []), ...(this.works?.[key]?.a ?? [])];
      const isles = this.isles?.[key];
      data.isles = [...(isles?.g ?? []), ...(isles?.w ?? [])];
      data.glades = isles?.x?.map(pairs);
      data.trees = [...(park?.t ?? []), ...(school?.t ?? []), ...(court?.t ?? [])];
      const stands = courtObstacles(court);
      if (stands) this.city.set(`${key}k`, stands);
      if (school?.w) this.city.set(`${key}s`, campusObstacles(school));
      data.paved = places ? (x, y) => covers(places, [x, y]) : null;
      if (places || rails || walls || park) this.city.set(`${key}p`, placeObstacles(places ?? [], [...(rails ?? []), ...(walls ?? [])], parkObstacles(park)));
      const sun = this.solar?.rows[key];
      data.solar = sun ? { rows: sun, pitch: this.solar.pitch } : null;
      if (sun) this.city.set(`${key}u`, solarObstacles(sun, this.solar));
      data.field = { ...this.airport?.tiles[key], ...this.fields?.tiles[key] };
      const park9 = this.fields?.parks[key];
      if (park9) { const o = new Obstacles(); for (const [q, what] of fieldBoxes(park9)) o.add(q, what); this.city.set(`${key}b`, o); }
      const planes = (this.airport?.planes ?? []).filter(([x, y]) => `${Math.floor(x / this.info.tile)}_${Math.floor(y / this.info.tile)}` === key);
      if (planes.length) { const o = new Obstacles(); for (const q of planeBoxes(planes)) o.add(q, { kind: 'plane' }); this.city.set(`${key}f`, o); }
      const island = this.medians?.tiles.get(key);
      if (island) this.city.set(`${key}m`, medianObstacles(island));
      const legs = this.railLegs?.get(key);
      if (legs) this.city.set(`${key}j`, legObstacles(legs));
      const posts = postBoxes(data);
      // 大棚底下的菜攤、機車和汽車
      data.covered = data.buildings.filter((b) => this.covers?.[b.id] && shedOf(b)).flatMap((b) => coverThings(pairs(b.p), this.covers[b.id], data.roads));
      if (posts.length) { const o = new Obstacles(); for (const q of posts) o.add(q, { kind: 'pole' }); for (const [q, what] of coverBoxes(data.covered)) o.add(q, what); this.city.set(`${key}r`, o); }
      this.city.set(`${key}h`, this.hills.walls(west, south, this.info.tile));
      if (this.wonders.walls.has(key)) this.city.set(`${key}w`, this.wonders.walls.get(key));
      if (this.tall?.walls.has(key)) this.city.set(`${key}t`, this.tall.walls.get(key));
      entry.state = 'building';
      this.work.push({ key, entry, steps: this.#build(key, entry) });
    } catch (err) {
      this.offline = true;
      console.warn(`分塊 ${key} 載入失敗，稍後重試`, err);
      setTimeout(() => { if (this.tiles.get(key) === entry) this.tiles.delete(key); }, 2000);
    }
  }

  #drop(key) {
    const { group } = this.tiles.get(key);
    this.tiles.delete(key);
    this.city.remove(key);
    this.city.remove(`${key}p`);
    this.city.remove(`${key}c`);
    this.city.remove(`${key}s`);
    this.city.remove(`${key}r`);
    this.city.remove(`${key}f`);
    this.city.remove(`${key}b`);
    this.city.remove(`${key}m`);
    this.city.remove(`${key}j`);
    this.city.remove(`${key}k`);
    this.city.remove(`${key}g`);
    this.city.remove(`${key}u`);
    this.city.remove(`${key}v`);
    this.city.remove(`${key}h`);
    this.city.remove(`${key}t`);
    this.city.remove(`${key}w`);
    this.props.drop(key);
    this.animals.egrets.drop(key);
    this.beacons.drop(key);
    this.land.drop(key);
    this.work = this.work.filter((w) => w.key !== key);
    if (!group) return;
    this.object.remove(group);
    group.traverse((m) => { if (m.userData.free) { m.userData.free(); m.geometry.dispose(); } else if (m.isInstancedMesh) { m.material.dispose(); m.dispose(); } else m.geometry?.dispose(); });
  }

  // 每一幀呼叫：在時間預算內繼續建立分塊。all 為 true 時一次做完
  build(all = false) {
    const until = performance.now() + (all ? Infinity : this.small ? BUDGET_MS - 1 : BUDGET_MS);
    if (all) this.hills.build(Infinity);
    while (this.work.length && performance.now() < until) if (this.work[0].steps.next().done) { this.work.shift(); this.hidAt = null; }
  }

  // 車子附近的分塊都建好了沒有；還沒好就不能開進去
  ready(x, y, reach = 60) { return tilesAround(x, y, reach, this.info.tile, this.known).every((k) => this.city.parts.has(k)); }
  get settled() { return !this.work.length && (this.rail?.settled ?? true) && (this.freeway?.settled ?? true) && this.hills.settled && [...this.tiles.values()].every((t) => t.state === 'done'); }
  updateSignals(t) { for (const e of this.tiles.values()) e.updateSignals?.(t); }

  * #build(key, entry) {
    const { data } = entry;
    const { look } = this;
    const group = entry.group = new THREE.Group();
    this.object.add(group); // 做好一件就顯示一件（這時還在霧裡），不會一次上傳整塊而停頓
    const [i, j] = key.split('_').map(Number);
    const origin = [(i + 0.5) * this.info.tile, (j + 0.5) * this.info.tile];
    const flat = (y, material) => new Flat(origin, y, material);
    const earth = groundTile(data, origin, this.info.tile, Y.ground + 0.01, look.open, this.small ? 26 : 41);
    if (earth) group.add(earth);
    const layers = { verge: flat(Y.pavement - 0.005, look.green), green: flat(Y.area, look.green), forest: flat(Y.area + 0.006, look.forest), water: flat(Y.area + 0.02, look.water), pan: flat(Y.area + 0.02, look.pan), isle: flat(Y.area + 0.026, look.isle), grove: flat(Y.area + 0.026, look.grove), lawnyard: flat(Y.area + 0.003, look.green), flags: flat(Y.area + 0.012, look.flags), pavement: flat(Y.pavement, look.pavement), slab: flat(Y.pavement + 0.005, look.slab), turf: flat(Y.pavement - 0.004, look.turf), earth: flat(Y.area + 0.01, look.earth), dirt: flat(Y.pavement + 0.002, look.dirt), bunker: flat(Y.pavement + 0.002, look.bunker), lawn: flat(Y.pavement + 0.008, look.lawn), mound: flat(Y.pavement + 0.014, look.mound), hazard: flat(Y.pavement, look.water), asphalt: flat(Y.asphalt, look.asphalt), white: flat(Y.paint, look.white), yellow: flat(Y.paint, look.yellow), red: flat(Y.paint, look.red), text: new Decals(origin, Y.paint + 0.005, look.text, 4) };
    for (const a of data.areas) if (a.t === 'salt') layers.pan.polygon(pairs(a.p)); else if (!(a.t in CROPS)) (a.k ? layers.water : a.t === 'wood' ? layers.forest : layers.green).polygon(pairs(a.p));
    yield;
    for (const [n, r] of data.roads.entries()) { const k = Math.floor(r.p.length / 4) * 2; this.#road(r, wildAt(data, origin, this.info.tile, r.p[k], r.p[k + 1]) > 0.6 ? { ...layers, pavement: layers.verge } : layers); if (n % 25 === 24) yield; }
    // 機場的跑道、滑行道、停機坪和標線，棒球場和高爾夫球場的地面
    for (const [kind, list] of Object.entries(data.field ?? {})) { for (const p of list) layers[kind].polygon(pairs(p)); yield; }
    // 大棚頂底下的水泥地
    for (const b of data.buildings) if (isCanopy(b) && shedOf(b)) layers.pavement.polygon(pairs(b.p));
    for (const b of data.decks ?? []) layers.slab.polygon(pairs(b.p));
    // 漁港的水泥岸
    for (const [x1, y1, x2, y2, nx, ny] of this.quays?.[key] ?? []) layers.pavement.polygon([[x1, y1], [x2, y2], [x2 + nx, y2 + ny], [x1 + nx, y1 + ny]]);
    for (const s of walksAt(key)) layers.pavement.ribbon(s.p, s.walk);
    // 過河橋護欄到車道之間鋪橋面。第五個數字是寬度，正值在右手邊
    data.rails = this.rails?.[key];
    for (const [x1, y1, x2, y2, w] of data.rails ?? []) { const len = Math.hypot(x2 - x1, y2 - y1) || 1; const n = [((y2 - y1) / len) * w, (-(x2 - x1) / len) * w]; layers.pavement.polygon([[x1, y1], [x2, y2], [x2 + n[0], y2 + n[1]], [x1 + n[0], y1 + n[1]]]); }
    for (const p of this.isles?.[key]?.g ?? []) layers.isle.polygon(pairs(p));
    for (const p of this.isles?.[key]?.w ?? []) layers.grove.polygon(pairs(p));
    parkGround(this.parks?.[key], layers);
    courtGround(this.courts?.[key], layers);
    workGround(this.works?.[key], layers);
    entry.updateSignals = addSignals(group, data.signals, origin, layers.white);
    // 機車待轉格
    for (const g of data.signals) {
      if (!g.box) continue;
      const u = [Math.cos(g.facing), Math.sin(g.facing)];
      const at = (s, d) => [g.box[0] + u[0] * s - u[1] * d, g.box[1] + u[1] * s + u[0] * d];
      layers.white.ribbon([at(-1.3, 1.35), at(1.3, 1.35)], 0.07);
      layers.white.ribbon([at(-1.3, -1.35), at(1.3, -1.35)], 0.07);
      for (const s of [-1.3, 1.3]) layers.white.ribbon([at(s, -1.42), at(s, 1.42)], 0.07);
      layers.text.add(g.box, u, 1.1, 1.1, 1);
    }
    // 路邊紅線黃線、「慢」字
    const spots = (this.spots ?? []).filter((s) => Math.abs(s.x - origin[0]) < this.info.tile && Math.abs(s.y - origin[1]) < this.info.tile);
    for (const { kind, p } of curbs(data.roads, data.signals, spots, this.ruralAt(key) < 5)) layers[kind].ribbon(p, 0.055);
    for (const { at, u } of slows(data.roads, data.signals, this.info.tile)) layers.text.add(at, u, 0.8, 1.7, 2);
    const places = this.#placesAt(key) ?? [];
    for (const m of places.length ? placeGround(places, origin, layers, [look.court, look.courtTop]) : []) group.add(m);
    yield;
    for (const l of Object.values(layers)) { const m = l.mesh(); if (m) group.add(m); yield; }
    if (data.solar) for (const m of solarMeshes(data.solar.rows, this.solar, origin)) { group.add(m); yield; }

    const rough = shoulderMesh(yield* shoulders(data, (x, y) => wildAt(data, origin, this.info.tile, x, y)), origin, Y.asphalt + 0.004, look.shoulder);
    if (rough) group.add(rough);
    yield;
    const skirt = new Skirt(origin, Y.paint + 0.004);
    const houses = []; // 做成街屋的建物
    const others = []; // 車站另外有模型，這裡只要避開
    const civic = this.civic?.[key] ?? {};
    const shops = this.shops?.[key] ?? {};
    // 村子裡沒有名稱、沒有店、也沒標樓高的矮房子，有一部分會做成紅瓦老房子
    const rural = this.ruralAt(key);
    for (const [n, raw] of data.buildings.entries()) {
      const b = this.covers?.[raw.id] === 'plant' && !shops[raw.id] && !civic[raw.id] ? { ...raw, k: 'industrial', v: raw.h ? undefined : 1 + (hash(raw.id) % 2) } : farmed(raw, rural, civic[raw.id]);
      const p = pairs(b.p);
      // 只有柱子的棚頂；已經有別的模型的不畫
      const canopy = isCanopy(b);
      if (canopy && !shedOf(b)) continue;
      let { floors, height, color } = guessLook(b);
      const [duty, title] = civic[b.id] ?? [];
      const name = title ?? (canopy || NO_SIGN.test(b.n ?? '') || b.id.includes('#') ? null : b.n ?? null);
      const make = this.covers?.[b.id] === 'fab' ? 'fab' : heritageOf(b) ?? officeOf(duty, b);
      if (STORES.includes(make)) [floors, height] = [floorsOf(make, raw), storeHeight(make, raw)];
      else if (PUBLICS.includes(make)) [floors, height] = publicSize(make, raw);
      else if (HUBS.includes(make)) height = hubHeight(make, raw);
      else if (OFFICES.includes(make)) [floors, height] = officeSize(make, b, floors);
      else height = museumHeight(b.id) ?? height;
      const style = duty && styleOf(b, p) !== 'tower' ? 'civic' : styleOf(b, p);
      const look = lookOf(b, style, floors);
      if (look === WALL.office) color = officeColor(p); else if (look === WALL.balcony) color = homesColor(p);
      houses.push({ p, id: b.id, floors, height, color, style, look, name: make === 'hsr' ? '高鐵臺南站' : name, make, duty, shops: shops[b.id], v: b.v, k: b.k, posts: canopy ? canopyPosts(p, data.roads) : null, solar: canopy && this.solar?.roofs.includes(b.id), rural: style === 'row' && !name && !duty && !shops[b.id] && !(b.v > 1) && !(b.h > 5) ? rural : 0 });
      if (make !== 'onfort' && make !== 'lookout' && !canopy) skirt.add(p);
      if (n % 20 === 19) yield;
    }
    this.beacons.set(key, houses.flatMap((b) => roofLights(b.p, b.height)));
    // 沒有建物資料的市區路段，補上示意的街屋
    for (const [i, b] of data.filler.entries()) { const n = b.n ?? i; const p = pairs(b.p); const [duty, name] = civic[`f${n}`] ?? []; houses.push({ p, floors: b.v, style: 'row', front: 0, duty, name, shops: shops[`f${n}`], rural: duty || name || shops[`f${n}`] ? 0 : rural }); skirt.add(p); }
    yield;
    const m = skirt.mesh();
    if (m) group.add(m);
    yield;
    const rural0 = this.ruralAt(key);
    // 停在門口和空地的汽車。先排好，雜草和機車才能避開
    const stop = spots.map((s) => ({ x: s.x, y: s.y, r: 10 }));
    const lots = data.paved;
    const school = new Campus(this.campus?.[key]);
    const track = (x, y) => this.tracks?.onTrack(x, y);
    const keep = [...stop, ...(this.stops?.around(...origin, this.info.tile).map((s) => ({ x: s.x, y: s.y, r: 8 })) ?? [])];
    // 夜市和市場的場地只擺攤位；拿掉的示意街屋那裡是廣場或停車場，不算空地
    this.bazaars ??= Object.values(this.parks ?? {}).flatMap((t) => (t.g ?? []).map(pairs));
    const bazaars = this.bazaars.filter((p) => p.some((q) => Math.abs(q[0] - origin[0]) < this.info.tile && Math.abs(q[1] - origin[1]) < this.info.tile));
    const cleared = data.cleared ?? [];
    const taken = (x, y) => bazaars.some((p) => within([x, y], p)) || lots?.(x, y) || onWalk(x, y) || track(x, y) || school.near([x, y], 0.8) || this.medians?.at(x, y, 0.8) || this.hills.height(x, y) > 0.05;
    // 大賣場、展覽館、市場和體育館門口不圍圍籬
    const doors = data.buildings.filter((b) => storeOf(b) || publicOf(b) || hubOf(b) || officeOf(civic[b.id]?.[0], b)).map((b) => { const p = pairs(b.p); return [0, 1].flatMap((c) => [Math.min(...p.map((q) => q[c])) - 22, Math.max(...p.map((q) => q[c])) + 22]); });
    const yards = workYards(this.works?.[key]);
    const atDoor = (x, y) => yards.some((p) => within([x, y], p)) || cleared.some((p) => within([x, y], p)) || doors.some((d) => x > d[0] && x < d[1] && y > d[2] && y < d[3]);
    // 空地的圍籬和看板，只在市區和城郊
    const vacant = rural0 < 6 ? yield* vacantLots(data, origin, this.info.tile, { keep, taken: (x, y) => atDoor(x, y) || taken(x, y) || school.inside([x, y]) }) : yield* waysides(data, origin, this.info.tile, { keep, taken: (x, y) => atDoor(x, y) || taken(x, y) || school.inside([x, y]) }); // 鄉下是另一套
    vacant.fences.push(...workFences(this.works?.[key]));
    const site = workObstacles(this.works?.[key]);
    if (site) this.city.set(`${key}g`, site);
    const cars = yield* parkedAt(data, origin, this.info.tile, { keep, taken: (x, y) => taken(x, y) || yards.some((p) => within([x, y], p)) || byFence(vacant, [x, y], 0.4) || byWayside(vacant, [x, y], 0.6) });
    if (this.tiles.get(key) !== entry) return;
    this.city.set(`${key}c`, parkedObstacles(cars));
    this.city.set(`${key}v`, waysideObstacles(vacantObstacles(vacant), vacant));
    data.paved = (x, y) => yards.some((p) => within([x, y], p)) || lots?.(x, y) || track(x, y) || underCar(cars, [x, y]) || byFence(vacant, [x, y], 0.3) || byWayside(vacant, [x, y], 0.2) || school.near([x, y], 0.35) || school.inside([x, y]) || Boolean(this.medians?.at(x, y, 0.2));
    yield* this.land.build(key, data, origin, this.info.tile, group, rural0);
    if (this.tiles.get(key) !== entry) { this.land.drop(key); return; }
    const props = yield* buildStreet({ houses, others, data, origin, fences: vacant.fences, campus: this.campus?.[key], medians: this.medians, key, turf: look.turf, small: this.small, windows: () => this.look.real, show: (mesh) => group.add(mesh) });
    // 站牌旁邊不種樹、不停機車
    yield;
    const open = [];
    for (const [n, p] of props.entries()) { if (n % 60 === 59) yield; if (!(SMALL.has(p.kind) && underCar(cars, p.p, 0.8)) && (p.kind !== 'tree' && p.kind !== 'scooter') || !this.stops?.around(p.p[0], p.p[1], p.kind === 'tree' ? 7 : 5).length && !covers(places, p.p)) open.push(p); }
    yield;
    const near = props.filter((q) => q.kind === 'scooter' || q.kind === 'pots');
    const dogs = yield* dogSpots(data, (p) => underCar(cars, p, 1) || data.paved(...p) || near.some((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1.5));
    open.push(...parkProps(this.parks?.[key]), ...courtProps(this.courts?.[key]), ...workProps(this.works?.[key]), ...placeProps(places), ...data.covered, ...fieldProps(this.fields?.parks[key]), ...parkedProps(cars), ...boardProps(vacant), ...waysideProps(vacant), ...dogs.map(([x, y, a, color]) => ({ kind: 'dog', p: [x, y, -0.03], heading: a, rank: 0, color })), ...freewaySigns(this.freeways?.[key]));
    yield;
    if (this.tiles.get(key) === entry) { this.props.set(key, open); yield; const shaded = solarAt(data.solar?.rows, this.solar ?? {}); const busy = (x, y) => track(x, y) || shaded(x, y) || this.hills.height(x, y) > 0.05; this.animals.egrets.set(key, [...egretSpots(data, origin, this.info.tile, busy), ...spoonSpots(data, origin, this.info.tile, busy)]); }
    if (this.rails?.[key]) group.add(railMesh(this.rails[key], origin, look.concrete));
    if (data.sides.length) group.add(bridgeSides(data, origin, look.concrete));
    entry.state = 'done';
  }

  isTown(x, y) { const k = tileKey(x, y, this.info.tile); return this.known.has(k) && this.ruralAt(k) < 4; }

  // 這個分塊有多鄉下，0 到 9
  ruralAt(key) {
    if (!this.rural) return 0;
    const [i, j] = key.split('_').map(Number);
    const { x0, y0, w, v } = this.rural;
    return i < x0 || i >= x0 + w ? 0 : Number(v[(j - y0) * w + i - x0] ?? 0);
  }

  // 場所加上公園裡推算的遊具
  #placesAt(key) { const more = this.parks?.[key]?.p; const list = this.places?.[key]; return more ? [...(list ?? []), ...more.map(([x, y, a]) => ({ k: 'play', x, y, a }))] : list; }
  #road(r, { pavement, asphalt, white, yellow, text }) {
    const points = pairs(r.p).map((p, k) => [...p, r.z?.[k] ?? 0]);
    const high = r.z !== undefined;
    const half = r.l * 1.5 + 0.5 + (high ? 1 : 0);
    asphalt.ribbon(points, half);
    asphalt.disc(points[0], half);
    asphalt.disc(points.at(-1), half);
    // 橋上沒有人行道；巷弄的路邊也留窄一點
    if (r.c && !high) { const w = half + (r.c === 2 ? 3 : 1.2); pavement.ribbon(points, w); pavement.disc(points[0], w); pavement.disc(points.at(-1), w); }
    if (!r.m) return;
    const cum = lengths(points);
    const edge = (r.l * LANE) / 2;
    // 雙向道路的分向線位置，正值偏左
    const divide = r.o ? null : r.f * LANE - edge;
    for (const [a, b] of r.m) {
      const stretch = cut(points, cum, a, b);
      if (r.l >= 3 || r.o) for (const side of [1, -1]) white.ribbon(shift(stretch, side * edge), 0.075);
      if (divide !== null) {
        if (r.l >= 3) for (const side of [1, -1]) yellow.ribbon(shift(stretch, divide + side * 0.12), 0.05);
        else dashes(yellow, stretch);
      }
      for (let i = 1; i < r.l; i++) {
        const at = i * LANE - edge;
        if (divide === null || Math.abs(at - divide) > 1) dashes(white, shift(stretch, at));
      }
      // 同向兩車道以上，內側車道寫「禁行機車」。依常見情況推定
      if (b - a < 45) continue;
      const along = lengths(stretch).at(-1);
      const write = (s, lane, back) => { const [p, q] = cut(stretch, lengths(stretch), s, s + 1); const d = [q[0] - p[0], q[1] - p[1]]; const n = Math.hypot(...d) || 1; const u = d.map((v) => v / n); text.add([p[0] - u[1] * lane, p[1] + u[0] * lane, p[2]], back ? u.map((v) => -v) : u, 0.95, 5, 0); };
      const own = r.o ? r.l : r.f;
      if (own >= 2) write(22, own * LANE - edge - 1.5, false);
      if (!r.o && r.l - r.f >= 2) write(along - 22, r.f * LANE - edge + 1.5, true);
    }
  }
}
export { tileKey };
const SMALL = new Set(['scooter', 'pots', 'cone']);

// 台灣的車道虛線：線長 4 公尺，間隔 6 公尺
function dashes(flat, points) {
  const cum = lengths(points);
  for (let s = 1; s + 4 < cum.at(-1); s += 10) flat.ribbon(cut(points, cum, s, s + 4), 0.06);
}

// 橋的側面、護欄與橋墩。低處是實心引道，高處只有一公尺厚的橋面
function bridgeSides({ sides, piers }, origin, concrete) {
  const pos = [];
  const v = (p, h) => to3(p[0] - origin[0], p[1] - origin[1], h);
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const under = (h) => (h < 3.5 ? 0 : h - 1);
  const rail = (h) => h + Math.min(0.9, h);
  for (const [a, b] of sides) quad(v(a, under(a[2])), v(b, under(b[2])), v(b, rail(b[2])), v(a, rail(a[2])));
  for (const [x, y, z] of piers) {
    const c = [[0.6, 0.6], [-0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]].map(([dx, dy]) => [x + dx, y + dy]);
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; quad(v(p, 0), v(q, 0), v(q, z - 0.5), v(p, z - 0.5)); });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, concrete);
  m.position.set(...to3(...origin));
  m.castShadow = true;
  return m;
}

// ---------- 外觀 ----------
// 哪些建物做成街屋：row 是透天街屋，tower 是大樓，plant 是廠房。其他（學校、廟、醫院…）是 civic，維持一般外牆
const STYLES = { row: ['yes', 'residential', 'house', 'terrace', 'detached', 'semidetached_house', 'retail'], tower: ['apartments', 'dormitory', 'commercial', 'office', 'hotel', 'supermarket'], plant: ['industrial', 'warehouse', 'hangar', 'shed', 'hut', 'farm_auxiliary', 'farm', 'livestock', 'sty', 'chicken_coop', 'barn', 'garage', 'garages', 'outbuilding', 'service'] };
const STYLE = Object.fromEntries(Object.entries(STYLES).flatMap(([style, kinds]) => kinds.map((k) => [k, style])));
function styleOf(b, p) {
  const area = Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2;
  const style = STYLE[b.k];
  if (!style || area < 14) return 'civic';
  return style === 'row' && area > 1200 ? 'tower' : style;
}
// 外牆的樣子：辦公大樓整排玻璃、公寓有陽台、學校有走廊，其他是一般窗
const LOOKS = { office: 'office', commercial: 'office', hotel: 'office', hospital: 'office', government: 'office', public: 'office', civic: 'office', apartments: 'balcony', dormitory: 'balcony', residential: 'balcony', school: 'corridor', university: 'corridor', college: 'corridor' };
function lookOf(b, style, floors) {
  const look = LOOKS[b.k];
  if (look === 'office' && floors < 4) return WALL.plain;
  if (look) return look === 'balcony' && floors < 5 ? WALL.plain : WALL[look];
  return style === 'tower' && floors > 5 ? WALL.balcony : WALL.plain;
}
// 這些名稱掛成招牌沒有意義
const NO_SIGN = /金爐|廁|涼亭|警衛|守衛|停車|車棚|機房|變電|水塔|倉庫|^[A-Za-z0-9\-]{1,3}[棟館樓]?$|^.$/;
const PALETTE = [0xd9cfc0, 0xcfc8bd, 0xe3ded3, 0xc9b8a6, 0xbfc4c2, 0xd8c3b4, 0xb9aea0, 0xe6dcc6, 0xc7cdd0];
const FLOORS = { apartments: [6, 4], hotel: [9, 3], office: [5, 3], commercial: [4, 3], retail: [3, 3], hospital: [6, 2], school: [3, 2], temple: [2, 1], residential: [3, 2], terrace: [3, 2] };
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// 鄉下沒有樓高資料的大房子：沒有名字的多半是鐵皮廠房、雞舍或倉庫，有名字的（展示館、活動中心）多半只有一兩層
const BIG_M2 = 420;
export function farmed(b, rural, duty) {
  if (rural < 6 || b.v || b.h || duty || !['yes', 'retail', 'commercial', 'public', 'civic'].includes(b.k)) return b;
  const area = Math.abs(b.p.reduce((s, v, i, p) => (i % 2 ? s : s + v * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]), 0)) / 2;
  if (area < BIG_M2) return b;
  return b.n ? { ...b, v: 1 + (hash(b.id) % 2) } : b.k === 'yes' ? { ...b, k: 'industrial', v: 1 + (hash(b.id) % 2) } : b;
}
// 資料裡有些樓層和高度對不起來（24 層卻只有 16 公尺、10 層卻有 90 公尺），照比較合理的那一個
export function sane(b) {
  if (!b.v || !b.h || ['industrial', 'stadium'].includes(b.k)) return b;
  const each = b.h / b.v;
  if (each >= 2.2 && each <= 7) return b;
  return each > 7 && b.v < 4 ? { ...b, v: undefined } : { ...b, h: undefined };
}
function guessLook(raw) {
  const b = sane(raw);
  const h = hash(b.id);
  const [min, range] = FLOORS[b.k] ?? [2, 3];
  // 沒有高度資料時，用建物類型和編號推定樓層，每次載入結果都一樣
  const floors = b.v ?? (b.h ? Math.max(1, Math.round(b.h / FLOOR)) : min + (h % range));
  const walls = /^(school|university|college)$/.test(b.k) ? SCHOOL_WALLS : PALETTE;
  return { floors, height: b.h ?? floors * FLOOR + 0.4, color: new THREE.Color(walls[(h >>> 8) % walls.length]) };
}
// 四格：直寫的「禁行機車」（最先看到的字在最上面）、待轉格的機車圖示、「慢」、空的
const roadText = () => canvasTexture(512, 512, (g) => {
  g.clearRect(0, 0, 512, 512);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f0b92e';
  [...'禁行機車'].forEach((c, i) => { g.save(); g.translate(64, 64 + i * 128); g.scale(1.15, 1.1); g.font = '700 100px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; g.fillText(c, 0, 4); g.restore(); });
  g.strokeStyle = g.fillStyle = '#f2f2ec';
  g.save(); g.translate(320, 256); g.scale(1.08, 4.3); g.font = '700 108px "Noto Sans TC", "Microsoft JhengHei", sans-serif'; g.fillText('慢', 0, 4); g.restore();
  g.save(); g.translate(192, 256); g.scale(1, 4); g.lineWidth = 7;
  for (const w of [-34, 34]) { g.beginPath(); g.arc(w, 22, 15, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(-34, 22); g.lineTo(-14, 0); g.lineTo(18, 0); g.lineTo(34, 22); g.moveTo(18, 0); g.lineTo(12, -24); g.lineTo(26, -28); g.stroke();
  g.fillRect(-32, -8, 30, 7);
  g.restore();
}, false);
