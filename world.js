// ============================================================
// world.js - procedural wasteland: terrain, highway, landmarks,
// props, points of interest, hazards, weather and sky.
// Everything is built from Three.js primitives + canvas textures.
// ============================================================
import * as THREE from 'three';

export const WORLD_SIZE = 2000;
const HALF = WORLD_SIZE / 2;

// ---------- deterministic value noise ----------
let SEED = 1337;
function rnd() { SEED = (SEED * 1664525 + 1013904223) % 4294967296; return SEED / 4294967296; }
export function setSeed(s) { SEED = s; }

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function fbm(x, y, oct) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f, y * f) * amp; f *= 2.07; amp *= 0.5; }
  return s;
}
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- canvas textures ----------
function sandTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c08a50'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 140 + Math.random() * 90, a = Math.random() * 0.22;
    g.fillStyle = `rgba(${v},${v * 0.72},${v * 0.46},${a})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  for (let i = 0; i < 26; i++) {   // cracks
    g.strokeStyle = 'rgba(70,40,22,0.28)'; g.lineWidth = Math.random() * 1.6;
    g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(55, 55);
  return t;
}
function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2b241f'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 30 + Math.random() * 60;
    g.fillStyle = `rgba(${v},${v * 0.95},${v * 0.9},${Math.random() * 0.5})`;
    g.fillRect(Math.random() * 64, Math.random() * 256, 2, 2);
  }
  g.strokeStyle = 'rgba(220,180,90,0.5)'; g.lineWidth = 3; g.setLineDash([26, 24]);
  g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
  for (let i = 0; i < 14; i++) {    // cracks
    g.strokeStyle = 'rgba(12,8,6,0.6)'; g.lineWidth = 1; g.setLineDash([]);
    g.beginPath(); let x = Math.random() * 64, y = Math.random() * 256; g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (Math.random() - 0.5) * 28; y += (Math.random() - 0.5) * 50; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 60);
  return t;
}
function glowTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, color); grd.addColorStop(0.35, color.replace('1)', '0.5)'));
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function dustTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,225,185,0.95)'); grd.addColorStop(1, 'rgba(255,200,140,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ---------- palette ----------
export const SKY = {
  dawn:  { sky: 0x8f4f2c, fog: 0xa85c2e, sun: 0xffa050, int: 1.15, amb: 0.48 },
  day:   { sky: 0xc98b4e, fog: 0xc2793c, sun: 0xffd9a0, int: 1.5,  amb: 0.55 },
  dusk:  { sky: 0x4b2340, fog: 0x8c3a2c, sun: 0xff5a2a, int: 0.85, amb: 0.3 },
  night: { sky: 0x0b0a1c, fog: 0x1a1226, sun: 0x5a6a9c, int: 0.22, amb: 0.14 },
};

export class World {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.lowGfx = !!opts.lowGfx;
    this.t = 0;

    // ---- road network (polylines through the landmarks) ----
    this.roads = [
      [[-620, 560], [-430, 400], [-230, 230], [-60, 60], [180, -120], [360, -260], [520, -380]],
      [[520, -380], [660, -150], [700, 80], [720, 300], [720, 520]],
      [[720, 520], [520, 640], [220, 700], [-120, 680], [-400, 620], [-620, 560]],
      [[-60, 60], [-180, -200], [-300, -480], [-420, -700], [-480, -840]],
      // branch out to the drowned district, then straight down its main street,
      // which is the road the city tried to evacuate along
      [[360, -260], [320, -420], [280, -540], [250, -600], [200, -620]],
      [[200, -620], [120, -622], [30, -626], [-60, -640], [-150, -660]],
    ];
    this._segs = [];
    for (const r of this.roads)
      for (let i = 0; i < r.length - 1; i++) {
        const [x1, z1] = r[i], [x2, z2] = r[i + 1];
        this._segs.push({ x1, z1, dx: x2 - x1, dz: z2 - z1, len2: (x2 - x1) ** 2 + (z2 - z1) ** 2 });
      }

    this.landmarks = [
      { id: 'ember',    name: 'EMBER HOLLOW',     pos: new THREE.Vector3(-620, 0, 560),  r: 70, color: '#ff9a4d', home: true },
      { id: 'tidewell', name: 'TIDEWELL DAM',     pos: new THREE.Vector3(520, 0, -380),  r: 80, color: '#7ad96a' },
      { id: 'rust',     name: 'RUST SAINTS CAMP', pos: new THREE.Vector3(720, 0, 520),   r: 70, color: '#ff3a2f' },
      { id: 'grid',     name: 'GRID GATE',        pos: new THREE.Vector3(-480, 0, -840), r: 100, color: '#4ff0ff' },
      { id: 'city',     name: 'DROWNED DISTRICT', pos: new THREE.Vector3(180, 0, -680),  r: 150, color: '#9aa7b0' },
    ];
    for (const lm of this.landmarks) lm.h0 = this._flat(lm.pos.x, lm.pos.z);

    this.pois = [
      { id: 'drone',   name: 'Crashed Grid Drone', pos: new THREE.Vector3(-120, 0, -560),
        note: 'MERIDIAN survey log 4471: "Outer population non-viable. Recommend gate closure."', loot: { scrap: 16, fuel: 8 } },
      { id: 'bunker',  name: 'Abandoned Bunker',   pos: new THREE.Vector3(260, 0, 420),
        note: 'Scratched into the wall: forty-one names. Thirty-nine crossed out.', loot: { water: 22, food: 18 } },
      { id: 'gas',     name: 'Dry Gas Station',    pos: new THREE.Vector3(-300, 0, 180),
        note: 'A handwritten sign: "LAST FUEL BEFORE THE WALL. HA."', loot: { fuel: 30, scrap: 8 } },
      { id: 'tower',   name: 'Radio Tower',        pos: new THREE.Vector3(80, 0, 300),
        note: 'The relay still has power. Patch it with scrap and it will paint the whole waste for a day.',
        loot: { scrap: 6 }, repairable: true },
      { id: 'oasis',   name: 'Dried-up Oasis',     pos: new THREE.Vector3(-760, 0, -220),
        note: 'Someone built a jetty here. The water left anyway.', loot: { water: 26, food: 10 } },
      { id: 'clinic',  name: 'Ruined Medical Facility', pos: new THREE.Vector3(60, 0, -530),
        note: 'Triage board still chalked up: GREEN 40. YELLOW 12. RED 3. BLACK -- the rest of the board.',
        loot: { water: 18, scrap: 20 } },
      { id: 'station', name: 'Collapsed Transit Station', pos: new THREE.Vector3(350, 0, -610),
        note: 'Departure board frozen on one word, repeated down every line: DELAYED.',
        loot: { food: 22, scrap: 18 } },
      { id: 'lobby',   name: 'Drowned Tower Lobby', pos: new THREE.Vector3(220, 0, -530),
        note: 'Forty floors of offices above you, and sand up to the second one.',
        loot: { scrap: 26, fuel: 14 } },
      { id: 'yard',    name: 'Car Graveyard',      pos: new THREE.Vector3(820, 0, -120),
        note: 'Two hundred cars, nose-down in the sand, all pointed at the Grid.', loot: { scrap: 34, fuel: 12 } },
    ];
    for (const p of this.pois) { p.looted = false; p.found = false; p.pos.y = this.getHeight(p.pos.x, p.pos.z); }

    this.hazards = [
      { type: 'quicksand', pos: new THREE.Vector3(-180, 0, 460), r: 46 },
      { type: 'quicksand', pos: new THREE.Vector3(430, 0, 160),  r: 52 },
      { type: 'quicksand', pos: new THREE.Vector3(-520, 0, -60), r: 42 },
      { type: 'radiation', pos: new THREE.Vector3(-820, 0, -620), r: 110 },
      { type: 'radiation', pos: new THREE.Vector3(880, 0, 760),   r: 100 },
    ];
    for (const h of this.hazards) h.pos.y = this.getHeight(h.pos.x, h.pos.z);

    this.colliders = [];
    this._grid = new Map();
    this._cell = 60;

    this._buildSky();
    this._buildTerrain();
    this._buildRoads();
    this._buildProps();
    this._buildWrecks();
    this._buildPOIs();
    this._buildHazards();
    this._buildLandmarks();
    this._buildSettlementTiers();
    this._buildCity();
    this._buildRescueSite();
    this._buildWeather();
    this._buildBeacon();
    this._buildCheckpoints();
    this._buildLife();
    this._buildRoadGraph();
    this._collectLights();
  }

  // ================= road graph + routing =================
  // The highway polylines double as a navigation graph. Junctions are the
  // points two roads share, so Dijkstra over ~20 nodes gives a drivable route.
  _buildRoadGraph() {
    const key = (x, z) => `${Math.round(x)},${Math.round(z)}`;
    this.navNodes = [];
    const index = new Map();
    const addNode = (x, z) => {
      const k = key(x, z);
      if (index.has(k)) return index.get(k);
      const id = this.navNodes.length;
      this.navNodes.push({ x, z, edges: [] });
      index.set(k, id);
      return id;
    };
    for (const r of this.roads) {
      let prev = -1;
      for (const [x, z] of r) {
        const id = addNode(x, z);
        if (prev >= 0 && prev !== id) {
          const a = this.navNodes[prev], b = this.navNodes[id];
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          a.edges.push({ to: id, d });
          b.edges.push({ to: prev, d });
        }
        prev = id;
      }
    }
  }

  nearestNavNode(x, z) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.navNodes.length; i++) {
      const n = this.navNodes[i];
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // Returns an array of {x, z} checkpoints ending at the destination.
  // Falls back to a straight line when the road detour is not worth it.
  routeTo(from, to) {
    const direct = Math.hypot(to.x - from.x, to.z - from.z);
    const end = { x: to.x, z: to.z };
    if (direct < 220 || !this.navNodes || !this.navNodes.length) return [end];

    const s = this.nearestNavNode(from.x, from.z);
    const e = this.nearestNavNode(to.x, to.z);
    const toStart = Math.hypot(this.navNodes[s].x - from.x, this.navNodes[s].z - from.z);
    const fromEnd = Math.hypot(this.navNodes[e].x - to.x, this.navNodes[e].z - to.z);

    // Dijkstra
    const N = this.navNodes.length;
    const dist = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    dist[s] = 0;
    for (let it = 0; it < N; it++) {
      let u = -1, bd = Infinity;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; }
      if (u < 0 || u === e) break;
      done[u] = 1;
      for (const ed of this.navNodes[u].edges)
        if (dist[u] + ed.d < dist[ed.to]) { dist[ed.to] = dist[u] + ed.d; prev[ed.to] = u; }
    }
    if (!isFinite(dist[e])) return [end];

    const viaRoad = toStart + dist[e] + fromEnd;
    if (viaRoad > direct * 1.65) return [end];     // the road is a silly detour

    const path = [];
    for (let at = e; at >= 0; at = prev[at]) path.push({ x: this.navNodes[at].x, z: this.navNodes[at].z });
    path.reverse();
    // drop nodes we have effectively already passed
    while (path.length > 1 && Math.hypot(path[0].x - from.x, path[0].z - from.z) < 60) path.shift();
    // the last road node often IS the destination - do not list it twice
    const tail = path[path.length - 1];
    if (!tail || Math.hypot(tail.x - end.x, tail.z - end.z) > 25) path.push(end);
    else path[path.length - 1] = end;
    return path.slice(0, 9);
  }

  // ================= checkpoint markers =================
  _buildCheckpoints() {
    this._cps = [];
    this._cpGeo = new THREE.TorusGeometry(7, 0.7, 6, 20);
    this._cpMatNext = new THREE.MeshBasicMaterial({
      color: 0xffb45e, transparent: true, opacity: 0.85, depthWrite: false });
    this._cpMatRest = new THREE.MeshBasicMaterial({
      color: 0x6fd8ff, transparent: true, opacity: 0.4, depthWrite: false });
    this._cpGroup = new THREE.Group();
    this.scene.add(this._cpGroup);
  }

  setCheckpoints(points, activeIndex = 0) {
    const want = points ? points.length : 0;
    while (this._cps.length < want) {
      const m = new THREE.Mesh(this._cpGeo, this._cpMatRest);
      m.rotation.x = -Math.PI / 2;
      this._cpGroup.add(m);
      this._cps.push(m);
    }
    this._cps.forEach((m, i) => {
      const show = i >= activeIndex && i < want;
      m.visible = show;
      if (!show) return;
      const p = points[i];
      m.position.set(p.x, this.getHeight(p.x, p.z) + 2.4, p.z);
      m.material = i === activeIndex ? this._cpMatNext : this._cpMatRest;
      m.scale.setScalar(i === activeIndex ? 1.25 : 1);
    });
  }

  // Point lights are static and never frustum-cull themselves, so every one of them
  // costs fragment time everywhere. Record them once and switch off the distant ones.
  _collectLights() {
    this._dynLights = [];
    this.scene.updateMatrixWorld(true);
    this.scene.traverse((o) => {
      if (!o.isPointLight) return;
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      this._dynLights.push({ light: o, p, range: Math.max(140, (o.distance || 60) * 2.2) });
    });
  }

  // ================= terrain height =================
  _flat(x, z) { return fbm(x * 0.0007 + 11, z * 0.0007 + 7, 2) * 16 - 6; }
  _full(x, z) {
    const f = this._flat(x, z);
    const dunes = (fbm(x * 0.0026 + 3, z * 0.0026 + 5, 4) - 0.5) * 46;
    const ripple = Math.sin(x * 0.03) * Math.cos(z * 0.027) * 0.9;
    return f + dunes + ripple;
  }
  distToRoad(x, z) {
    let best = 1e9;
    for (const s of this._segs) {
      let t = ((x - s.x1) * s.dx + (z - s.z1) * s.dz) / s.len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - (s.x1 + s.dx * t), dz = z - (s.z1 + s.dz * t);
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  getHeight(x, z) {
    const flat = this._flat(x, z);
    const tRoad = smoothstep(11, 44, this.distToRoad(x, z));
    let h = lerp(flat, this._full(x, z), tRoad);
    for (const lm of this.landmarks) {
      const d = Math.hypot(x - lm.pos.x, z - lm.pos.z);
      if (d < lm.r * 1.7) h = lerp(lm.h0, h, smoothstep(lm.r * 0.75, lm.r * 1.7, d));
    }
    return h;
  }
  slopeAt(x, z, s = 4) {
    const hx = this.getHeight(x + s, z) - this.getHeight(x - s, z);
    const hz = this.getHeight(x, z + s) - this.getHeight(x, z - s);
    return { dx: hx / (2 * s), dz: hz / (2 * s) };
  }

  // ================= sky / sun =================
  _buildSky() {
    const sc = this.scene;
    sc.fog = new THREE.FogExp2(0xc2793c, 0.0012);
    sc.background = new THREE.Color(0xc98b4e);

    this.hemi = new THREE.HemisphereLight(0xffc98a, 0x5a3420, 0.55);
    sc.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffd9a0, 1.5);
    this.sun.castShadow = !this.lowGfx;
    if (this.sun.shadow) {
      this.sun.shadow.mapSize.set(1024, 1024);
      const d = 150, c = this.sun.shadow.camera;
      c.left = -d; c.right = d; c.top = d; c.bottom = -d; c.near = 1; c.far = 600;
      this.sun.shadow.bias = -0.0012;
    }
    sc.add(this.sun);
    this.sunTarget = new THREE.Object3D(); sc.add(this.sunTarget);
    this.sun.target = this.sunTarget;

    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,200,120,1)'), color: 0xffb05a,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.sunSprite.scale.set(240, 240, 1);
    sc.add(this.sunSprite);

    // stars (visible at night)
    const sg = new THREE.BufferGeometry(), N = 700, sp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.random() * 0.45 * Math.PI;
      const r = 1800;
      sp[i * 3] = Math.cos(th) * Math.sin(ph + 0.1) * r;
      sp[i * 3 + 1] = Math.cos(ph) * r * 0.9 + 200;
      sp[i * 3 + 2] = Math.sin(th) * Math.sin(ph + 0.1) * r;
    }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0xdfe8ff, size: 6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false,
    }));
    this.scene.add(this.stars);
  }

  // t01: 0 = dawn, .3 = day, .72 = dusk, 1 = deep night
  setTimeOfDay(t01) {
    this.timeOfDay = t01;
    let a, b, f;
    if (t01 < 0.18) { a = SKY.dawn; b = SKY.day; f = t01 / 0.18; }
    else if (t01 < 0.6) { a = SKY.day; b = SKY.day; f = 0; }
    else if (t01 < 0.78) { a = SKY.day; b = SKY.dusk; f = (t01 - 0.6) / 0.18; }
    else { a = SKY.dusk; b = SKY.night; f = Math.min(1, (t01 - 0.78) / 0.16); }
    const c1 = new THREE.Color(a.sky).lerp(new THREE.Color(b.sky), f);
    const c2 = new THREE.Color(a.fog).lerp(new THREE.Color(b.fog), f);
    this.baseFog = c2.clone();
    this.baseSky = c1.clone();
    this.scene.background = this.weather === 'sandstorm' ? new THREE.Color(0x8a4418) : c1;
    this.sun.color.set(new THREE.Color(a.sun).lerp(new THREE.Color(b.sun), f));
    this.sun.intensity = lerp(a.int, b.int, f);
    this.hemi.intensity = lerp(a.amb, b.amb, f);
    this.isNight = t01 > 0.82;
    this.stars.material.opacity = smoothstep(0.76, 0.95, t01) * 0.9;
    this._applyFog();
    // sun position across the sky
    const ang = Math.PI * (0.08 + t01 * 0.92);
    this._sunDir = new THREE.Vector3(Math.cos(ang) * 0.9, Math.max(-0.2, Math.sin(ang)), -0.42).normalize();
  }
  _applyFog() {
    if (!this.scene.fog || !this.baseFog) return;
    const w = this.weather;
    let col = this.baseFog.clone(), dens = 0.0016;
    if (w === 'sandstorm') { col.lerp(new THREE.Color(0x7a3a12), 0.75); dens = 0.0082; }
    else if (w === 'acidrain') { col.lerp(new THREE.Color(0x4a5a2a), 0.55); dens = 0.0032; }
    else if (w === 'heatwave') { col.lerp(new THREE.Color(0xffc080), 0.4); dens = 0.0018; }
    this.scene.fog.color.copy(col);
    this.scene.fog.density = lerp(this.scene.fog.density || dens, dens, 0.08);
    this._fogTarget = dens;
  }

  // ================= terrain mesh =================
  _buildTerrain() {
    const seg = this.lowGfx ? 120 : 180;
    const g = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const cA = new THREE.Color(0xc2915a), cB = new THREE.Color(0xa8773f), cR = new THREE.Color(0x8a6436);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const h = this.getHeight(x, z);
      p.setY(i, h);
      const road = smoothstep(10, 40, this.distToRoad(x, z));
      const c = cA.clone().lerp(cB, vnoise(x * 0.004, z * 0.004)).lerp(cR, 1 - road);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({
      map: sandTexture(), vertexColors: true, roughness: 0.96, metalness: 0,
    });
    this.terrain = new THREE.Mesh(g, m);
    this.terrain.receiveShadow = !this.lowGfx;
    this.scene.add(this.terrain);
  }

  // ================= road ribbon + guard rails =================
  _buildRoads() {
    const tex = asphaltTexture();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0.05 });
    const W = 9;
    const railPos = [];
    for (const r of this.roads) {
      const pts = [];
      for (let i = 0; i < r.length - 1; i++) {
        const [x1, z1] = r[i], [x2, z2] = r[i + 1];
        const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 10);
        for (let s = 0; s < steps; s++) pts.push([lerp(x1, x2, s / steps), lerp(z1, z2, s / steps)]);
      }
      pts.push(r[r.length - 1]);
      const verts = [], uvs = [], idx = [];
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i];
        const n = pts[Math.min(i + 1, pts.length - 1)], pv = pts[Math.max(i - 1, 0)];
        let tx = n[0] - pv[0], tz = n[1] - pv[1];
        const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
        const nx = -tz, nz = tx;
        const y = this.getHeight(x, z) + 0.22;
        verts.push(x + nx * W, y, z + nz * W, x - nx * W, y, z - nz * W);
        uvs.push(0, i / 6, 1, i / 6);
        if (i % 3 === 0 && i > 0 && i < pts.length - 1)
          railPos.push([x + nx * (W + 1.6), y, z + nz * (W + 1.6)], [x - nx * (W + 1.6), y, z - nz * (W + 1.6)]);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = !this.lowGfx;
      this.scene.add(mesh);
    }
    // guard rail posts (instanced, some missing)
    const keep = railPos.filter(() => rnd() > 0.45);
    const rg = new THREE.BoxGeometry(0.35, 2.2, 0.35);
    const rm = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.85, metalness: 0.4 });
    const inst = new THREE.InstancedMesh(rg, rm, keep.length);
    const mx = new THREE.Matrix4();
    keep.forEach((p, i) => { mx.makeTranslation(p[0], p[1] + 1, p[2]); inst.setMatrixAt(i, mx); });
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
  }

  // ================= scatter props =================
  _addCollider(x, z, r) {
    const c = { x, z, r };
    this.colliders.push(c);
    const k = `${Math.floor(x / this._cell)},${Math.floor(z / this._cell)}`;
    if (!this._grid.has(k)) this._grid.set(k, []);
    this._grid.get(k).push(c);
    return c;
  }
  // move a collider between spatial-hash cells (used by the city lane pass)
  _moveCollider(c, x, z) {
    const oldKey = `${Math.floor(c.x / this._cell)},${Math.floor(c.z / this._cell)}`;
    const bucket = this._grid.get(oldKey);
    if (bucket) {
      const i = bucket.indexOf(c);
      if (i >= 0) bucket.splice(i, 1);
    }
    c.x = x; c.z = z;
    const k = `${Math.floor(x / this._cell)},${Math.floor(z / this._cell)}`;
    if (!this._grid.has(k)) this._grid.set(k, []);
    this._grid.get(k).push(c);
  }

  queryColliders(x, z) {
    const cx = Math.floor(x / this._cell), cz = Math.floor(z / this._cell), out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = this._grid.get(`${cx + i},${cz + j}`);
      if (a) out.push(...a);
    }
    return out;
  }
  _clearOfRoad(x, z, min) { return this.distToRoad(x, z) > min; }
  _clearOfLandmarks(x, z, pad = 1.2) {
    for (const lm of this.landmarks) if (Math.hypot(x - lm.pos.x, z - lm.pos.z) < lm.r * pad) return false;
    return true;
  }

  _buildProps() {
    const lg = this.lowGfx;
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();

    // rocks
    const rockN = lg ? 260 : 520;
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a5436, roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockN);
    rocks.castShadow = !lg; rocks.receiveShadow = !lg;
    let n = 0, guard = 0;
    while (n < rockN && guard++ < rockN * 12) {
      const x = (rnd() - 0.5) * WORLD_SIZE * 0.96, z = (rnd() - 0.5) * WORLD_SIZE * 0.96;
      if (!this._clearOfRoad(x, z, 13) || !this._clearOfLandmarks(x, z)) continue;
      const sc = 1.4 + rnd() * 5.2;
      pos.set(x, this.getHeight(x, z) + sc * 0.42, z);
      q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 6, rnd() * 3));
      s.set(sc, sc * (0.6 + rnd() * 0.6), sc);
      mx.compose(pos, q, s);
      rocks.setMatrixAt(n, mx);
      if (sc > 1.5) this._addCollider(x, z, sc * 0.82);
      n++;
    }
    rocks.count = n; rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);

    // dead power pylons
    const pylN = lg ? 50 : 90;
    const pg = new THREE.CylinderGeometry(0.5, 0.9, 20, 5);
    const pm = new THREE.MeshStandardMaterial({ color: 0x5c4231, roughness: 0.9, metalness: 0.3 });
    const pyl = new THREE.InstancedMesh(pg, pm, pylN);
    pyl.castShadow = !lg;
    const armGeo = new THREE.BoxGeometry(9, 0.6, 0.6);
    const arms = new THREE.InstancedMesh(armGeo, pm, pylN);
    n = 0; guard = 0;
    while (n < pylN && guard++ < pylN * 14) {
      const x = (rnd() - 0.5) * WORLD_SIZE * 0.9, z = (rnd() - 0.5) * WORLD_SIZE * 0.9;
      if (!this._clearOfRoad(x, z, 16) || !this._clearOfLandmarks(x, z)) continue;
      const h = this.getHeight(x, z), tilt = (rnd() - 0.5) * 0.3;
      q.setFromEuler(new THREE.Euler(tilt, rnd() * 6, tilt * 0.6));
      mx.compose(pos.set(x, h + 10, z), q, s.set(1, 1, 1));
      pyl.setMatrixAt(n, mx);
      mx.compose(pos.set(x, h + 17.5, z), q, s.set(1, 1, 1));
      arms.setMatrixAt(n, mx);
      this._addCollider(x, z, 1.6);
      n++;
    }
    pyl.count = arms.count = n;
    pyl.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true;
    this.scene.add(pyl); this.scene.add(arms);

    // broken towers on the horizon
    const twN = 26;
    const tg = new THREE.BoxGeometry(7, 40, 7);
    const tm = new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 0.95 });
    const tw = new THREE.InstancedMesh(tg, tm, twN);
    n = 0; guard = 0;
    while (n < twN && guard++ < 400) {
      const a = rnd() * Math.PI * 2, d = 600 + rnd() * 380;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!this._clearOfLandmarks(x, z, 1.6)) continue;
      const sc = 0.7 + rnd() * 1.5;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.14, rnd() * 6, (rnd() - 0.5) * 0.14));
      mx.compose(pos.set(x, this.getHeight(x, z) + 20 * sc, z), q, s.set(sc, sc, sc));
      tw.setMatrixAt(n, mx);
      this._addCollider(x, z, 5 * sc);
      n++;
    }
    tw.count = n; tw.instanceMatrix.needsUpdate = true;
    this.scene.add(tw);
  }

  // ================= lootable wrecks =================
  _buildWrecks() {
    this.wrecks = [];
    const bodyGeo = new THREE.BoxGeometry(4.6, 1.3, 2.3);
    const cabGeo = new THREE.BoxGeometry(2.3, 1.1, 2.0);
    const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.3, 7);
    const mats = [0x7a4a2e, 0x6b3a24, 0x8a5536, 0x5a4030].map((c) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0.35, flatShading: true }));
    this.ringGeo = new THREE.TorusGeometry(3.4, 0.16, 6, 22);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffc06a, transparent: true, opacity: 0.85 });

    // one wreck, built at an exact spot - used by the scatter pass below and by
    // the sites that need guaranteed salvage on the ground
    const place = (x, z) => {
      const g = new THREE.Group();
      const y = this.getHeight(x, z);
      g.position.set(x, y, z);
      g.rotation.y = rnd() * 6.28;
      const mat = mats[Math.floor(rnd() * mats.length)];
      const body = new THREE.Mesh(bodyGeo, mat); body.position.y = 0.95;
      body.rotation.z = (rnd() - 0.5) * 0.3; body.castShadow = !this.lowGfx;
      const cab = new THREE.Mesh(cabGeo, mat); cab.position.set(-0.6, 1.9, 0);
      cab.rotation.y = (rnd() - 0.5) * 0.4;
      g.add(body, cab);
      for (let w = 0; w < 2; w++) {
        if (rnd() < 0.4) continue;
        const wh = new THREE.Mesh(wheelGeo, mats[3]);
        wh.rotation.x = Math.PI / 2;
        wh.position.set(1.5 - w * 3, 0.5, (rnd() < 0.5 ? 1 : -1) * 1.2);
        g.add(wh);
      }
      const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; ring.visible = false;
      g.add(ring);
      this.scene.add(g);
      const inRad = this._radiationAt(x, z) > 0.2;
      this.wrecks.push({ pos: new THREE.Vector3(x, y, z), mesh: g, ring, looted: false, rad: inRad });
      this._addCollider(x, z, 2.6);
    };

    const N = this.lowGfx ? 42 : 62;
    let n = 0, guard = 0;
    while (n < N && guard++ < N * 20) {
      const x = (rnd() - 0.5) * WORLD_SIZE * 0.95, z = (rnd() - 0.5) * WORLD_SIZE * 0.95;
      const dRoad = this.distToRoad(x, z);
      if (dRoad > 90 || dRoad < 13) continue;   // along the road, never parked across it
      if (!this._clearOfLandmarks(x, z, 0.9)) continue;
      place(x, z);
      n++;
    }

    // The Car Graveyard task asks for four stripped wrecks ON SITE, and the 26
    // cars modelled there are scenery, not salvage. Seed six real ones in a
    // ring so the site reads as a graveyard and the task can actually be
    // finished with two to spare.
    const yard = this.pois.find((p) => p.id === 'yard');
    if (yard) for (let i = 0; i < 6; i++) {
      // outside the POI's own 30 m interaction radius, or its prompt would
      // mask the wrecks and they could never be stripped
      const a = (i / 6) * 6.283 + 0.4, d = 40 + (i % 3) * 10;
      place(yard.pos.x + Math.cos(a) * d, yard.pos.z + Math.sin(a) * d);
    }
  }

  // ================= points of interest =================
  _buildPOIs() {
    const rust = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.4, flatShading: true });
    const conc = new THREE.MeshStandardMaterial({ color: 0x8d8275, roughness: 0.95 });
    const cyan = new THREE.MeshStandardMaterial({ color: 0x1a4a52, emissive: 0x4ff0ff, emissiveIntensity: 1.6, roughness: 0.4 });

    for (const p of this.pois) {
      const g = new THREE.Group();
      g.position.copy(p.pos);
      switch (p.id) {
        case 'drone': {
          const b = new THREE.Mesh(new THREE.ConeGeometry(3.4, 9, 6), cyan);
          b.rotation.z = 1.9; b.position.y = 2; g.add(b);
          for (let i = 0; i < 3; i++) {
            const w = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 1.6), rust);
            w.position.set(-2 + i * 2, 1 + i * 0.6, 0); w.rotation.y = i * 0.6; g.add(w);
          }
          const l = new THREE.PointLight(0x4ff0ff, 4, 60); l.position.y = 4; g.add(l);
          break;
        }
        case 'bunker': {
          const b = new THREE.Mesh(new THREE.BoxGeometry(16, 7, 14), conc);
          b.position.y = 1.4; b.rotation.y = 0.3; g.add(b);
          const hatch = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1, 10), rust);
          hatch.position.set(2, 5, 1); g.add(hatch);
          break;
        }
        case 'gas': {
          const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 14), rust);
          roof.position.y = 8; g.add(roof);
          for (let i = 0; i < 4; i++) {
            const c = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 8, 7), rust);
            c.position.set(i < 2 ? -9 : 9, 4, i % 2 ? -5 : 5); g.add(c);
          }
          for (let i = 0; i < 2; i++) {
            const pump = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.4, 1.2), conc);
            pump.position.set(-3 + i * 6, 1.7, 0); g.add(pump);
          }
          break;
        }
        case 'tower': {
          for (let i = 0; i < 5; i++) {
            const seg = new THREE.Mesh(new THREE.BoxGeometry(5 - i * 0.7, 9, 5 - i * 0.7), rust);
            seg.position.y = 4.5 + i * 8.6; g.add(seg);
          }
          const dish = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 6, 0, 6.28, 0, 1.1), rust);
          dish.position.y = 48; dish.rotation.x = 2.3; g.add(dish);
          const blink = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6),
            new THREE.MeshBasicMaterial({ color: 0xff3a2f }));
          blink.position.y = 52; g.add(blink);
          p.blink = blink;
          break;
        }
        case 'oasis': {
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(22, 26, 2.4, 22),
            new THREE.MeshStandardMaterial({ color: 0x8a7248, roughness: 1 }));
          basin.position.y = -1.1; g.add(basin);
          for (let i = 0; i < 6; i++) {
            const t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 9, 6), rust);
            const a = i * 1.1;
            t.position.set(Math.cos(a) * 24, 4.5, Math.sin(a) * 24);
            t.rotation.z = (rnd() - 0.5) * 0.5; g.add(t);
            const fr = new THREE.Mesh(new THREE.ConeGeometry(3, 3, 5),
              new THREE.MeshStandardMaterial({ color: 0x6b6a35, flatShading: true }));
            fr.position.set(t.position.x, 9.4, t.position.z); fr.rotation.x = Math.PI; g.add(fr);
          }
          break;
        }
        case 'yard': {
          const body = new THREE.BoxGeometry(4.4, 1.4, 2.2);
          for (let i = 0; i < 26; i++) {
            const c = new THREE.Mesh(body, rust);
            const a = rnd() * 6.28, d = rnd() * 34;
            c.position.set(Math.cos(a) * d, 1 + rnd() * 2, Math.sin(a) * d);
            c.rotation.set(-1.1 - rnd() * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.6);
            g.add(c);
          }
          break;
        }
      }
      this.scene.add(g);
      p.mesh = g;
      const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.4; ring.scale.setScalar(2.2); ring.visible = false;
      g.add(ring); p.ring = ring;
      this._addCollider(p.pos.x, p.pos.z, p.id === 'oasis' ? 0.1 : 7);
    }
  }

  // ================= hazards =================
  _buildHazards() {
    for (const h of this.hazards) {
      if (h.type === 'quicksand') {
        const g = new THREE.Mesh(new THREE.CircleGeometry(h.r, 28),
          new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1, transparent: true, opacity: 0.92 }));
        g.rotation.x = -Math.PI / 2;
        g.position.set(h.pos.x, this.getHeight(h.pos.x, h.pos.z) + 0.22, h.pos.z);
        this.scene.add(g); h.mesh = g;
      } else {
        const grp = new THREE.Group();
        grp.position.set(h.pos.x, this.getHeight(h.pos.x, h.pos.z), h.pos.z);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(h.r, 18, 10, 0, 6.28, 0, 1.2),
          new THREE.MeshBasicMaterial({ color: 0x9a46ff, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false }));
        grp.add(dome);
        const floor = new THREE.Mesh(new THREE.CircleGeometry(h.r, 30),
          new THREE.MeshStandardMaterial({ color: 0x3a2347, roughness: 1 }));
        floor.rotation.x = -Math.PI / 2; floor.position.y = 0.25; grp.add(floor);
        const l = new THREE.PointLight(0xaa5aff, 3, h.r * 2.2); l.position.y = 12; grp.add(l);
        // best loot sits in the middle
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 2),
            new THREE.MeshStandardMaterial({ color: 0x7a5a8a, roughness: 0.8, metalness: 0.4 }));
          const a = i * 1.6; b.position.set(Math.cos(a) * 12, 1.2, Math.sin(a) * 12); grp.add(b);
        }
        this.scene.add(grp); h.mesh = grp;
      }
    }
  }
  _radiationAt(x, z) {
    let v = 0;
    for (const h of this.hazards)
      if (h.type === 'radiation') v = Math.max(v, 1 - Math.hypot(x - h.pos.x, z - h.pos.z) / h.r);
    return Math.max(0, v);
  }
  hazardAt(x, z) {
    let quick = 0, rad = 0;
    for (const h of this.hazards) {
      const d = Math.hypot(x - h.pos.x, z - h.pos.z);
      if (d > h.r) continue;
      if (h.type === 'quicksand') quick = Math.max(quick, 1 - d / h.r);
      else rad = Math.max(rad, 1 - d / h.r);
    }
    return { quick, rad };
  }

  // ================= landmarks =================
  _buildLandmarks() {
    const rust = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.35, flatShading: true });
    const conc = new THREE.MeshStandardMaterial({ color: 0x8d8275, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 });

    // ---------- EMBER HOLLOW: half-buried overpass ----------
    {
      const lm = this.landmarks[0], g = new THREE.Group();
      g.position.set(lm.pos.x, lm.h0, lm.pos.z);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(110, 3.4, 26), conc);
      deck.position.set(0, 15, 0); deck.rotation.z = 0.07; g.add(deck);
      const deck2 = new THREE.Mesh(new THREE.BoxGeometry(50, 3, 24), conc);
      deck2.position.set(72, 9.5, 4); deck2.rotation.z = -0.22; g.add(deck2);   // collapsed span
      for (let i = -2; i <= 2; i++) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(5, 16, 5), conc);
        pil.position.set(i * 24, 7, i % 2 ? 9 : -9); g.add(pil);
      }
      // tents under the deck
      for (let i = 0; i < 9; i++) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.4, 5),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x8a5a3a : 0x6e4630, roughness: 1, flatShading: true }));
        const a = i / 9 * 6.28;
        t.position.set(Math.cos(a) * 30 - 6, 2.2, Math.sin(a) * 14);
        t.rotation.y = rnd() * 3; g.add(t);
      }
      // water purifier rig (the thing that is dying)
      const pur = new THREE.Group();
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 7, 12), rust);
      tank.position.y = 3.5; pur.add(tank);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9, 7), rust);
      pipe.position.set(3.4, 4.5, 0); pipe.rotation.z = 0.4; pur.add(pipe);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x7ad96a }));
      lamp.position.set(0, 7.6, 0); pur.add(lamp);
      pur.position.set(-16, 0, 10); g.add(pur);
      this.purifierLamp = lamp;
      // fires + lights
      for (let i = 0; i < 3; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 9), dark);
        bar.position.set(-30 + i * 28, 1.1, 10); g.add(bar);
        const fl = new THREE.PointLight(0xff8a2a, 5, 46);
        fl.position.set(-30 + i * 28, 3.4, 10); g.add(fl);
        if (!this._fires) this._fires = [];
        this._fires.push(fl);
      }
      // flag on a pole, waves with wind
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 14, 6), rust);
      pole.position.set(18, 7, -8); g.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(7, 4, 7, 2),
        new THREE.MeshStandardMaterial({ color: 0xc2572a, side: THREE.DoubleSide, roughness: 1 }));
      flag.position.set(21.6, 12, -8); g.add(flag);
      this.flag = flag;
      // simple capsule NPCs
      this.npcs = [];
      const npcMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2e, roughness: 1 });
      for (let i = 0; i < 7; i++) {
        const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.3, 4, 7), npcMat);
        c.position.set((rnd() - 0.5) * 60, 1.4, (rnd() - 0.5) * 30);
        g.add(c);
        this.npcs.push({ mesh: c, a: rnd() * 6.28, sp: 0.6 + rnd() * 0.9, t: rnd() * 10 });
      }
      this.scene.add(g); lm.mesh = g;
      this.emberGroup = g;
      this._addCollider(lm.pos.x - 16, lm.pos.z + 10, 4);
    }

    // ---------- TIDEWELL DAM ----------
    {
      const lm = this.landmarks[1], g = new THREE.Group();
      g.position.set(lm.pos.x, lm.h0, lm.pos.z);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(130, 40, 14), conc);
      wall.position.set(0, 16, -26); g.add(wall);
      for (let i = -2; i <= 2; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(10, 46, 6), conc);
        b.position.set(i * 28, 18, -19); g.add(b);
      }
      const spill = new THREE.Mesh(new THREE.BoxGeometry(18, 2, 30), conc);
      spill.position.set(0, 2, -5); g.add(spill);
      // green farm patch
      const farm = new THREE.Mesh(new THREE.PlaneGeometry(60, 40),
        new THREE.MeshStandardMaterial({ color: 0x4e7a33, roughness: 0.95 }));
      farm.rotation.x = -Math.PI / 2; farm.position.set(6, 0.3, 24); g.add(farm);
      for (let i = 0; i < 26; i++) {
        const cr = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.4, 5),
          new THREE.MeshStandardMaterial({ color: 0x7ad96a, flatShading: true }));
        cr.position.set(-18 + (i % 7) * 6, 1.2, 10 + Math.floor(i / 7) * 8); g.add(cr);
      }
      for (let i = 0; i < 3; i++) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 12, 12), rust);
        silo.position.set(-40 + i * 9, 6, 16); g.add(silo);
        this._addCollider(lm.pos.x - 40 + i * 9, lm.pos.z + 16, 3.6);
      }
      const l = new THREE.PointLight(0x9ad96a, 3, 90); l.position.set(0, 14, 10); g.add(l);
      // smoke emitter used if Tidewell burns (choice 2 = betray)
      this.tidewellSmoke = this._makeSmoke(50, 0x332a22);
      this.tidewellSmoke.visible = false;
      this.tidewellSmoke.position.set(lm.pos.x, lm.h0 + 6, lm.pos.z);
      this.scene.add(this.tidewellSmoke);
      this.tidewellFire = [];
      this.scene.add(g); lm.mesh = g;
    }

    // ---------- RUST SAINTS CAMP ----------
    {
      const lm = this.landmarks[2], g = new THREE.Group();
      g.position.set(lm.pos.x, lm.h0, lm.pos.z);
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * 6.28, d = 34;
        const car = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2, 2.6), rust);
        body.position.y = 1.4; car.add(body);
        for (let s = 0; s < 4; s++) {
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.4, 2.6, 5), dark);
          sp.position.set(2.8, 1.6, -1 + s * 0.7); sp.rotation.z = -1.57; car.add(sp);
        }
        car.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
        car.rotation.y = a + 1.57; g.add(car);
        this._addCollider(lm.pos.x + Math.cos(a) * d, lm.pos.z + Math.sin(a) * d, 3);
      }
      this._campFires = [];
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 9), dark);
        bar.position.set(Math.cos(a) * 12, 1.2, Math.sin(a) * 12); g.add(bar);
        const fl = new THREE.PointLight(0xff5a1a, 7, 56);
        fl.position.set(Math.cos(a) * 12, 4, Math.sin(a) * 12); g.add(fl);
        this._campFires.push(fl);
      }
      const totem = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 16, 7), rust);
      totem.position.y = 8; g.add(totem);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), dark);
      skull.position.y = 17; skull.rotation.y = 0.6; g.add(skull);
      this.scene.add(g); lm.mesh = g;
    }

    // ---------- GRID GATE ----------
    {
      const lm = this.landmarks[3], g = new THREE.Group();
      g.position.set(lm.pos.x, lm.h0, lm.pos.z);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(420, 120, 24),
        new THREE.MeshStandardMaterial({ color: 0x3c3a44, roughness: 0.8, metalness: 0.3 }));
      wall.position.set(0, 58, -60); g.add(wall);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(420, 3, 26),
        new THREE.MeshStandardMaterial({ color: 0x0d2a30, emissive: 0x4ff0ff, emissiveIntensity: 2.2 }));
      trim.position.set(0, 116, -60); g.add(trim);
      const gate = new THREE.Mesh(new THREE.BoxGeometry(46, 70, 6),
        new THREE.MeshStandardMaterial({ color: 0x16222a, emissive: 0x0d4a55, emissiveIntensity: 0.9 }));
      gate.position.set(0, 35, -47); g.add(gate);
      const spireMat = new THREE.MeshStandardMaterial({
        color: 0x1a2a34, emissive: 0x4ff0ff, emissiveIntensity: 1.5, roughness: 0.4, metalness: 0.5 });
      for (let i = 0; i < 9; i++) {
        const h = 90 + rnd() * 180;
        const sp = new THREE.Mesh(new THREE.BoxGeometry(14 + rnd() * 16, h, 14 + rnd() * 16), spireMat);
        sp.position.set(-170 + i * 42 + (rnd() - 0.5) * 20, h / 2 + 40, -120 - rnd() * 90);
        g.add(sp);
      }
      // broken statue: arm holding a torch
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5, 54, 9),
        new THREE.MeshStandardMaterial({ color: 0x5a6a62, roughness: 0.9 }));
      arm.position.set(150, 26, 30); arm.rotation.z = -0.3; g.add(arm);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(9, 9, 9),
        new THREE.MeshStandardMaterial({ color: 0x5a6a62, roughness: 0.9 }));
      hand.position.set(159, 54, 30); g.add(hand);
      const torch = new THREE.Mesh(new THREE.ConeGeometry(5, 14, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb45e }));
      torch.position.set(160, 66, 30); g.add(torch);
      const tl = new THREE.PointLight(0xff9a3c, 9, 240); tl.position.set(160, 70, 30); g.add(tl);
      this.torchLight = tl;
      const gl = new THREE.PointLight(0x4ff0ff, 7, 420); gl.position.set(0, 90, -40); g.add(gl);
      this.scene.add(g); lm.mesh = g;
    }
  }


  // ================= THE DROWNED DISTRICT =================
  // Reference: a dense cluster of sand-drowned towers seen across the dunes -
  // exposed skeletal frames, toppled slabs, half-buried mid-rises, and a
  // silhouette you can read from the far side of the waste.
  _buildCity() {
    const lm = this.landmarks[4];
    const g = new THREE.Group();
    g.position.set(lm.pos.x, lm.h0, lm.pos.z);
    this.cityGroup = g;

    const conc = new THREE.MeshStandardMaterial({ color: 0x7d7265, roughness: 0.96, flatShading: true });
    const concDark = new THREE.MeshStandardMaterial({ color: 0x544c43, roughness: 0.96, flatShading: true });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.82, metalness: 0.4, flatShading: true });
    const glass = new THREE.MeshStandardMaterial({ color: 0x2a3338, roughness: 0.35, metalness: 0.6 });
    const sandM = new THREE.MeshStandardMaterial({ color: 0xa9793f, roughness: 1 });
    const rustM = new THREE.MeshStandardMaterial({ color: 0x7a4a2e, roughness: 0.92, metalness: 0.3, flatShading: true });
    this._cityMats = { conc, concDark, steel, glass, sandM, rustM };

    const BOX = new THREE.BoxGeometry(1, 1, 1);
    const box = (mat, x, y, z, w, h, d, ry, rz) => {
      const m = new THREE.Mesh(BOX, mat);
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      if (ry) m.rotation.y = ry;
      if (rz) m.rotation.z = rz;
      m.castShadow = !this.lowGfx;
      g.add(m);
      return m;
    };
    // The main street has to stay drivable. These helpers keep wreckage on the
    // shoulders instead of parked across the only lane through the district.
    const LANE = [[20, 60], [-60, 58], [-150, 54], [-240, 40], [-330, 20]];
    const laneZ = (x) => {
      if (x > LANE[0][0] || x < LANE[LANE.length - 1][0]) return null;
      for (let i = 0; i < LANE.length - 1; i++) {
        const [x1, z1] = LANE[i], [x2, z2] = LANE[i + 1];
        if (x <= x1 && x >= x2) {
          const t = (x - x1) / (x2 - x1 || 1);
          return z1 + (z2 - z1) * t;
        }
      }
      return null;
    };
    // push a prop to whichever shoulder it is already nearest
    const offLane = (x, z, clearance) => {
      const lz = laneZ(x);
      if (lz === null) return z;
      const d = z - lz;
      if (Math.abs(d) >= clearance) return z;
      return lz + (d >= 0 ? clearance : -clearance);
    };

    // Sand banked against a wall: a low smooth dome, not a cone. Shared geometry,
    // scaled per drift, so a hundred of them cost one draw call each and no new memory.
    const DOME = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    const drift = (x, z, r, h) => {
      const m = new THREE.Mesh(DOME, sandM);
      m.position.set(x, -1.2, z);
      m.scale.set(r, Math.min(h, r * 0.42), r * (0.72 + rnd() * 0.4));
      m.rotation.y = rnd() * 6.28;
      g.add(m);
      return m;
    };

    // ================= PROCEDURAL RUIN GENERATOR =================
    // Nothing here is a plain box. A small library of irregular, vertex-jittered
    // geometries is generated once, then every ruin is assembled from thousands of
    // instanced transforms, so the variety costs draw calls in the single digits.
    const jitter = (geo, amt, downBias) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const dy = (rnd() - 0.5) * amt - (downBias && p.getY(i) > 0 ? rnd() * downBias : 0);
        p.setXYZ(i, p.getX(i) + (rnd() - 0.5) * amt, p.getY(i) + dy, p.getZ(i) + (rnd() - 0.5) * amt);
      }
      geo.computeVertexNormals();
      return geo;
    };

    // angular rubble, six silhouettes so a pile never repeats visibly
    const CHUNK = [];
    for (let i = 0; i < 6; i++) {
      const g2 = new THREE.IcosahedronGeometry(1, 0);
      g2.scale(0.7 + rnd() * 0.8, 0.45 + rnd() * 0.7, 0.7 + rnd() * 0.8);
      CHUNK.push(jitter(g2, 0.42));
    }
    // broken floor plates: slabs with bites taken out of the edges
    const SLAB = [];
    for (let i = 0; i < 3; i++) {
      const g2 = new THREE.BoxGeometry(1, 0.075, 1, 5, 1, 5);
      const p = g2.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const ex = Math.abs(p.getX(v)) > 0.3, ez = Math.abs(p.getZ(v)) > 0.3;
        if (ex || ez) {                                   // crumble the perimeter
          const bite = rnd() < 0.3 ? 0.42 : 0.12;
          p.setXYZ(v, p.getX(v) * (1 - bite * rnd()), p.getY(v) - rnd() * 0.05, p.getZ(v) * (1 - bite * rnd()));
        }
      }
      g2.computeVertexNormals();
      SLAB.push(g2);
    }
    // wall panels whose upper edge has been torn away
    const PANEL = [];
    for (let i = 0; i < 4; i++) {
      const g2 = new THREE.BoxGeometry(1, 1, 0.1, 3, 4, 1);
      const p = g2.attributes.position;
      for (let v = 0; v < p.count; v++) {
        if (p.getY(v) > 0.2) p.setY(v, p.getY(v) - rnd() * 0.55);
        p.setX(v, p.getX(v) + (rnd() - 0.5) * 0.05);
      }
      g2.computeVertexNormals();
      PANEL.push(g2);
    }
    const BEAM = new THREE.BoxGeometry(1, 1, 1);
    const BRICK = jitter(new THREE.BoxGeometry(1, 1, 1), 0.18);

    // transform buckets - filled by every ruin, then issued as instanced meshes
    const Q = { slab: [[], [], []], panel: [[], [], [], []], beam: [], chunk: [[], [], [], [], [], []], brick: [] };
    const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), EU = new THREE.Euler(), V3 = new THREE.Vector3();
    const push = (arr, x, y, z, sx, sy, sz, rx, ry, rz) => {
      EU.set(rx || 0, ry || 0, rz || 0);
      QT.setFromEuler(EU);
      M4.compose(V3.set(x, y, z), QT, new THREE.Vector3(sx, sy, sz));
      arr.push(M4.clone());
    };
    const pick = (a) => Math.floor(rnd() * a.length);

    // a drift of rubble around a footprint
    const onLane = (px, pz, margin) => {
      const lz = laneZ(px);
      return lz !== null && Math.abs(pz - lz) < margin;
    };
    const rubbleRing = (x, z, r, n, scale) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.28, rr = r * (0.55 + rnd() * 0.75);
        const sc = scale * (0.5 + rnd() * 1.5);
        if (onLane(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 10)) continue;
        push(Q.chunk[pick(CHUNK)], x + Math.cos(a) * rr, 0.2 + rnd() * sc * 0.6, z + Math.sin(a) * rr,
          sc, sc * (0.5 + rnd() * 0.7), sc, rnd() * 3, rnd() * 6.28, rnd() * 3);
      }
    };

    // ---- the building assembler ----
    // Every tower is: a plinth, a stack of irregular shell segments that taper and
    // lean, floor plates, wall panels with gaps, an exposed beam cage where the
    // walls have gone, a torn crown, and a rubble skirt.
    const ruin = (x, z, w, d, h, kind) => {
      // never drop a building across the street: shove the whole footprint to
      // whichever shoulder it is already nearest
      const lane = laneZ(x);
      if (lane !== null) {
        const clear = Math.max(w, d) * 0.55 + 15;
        if (Math.abs(z - lane) < clear) z = lane + (z >= lane ? clear : -clear);
      }
      const ry = (rnd() - 0.5) * 0.9;
      const sink = 2 + rnd() * 5;                       // sand has taken the base
      const floorH = 4.2;
      const floors = Math.max(2, Math.round(h / floorH));
      // the height at which the structure stops being a building and starts being a skeleton
      const intact = kind === 'skeleton' ? 0.12 : kind === 'stump' ? 0.95 : 0.35 + rnd() * 0.45;
      const lean = kind === 'leaning' ? (rnd() - 0.5) * 0.17 : (rnd() - 0.5) * 0.03;

      // plinth + shell segments: 3-5 stacked irregular blocks, each a little
      // smaller and rotated, so no two silhouettes match
      const segs = 3 + Math.floor(rnd() * 3);
      let yCur = -sink;
      for (let i = 0; i < segs; i++) {
        const t = i / segs;
        const segH = (h + sink) * (0.18 + rnd() * 0.16);
        const sw = w * (1 - t * 0.33) * (0.9 + rnd() * 0.2);
        const sd = d * (1 - t * 0.33) * (0.9 + rnd() * 0.2);
        if (yCur > h * intact) break;                   // above the break line: no shell
        const m = new THREE.Mesh(BOX, i % 2 ? concDark : conc);
        m.position.set(x + Math.sin(lean) * yCur, yCur + segH / 2, z + Math.cos(lean) * 0 + (rnd() - 0.5) * 1.5);
        m.scale.set(sw, segH, sd);
        m.rotation.set(lean * 0.4, ry + (rnd() - 0.5) * 0.12, lean);
        m.castShadow = !this.lowGfx;
        g.add(m);
        yCur += segH;
      }

      // floors, walls and beams up the whole height
      for (let f = 1; f <= floors; f++) {
        const y = -sink + f * floorH;
        if (y > h) break;
        const frac = y / h;
        const sw = w * (1 - frac * 0.3), sd = d * (1 - frac * 0.3);
        const lx = x + Math.sin(lean) * y, lz = z;
        const skeletal = frac > intact;

        // floor plate: higher floors are more likely to have fallen through
        if (y > 3.5 && rnd() > (skeletal ? 0.55 : 0.12)) {
          push(Q.slab[pick(SLAB)], lx, y, lz, sw * (0.8 + rnd() * 0.25), 1, sd * (0.8 + rnd() * 0.25),
            lean * 0.5, ry, lean);
        }

        // perimeter: wall panels below the break, bare beams above
        const per = Math.max(3, Math.round((sw + sd) / 3.4));
        for (let k = 0; k < per; k++) {
          const a = (k / per) * 6.28 + ry;
          const px = lx + Math.cos(a) * sw * 0.5, pz = lz + Math.sin(a) * sd * 0.5;
          if (!skeletal && rnd() > 0.34) {
            push(Q.panel[pick(PANEL)], px, y + floorH * 0.45, pz,
              3.2 + rnd(), floorH * (0.7 + rnd() * 0.4), 1, 0, a + 1.57, (rnd() - 0.5) * 0.08);
          } else if (rnd() > 0.45) {                    // exposed vertical steel
            push(Q.beam, px, y + floorH * 0.5, pz, 0.26, floorH * 1.02, 0.26,
              (rnd() - 0.5) * 0.08, a, (rnd() - 0.5) * 0.08);
          }
        }
        // floor beams spanning the void where the plate is gone
        if (skeletal && y > 7 && rnd() > 0.4) {
          const n = 2 + Math.floor(rnd() * 3);
          for (let b = 0; b < n; b++)
            push(Q.beam, lx + (rnd() - 0.5) * sw * 0.55, y + (rnd() - 0.5) * 0.5, lz + (rnd() - 0.5) * sd * 0.55,
              sw * (0.3 + rnd() * 0.3), 0.17, 0.17, 0, ry + (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.15);
        }
      }

      // torn crown: slabs and chunks hanging off the break
      const topY = -sink + Math.min(h, floors * floorH);
      for (let i = 0; i < 4 + Math.floor(rnd() * 4); i++) {
        const a = rnd() * 6.28;
        push(Q.chunk[pick(CHUNK)], x + Math.cos(a) * w * 0.4, topY - rnd() * 6, z + Math.sin(a) * d * 0.4,
          1.5 + rnd() * 3.5, 1 + rnd() * 3, 1.5 + rnd() * 3.5, rnd() * 3, rnd() * 6.28, rnd() * 3);
      }
      for (let i = 0; i < 4; i++)                       // rebar clawing out of the break
        push(Q.beam, x + (rnd() - 0.5) * w, topY + rnd() * 3, z + (rnd() - 0.5) * d,
          0.16, 2 + rnd() * 4, 0.16, (rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.9);

      // rubble skirt and layered dunes banked against the base
      rubbleRing(x, z, Math.max(w, d) * 0.72, 16 + Math.floor(rnd() * 16), 1.1);
      drift(x + (rnd() - 0.5) * w * 0.7, z + d * 0.72, Math.max(w, d) * 0.62, 4 + rnd() * 3.5);
      drift(x - w * 0.62, z - d * 0.34, w * 0.46, 3 + rnd() * 2.6);
      if (rnd() < 0.5) drift(x + w * 0.5, z - d * 0.6, w * 0.4, 2.5 + rnd() * 2);

      this._addCollider(lm.pos.x + x, lm.pos.z + z, Math.max(w, d) * 0.52);
    };

    // ---- the dense core: heights, footprints and destruction all varied ----
    const KINDS = ['shell', 'shell', 'skeleton', 'leaning', 'stump'];
    const core = [
      [-60, -40, 26, 22, 168], [-18, -70, 22, 20, 118], [24, -46, 28, 24, 196],
      [62, -78, 20, 18, 74], [8, -8, 24, 22, 132], [-86, -96, 24, 20, 104],
      [96, -30, 22, 20, 148], [-44, -130, 20, 18, 88], [58, -120, 26, 22, 142],
      [120, -84, 18, 16, 46], [-110, -46, 24, 20, 62], [-8, -112, 30, 24, 38],
      [140, -126, 22, 18, 112], [-130, -92, 20, 18, 54], [36, -158, 24, 20, 128],
      [-170, -40, 22, 20, 92], [170, -60, 20, 18, 136], [-70, -190, 26, 22, 108],
      [100, -180, 22, 20, 84], [-200, -120, 24, 22, 70],
    ];
    for (const [cx, cz, cw, cd, ch] of core)
      ruin(cx, cz, cw, cd, ch, KINDS[Math.floor(rnd() * KINDS.length)]);

    // ---- outer ring: low ruins sinking into the dunes ----
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.28 + rnd() * 0.3;
      const r = 150 + rnd() * 110;
      const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 - 40;
      ruin(x, z, 18 + rnd() * 26, 15 + rnd() * 20, 10 + rnd() * 26,
        rnd() < 0.45 ? 'stump' : 'shell');
    }

    // ---- loose debris fields through the streets ----
    for (let i = 0; i < 420; i++) {
      const a = rnd() * 6.28, r = 40 + rnd() * 240;
      const bx2 = Math.cos(a) * r, bz2 = Math.sin(a) * r * 0.85 - 40;
      if (onLane(bx2, bz2, 8)) continue;
      const sc = 0.3 + rnd() * 0.75;
      push(Q.brick, bx2, 0.15 + rnd() * 0.3, bz2, sc * (1 + rnd()), sc * 0.5, sc,
        rnd() * 0.4, rnd() * 6.28, rnd() * 0.4);
    }

    // ---- issue the instanced meshes: thousands of pieces, a handful of calls ----
    const mkInst = (geo, mat, list, tintA, tintB) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      const col = new THREE.Color();
      list.forEach((m, i) => {
        im.setMatrixAt(i, m);
        if (tintA) {                                    // per-instance material variation
          col.copy(tintA).lerp(tintB, rnd());
          im.setColorAt(i, col);
        }
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = !this.lowGfx;
      im.receiveShadow = !this.lowGfx;
      g.add(im);
    };
    const palePair = [new THREE.Color(0x9a8a76), new THREE.Color(0x5f5648)];
    const warmPair = [new THREE.Color(0x8a7458), new THREE.Color(0x4e4132)];
    const steelPair = [new THREE.Color(0xa08a72), new THREE.Color(0x6b5a48)];
    SLAB.forEach((geo, i) => mkInst(geo, concDark, Q.slab[i], palePair[0], palePair[1]));
    PANEL.forEach((geo, i) => mkInst(geo, conc, Q.panel[i], palePair[0], palePair[1]));
    CHUNK.forEach((geo, i) => mkInst(geo, conc, Q.chunk[i], palePair[0], warmPair[1]));
    mkInst(BEAM, steel, Q.beam, steelPair[0], steelPair[1]);
    mkInst(BRICK, concDark, Q.brick, warmPair[0], warmPair[1]);

    // ---- the toppled slab: the reference's most distinctive shape ----
    // south of the carriageway: 110 units of fallen building would otherwise lie
    // straight across the only drivable street through the district
    box(conc, -150, 11, -14, 110, 20, 24, 0.42, 0.1);
    for (let i = 0; i < 5; i++)
      box(concDark, -190 + i * 22, 11, -14 + i * 10, 3, 21, 25, 0.42);
    this._addCollider(lm.pos.x - 150, lm.pos.z - 14, 34);
    drift(-150, 2, 34, 7);
    drift(-196, -24, 20, 5);

    // ---- broken elevated highway, marching in and stopping mid-air ----
    for (let i = 0; i < 7; i++) {
      const x = -230 + i * 52, z = -190 + i * 14;
      if (i === 4) continue;                                // the span that fell
      const y = 20 - (i > 4 ? 3 : 0);
      box(conc, x, y, z, 48, 2.4, 15, 0.26);
      box(concDark, x, y + 2.2, z - 7, 48, 1.6, 1.2, 0.26);  // parapet
      box(concDark, x, y + 2.2, z + 7, 48, 1.6, 1.2, 0.26);
      box(conc, x, y / 2, z, 6, y, 6, 0.26);                 // pier
      this._addCollider(lm.pos.x + x, lm.pos.z + z, 4);
    }
    // the fallen span, nose-down in the sand - solid, and it hurts
    box(conc, -230 + 4 * 52, 7, -190 + 4 * 14, 46, 2.4, 15, 0.26, -0.72);
    for (let s = -2; s <= 2; s++)
      this._addCollider(lm.pos.x + (-230 + 4 * 52) + s * 9, lm.pos.z + (-190 + 4 * 14) + s * 2.4, 6);
    drift(-230 + 4 * 52, -190 + 4 * 14 + 10, 22, 6);

    // ---- collapsed transit station (drive-in concourse) ----
    const stx = 170, stz = 70;
    box(conc, stx, 5, stz, 76, 10, 30, 0.2);                 // hall shell
    box(concDark, stx, 0.4, stz, 74, 1, 28, 0.2);            // floor
    box(conc, stx - 34, 7, stz, 6, 14, 30, 0.2);             // end wall
    box(conc, stx, 7, stz - 16, 76, 14, 5, 0.2);             // back wall
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 46, 14, 1, true, 0, Math.PI), conc);
    roof.position.set(stx + 12, 11, stz); roof.rotation.z = Math.PI / 2; roof.rotation.y = 0.2;
    g.add(roof);
    for (let i = 0; i < 6; i++)                              // fallen roof ribs
      box(steel, stx - 28 + i * 7, 1.6 + rnd() * 2, stz + 6 + (rnd() - 0.5) * 14, 22, 0.7, 0.7, rnd() * 3, 0.3);
    for (let i = 0; i < 2; i++) {                            // derailed carriages
      const cx = stx - 10 + i * 30, cz = stz + 24 + i * 6;
      box(rustM, cx, 3, cz, 30, 6, 7, 0.24 + i * 0.3);
      for (let w2 = 0; w2 < 5; w2++)
        box(glass, cx - 11 + w2 * 5.5, 4.4, cz + 3.6, 3.4, 2.2, 0.4, 0.24 + i * 0.3);
      this._addCollider(lm.pos.x + cx, lm.pos.z + cz, 11);
    }

    // ---- ruined medical facility (drive-in, lootable interior) ----
    const mx = -120, mz = 150;
    box(conc, mx, 6, mz, 44, 12, 2, 0.1);                    // back wall
    box(conc, mx - 21, 6, mz + 14, 2, 12, 28, 0.1);          // side walls
    box(conc, mx + 21, 6, mz + 14, 2, 12, 28, 0.1);
    box(concDark, mx, 0.4, mz + 14, 44, 1, 28, 0.1);         // floor
    box(conc, mx, 12.6, mz + 8, 44, 1.6, 18, 0.1);           // partial upper floor
    box(conc, mx - 14, 18, mz, 16, 11, 20, 0.1);             // standing upper corner
    for (let i = 0; i < 5; i++)                              // beds
      box(rustM, mx - 15 + i * 7.5, 1.8, mz + 20, 2.6, 1.2, 5.5, 0.1);
    // red cross, painted on what is left of the facade
    box(new THREE.MeshStandardMaterial({ color: 0xc23a2a, roughness: 0.9, emissive: 0x3a0a06, emissiveIntensity: 0.4 }),
      mx + 22.4, 8, mz + 6, 0.6, 7, 2.2, 0.1);
    box(new THREE.MeshStandardMaterial({ color: 0xc23a2a, roughness: 0.9, emissive: 0x3a0a06, emissiveIntensity: 0.4 }),
      mx + 22.4, 8, mz + 6, 0.6, 2.2, 7, 0.1);
    this._addCollider(lm.pos.x + mx, lm.pos.z + mz - 2, 18);

    // ---- tower lobby you can drive into ----
    const lx = 40, lz = 150;
    box(conc, lx, 7, lz - 12, 40, 14, 2, -0.2);
    box(conc, lx - 19, 7, lz, 2, 14, 24, -0.2);
    box(conc, lx + 19, 7, lz, 2, 14, 24, -0.2);
    box(concDark, lx, 0.4, lz, 40, 1, 24, -0.2);
    box(conc, lx, 14.5, lz - 4, 40, 2, 16, -0.2);
    for (let i = 0; i < 4; i++) box(conc, lx - 13 + i * 9, 7, lz - 2, 2.4, 14, 2.4, -0.2);  // lobby columns
    this._addCollider(lm.pos.x + lx, lm.pos.z + lz - 12, 14);

    // ---- sand-covered streets ----
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 });
    for (const [x, z, w, d, r] of [[0, 60, 300, 26, 0.1], [-40, -60, 26, 260, 0.06], [120, -10, 24, 200, -0.2]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = r;
      m.position.set(x, 0.3, z);
      g.add(m);
      // sand reclaiming the lanes
      for (let i = 0; i < 9; i++) {
        const s = new THREE.Mesh(new THREE.CircleGeometry(5 + rnd() * 9, 8), sandM);
        s.rotation.x = -Math.PI / 2;
        s.position.set(x + (rnd() - 0.5) * w, 0.45, z + (rnd() - 0.5) * d);
        g.add(s);
      }
    }

    // ---- environmental storytelling: the evacuation that did not work ----
    const carBody = new THREE.BoxGeometry(4.4, 1.3, 2.2);
    for (let i = 0; i < 22; i++) {                           // cars queued facing OUT of the city
      const t = i / 22;
      const x = -10 + t * 290 + (rnd() - 0.5) * 8;
      const z = offLane(x, 60 + (rnd() - 0.5) * 16, 18);
      const c = new THREE.Mesh(carBody, rnd() < 0.5 ? rustM : concDark);
      c.position.set(x, 1 + rnd() * 0.3, z);
      c.rotation.set((rnd() - 0.5) * 0.2, 0.1 + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3);
      g.add(c);
      this._addCollider(lm.pos.x + x, lm.pos.z + z, 2.3);
    }
    for (let i = 0; i < 18; i++) {                           // luggage and crates left in the road
      const c = new THREE.Mesh(BOX, i % 3 ? rustM : concDark);
      c.position.set(-20 + rnd() * 280, 0.8, 52 + (rnd() - 0.5) * 30);
      c.scale.set(1.2 + rnd(), 1 + rnd() * 0.6, 0.9 + rnd() * 0.8);
      c.rotation.y = rnd() * 6.28;
      g.add(c);
    }

    // ---- heavier wreckage: trucks, a bus on its side, a flipped tanker ----
    const truckCab = new THREE.BoxGeometry(3, 2.6, 3.2);
    const truckBed = new THREE.BoxGeometry(3.2, 2.8, 9);
    for (let i = 0; i < 7; i++) {
      const tx = 10 + rnd() * 270;
      const tz = offLane(tx, 56 + (rnd() - 0.5) * 26, 20);
      const ry = 0.1 + (rnd() - 0.5) * 0.5;
      const cab = new THREE.Mesh(truckCab, rustM);
      cab.position.set(tx, 1.5, tz); cab.rotation.y = ry; g.add(cab);
      const bed = new THREE.Mesh(truckBed, i % 2 ? concDark : rustM);
      bed.position.set(tx - Math.sin(ry) * 6.4, 1.7, tz - Math.cos(ry) * 6.4);
      bed.rotation.y = ry; g.add(bed);
      this._addCollider(lm.pos.x + tx, lm.pos.z + tz, 4.5);
    }
    // a transit bus rolled onto its side across the street
    const bus = new THREE.Group();
    const busBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 13), rustM);
    busBody.position.y = 1.8; bus.add(busBody);
    for (let i = 0; i < 6; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 1.7), glass);
      win.position.set(1.7, 2.3, -5 + i * 2); bus.add(win);
    }
    const busZ = offLane(96, 48, 22);
    bus.position.set(96, 0, busZ); bus.rotation.set(1.42, 0.3, 0);
    g.add(bus);
    this._addCollider(lm.pos.x + 96, lm.pos.z + busZ, 6.5);
    // a tanker trailer, hull split open
    const tankZ = offLane(-96, 70, 22);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 11, 12), steel);
    tank.position.set(-96, 2.4, tankZ); tank.rotation.set(0, 0.7, Math.PI / 2 + 0.12);
    g.add(tank);
    this._addCollider(lm.pos.x - 96, lm.pos.z + tankZ, 5.5);

    // ---- destroyed barriers: crash rails bent out of line, jersey blocks shoved aside ----
    const railGeo = new THREE.BoxGeometry(7, 0.7, 0.4);
    const postGeo = new THREE.BoxGeometry(0.4, 1.8, 0.4);
    const jersey = new THREE.BoxGeometry(3.4, 1.5, 1.1);
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const bx = -30 + t * 320;
      const bz = 74 + Math.sin(t * 5) * 3;
      if (rnd() < 0.25) continue;                       // whole sections torn out
      const bent = (rnd() - 0.5) * 0.7;
      const bzz = offLane(bx, bz, 16);
      const rail = new THREE.Mesh(railGeo, steel);
      rail.position.set(bx, 1.5 + rnd() * 0.3, bzz);
      rail.rotation.set((rnd() - 0.5) * 0.3, 0.06 + bent, (rnd() - 0.5) * 0.4);
      g.add(rail);
      const post = new THREE.Mesh(postGeo, steel);
      post.position.set(bx - 3, 0.9, bzz); post.rotation.z = bent * 0.6; g.add(post);
    }
    for (let i = 0; i < 14; i++) {                      // concrete blocks knocked about
      const b = new THREE.Mesh(jersey, conc);
      const jx = -20 + rnd() * 300;
      const jz = offLane(jx, 40 + (rnd() - 0.5) * 40, 15);
      b.position.set(jx, 0.75, jz);
      b.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.5);
      g.add(b);
      this._addCollider(lm.pos.x + jx, lm.pos.z + jz, 1.9);
    }
    // rubble spill at the tower bases
    const rubble = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 90; i++) {
      const r = new THREE.Mesh(rubble, rnd() < 0.5 ? conc : concDark);
      const a = rnd() * 6.28, d2 = 30 + rnd() * 200;
      r.position.set(Math.cos(a) * d2, 0.3 + rnd() * 1.2, Math.sin(a) * d2 * 0.8 - 50);
      r.scale.set(0.8 + rnd() * 2.4, 0.5 + rnd() * 1.4, 0.8 + rnd() * 2.2);
      r.rotation.set(rnd() * 3, rnd() * 6, rnd() * 3);
      g.add(r);
    }

    // ---- street furniture: bent lamp columns and torn signage ----
    const lampPole = new THREE.CylinderGeometry(0.22, 0.3, 9, 6);
    const lampArm = new THREE.BoxGeometry(3.4, 0.3, 0.4);
    for (let i = 0; i < 18; i++) {
      const lx2 = -40 + rnd() * 330;
      const lz2 = offLane(lx2, 74 + (rnd() < 0.5 ? -36 : 2), 15);
      const lean = (rnd() - 0.5) * (rnd() < 0.3 ? 1.5 : 0.25);   // some snapped right over
      const pole = new THREE.Mesh(lampPole, steel);
      pole.position.set(lx2, 4.5, lz2); pole.rotation.z = lean; g.add(pole);
      if (rnd() > 0.25) {
        const arm = new THREE.Mesh(lampArm, steel);
        arm.position.set(lx2 + 1.5 + Math.sin(lean) * 8, 8.8 - Math.abs(lean) * 2.5, lz2);
        arm.rotation.z = lean * 0.8; g.add(arm);
      }
      this._addCollider(lm.pos.x + lx2, lm.pos.z + lz2, 1.1);
    }
    for (let i = 0; i < 5; i++) {                  // billboards with the panels torn off
      const sx2 = -20 + rnd() * 300;
      const sz2 = offLane(sx2, 86 + (rnd() - 0.5) * 20, 16);
      for (const legx of [-5, 5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 11, 0.5), steel);
        leg.position.set(sx2 + legx, 5.5, sz2); g.add(leg);
      }
      for (let p2 = 0; p2 < 4; p2++) {
        if (rnd() < 0.45) continue;                // most of the hoarding is gone
        const panel = new THREE.Mesh(new THREE.BoxGeometry(3, 4.4, 0.2), rustM);
        panel.position.set(sx2 - 4.5 + p2 * 3, 12, sz2);
        panel.rotation.z = (rnd() - 0.5) * 0.2; g.add(panel);
      }
      this._addCollider(lm.pos.x + sx2, lm.pos.z + sz2, 5.4);
    }

    // ---- overturned and half-buried vehicles ----
    const carBody2 = new THREE.BoxGeometry(4.4, 1.3, 2.2);
    for (let i = 0; i < 16; i++) {
      const vx = -60 + rnd() * 360;
      const vz = offLane(vx, 30 + (rnd() - 0.5) * 120, 16);
      const flip = rnd();
      const c2 = new THREE.Mesh(carBody2, rnd() < 0.5 ? rustM : concDark);
      if (flip < 0.3) {                            // on its roof
        c2.position.set(vx, 1.1, vz);
        c2.rotation.set(Math.PI + (rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3);
      } else if (flip < 0.55) {                    // on its side
        c2.position.set(vx, 1.2, vz);
        c2.rotation.set(0, rnd() * 6.28, Math.PI / 2 + (rnd() - 0.5) * 0.3);
      } else {                                     // sunk to the windows
        c2.position.set(vx, -0.2 - rnd() * 0.5, vz);
        c2.rotation.set((rnd() - 0.5) * 0.2, rnd() * 6.28, (rnd() - 0.5) * 0.2);
        drift(vx, vz, 4.5, 1.6);
      }
      g.add(c2);
      this._addCollider(lm.pos.x + vx, lm.pos.z + vz, 2.3);
    }

    // ---- a deeper scatter of dead vehicles through the side streets ----
    const hulkBody = new THREE.BoxGeometry(4.6, 1.4, 2.3);
    const hulkCab = new THREE.BoxGeometry(2.2, 1.0, 2.1);
    for (let i = 0; i < 24; i++) {
      const a2 = rnd() * 6.28, rr = 60 + rnd() * 210;
      const hx = Math.cos(a2) * rr, hz = Math.sin(a2) * rr * 0.85 - 30;
      const lane2 = laneZ(hx);
      if (lane2 !== null && Math.abs(hz - lane2) < 16) continue;   // keep the street open
      const sink = rnd();
      const hull = new THREE.Mesh(hulkBody, rnd() < 0.5 ? rustM : concDark);
      const ry2 = rnd() * 6.28;
      if (sink < 0.35) {                      // swallowed to the windows
        hull.position.set(hx, -0.3 - rnd() * 0.6, hz);
        hull.rotation.set((rnd() - 0.5) * 0.25, ry2, (rnd() - 0.5) * 0.25);
        drift(hx, hz, 5 + rnd() * 3, 1.8);
      } else if (sink < 0.6) {                // rolled over
        hull.position.set(hx, 1.0, hz);
        hull.rotation.set(Math.PI + (rnd() - 0.5) * 0.4, ry2, (rnd() - 0.5) * 0.4);
      } else {
        hull.position.set(hx, 0.9 + rnd() * 0.3, hz);
        hull.rotation.set((rnd() - 0.5) * 0.3, ry2, (rnd() - 0.5) * 0.35);
        if (rnd() < 0.6) {
          const cab = new THREE.Mesh(hulkCab, rustM);
          cab.position.set(hx - Math.sin(ry2) * 0.8, 2.0, hz - Math.cos(ry2) * 0.8);
          cab.rotation.y = ry2; g.add(cab);
        }
      }
      g.add(hull);
      this._addCollider(lm.pos.x + hx, lm.pos.z + hz, 2.4);
      if (rnd() < 0.5) {                      // a wheel off in the sand nearby
        const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.4, 9), concDark);
        w2.position.set(hx + (rnd() - 0.5) * 7, 0.25, hz + (rnd() - 0.5) * 7);
        w2.rotation.set(Math.PI / 2, 0, rnd() * 3); g.add(w2);
      }
    }

    // ---- dunes spilling across the carriageway (low ramps, drivable) ----
    for (let i = 0; i < 9; i++) {
      const dx = -40 + rnd() * 340;
      const lz3 = laneZ(dx);
      if (lz3 === null) continue;
      const dune = new THREE.Mesh(DOME, sandM);
      dune.position.set(dx, -1.6, lz3 + (rnd() - 0.5) * 10);
      dune.scale.set(16 + rnd() * 20, 1.5 + rnd() * 1.4, 11 + rnd() * 9);
      dune.rotation.y = rnd() * 6.28;
      g.add(dune);
    }

    // ---- lights: a few surviving emergency lamps, culled by distance ----
    for (const [x, y, z, col] of [[stx, 9, stz + 4, 0xff8a3c], [mx, 8, mz + 14, 0x5fd0ff], [lx, 10, lz, 0xff8a3c]]) {
      const l = new THREE.PointLight(col, 2.4, 70);
      l.position.set(x, y, z);
      g.add(l);
    }

    // ---- dust hanging in the streets, independent of the weather system ----
    const DN = this.lowGfx ? 300 : 700;
    const dg = new THREE.BufferGeometry();
    const dp = new Float32Array(DN * 3);
    for (let i = 0; i < DN; i++) {
      const a = rnd() * 6.28, r = rnd() * 260;
      dp[i * 3] = Math.cos(a) * r;
      dp[i * 3 + 1] = 2 + rnd() * 70;
      dp[i * 3 + 2] = Math.sin(a) * r - 40;
    }
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.cityDust = new THREE.Points(dg, new THREE.PointsMaterial({
      size: 2.4, map: dustTexture(), color: 0xd9a469, transparent: true, opacity: 0.3,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.cityDust.position.set(lm.pos.x, lm.h0, lm.pos.z);
    this._cityDustPos = dp;
    this.scene.add(this.cityDust);

    // Safety net: anything still sitting on the centreline gets SHIFTED to the
    // shoulder, collider and all. Nothing is disarmed - if you can see it, you hit it.
    let moved = 0;
    for (const c of this.colliders) {
      const lx = c.x - lm.pos.x, lz = c.z - lm.pos.z;
      const lane = laneZ(lx);
      if (lane === null) continue;
      const clear = c.r + 9;
      const d = lz - lane;
      if (Math.abs(d) < clear) {
        const newLz = lane + (d >= 0 ? clear : -clear);
        this._moveCollider(c, lm.pos.x + lx, lm.pos.z + newLz);
        moved++;
      }
    }
    if (moved) console.info('[world] shifted ' + moved + ' obstacle(s) to the city shoulders');

    this.scene.add(g);
    lm.mesh = g;
  }


  // ================= FOUR SOULS IN THE DUST =================
  // Reference: the armoured wasteland hauler - angular plate body, exposed
  // roll cage, oversized knobbly tyres, drums strapped to the back.
  _buildRescueSite() {
    const g = new THREE.Group();
    const p = this.rescuePos = new THREE.Vector3(430, 0, -520);
    p.y = this.getHeight(p.x, p.z);
    g.position.copy(p);
    this.rescueGroup = g;

    const plate = new THREE.MeshStandardMaterial({ color: 0xa08358, roughness: 0.85, metalness: 0.35, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9, flatShading: true });
    const rust = new THREE.MeshStandardMaterial({ color: 0x7d4a2a, roughness: 0.95, metalness: 0.25, flatShading: true });
    const drumBlue = new THREE.MeshStandardMaterial({ color: 0x5a7f8a, roughness: 0.9, metalness: 0.3, flatShading: true });
    const canvas = new THREE.MeshStandardMaterial({ color: 0x9a8257, roughness: 1, side: THREE.DoubleSide });

    // ---- the hauler: long plated wedge, nose dropped into the sand ----
    const truck = new THREE.Group();
    truck.rotation.y = 0.5;
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, 12), plate);
    body.position.y = 2.5; body.castShadow = !this.lowGfx; truck.add(body);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 3.4), plate);
    nose.position.set(0, 1.9, -7); nose.rotation.x = 0.26; truck.add(nose);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.2, 3.6), plate);
    cab.position.set(0, 4.4, -3.6); truck.add(cab);
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.3, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x1a2428, roughness: 0.3, metalness: 0.6 }));
    windscreen.position.set(0, 4.7, -5.4); windscreen.rotation.x = 0.2; truck.add(windscreen);
    // exposed roll cage over the open bed
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 9, 6), rust);
      rail.position.set(sx * 2.4, 5.4, 1.5); rail.rotation.x = Math.PI / 2; truck.add(rail);
      for (let i = 0; i < 3; i++) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.2, 6), rust);
        hoop.position.set(sx * 2.4, 4, -1.5 + i * 3.2); truck.add(hoop);
      }
    }
    for (let i = 0; i < 3; i++) {
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4.8, 6), rust);
      cross.position.set(0, 5.4, -1.5 + i * 3.2); cross.rotation.z = Math.PI / 2; truck.add(cross);
    }
    // mesh cargo basket + strapped drums, straight off the reference
    const basket = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.6, 3.4), dark);
    basket.position.set(0, 4.1, 4.4); truck.add(basket);
    for (let i = 0; i < 3; i++) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.1, 12), i === 1 ? drumBlue : rust);
      drum.position.set(-1.6 + i * 1.6, 5.6, 5.2); drum.rotation.z = Math.PI / 2;
      truck.add(drum);
    }
    // oversized knobbly tyres - one sheared off and lying in the sand
    const tyreGeo = new THREE.CylinderGeometry(1.5, 1.5, 1.1, 12);
    const wheelPos = [[-2.8, -4.2], [2.8, -4.2], [-2.8, 1.4], [2.8, 1.4], [-2.8, 5], [2.8, 5]];
    wheelPos.forEach(([wx, wz], i) => {
      if (i === 0) return;                       // this one came off
      const t = new THREE.Mesh(tyreGeo, dark);
      t.rotation.z = Math.PI / 2;
      t.position.set(wx, 1.5, wz);
      truck.add(t);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xb9912f, roughness: 0.7, metalness: 0.5 }));
      hub.rotation.z = Math.PI / 2; hub.position.set(wx, 1.5, wz); truck.add(hub);
    });
    const loose = new THREE.Mesh(tyreGeo, dark);
    loose.position.set(-5.4, 0.6, -4.6); loose.rotation.set(Math.PI / 2, 0, 0.3); truck.add(loose);
    // the axle it tore out of, and the jack under it
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.4, 6), rust);
    axle.position.set(-3.6, 1.3, -4.2); axle.rotation.z = Math.PI / 2; truck.add(axle);
    truck.position.y = 0;
    g.add(truck);
    this._addCollider(p.x, p.z, 7);

    // ---- tarp shelter strung off the hauler's flank ----
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), canvas);
    tarp.rotation.set(-Math.PI / 2 + 0.34, 0.5, 0);
    tarp.position.set(6.2, 3.1, 1.6);
    g.add(tarp);
    for (const [tx, tz] of [[9.4, -0.8], [9.4, 4], [3.4, -0.8], [3.4, 4]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 5), rust);
      pole.position.set(tx, 1.7, tz); g.add(pole);
    }

    // ---- signal fire, crates, and a scrawled HELP panel ----
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.9, 10), dark);
    barrel.position.set(8.5, 0.95, 6.5); g.add(barrel);
    this.rescueFire = new THREE.PointLight(0xff7a2a, 4, 42);
    this.rescueFire.position.set(8.5, 2.6, 6.5); g.add(this.rescueFire);
    this.rescueSmoke = this._makeSmoke(26, 0x2e2822);
    this.rescueSmoke.position.set(p.x + 8.5, p.y + 2, p.z + 6.5);
    this.rescueSmoke.scale.set(0.25, 0.5, 0.25);
    this.scene.add(this.rescueSmoke);
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.8), rust);
      c.position.set(4 + rnd() * 5, 0.5, -2 + rnd() * 7);
      c.rotation.y = rnd() * 6.28; g.add(c);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.4),
      new THREE.MeshStandardMaterial({ color: 0xd9c08a, roughness: 1, side: THREE.DoubleSide }));
    sign.position.set(-2, 2.6, 7.4); sign.rotation.y = 0.2; g.add(sign);
    for (const [bx, by, bw, bh] of [[-3, 2.6, 0.26, 1.5], [-2, 2.6, 0.26, 1.5], [-1, 2.6, 0.26, 1.5]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.1),
        new THREE.MeshBasicMaterial({ color: 0x7a1a10 }));
      bar.position.set(bx, by, 7.33); g.add(bar);
    }

    // ---- the four survivors: distinct silhouettes, not four identical capsules ----
    this.survivorMeshes = {};
    const makeSurvivor = (id, colour, x, z, scale, pack) => {
      const s = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: colour, roughness: 1 });
      const bodyM = new THREE.Mesh(new THREE.CapsuleGeometry(0.42 * scale, 1.25 * scale, 4, 7), mat);
      bodyM.position.y = 1.25 * scale; s.add(bodyM);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3 * scale, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b5744, roughness: 1 }));
      head.position.y = 2.2 * scale; s.add(head);
      if (pack) {                                   // a bag, a bag and a toolroll, etc.
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.45), new THREE.MeshStandardMaterial({ color: 0x5a4a35, roughness: 1 }));
        bag.position.set(0, 1.4 * scale, -0.42); s.add(bag);
      }
      s.position.set(x, 0, z);
      s.rotation.y = rnd() * 6.28;
      g.add(s);
      this.survivorMeshes[id] = s;
      return s;
    };
    makeSurvivor('bex', 0xc2752a, 3.0, 3.2, 1, true);      // mechanic, by the torn-out axle
    makeSurvivor('ansel', 0x8ab5c9, 6.6, 2.0, 1, true);    // doctor, under the tarp
    makeSurvivor('ruth', 0x7ad96a, 7.4, 5.2, 0.96, false); // water engineer, by the drums
    makeSurvivor('juno', 0xf2d06b, 5.2, 6.6, 0.74, false); // the kid, by the fire

    this.scene.add(g);
    g.visible = false;                              // revealed when the signal is picked up
    this.rescueSmoke.visible = false;
  }

  showRescueSite(on) {
    if (!this.rescueGroup) return;
    this.rescueGroup.visible = on;
    this.rescueSmoke.visible = on;
  }

  // survivors still waiting stay at the site; rescued ones disappear from it
  setSurvivorPresent(id, present) {
    const m = this.survivorMeshes && this.survivorMeshes[id];
    if (m) m.visible = present;
  }


  // ================= EMBER HOLLOW: THREE STATES =================
  // 1 barely surviving -> 2 growing -> 3 rebuilt. Built once, toggled by group,
  // so the settlement visibly changes without a construction system.
  _buildSettlementTiers() {
    const lm = this.landmarks[0];
    const base = this.emberGroup;
    const rust = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.35, flatShading: true });
    const conc = new THREE.MeshStandardMaterial({ color: 0x8d8275, roughness: 0.95 });
    const canvasM = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 1, flatShading: true, side: THREE.DoubleSide });
    const green = new THREE.MeshStandardMaterial({ color: 0x5f8f3a, roughness: 0.95, flatShading: true });
    const steel = new THREE.MeshStandardMaterial({ color: 0x7a7066, roughness: 0.7, metalness: 0.5, flatShading: true });

    // ---------- STAGE 2: a community that is growing ----------
    const s2 = this.stage2 = new THREE.Group();
    for (let i = 0; i < 6; i++) {                       // more shelters, better made
      const t = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.6, 5), canvasM);
      const a = i / 6 * 4 + 1.2;
      t.position.set(Math.cos(a) * 34 + 10, 2.3, Math.sin(a) * 17 - 4);
      t.rotation.y = rnd() * 3; s2.add(t);
    }
    for (let i = 0; i < 3; i++) {                       // water tanks on a rack
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 4.4, 12), steel);
      tank.position.set(-34 + i * 5.4, 4.2, -12); s2.add(tank);
    }
    const rack = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 5), rust);
    rack.position.set(-30, 2, -12); s2.add(rack);
    for (let i = 0; i < 10; i++) {                      // drying racks with cloth
      const c = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), canvasM);
      c.position.set(-6 + i * 2.6, 3.4, 18); s2.add(c);
    }
    const stall = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 4), rust);
    stall.position.set(22, 2.2, 12); s2.add(stall);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 5), rust);
      leg.position.set(22 + sx * 4, 1.1, 12); s2.add(leg);
    }
    const awning = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), canvasM);
    awning.rotation.x = -Math.PI / 2 + 0.3; awning.position.set(22, 4.4, 11); s2.add(awning);
    const fire2 = new THREE.PointLight(0xff8a2a, 4, 44);
    fire2.position.set(26, 3.2, 4); s2.add(fire2);
    const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 9), rust);
    barrel2.position.set(26, 1.1, 4); s2.add(barrel2);
    this._stageLights2 = [fire2];
    base.add(s2);

    // ---------- STAGE 3: rebuilt ----------
    const s3 = this.stage3 = new THREE.Group();
    for (let i = 0; i < 5; i++) {                       // proper roofed shelters
      const hut = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 6), conc);
      wall.position.y = 1.7; hut.add(wall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8, 0.4, 7), rust);
      roof.position.y = 3.6; roof.rotation.z = 0.06; hut.add(roof);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.2), rust);
      door.position.set(0, 1.2, 3.1); hut.add(door);
      hut.position.set(-42 + i * 19, 0, 20 + (i % 2) * 5);
      hut.rotation.y = (rnd() - 0.5) * 0.4;
      s3.add(hut);
    }
    // wind turbine on the overpass deck
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 20, 8), steel);
    mast.position.set(40, 26, -6); s3.add(mast);
    const hubT = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), steel);
    hubT.position.set(40, 36, -6); s3.add(hubT);
    this.turbine = new THREE.Group();
    this.turbine.position.set(40, 36, -6);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9, 1.1), canvasM);
      blade.position.y = 4.5;
      const holder = new THREE.Group();
      holder.rotation.z = (i / 3) * 6.28;
      holder.add(blade);
      this.turbine.add(holder);
    }
    s3.add(this.turbine);
    // greenhouse frames with actual crops
    for (let i = 0; i < 2; i++) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 9),
        new THREE.MeshStandardMaterial({ color: 0xbfe3ef, transparent: true, opacity: 0.22, roughness: 0.2 }));
      frame.position.set(-20 + i * 18, 2, -24); s3.add(frame);
      for (let c = 0; c < 8; c++) {
        const crop = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.8, 5), green);
        crop.position.set(-25 + i * 18 + (c % 4) * 3.2, 0.9, -26 + Math.floor(c / 4) * 3.4);
        s3.add(crop);
      }
    }
    // strings of working lights under the overpass arch
    this._stageLights3 = [];
    for (let i = 0; i < 5; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 7, 5),
        new THREE.MeshBasicMaterial({ color: 0xffd9a8 }));
      bulb.position.set(-40 + i * 20, 11, 2); s3.add(bulb);
      if (i % 2 === 0) {
        const l = new THREE.PointLight(0xffc27a, 2.6, 52);
        l.position.set(-40 + i * 20, 10.5, 2); s3.add(l);
        this._stageLights3.push(l);
      }
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 20, 4), rust);
      wire.position.set(-30 + i * 20, 11.4, 2); wire.rotation.z = Math.PI / 2; s3.add(wire);
    }
    // defensive berm and gate posts
    for (let i = 0; i < 9; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 1.4), conc);
      const a = -1.1 + i * 0.28;
      bar.position.set(Math.cos(a) * 60, 1.3, Math.sin(a) * 60 + 6);
      bar.rotation.y = a + Math.PI / 2;
      s3.add(bar);
    }
    // a second vehicle up on blocks, being prepared for the road
    const prep = new THREE.Group();
    const pbody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 5), rust);
    pbody.position.y = 1.7; prep.add(pbody);
    for (const sx of [-1, 1]) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.9), conc);
      blk.position.set(sx * 1, 0.6, -1.6); prep.add(blk);
      const blk2 = blk.clone(); blk2.position.z = 1.8; prep.add(blk2);
    }
    prep.position.set(8, 0, -16); prep.rotation.y = 0.5;
    s3.add(prep);
    base.add(s3);

    s2.visible = false;
    s3.visible = false;
    this._settlementStage = 1;
  }

  resetForNewRun() {
    this.setSettlementStage(1);
    this._settlementStage = 1;
    this.showRescueSite(false);
    for (const id of Object.keys(this.survivorMeshes || {})) this.setSurvivorPresent(id, true);
    if (this._settlers) {
      for (const id of Object.keys(this._settlers)) {
        const g = this._settlers[id];
        this.npcs = this.npcs.filter((n) => !g.getObjectById(n.mesh.id));
        this.emberGroup.remove(g);
      }
      this._settlers = {};
    }
    this.weldLight = null;
  }

  setSettlementStage(n) {
    if (!this.stage2 || this._settlementStage === n) return false;
    this._settlementStage = n;
    this.stage2.visible = n >= 2;
    this.stage3.visible = n >= 3;
    // the base fires burn brighter as the place recovers
    if (this._fires) this._fires.forEach((f) => { f.distance = 46 + n * 10; });
    return true;
  }

  // a rescued survivor becomes a visible, named resident with their own structure
  addSettler(id) {
    if (!this.emberGroup || (this._settlers && this._settlers[id])) return;
    this._settlers = this._settlers || {};
    const spec = {
      bex:   { colour: 0xc2752a, x: 6,   z: -14, build: 'rig' },
      ansel: { colour: 0x8ab5c9, x: -26, z: 16,  build: 'clinic' },
      ruth:  { colour: 0x7ad96a, x: -16, z: 8,   build: 'water' },
      juno:  { colour: 0xf2d06b, x: 16,  z: 10,  build: 'pile' },
    }[id];
    if (!spec) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: spec.colour, roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 1.3, 4, 7), mat);
    body.position.y = 1.4; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b5744, roughness: 1 }));
    head.position.y = 2.35; g.add(head);

    const rust = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.9, metalness: 0.3, flatShading: true });
    const canvasM = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, roughness: 1, side: THREE.DoubleSide });
    if (spec.build === 'rig') {                    // Bex: a gantry and a welding glow
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5, 0.5), rust);
      post.position.set(2.5, 2.5, 0); g.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 0.4), rust);
      arm.position.set(0.5, 5, 0); g.add(arm);
      const weld = new THREE.PointLight(0x9fd6ff, 3, 20);
      weld.position.set(-1, 1.6, 0); g.add(weld);
      this.weldLight = weld;
    } else if (spec.build === 'clinic') {          // Ansel: a lit tent with a cross
      const tent = new THREE.Mesh(new THREE.ConeGeometry(3.6, 4.6, 6), canvasM);
      tent.position.set(2.6, 2.3, 0); g.add(tent);
      const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 0.12),
        new THREE.MeshBasicMaterial({ color: 0xd94a3a }));
      cross1.position.set(2.6, 2.6, 3.1); g.add(cross1);
      const cross2 = cross1.clone(); cross2.scale.set(5.3, 0.19, 1); g.add(cross2);
      const l = new THREE.PointLight(0xbfe6ff, 2.6, 26);
      l.position.set(2.6, 2.4, 0); g.add(l);
    } else if (spec.build === 'water') {           // Ruth: a filtration rig beside the stack
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 10), rust);
      tank.position.set(2.4, 1.7, 0); g.add(tank);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 5, 6), rust);
      pipe.position.set(1, 2.6, 0); pipe.rotation.z = 1.3; g.add(pipe);
      const l = new THREE.PointLight(0x7ad96a, 2, 22);
      l.position.set(2.4, 3.4, 0); g.add(l);
    } else {                                       // Juno: her salvage pile
      for (let i = 0; i < 7; i++) {
        const j = new THREE.Mesh(new THREE.BoxGeometry(0.8 + rnd(), 0.6 + rnd() * 0.5, 0.7 + rnd()), rust);
        j.position.set(2 + (rnd() - 0.5) * 3, 0.4 + rnd() * 0.8, (rnd() - 0.5) * 3);
        j.rotation.set(rnd(), rnd() * 6, rnd()); g.add(j);
      }
    }
    g.position.set(spec.x, 0, spec.z);
    this.emberGroup.add(g);
    this._settlers[id] = g;
    // they wander like the other residents
    this.npcs.push({ mesh: body, a: rnd() * 6.28, sp: 0.4 + rnd() * 0.5, t: rnd() * 6, home: true });
  }

  burnTidewell() {
    const lm = this.landmarks[1];
    if (lm.burned) return;
    lm.burned = true;
    this.tidewellSmoke.visible = true;
    lm.mesh.traverse((o) => {
      if (o.isMesh && o.material && o.material.color && o.material !== this.ringMat) {
        o.material = o.material.clone();
        o.material.color.multiplyScalar(0.42);
      }
    });
    for (let i = 0; i < 3; i++) {
      const fl = new THREE.PointLight(0xff5a1a, 8, 90);
      fl.position.set(lm.pos.x - 30 + i * 30, lm.h0 + 6, lm.pos.z + 10);
      this.scene.add(fl); this.tidewellFire.push(fl);
      if (this._dynLights) this._dynLights.push({ light: fl, p: fl.position.clone(), range: 220 });
    }
  }

  // ================= particles =================
  _makeSmoke(n, color) {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - 0.5) * 40; p[i * 3 + 1] = rnd() * 40; p[i * 3 + 2] = (rnd() - 0.5) * 40; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({
      size: 14, map: dustTexture(), color, transparent: true, opacity: 0.5,
      depthWrite: false, blending: THREE.NormalBlending });
    const pts = new THREE.Points(g, m);
    pts.userData.smoke = true;
    return pts;
  }

  _buildWeather() {
    this.weather = 'clear';
    const dt = dustTexture();

    // airborne dust around the camera (sandstorm / always-faint motes)
    const N = this.lowGfx ? 900 : 2200;
    const g = new THREE.BufferGeometry();
    this._dustPos = new Float32Array(N * 3);
    this._dustVel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this._dustPos[i * 3] = (rnd() - 0.5) * 300;
      this._dustPos[i * 3 + 1] = rnd() * 60;
      this._dustPos[i * 3 + 2] = (rnd() - 0.5) * 300;
      this._dustVel[i] = 0.6 + rnd() * 1.4;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this._dustPos, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({
      size: 1.7, map: dt, color: 0xd9a469, transparent: true, opacity: 0.0,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);

    // acid rain streaks
    const RN = this.lowGfx ? 700 : 1500;
    const rg = new THREE.BufferGeometry();
    this._rainPos = new Float32Array(RN * 3);
    for (let i = 0; i < RN; i++) {
      this._rainPos[i * 3] = (rnd() - 0.5) * 200;
      this._rainPos[i * 3 + 1] = rnd() * 90;
      this._rainPos[i * 3 + 2] = (rnd() - 0.5) * 200;
    }
    rg.setAttribute('position', new THREE.BufferAttribute(this._rainPos, 3));
    this.rain = new THREE.Points(rg, new THREE.PointsMaterial({
      size: 1.5, color: 0xaaff7a, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);

    // the rolling storm front (a visible wall of dust)
    const FN = this.lowGfx ? 1200 : 2600;
    const fg = new THREE.BufferGeometry();
    this._frontPos = new Float32Array(FN * 3);
    for (let i = 0; i < FN; i++) {
      this._frontPos[i * 3] = (rnd() - 0.5) * 900;
      this._frontPos[i * 3 + 1] = rnd() * 150;
      this._frontPos[i * 3 + 2] = (rnd() - 0.5) * 90;
    }
    fg.setAttribute('position', new THREE.BufferAttribute(this._frontPos, 3));
    this.front = new THREE.Points(fg, new THREE.PointsMaterial({
      size: 26, map: dt, color: 0xc27a3c, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.NormalBlending }));
    this.front.frustumCulled = false;
    this.front.visible = false;
    this.scene.add(this.front);
  }

  setWeather(w) {
    this.weather = w;
    this._applyFog();
    if (w === 'sandstorm') this.launchStormFront();
    else this.front.visible = false;
  }
  launchStormFront(from) {
    this.front.visible = true;
    this._frontT = 0;
    this._frontDir = from || new THREE.Vector3(1, 0, 0.3).normalize();
  }

  _buildBeacon() {
    const g = new THREE.CylinderGeometry(2.6, 5.5, 160, 10, 1, true);
    const m = new THREE.MeshBasicMaterial({
      color: 0xffb45e, transparent: true, opacity: 0.17, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending });
    this.beacon = new THREE.Mesh(g, m);
    this.beacon.position.y = 80;
    this.beacon.visible = false;
    this.scene.add(this.beacon);
  }
  setBeacon(pos, color) {
    if (!pos) { this.beacon.visible = false; return; }
    this.beacon.visible = true;
    this.beacon.position.set(pos.x, this.getHeight(pos.x, pos.z) + 80, pos.z);
    if (color) this.beacon.material.color.set(color);
  }

  _buildLife() {
    // tumbleweeds
    const tg = new THREE.IcosahedronGeometry(1.2, 0);
    const tm = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 1, flatShading: true });
    this.tumble = new THREE.InstancedMesh(tg, tm, 14);
    this._tumbleData = [];
    for (let i = 0; i < 14; i++)
      this._tumbleData.push({ x: (rnd() - 0.5) * 1800, z: (rnd() - 0.5) * 1800, rot: rnd() * 6, sc: 0.7 + rnd() });
    this.scene.add(this.tumble);

    // circling birds
    const bg = new THREE.BufferGeometry();
    const bp = new Float32Array(16 * 3);
    bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    this.birds = new THREE.Points(bg, new THREE.PointsMaterial({
      color: 0x2a1a12, size: 3.4, transparent: true, opacity: 0.8 }));
    this.birds.frustumCulled = false;
    this._birdPos = bp;
    this.scene.add(this.birds);
  }

  // ================= per-frame =================
  update(dt, cam, player) {
    this.t += dt;
    const t = this.t;

    // sun follows the player so shadows stay in budget
    if (this._sunDir && player) {
      this.sun.position.set(
        player.x + this._sunDir.x * 260,
        Math.max(14, 40 + this._sunDir.y * 260),
        player.z + this._sunDir.z * 260);
      this.sunTarget.position.set(player.x, 0, player.z);
      this.sunSprite.position.set(
        player.x + this._sunDir.x * 1500,
        Math.max(-120, this._sunDir.y * 1500) + 60,
        player.z + this._sunDir.z * 1500);
      // fade the sun disc as it drops toward the horizon, where it would otherwise
      // sit behind the player's car and blow the frame out through the bloom pass
      const low = Math.max(0, 1 - Math.max(0, this._sunDir.y) * 3.2);
      this.sunSprite.material.opacity = (this.weather === 'sandstorm' ? 0.2 : 0.62) * (1 - low * 0.72);
      this.sunSprite.scale.setScalar(240 - low * 90);
      this.stars.position.set(player.x, 0, player.z);
    }

    // cull distant point lights (they do not frustum-cull themselves)
    if (this._dynLights && player) {
      for (const d of this._dynLights) {
        const on = Math.hypot(player.x - d.p.x, player.z - d.p.z) < d.range;
        if (d.light.visible !== on) d.light.visible = on;
      }
    }

    // fires flicker
    const flick = 4.6 + Math.sin(t * 11) * 1.2 + Math.sin(t * 23.3) * 0.8;
    if (this._fires) this._fires.forEach((f, i) => { f.intensity = flick + Math.sin(t * 7 + i) * 0.8; });
    if (this._campFires) this._campFires.forEach((f, i) => { f.intensity = flick * 1.3 + Math.sin(t * 9 + i * 2) * 1.4; });
    if (this.tidewellFire) this.tidewellFire.forEach((f, i) => { f.intensity = flick * 1.6 + Math.sin(t * 13 + i) * 2; });
    if (this.torchLight) this.torchLight.intensity = 8 + Math.sin(t * 3.1) * 1.4;
    // city dust drifts along the streets
    if (this.cityDust && player) {
      const near = Math.hypot(player.x - this.cityDust.position.x, player.z - this.cityDust.position.z) < 520;
      this.cityDust.visible = near;
      if (near) {
        const dp = this._cityDustPos;
        for (let i = 0; i < dp.length / 3; i++) {
          dp[i * 3] += (7 + (this.weather === 'sandstorm' ? 40 : 0)) * dt;
          dp[i * 3 + 1] += Math.sin(t * 1.4 + i) * 1.6 * dt;
          if (dp[i * 3] > 270) dp[i * 3] = -270;
        }
        this.cityDust.geometry.attributes.position.needsUpdate = true;
        this.cityDust.material.opacity = this.weather === 'sandstorm' ? 0.55 : 0.3;
      }
    }
    if (this.turbine && this.stage3 && this.stage3.visible) this.turbine.rotation.z += dt * 0.9;
    if (this.weldLight) this.weldLight.intensity = Math.random() < 0.12 ? 7 : 0.6;
    if (this.rescueFire && this.rescueGroup && this.rescueGroup.visible) {
      this.rescueFire.intensity = 3.4 + Math.sin(t * 9) * 1.1 + Math.sin(t * 21) * 0.5;
      const sp = this.rescueSmoke.geometry.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        let y = sp.getY(i) + 9 * dt;
        if (y > 44) y = 0;
        sp.setY(i, y);
        sp.setX(i, sp.getX(i) + 4 * dt);
        if (sp.getX(i) > 26) sp.setX(i, -26);
      }
      sp.needsUpdate = true;
    }

    // flag waves
    if (this.flag) {
      const wind = this.weather === 'sandstorm' ? 2.4 : 1;
      const pos = this.flag.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, Math.sin(t * 4 * wind + x * 1.2) * 0.5 * wind * ((x + 3.5) / 7));
      }
      pos.needsUpdate = true;
    }

    // NPCs wander
    if (this.npcs) for (const n of this.npcs) {
      n.t -= dt;
      if (n.t < 0) { n.a = rnd() * 6.28; n.t = 2 + rnd() * 4; }
      n.mesh.position.x += Math.cos(n.a) * n.sp * dt;
      n.mesh.position.z += Math.sin(n.a) * n.sp * dt;
      n.mesh.position.x = Math.max(-45, Math.min(45, n.mesh.position.x));
      n.mesh.position.z = Math.max(-18, Math.min(18, n.mesh.position.z));
      n.mesh.position.y = 1.4 + Math.abs(Math.sin(t * 6 + n.a)) * 0.12;
    }

    // tumbleweeds roll with the wind
    const windSp = this.weather === 'sandstorm' ? 34 : 7;
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p3 = new THREE.Vector3();
    this._tumbleData.forEach((d, i) => {
      d.x += windSp * dt; d.rot += windSp * dt * 0.6;
      if (player && Math.abs(d.x - player.x) > 500) d.x = player.x - 480;
      if (player && Math.abs(d.z - player.z) > 500) d.z = player.z + (rnd() - 0.5) * 700;
      q.setFromEuler(new THREE.Euler(0, 0, d.rot));
      mx.compose(p3.set(d.x, this.getHeight(d.x, d.z) + d.sc * 1.2, d.z), q, s.setScalar(d.sc));
      this.tumble.setMatrixAt(i, mx);
    });
    this.tumble.instanceMatrix.needsUpdate = true;

    // birds
    if (player) {
      for (let i = 0; i < 16; i++) {
        const a = t * 0.25 + i * 0.4, r = 60 + (i % 4) * 22;
        this._birdPos[i * 3] = player.x + 160 + Math.cos(a) * r;
        this._birdPos[i * 3 + 1] = 70 + Math.sin(a * 2 + i) * 10;
        this._birdPos[i * 3 + 2] = player.z - 120 + Math.sin(a) * r;
      }
      this.birds.geometry.attributes.position.needsUpdate = true;
      this.birds.material.opacity = this.isNight || this.weather === 'sandstorm' ? 0 : 0.75;
    }

    // checkpoint rings bob and spin so they read as navigation, not scenery
    if (this._cps) {
      for (let i = 0; i < this._cps.length; i++) {
        const m = this._cps[i];
        if (!m.visible) continue;
        m.rotation.z += dt * (0.5 + i * 0.05);
        m.position.y += Math.sin(t * 2 + i) * dt * 1.4;
      }
    }

    // purifier lamp colour reflects integrity (set by main)
    if (this.purifierLamp && this.purifierPct !== undefined) {
      const c = new THREE.Color(0xff2a1a).lerp(new THREE.Color(0x7ad96a), this.purifierPct / 100);
      this.purifierLamp.material.color = c;
    }
    if (this.pois[3].blink)
      this.pois[3].blink.visible = Math.sin(t * 3) > 0 || this.pois[3].repaired;

    // ---- weather particles ----
    const camPos = cam.position;
    const want = { clear: 0.03, sandstorm: 0.95, acidrain: 0.16, heatwave: 0.1 }[this.weather] ?? 0.03;
    const dm = this.dust.material;
    dm.opacity += (want - dm.opacity) * Math.min(1, dt * 1.2);
    const drift = this.weather === 'sandstorm' ? 95 : 11;
    const dp = this._dustPos;
    for (let i = 0; i < dp.length / 3; i++) {
      dp[i * 3] += drift * this._dustVel[i] * dt;
      dp[i * 3 + 1] += Math.sin(t * 2 + i) * 2 * dt;
      if (dp[i * 3] - camPos.x > 150) dp[i * 3] = camPos.x - 150;
      if (Math.abs(dp[i * 3 + 2] - camPos.z) > 150) dp[i * 3 + 2] = camPos.z + (rnd() - 0.5) * 300;
      if (Math.abs(dp[i * 3] - camPos.x) > 160) dp[i * 3] = camPos.x + (rnd() - 0.5) * 300;
      if (dp[i * 3 + 1] > 70) dp[i * 3 + 1] = 0;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;

    const rmat = this.rain.material;
    rmat.opacity += ((this.weather === 'acidrain' ? 0.75 : 0) - rmat.opacity) * Math.min(1, dt * 1.5);
    if (rmat.opacity > 0.02) {
      const rp = this._rainPos;
      for (let i = 0; i < rp.length / 3; i++) {
        rp[i * 3 + 1] -= 90 * dt;
        rp[i * 3] += 12 * dt;
        if (rp[i * 3 + 1] < 0) {
          rp[i * 3 + 1] = 90;
          rp[i * 3] = camPos.x + (rnd() - 0.5) * 200;
          rp[i * 3 + 2] = camPos.z + (rnd() - 0.5) * 200;
        }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.position.set(0, 0, 0);
    }

    // storm front sweeps past the player once per storm
    if (this.front.visible) {
      this._frontT += dt;
      const fm = this.front.material;
      fm.opacity = Math.min(0.75, this._frontT * 0.4) * (this._frontT > 14 ? Math.max(0, 1 - (this._frontT - 14) / 6) : 1);
      const d = 420 - this._frontT * 42;
      if (player) {
        this.front.position.set(player.x + this._frontDir.x * d, 0, player.z + this._frontDir.z * d);
        this.front.rotation.y = Math.atan2(this._frontDir.x, this._frontDir.z);
      }
      if (this._frontT > 21) this.front.visible = false;
    }

    // smoke drift
    if (this.tidewellSmoke && this.tidewellSmoke.visible) {
      const sp = this.tidewellSmoke.geometry.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        let y = sp.getY(i) + 7 * dt;
        if (y > 46) y = 0;
        sp.setY(i, y);
        sp.setX(i, sp.getX(i) + 3 * dt);
        if (sp.getX(i) > 30) sp.setX(i, -30);
      }
      sp.needsUpdate = true;
    }

    // fog easing toward the weather target
    if (this.scene.fog && this._fogTarget !== undefined)
      this.scene.fog.density += (this._fogTarget - this.scene.fog.density) * Math.min(1, dt * 0.7);
  }

  // range checks used by main for looting / proximity
  nearestWreck(pos, range) {
    let best = null, bd = range;
    for (const w of this.wrecks) {
      if (w.looted) continue;
      const d = pos.distanceTo(w.pos);
      if (d < bd) { bd = d; best = w; }
    }
    return best;
  }
  nearestPOI(pos, range) {
    let best = null, bd = range;
    for (const p of this.pois) {
      const d = Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z);
      if (d < bd && (!p.looted || p.repairable)) { bd = d; best = p; }
    }
    return best;
  }
  landmarkAt(pos, pad = 1) {
    for (const lm of this.landmarks)
      if (Math.hypot(pos.x - lm.pos.x, pos.z - lm.pos.z) < lm.r * pad) return lm;
    return null;
  }
  setHighlight(obj, on) { if (obj && obj.ring) obj.ring.visible = on; }
  clearHighlights() {
    for (const w of this.wrecks) w.ring.visible = false;
    for (const p of this.pois) p.ring.visible = false;
  }
}
