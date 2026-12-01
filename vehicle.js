// ============================================================
// vehicle.js - The Drifter (hover-car), Rust Saints buggies and
// the shared particle pools used for dust, sparks and explosions.
// ============================================================
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// ------------------------------------------------------------
// Additive particle pool. Fading is done by darkening the
// per-vertex colour, which reads as a fade under additive blending.
// ------------------------------------------------------------
export class ParticlePool {
  constructor(scene, opts = {}) {
    this.n = opts.count || 240;
    this.size = opts.size || 3;
    this.gravity = opts.gravity === undefined ? -2 : opts.gravity;
    this.drag = opts.drag === undefined ? 0.6 : opts.drag;
    this.pos = new Float32Array(this.n * 3);
    this.col = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.max = new Float32Array(this.n);
    this.base = new Float32Array(this.n * 3);
    this.head = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: this.size, map: softTex(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
      opacity: opts.opacity === undefined ? 0.9 : opts.opacity,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  spawn(p, v, life, color, spread = 0) {
    const i = this.head; this.head = (this.head + 1) % this.n;
    this.pos[i * 3] = p.x + (Math.random() - 0.5) * spread;
    this.pos[i * 3 + 1] = p.y + (Math.random() - 0.5) * spread;
    this.pos[i * 3 + 2] = p.z + (Math.random() - 0.5) * spread;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.life[i] = this.max[i] = life;
    const c = color || { r: 1, g: 0.8, b: 0.5 };
    this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
  }
  burst(p, n, speed, life, color, up = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.set(Math.random() - 0.5, Math.random() * up, Math.random() - 0.5)
        .normalize().multiplyScalar(speed * (0.4 + Math.random()));
      this.spawn(p, v, life * (0.5 + Math.random()), color, 1.2);
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.col[i * 3] = this.col[i * 3 + 1] = this.col[i * 3 + 2] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      const d = 1 - this.drag * dt;
      this.vel[i * 3] *= d; this.vel[i * 3 + 2] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d + this.gravity * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.col[i * 3] = this.base[i * 3] * k;
      this.col[i * 3 + 1] = this.base[i * 3 + 1] * k;
      this.col[i * 3 + 2] = this.base[i * 3 + 2] * k;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

// ------------------------------------------------------------
// THE DRIFTER
// ------------------------------------------------------------
// VEHICLE ROSTER
// One physics body, swappable chassis. Everything else in the game keeps
// holding the same `car` object, so camera/collision/nav/HUD never notice.
// ------------------------------------------------------------
// One shared weathering texture: rust bleed, dust film and scratches.
// Built once, reused by every painted panel on every chassis.
let WEATHER = null;
function weatherTex() {
  if (WEATHER) return WEATHER;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) {           // rust blooms
    const r = 3 + Math.random() * 11;
    const g2 = x.createRadialGradient(Math.random() * 128, Math.random() * 128, 0,
      Math.random() * 128, Math.random() * 128, r);
    g2.addColorStop(0, 'rgba(120,58,26,0.55)');
    g2.addColorStop(1, 'rgba(120,58,26,0)');
    x.fillStyle = g2; x.fillRect(0, 0, 128, 128);
  }
  for (let i = 0; i < 26; i++) {           // streaks bleeding downward
    x.strokeStyle = `rgba(90,48,22,${0.08 + Math.random() * 0.16})`;
    x.lineWidth = 1 + Math.random() * 3;
    const sx = Math.random() * 128, sy = Math.random() * 90;
    x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + (Math.random() - 0.5) * 6, sy + 12 + Math.random() * 30); x.stroke();
  }
  for (let i = 0; i < 90; i++) {           // scratches and chips
    x.strokeStyle = `rgba(230,220,205,${0.05 + Math.random() * 0.2})`;
    x.lineWidth = 0.6 + Math.random();
    const sx = Math.random() * 128, sy = Math.random() * 128;
    x.beginPath(); x.moveTo(sx, sy);
    x.lineTo(sx + (Math.random() - 0.5) * 22, sy + (Math.random() - 0.5) * 8); x.stroke();
  }
  for (let i = 0; i < 1800; i++) {         // dust film
    const v = 150 + Math.random() * 80;
    x.fillStyle = `rgba(${v},${v * 0.86},${v * 0.66},0.1)`;
    x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  WEATHER = new THREE.CanvasTexture(c);
  WEATHER.wrapS = WEATHER.wrapT = THREE.RepeatWrapping;
  WEATHER.repeat.set(2, 2);
  return WEATHER;
}

const MAT = {};
function mats() {
  if (MAT.dark) return MAT;
  const wt = weatherTex();
  const M = (o) => new THREE.MeshStandardMaterial(Object.assign({ map: wt }, o));
  MAT.dark  = M({ color: 0x241c1a, roughness: 0.42, metalness: 0.75, flatShading: true });
  MAT.trim  = M({ color: 0x3c2a22, roughness: 0.6, metalness: 0.5, flatShading: true });
  MAT.glass = new THREE.MeshStandardMaterial({
    color: 0x0c1418, roughness: 0.12, metalness: 0.6, emissive: 0x0a2228, emissiveIntensity: 0.5 });
  MAT.glassCrack = new THREE.MeshStandardMaterial({
    color: 0x18242a, roughness: 0.55, metalness: 0.4, emissive: 0x071418, emissiveIntensity: 0.3 });
  MAT.rust  = M({ color: 0x8a4a2a, roughness: 0.95, metalness: 0.3, flatShading: true });
  MAT.sand  = M({ color: 0xa08358, roughness: 0.88, metalness: 0.3, flatShading: true });
  MAT.steel = M({ color: 0x6b6258, roughness: 0.6, metalness: 0.7, flatShading: true });
  MAT.tyre  = M({ color: 0x1c1816, roughness: 0.95, flatShading: true });
  MAT.hub   = M({ color: 0xb9912f, roughness: 0.7, metalness: 0.5 });
  MAT.olive = M({ color: 0x5a5e40, roughness: 0.9, metalness: 0.35, flatShading: true });
  return MAT;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);

// helpers: add a scaled box / wheel to a group
function bx(g, m, x, y, z, w, h, d, rx, ry, rz) {
  const o = new THREE.Mesh(BOX, m);
  o.position.set(x, y, z); o.scale.set(w, h, d);
  o.rotation.set(rx || 0, ry || 0, rz || 0);
  o.castShadow = true; g.add(o); return o;
}
// A wheel is a pivot group: rotation.x rolls it, rotation.y steers it.
function wheel(g, x, y, z, r, width, tyreM, hubM, steerable) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  // The axle is the local X axis (the tyre cylinder is rotated z=PI/2), so roll
  // is rotation.x and steer is rotation.y. With the default 'XYZ' Euler order
  // three.js builds Rx * Ry, which rolls about the PARENT's axle and then yaws
  // the result - a steered wheel then spins on a tilted axis and visibly wobbles.
  // 'YXZ' builds Ry * Rx: steer first, then roll about the steered axle.
  pivot.rotation.order = 'YXZ';
  const t = new THREE.Mesh(CYL, tyreM);
  t.scale.set(r, width, r); t.rotation.z = Math.PI / 2;
  t.castShadow = true; pivot.add(t);
  const h = new THREE.Mesh(CYL, hubM);
  h.scale.set(r * 0.42, width * 1.06, r * 0.42); h.rotation.z = Math.PI / 2;
  pivot.add(h);
  for (let i = 0; i < 4; i++) {               // tread blocks, so rolling is readable
    const tb = new THREE.Mesh(BOX, tyreM);
    const a = (i / 4) * Math.PI * 2;
    tb.position.set(0, Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97);
    tb.scale.set(width * 1.12, r * 0.22, r * 0.22);
    tb.rotation.x = a;
    pivot.add(tb);
  }
  g.add(pivot);
  if (!g.userData.wheels) g.userData.wheels = [];
  g.userData.wheels.push({ pivot, r, steerable: !!steerable });
  return pivot;
}

// Tail-light shapes. The twin glowing rings belong to the Drifter alone.
const TAILGEO = {};
function tailGeo(style) {
  if (TAILGEO[style]) return TAILGEO[style];
  TAILGEO.ring = TAILGEO.ring || new THREE.TorusGeometry(0.34, 0.09, 6, 16);
  TAILGEO.bar = TAILGEO.bar || new THREE.BoxGeometry(0.62, 0.22, 0.12);
  TAILGEO.pod = TAILGEO.pod || new THREE.SphereGeometry(0.17, 8, 6);
  TAILGEO.slit = TAILGEO.slit || new THREE.BoxGeometry(0.5, 0.12, 0.1);
  TAILGEO.single = TAILGEO.single || new THREE.BoxGeometry(0.22, 0.16, 0.1);
  TAILGEO.suv = TAILGEO.suv || new THREE.BoxGeometry(0.2, 0.52, 0.12);
  return TAILGEO[style] || TAILGEO.bar;
}

export const VEHICLES = {
  drifter: {
    name: 'THE DRIFTER', tag: 'OFF-ROAD SUV',
    desc: 'Wren\u2019s rebuilt 4x4. Boxed steel, snorkel, roof rack and a spare on the tailgate.',
    maxSpeed: 54, thrust: 46, boost: 92, steer: 1.65, grip: 1, hoverH: 0.26, tailStyle: 'suv',
    armor: 1, cargo: 0, tail: [0.92, 1.72, 2.52], head: [0.78, 1.32, -2.62], flame: [0, 0.62, 2.72],
    gun: { mount: [0, 2.62, 0.45], scale: 0.92, dmg: 1, name: 'ROOF PINTLE' },
    underglow: false,
    build(g) {
      const M = mats();
      const BODY = M.sand, PANEL = M.rust, TRIM = M.dark, STEEL = M.steel, GLASS = M.glass;

      // ---- chassis: bonnet, cabin, rear load bay (three-box 4x4 silhouette) ----
      bx(g, BODY, 0, 1.05, 0, 2.26, 0.7, 5.2);              // main tub
      bx(g, BODY, 0, 1.42, -1.95, 2.1, 0.62, 1.5);          // bonnet
      bx(g, PANEL, 0, 1.78, -2.5, 1.9, 0.3, 0.5, -0.18);    // scuttle / cowl
      bx(g, BODY, 0, 2.0, 0.15, 2.12, 1.1, 2.9);            // cabin
      bx(g, BODY, 0, 1.92, 1.95, 2.12, 0.95, 1.0);          // rear load bay
      bx(g, PANEL, 0, 2.52, 0.3, 1.96, 0.12, 3.9);          // roof skin

      // ---- glazing: windscreen, four side windows, tailgate glass ----
      bx(g, M.glassCrack, 0, 2.08, -1.26, 1.86, 0.92, 0.16, -0.2);   // cracked windscreen
      for (const s2 of [-1, 1]) {
        bx(g, GLASS, s2 * 1.07, 2.08, -0.35, 0.12, 0.78, 1.2);       // front door glass
        bx(g, GLASS, s2 * 1.07, 2.08, 1.05, 0.12, 0.72, 1.1);        // rear door glass
        bx(g, TRIM, s2 * 1.09, 2.08, 0.37, 0.1, 0.84, 0.14);         // B-pillar
      }
      bx(g, GLASS, 0, 2.02, 2.46, 1.8, 0.76, 0.14, 0.12);            // tailgate glass

      // ---- doors: shut lines, handles, mirrors ----
      for (const s2 of [-1, 1]) {
        bx(g, TRIM, s2 * 1.14, 1.3, -0.95, 0.06, 0.95, 0.07);        // front door seam
        bx(g, TRIM, s2 * 1.14, 1.3, 0.38, 0.06, 0.95, 0.07);         // centre seam
        bx(g, TRIM, s2 * 1.14, 1.3, 1.5, 0.06, 0.9, 0.07);           // rear seam
        bx(g, STEEL, s2 * 1.16, 1.5, -0.4, 0.1, 0.1, 0.42);          // front handle
        bx(g, STEEL, s2 * 1.16, 1.5, 0.95, 0.1, 0.1, 0.42);          // rear handle
        bx(g, STEEL, s2 * 1.3, 2.0, -1.5, 0.34, 0.22, 0.12);         // wing mirror
        bx(g, TRIM, s2 * 1.18, 1.62, -1.5, 0.12, 0.08, 0.3);         // mirror arm
        bx(g, PANEL, s2 * 1.2, 0.95, -1.55, 0.2, 0.5, 1.5);          // front fender flare
        bx(g, PANEL, s2 * 1.2, 0.95, 1.75, 0.2, 0.5, 1.5);           // rear fender flare
        bx(g, TRIM, s2 * 1.18, 0.78, 0.1, 0.16, 0.26, 2.6);          // rock slider
      }

      // ---- bumpers: winch bull bar up front, step bar behind ----
      bx(g, STEEL, 0, 1.0, -2.92, 2.34, 0.42, 0.46);                 // front bumper
      for (const s2 of [-1, 1]) bx(g, STEEL, s2 * 0.86, 1.46, -2.86, 0.16, 1.0, 0.16);  // bar uprights
      bx(g, STEEL, 0, 1.86, -2.84, 1.86, 0.16, 0.16);                // bar top rail
      bx(g, TRIM, 0, 1.2, -2.98, 0.6, 0.34, 0.3);                    // winch drum
      bx(g, STEEL, 0, 1.02, 2.92, 2.3, 0.36, 0.42);                  // rear step bumper
      bx(g, PANEL, 0, 0.72, -2.6, 1.6, 0.2, 0.7, 0.26);              // bash plate

      // ---- headlights, fog lamps, roof light bar ----
      for (const s2 of [-1, 1]) {
        bx(g, TRIM, s2 * 0.78, 1.32, -2.72, 0.46, 0.32, 0.14);       // headlamp housing
        bx(g, TRIM, s2 * 0.5, 0.98, -2.94, 0.26, 0.2, 0.12);         // fog lamp
      }
      bx(g, STEEL, 0, 2.72, -1.1, 1.5, 0.16, 0.22);                  // light bar
      for (let i = 0; i < 4; i++)
        bx(g, TRIM, -0.54 + i * 0.36, 2.72, -1.22, 0.26, 0.2, 0.1);  // lamp pods

      // ---- roof rack with strapped cargo, jerry cans, antenna, snorkel ----
      for (const s2 of [-1, 1]) bx(g, STEEL, s2 * 0.92, 2.68, 0.4, 0.1, 0.22, 3.6);     // rails
      for (let i = 0; i < 4; i++) bx(g, STEEL, 0, 2.68, -0.9 + i * 0.86, 1.9, 0.08, 0.1); // crossbars
      bx(g, PANEL, -0.3, 2.86, 0.9, 1.0, 0.34, 1.0);                 // crate
      bx(g, M.olive, 0.6, 2.84, 0.1, 0.5, 0.3, 0.8);                 // rolled tarp
      for (const s2 of [-1, 1]) bx(g, M.olive, s2 * 0.62, 2.86, 1.7, 0.34, 0.36, 0.5);  // jerry cans
      bx(g, STEEL, 1.12, 2.3, -2.0, 0.16, 1.5, 0.16);                // snorkel riser
      bx(g, STEEL, 1.12, 3.0, -1.84, 0.16, 0.16, 0.5);               // snorkel head
      bx(g, TRIM, -1.1, 2.6, -1.9, 0.05, 1.3, 0.05, 0.12);           // whip antenna

      // ---- spare wheel on the tailgate ----
      const spare = new THREE.Mesh(CYL, M.tyre);
      spare.scale.set(0.82, 0.3, 0.82);
      spare.rotation.set(Math.PI / 2, 0, 0);
      spare.position.set(0.12, 1.76, 3.12);
      spare.castShadow = true; g.add(spare);
      const spareHub = new THREE.Mesh(CYL, M.hub);
      spareHub.scale.set(0.36, 0.32, 0.36);
      spareHub.rotation.set(Math.PI / 2, 0, 0);
      spareHub.position.set(0.12, 1.76, 3.14); g.add(spareHub);
      bx(g, STEEL, 0.12, 1.76, 2.98, 0.14, 0.14, 0.3);               // spare carrier arm

      // ---- exhaust ----
      bx(g, STEEL, -0.8, 0.72, 2.8, 0.14, 0.14, 0.5);

      // ---- four black rubber tyres on rims; front pair steers ----
      for (const sz of [-1.72, 1.82]) for (const sx of [-1, 1])
        wheel(g, sx * 1.16, 0.78, sz, 0.78, 0.4, M.tyre, M.hub, sz < 0);
    },
  },

  pickup: {
    name: 'DESERT PICKUP', tag: 'HAULER',
    desc: 'Rusted flatbed on leaf springs. Slower, tougher, and the bed carries more.',
    maxSpeed: 46, thrust: 40, boost: 70, steer: 1.45, grip: 1.15, hoverH: 0.22, tailStyle: 'bar',
    armor: 0.78, cargo: 40, tail: [0.85, 1.25, 2.9], head: [0.78, 1.25, -2.95], flame: null,
    gun: { mount: [0, 1.85, 1.5], scale: 1.1, dmg: 1.25, name: 'BED-MOUNTED MG' },
    build(g) {
      const M = mats();
      bx(g, M.rust, 0, 1.35, -0.2, 2.5, 0.9, 5.8);              // chassis
      bx(g, M.rust, 0, 2.15, -1.5, 2.35, 0.85, 2.2);            // cab
      bx(g, M.glassCrack, 0, 2.3, -2.55, 2.0, 0.75, 0.2, 0.18); // cracked windscreen
      bx(g, M.glass, 0, 2.3, -0.45, 1.9, 0.7, 0.18);            // rear glass
      for (const s of [-1, 1])                                   // side windows
        bx(g, M.glass, s * 1.19, 2.3, -1.5, 0.14, 0.7, 1.6);
      bx(g, M.rust, 0, 1.75, -2.9, 2.3, 0.5, 0.3, 0.1);          // dented wing
      bx(g, M.dark, 0, 1.5, 1.6, 2.5, 0.12, 3.0);               // bed floor
      for (const s of [-1, 1]) bx(g, M.rust, s * 1.2, 1.95, 1.6, 0.14, 0.95, 3.0);  // bed sides
      bx(g, M.rust, 0, 1.95, 3.1, 2.45, 0.95, 0.14);            // tailgate
      bx(g, M.steel, 0, 1.15, -3.1, 2.7, 0.45, 0.4);            // reinforced bumper
      for (const s of [-1, 1]) bx(g, M.steel, s * 1.0, 1.55, -3.0, 0.22, 1.1, 0.22);
      bx(g, M.sand, 0, 2.75, -1.5, 1.5, 0.35, 1.6);             // roof rack
      for (let i = 0; i < 3; i++) bx(g, M.dark, -0.7 + i * 0.7, 1.9, 2.0, 0.55, 0.7, 0.55); // crates
      for (const sz of [-1.8, 1.9]) for (const sx of [-1, 1])
        wheel(g, sx * 1.35, 0.95, sz, 0.95, 0.45, M.tyre, M.hub, sz < 0);
    },
  },

  buggy: {
    name: 'DUNE BUGGY', tag: 'SCOUT',
    desc: 'Exposed tube frame, huge tyres, no bodywork worth the name. Fast and fragile.',
    maxSpeed: 62, thrust: 54, boost: 104, steer: 2.05, grip: 0.82, hoverH: 0.2, tailStyle: 'pod',
    armor: 1.45, cargo: -20, tail: [0.6, 1.0, 1.9], head: [0.55, 1.05, -2.1], flame: null,
    rider: { hips: [0, 1.65, 0.15], lean: 0.3, grip: [0.22, 1.93, -0.62], foot: [0.22, 1.22, -0.5] },
    build(g) {
      const M = mats();
      bx(g, M.sand, 0, 0.95, 0, 1.5, 0.35, 3.6);                // floor pan
      bx(g, M.dark, 0, 1.3, 0.1, 1.1, 0.45, 1.0);               // seat
      bx(g, M.dark, 0, 1.7, -0.42, 0.08, 0.08, 0.6, 0.55);      // steering column
      const swh = new THREE.Group();                            // steering wheel rim
      swh.position.set(0, 1.93, -0.62); swh.rotation.x = -0.5; g.add(swh);
      bx(swh, M.dark, 0, 0.22, 0, 0.5, 0.05, 0.05); bx(swh, M.dark, 0, -0.22, 0, 0.5, 0.05, 0.05);
      bx(swh, M.dark, 0.22, 0, 0, 0.05, 0.44, 0.05); bx(swh, M.dark, -0.22, 0, 0, 0.05, 0.44, 0.05);
      // tube roll cage
      for (const s of [-1, 1]) {
        bx(g, M.rust, s * 0.8, 1.9, 0.2, 0.12, 1.7, 0.12);
        bx(g, M.rust, s * 0.8, 1.9, -1.3, 0.12, 1.4, 0.12, 0.35);
        bx(g, M.rust, s * 0.8, 2.6, -0.6, 0.12, 0.12, 2.0, 0.3);
      }
      bx(g, M.rust, 0, 2.72, 0.2, 1.7, 0.12, 0.12);
      bx(g, M.rust, 0, 2.25, -1.75, 1.6, 0.12, 0.12);
      bx(g, M.steel, 0, 0.85, -2.1, 1.7, 0.3, 0.35);            // nose bar
      bx(g, M.rust, 0, 1.5, 1.75, 0.9, 0.55, 0.7);              // engine block
      for (const s of [-1, 1]) bx(g, M.steel, s * 0.35, 2.0, 2.0, 0.14, 0.9, 0.14, -0.3); // stacks
      for (const sz of [-1.5, 1.6]) for (const sx of [-1, 1])
        wheel(g, sx * 1.25, 0.9, sz, 0.9, 0.5, M.tyre, M.hub, sz < 0);
    },
  },

  truck: {
    name: 'ARMORED TRUCK', tag: 'TANK',
    desc: 'Plate over everything, slit windows, six wheels. Slow, heavy, hard to kill.',
    maxSpeed: 38, thrust: 34, boost: 58, steer: 1.12, grip: 1.35, hoverH: 0.26, tailStyle: 'slit',
    armor: 0.48, cargo: 80, tail: [1.0, 1.5, 4.0], head: [0.95, 1.6, -3.85], flame: null,
    gun: { mount: [0, 3.5, -0.4], scale: 1.25, dmg: 1.5, name: 'CUPOLA HMG' },
    build(g) {
      const M = mats();
      bx(g, M.olive, 0, 1.9, 0, 3.0, 1.5, 8.0);                 // hull
      bx(g, M.olive, 0, 3.0, -2.2, 2.9, 0.9, 2.6);              // cab box
      bx(g, M.dark, 0, 3.1, -3.5, 2.2, 0.35, 0.25, 0.1);        // vision slit
      for (const s of [-1, 1]) bx(g, M.steel, s * 1.55, 2.2, -0.4, 0.22, 1.5, 5.6);  // side plate
      bx(g, M.steel, 0, 1.55, -4.1, 3.2, 1.1, 0.5);             // ram plate
      for (let i = 0; i < 4; i++) bx(g, M.steel, -1.2 + i * 0.8, 2.1, -4.3, 0.3, 1.8, 0.3, 0, 0, 0.1);
      bx(g, M.olive, 0, 3.35, 1.6, 2.2, 0.8, 2.4);              // cargo box
      for (const s of [-1, 1]) bx(g, M.rust, s * 1.2, 3.1, 3.4, 0.7, 1.0, 0.7);      // drums
      bx(g, M.steel, 0, 3.9, -1.0, 0.5, 0.5, 0.5);              // cupola
      for (const sz of [-2.6, 0.2, 2.9]) for (const sx of [-1, 1])
        wheel(g, sx * 1.6, 1.1, sz, 1.1, 0.6, M.tyre, M.steel, sz < -1);
    },
  },

  bike: {
    name: 'SCRAP MOTORCYCLE', tag: 'RUNNER',
    desc: 'A frame, a tank and two wheels. Fastest thing in the waste and the least forgiving.',
    maxSpeed: 70, thrust: 60, boost: 118, steer: 2.4, grip: 0.9, hoverH: 0.16, tailStyle: 'single',
    armor: 1.85, cargo: -50, tail: [0.12, 0.85, 1.25], head: [0.1, 0.95, -1.35], flame: null,
    // Open frame: nothing hides the rider, so Kai is shown seated. All points are
    // chassis-local; grip/foot are the LEFT-hand/foot x, mirrored for the right.
    rider: { hips: [0, 1.46, -0.1], lean: 1.1, grip: [0.32, 1.55, -1.02], foot: [0.3, 0.8, 0.05] },
    build(g) {
      const M = mats();
      bx(g, M.rust, 0, 0.95, 0, 0.3, 0.3, 2.6);                 // spine
      bx(g, M.sand, 0, 1.25, -0.72, 0.4, 0.5, 0.95);            // tank (forward, so the rider sits behind it)
      bx(g, M.dark, 0, 1.2, 0.3, 0.45, 0.25, 1.0);              // seat
      bx(g, M.steel, 0, 1.15, -1.25, 0.14, 0.9, 0.14, 0.4);     // forks
      bx(g, M.rust, 0, 1.55, -1.02, 0.72, 0.1, 0.1);            // bars (over the fork top)
      for (const s of [-1, 1]) bx(g, M.steel, s * 0.3, 0.72, 0.05, 0.2, 0.05, 0.3);   // foot pegs
      bx(g, M.steel, 0, 0.75, 0.6, 0.22, 0.3, 1.2);             // engine
      bx(g, M.rust, 0.22, 0.95, 1.2, 0.12, 0.12, 1.1, 0.2);     // pipe
      bx(g, M.dark, 0, 1.45, 1.1, 0.5, 0.45, 0.5);              // pannier
      wheel(g, 0, 0.78, -1.45, 0.78, 0.26, M.tyre, M.hub, true);
      wheel(g, 0, 0.78, 1.25, 0.78, 0.3, M.tyre, M.hub);
    },
  },
};

export const VEHICLE_IDS = Object.keys(VEHICLES);

// ------------------------------------------------------------
// THE DRIFTER (the physics body; chassis is swappable)
// ------------------------------------------------------------
export class Drifter {
  constructor(scene, world, pools) {
    this.world = world;
    this.pools = pools;
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.slip = 0;
    this.bob = 0;
    this.stalled = false;
    this.headlightsOn = true;
    this.odometer = 0;
    this.airborne = false;
    this.yVel = 0;

    // ---- persistent rig: lights and flame survive a chassis change ----
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a18 });
    const ring = new THREE.TorusGeometry(0.34, 0.09, 6, 16);
    this.tails = [];
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(ring, this.tailMat);
      this.group.add(r); this.tails.push(r);
    }
    this.tailLight = new THREE.PointLight(0xff2a18, 2.2, 22);
    this.group.add(this.tailLight);

    this.underGlow = new THREE.PointLight(0x3aa8ff, 1.6, 13);
    this.underGlow.position.set(0, -0.15, 0); this.group.add(this.underGlow);

    this.headlight = new THREE.SpotLight(0xffe0b0, 0, 150, 0.52, 0.45, 1.2);
    this.headlight.position.set(0, 0.85, -2.2);
    this.headTarget = new THREE.Object3D();
    this.headTarget.position.set(0, -0.3, -32);
    this.group.add(this.headlight, this.headTarget);
    this.headGlow = [];
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xffe0b0 }));
      h.visible = false;
      this.group.add(h); this.headGlow.push(h);
    }
    this.headlight.target = this.headTarget;

    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.9, 7),
      new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9 }));
    this.flame.rotation.x = -Math.PI / 2;
    this.flame.visible = false;
    this.group.add(this.flame);

    scene.add(this.group);
    this.setVehicle('drifter');
  }

  // swap the chassis; the physics body and every external reference stay put
  setVehicle(id) {
    const spec = VEHICLES[id] || VEHICLES.drifter;
    this.vehicleId = VEHICLES[id] ? id : 'drifter';
    this.spec = spec;
    this.hoverH = spec.hoverH;

    while (this.bodyGroup.children.length) {
      const c = this.bodyGroup.children.pop();
      this.bodyGroup.remove(c);
    }
    this.bodyGroup.userData.wheels = [];
    spec.build(this.bodyGroup);
    this.wheels = this.bodyGroup.userData.wheels || [];
    this.wheelSpin = 0;
    this.steerVis = 0;

    const [tx, ty, tz] = spec.tail;
    const geo = tailGeo(spec.tailStyle || 'bar');
    this.tails.forEach((t, i) => {
      t.geometry = geo;                           // each chassis gets its own lamp shape
      t.position.set((i ? 1 : -1) * tx, ty, tz);
      t.visible = tx > 0.2;                       // the bike runs a single lamp
      t.rotation.set(0, 0, 0);
    });
    if (tx <= 0.2) { this.tails[0].visible = true; this.tails[0].position.set(0, ty, tz); }
    this.tailLight.position.set(0, ty, tz + 0.3);
    const [hx, hy, hz] = spec.head;
    this.headGlow.forEach((h, i) => h.position.set((i ? 1 : -1) * hx, hy, hz));
    this.headlight.position.set(0, hy + 0.2, hz + 0.9);
    this.underGlow.visible = !!spec.underglow;
    if (spec.flame) { this.flame.visible = false; this.flame.position.set(...spec.flame); }
    this.flameAllowed = !!spec.flame;

    // the gun rides on the chassis group, so it swaps with it and inherits
    // every body roll and pitch for free
    this.turret = spec.gun ? new Turret(spec.gun) : null;
    if (this.turret) this.bodyGroup.add(this.turret.group);
    return spec;
  }

  reset(x, z, heading) {
    this.pos.set(x, this.world.getHeight(x, z) + this.hoverH, z);
    this.vel.set(0, 0, 0);
    this.heading = heading === undefined ? 0 : heading;
    this.speed = 0; this.yVel = 0; this.stalled = false;
    // keep the mesh with the logical position, even before the first update
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.heading, 0);
  }

  forward() { return new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }

  // mods: { maxSpeed, grip, boostMul, nitro }
  update(dt, input, mods = {}) {
    const w = this.world;
    const fwd = this.forward();
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);

    const boosting = !!input.boost && !this.stalled && input.boostAllowed !== false;
    const sp2 = this.spec;
    const maxSpeed = (mods.maxSpeed || sp2.maxSpeed) * (boosting ? 1.55 : 1);
    const thrust = this.stalled ? 0 : (input.throttle || 0) * (boosting ? sp2.boost : sp2.thrust);

    // steering authority grows with speed, then tapers
    const sp = this.vel.length();
    const steerAuth = clamp(sp / 14, 0, 1) * (1.5 - clamp(sp / 150, 0, 0.55));
    this.heading += (input.steer || 0) * this.spec.steer * steerAuth * dt * (this.hazQuick ? 0.6 : 1);

    this.vel.addScaledVector(fwd, thrust * dt);

    // split into forward / lateral for drift
    let f = this.vel.dot(fwd), s = this.vel.dot(side);
    const grip = (mods.grip || 1) * this.spec.grip * (input.handbrake ? 0.25 : 1)
      * (this.hazQuick ? 0.5 : 1) * (this.stormGrip || 1);
    f *= 1 - 0.55 * dt;
    s *= 1 - clamp(5.2 * grip * dt, 0, 0.95);
    if (input.throttle < 0 && f > 0) f -= 34 * dt;        // braking
    this.slip = Math.abs(s);
    this.vel.copy(fwd).multiplyScalar(f).addScaledVector(side, s);
    if (this.vel.length() > maxSpeed) this.vel.setLength(maxSpeed);
    this.speed = this.vel.length();
    if (this.hazQuick) this.vel.multiplyScalar(1 - 1.1 * dt);

    // move
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const bound = 980;
    this.pos.x = clamp(nx, -bound, bound);
    this.pos.z = clamp(nz, -bound, bound);
    this.odometer += this.speed * dt;

    // ---- collisions ----
    let impact = 0;
    for (const c of w.queryColliders(this.pos.x, this.pos.z)) {
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + 1.6;
      if (d < min && d > 0.001) {
        const push = (min - d);
        this.pos.x += (dx / d) * push; this.pos.z += (dz / d) * push;
        const vn = this.vel.x * (dx / d) + this.vel.z * (dz / d);
        if (vn < 0) {
          impact = Math.max(impact, -vn);
          this.vel.x -= (dx / d) * vn * 1.4;
          this.vel.z -= (dz / d) * vn * 1.4;
        }
      }
    }

    // ---- hover height + air time ----
    const ground = w.getHeight(this.pos.x, this.pos.z) + this.hoverH;
    this.bob += dt * (2.4 + this.speed * 0.05);
    const bobY = Math.sin(this.bob) * (this.spec.underglow ? 0.09 : 0.02);
    const target = ground + bobY;
    if (this.pos.y > target + 0.9) {              // launched off a dune
      this.airborne = true;
      this.yVel -= 26 * dt;
      this.pos.y += this.yVel * dt;
      if (this.pos.y <= target) { this.pos.y = target; this.landed = this.yVel < -7; this.yVel = 0; this.airborne = false; }
      else this.landed = false;
    } else {
      const rise = target - this.pos.y;
      if (rise > 0.5) this.yVel = Math.max(this.yVel, Math.min(14, rise * 7));
      this.pos.y += (target - this.pos.y) * Math.min(1, dt * 9) + this.yVel * dt * 0.1;
      this.yVel *= 0.9;
      this.landed = false;
      this.airborne = false;
    }

    // ---- orientation ----
    const sl = w.slopeAt(this.pos.x, this.pos.z, 3.2);
    const pitch = clamp(sl.dx * -Math.sin(this.heading) + sl.dz * -Math.cos(this.heading), -0.5, 0.5);
    const rollSlope = clamp(-sl.dx * Math.cos(this.heading) + sl.dz * Math.sin(this.heading), -0.5, 0.5);
    const bank = clamp(-(input.steer || 0) * 0.22 * clamp(this.speed / 30, 0, 1) - s * 0.012, -0.4, 0.4);
    const brakeDip = input.throttle < 0 ? 0.06 : (boosting ? -0.05 : 0);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    this.group.rotation.x += ((pitch * 0.7 + brakeDip) - this.group.rotation.x) * Math.min(1, dt * 6);
    this.group.rotation.z += ((rollSlope * 0.5 + bank) - this.group.rotation.z) * Math.min(1, dt * 6);

    // ---- visuals ----
    this.flame.visible = boosting && this.flameAllowed;
    if (boosting) {
      this.flame.scale.set(1, 1 + Math.random() * 0.6, 1);
      this.flame.material.color.setHSL(0.54 + Math.random() * 0.06, 1, 0.6);
    }
    // wheels roll with ground speed and the front pair steers
    if (this.wheels && this.wheels.length) {
      const dir = this.vel.dot(fwd) >= 0 ? 1 : -1;
      this.steerVis += (((input.steer || 0) * -0.44) - this.steerVis) * Math.min(1, dt * 9);
      for (const wl of this.wheels) {
        this.wheelSpin = 0;                      // per-wheel below; keep the field defined
        // Rolling forward (the car travels along -Z) must carry the contact
        // patch backwards, towards +Z, which is a NEGATIVE rotation about X.
        wl.pivot.rotation.x -= (this.speed * dir * dt) / Math.max(0.3, wl.r);
        if (wl.steerable) wl.pivot.rotation.y = this.steerVis;
        else wl.pivot.rotation.y = 0;            // rear axles never steer
      }
    }

    const braking = input.throttle < 0;
    this.tailMat.color.setHex(braking ? 0xff6a4a : 0xff2a18);
    this.tailLight.intensity = ((braking ? 4.2 : 2.0) + Math.sin(this.bob * 2) * 0.15)
      * (this.spec.underglow ? 1 : 0.55);
    this.underGlow.intensity = 1.2 + clamp(this.speed / 50, 0, 1) * 1.2;

    const lightsWanted = this.headlightsOn && (this.nightFactor > 0.25 || this.stormDark);
    this.headlight.intensity += ((lightsWanted ? 320 : 0) - this.headlight.intensity) * Math.min(1, dt * 7);
    this.headGlow.forEach((h) => { h.visible = lightsWanted; });

    // dust trail
    if (this.pools.dust && !this.airborne && this.speed > 4) {
      const n = this.speed > 28 ? 3 : 1;
      const back = fwd.clone().multiplyScalar(-2.6);
      for (let i = 0; i < n; i++) {
        const p = this.pos.clone().add(back).add(side.clone().multiplyScalar((Math.random() - 0.5) * 2.2));
        p.y -= 0.9;
        const v = new THREE.Vector3(
          -this.vel.x * 0.12 + (Math.random() - 0.5) * 3,
          1.2 + Math.random() * 1.6,
          -this.vel.z * 0.12 + (Math.random() - 0.5) * 3);
        const k = 0.45 + clamp(this.speed / 50, 0, 1) * 0.5;
        this.pools.dust.spawn(p, v, 0.7 + Math.random() * 0.7, { r: 0.5 * k, g: 0.34 * k, b: 0.18 * k }, 1.6);
      }
    }
    // skid smoke when drifting hard
    if (this.pools.dust && this.slip > 7 && this.speed > 12)
      this.pools.dust.burst(this.pos.clone().setY(this.pos.y - 1), 2, 4, 0.7, { r: 0.5, g: 0.42, b: 0.34 });

    // damage smoke / fire driven by hullPct (set by main)
    if (this.pools.smoke && this.hullPct !== undefined) {
      if (this.hullPct < 50 && Math.random() < 0.6) {
        const p = this.pos.clone().add(fwd.clone().multiplyScalar(1.2));
        this.pools.smoke.spawn(p, new THREE.Vector3((Math.random() - 0.5) * 2, 3 + Math.random() * 2, (Math.random() - 0.5) * 2),
          1.3, { r: 0.24, g: 0.2, b: 0.18 }, 0.8);
      }
      if (this.hullPct < 20 && Math.random() < 0.8) {
        const p = this.pos.clone().add(fwd.clone().multiplyScalar(1.4));
        this.pools.sparks.spawn(p, new THREE.Vector3((Math.random() - 0.5) * 3, 4 + Math.random() * 3, (Math.random() - 0.5) * 3),
          0.5, { r: 1, g: 0.45, b: 0.1 }, 0.6);
      }
    }
    if (impact > 6 && this.pools.sparks)
      this.pools.sparks.burst(this.pos.clone(), 10, 9, 0.4, { r: 1, g: 0.7, b: 0.25 });

    return { impact, boosting, speed: this.speed, slip: this.slip, landed: this.landed };
  }
}

// ------------------------------------------------------------
// RUST SAINTS BUGGY
// ------------------------------------------------------------
// ============================================================
// Turret - a pintle-mounted machine gun bolted to a chassis.
// Built from the same bx()/mats() parts kit as the vehicles, so it weathers
// and lights exactly like the rest of the truck. Yaw turns the whole pintle,
// pitch only the cradle, so the ammo box and the mount stay level.
// ============================================================
export class Turret {
  constructor(spec) {
    const M = mats();
    const sc = spec.scale || 1;
    this.spec = spec;
    this.group = new THREE.Group();
    this.group.position.set(...spec.mount);
    this.group.scale.setScalar(sc);

    // ring mount bolted to the roof / bed
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 6, 16), M.steel);
    ring.rotation.x = Math.PI / 2; this.group.add(ring);

    // the yawing pintle post
    this.yawPart = new THREE.Group(); this.group.add(this.yawPart);
    bx(this.yawPart, M.steel, 0, 0.2, 0, 0.16, 0.42, 0.16);      // post
    bx(this.yawPart, M.dark, 0, 0.42, 0.34, 0.34, 0.3, 0.42);    // ammo can
    bx(this.yawPart, M.trim, 0, 0.6, 0.34, 0.3, 0.06, 0.38);     // can lid

    // the pitching cradle: receiver, barrel, jacket, sights, grips
    this.pitchPart = new THREE.Group();
    this.pitchPart.position.y = 0.46; this.yawPart.add(this.pitchPart);
    bx(this.pitchPart, M.dark, 0, 0, 0.1, 0.22, 0.24, 0.92);     // receiver
    bx(this.pitchPart, M.trim, 0, 0.1, 0.52, 0.16, 0.1, 0.3);    // top cover
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.5, 8), M.steel);
    barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.95;
    this.pitchPart.add(barrel);
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8), M.dark);
    jacket.rotation.x = Math.PI / 2; jacket.position.z = -0.52;
    this.pitchPart.add(jacket);
    bx(this.pitchPart, M.steel, 0, 0.16, -0.26, 0.05, 0.14, 0.05);   // front sight
    bx(this.pitchPart, M.steel, 0, 0.17, 0.46, 0.12, 0.12, 0.04);    // rear sight
    for (const sx of [-1, 1])                                        // spade grips
      bx(this.pitchPart, M.tyre, sx * 0.17, -0.06, 0.62, 0.06, 0.3, 0.06);
    bx(this.pitchPart, M.steel, 0, -0.2, -0.3, 0.06, 0.34, 0.06);    // bipod stub

    // muzzle: an empty marker for the flash, plus the flash sprite itself
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.z = -1.72; this.pitchPart.add(this.muzzle);
    this.flash = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd48a, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flash.rotation.x = -Math.PI / 2;
    this.flash.position.z = -0.42; this.flash.visible = false;
    this.muzzle.add(this.flash);
    this.flashLight = new THREE.PointLight(0xffc070, 0, 26);
    this.muzzle.add(this.flashLight);

    this.yaw = 0; this.pitch = 0; this.flashT = 0; this.recoil = 0;
  }

  // aim is given in vehicle-local radians so the turret swings with the truck
  aim(yaw, pitch, dt) {
    const lerp = Math.min(1, dt * 7);
    let d = yaw - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * lerp;
    this.pitch += (clamp(pitch, -0.32, 0.5) - this.pitch) * lerp;
    this.yawPart.rotation.y = this.yaw;
    this.pitchPart.rotation.x = this.pitch;
  }

  fired() { this.flashT = 0.055; this.recoil = 0.1; }

  update(dt) {
    this.flashT = Math.max(0, this.flashT - dt);
    this.recoil = Math.max(0, this.recoil - dt * 0.9);
    const on = this.flashT > 0;
    this.flash.visible = on;
    if (on) {
      this.flash.rotation.z = Math.random() * 6.28;
      this.flash.scale.setScalar(0.8 + Math.random() * 0.7);
    }
    this.flashLight.intensity = on ? 9 : 0;
    this.pitchPart.position.z = this.recoil * 1.6;      // kick back into the cradle
  }

  // world-space muzzle point and the direction the barrel is actually pointing
  muzzleWorld(outPos, outDir) {
    this.muzzle.getWorldPosition(outPos);
    this.muzzle.getWorldDirection(outDir);
    outDir.multiplyScalar(-1);                          // -Z is down the barrel
    return outPos;
  }
}

export class Raider {
  constructor(scene, world, x, z) {
    this.world = world;
    this.pos = new THREE.Vector3(x, world.getHeight(x, z) + 1.1, z);
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.hp = 2;
    this.armor = 11;              // rounds it takes before the engine block goes
    this.maxArmor = 11;
    this.dead = false;
    this.disabled = false;
    this.disabledT = 0;
    this.rammedAt = 0;

    const g = this.group = new THREE.Group();
    const rust = new THREE.MeshStandardMaterial({ color: 0x5e2f1c, roughness: 0.85, metalness: 0.45, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.9, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.2, 4.6), rust);
    body.position.y = 1.0; body.castShadow = true; g.add(body);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 2.2), dark);
    cage.position.set(0, 1.9, 0.4); g.add(cage);
    const ram = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 0.5), dark);
    ram.position.set(0, 0.8, -2.5); g.add(ram);
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.5, 5), dark);
      sp.position.set(-1.1 + i * 0.55, 0.85, -3.2); sp.rotation.x = -Math.PI / 2; g.add(sp);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 8), dark);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(sx * 1.35, 0.72, sz * 1.6); g.add(wh);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff3a10 }));
    lamp.position.set(0, 1.5, -2.4); g.add(lamp);
    this.lamp = new THREE.PointLight(0xff3a10, 3, 36);
    this.lamp.position.set(0, 1.5, -2.6); g.add(this.lamp);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x8a1a10, side: THREE.DoubleSide }));
    flag.position.set(0, 3.0, 1.6); g.add(flag);
    scene.add(g);
  }

  update(dt, target, agro) {
    if (this.dead) return 0;
    const w = this.world;
    if (this.disabled) {
      // dead engine: it rolls to a stop, nose down, lamp out
      this.disabledT += dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      const gy0 = w.getHeight(this.pos.x, this.pos.z) + 1.0;
      this.pos.y += (gy0 - this.pos.y) * Math.min(1, dt * 8);
      this.group.position.copy(this.pos);
      this.group.rotation.z = Math.min(0.22, this.disabledT * 0.12);
      this.lamp.intensity = 0;
      return Math.hypot(target.x - this.pos.x, target.z - this.pos.z);
    }
    const to = new THREE.Vector3(target.x - this.pos.x, 0, target.z - this.pos.z);
    const dist = to.length();
    to.normalize();
    const want = Math.atan2(-to.x, -to.z);
    let d = want - this.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.heading += clamp(d, -1.8 * dt, 1.8 * dt);
    const fwd = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    const sp = (agro ? 44 : 20) * (dist > 140 ? 1.25 : 1);
    this.vel.lerp(fwd.multiplyScalar(sp), Math.min(1, dt * 1.3));
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // shove off props so they do not sink into rocks
    for (const c of w.queryColliders(this.pos.x, this.pos.z)) {
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const dd = Math.hypot(dx, dz), min = c.r + 1.8;
      if (dd < min && dd > 0.01) {
        this.pos.x += (dx / dd) * (min - dd); this.pos.z += (dz / dd) * (min - dd);
        this.vel.multiplyScalar(0.6);
      }
    }
    const gy = w.getHeight(this.pos.x, this.pos.z) + 1.0;
    this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 8);
    const sl = w.slopeAt(this.pos.x, this.pos.z, 3);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
    this.group.rotation.x = clamp(sl.dx * -Math.sin(this.heading) + sl.dz * -Math.cos(this.heading), -0.4, 0.4) * 0.7;
    this.lamp.intensity = 2.6 + Math.sin(performance.now() * 0.006) * 0.6;
    return dist;
  }

  // returns true when this round was the one that killed it
  takeHit(dmg, pools) {
    if (this.dead || this.disabled) return false;
    this.armor -= dmg;
    if (pools && pools.sparks)
      pools.sparks.burst(this.pos.clone().setY(this.pos.y + 1.2), 7, 9, 0.35,
        { r: 1, g: 0.72, b: 0.3 }, 1.2);
    if (this.armor > 0) return false;
    this.disable(pools);
    return true;
  }

  disable(pools) {
    if (this.dead || this.disabled) return;
    this.disabled = true;
    this.disabledT = 0;
    this.lamp.intensity = 0;
    if (pools && pools.smoke)
      pools.smoke.burst(this.pos.clone().setY(this.pos.y + 1.4), 20, 5, 2.6,
        { r: 0.26, g: 0.24, b: 0.23 }, 1.6);
    if (pools && pools.sparks)
      pools.sparks.burst(this.pos.clone().setY(this.pos.y + 1.2), 24, 13, 0.8,
        { r: 1, g: 0.5, b: 0.14 }, 1.3);
  }

  explode(pools, scene) {
    if (this.dead) return;
    this.dead = true;
    if (pools && pools.sparks) {
      pools.sparks.burst(this.pos.clone().setY(this.pos.y + 1), 46, 20, 1.1, { r: 1, g: 0.55, b: 0.15 }, 1.4);
      pools.smoke.burst(this.pos.clone().setY(this.pos.y + 1), 26, 7, 2.2, { r: 0.3, g: 0.26, b: 0.24 }, 1.6);
    }
    scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose?.(); } });
  }
}
