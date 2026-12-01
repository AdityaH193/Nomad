// ============================================================
// character.js - KAI ROOK on foot.
// Built from the same primitive vocabulary as the vehicles, animated
// procedurally: one phase accumulator drives the whole walk cycle, so
// there are no animation clips to load and nothing to go out of sync.
// ============================================================
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BOX = new THREE.BoxGeometry(1, 1, 1);

export const KAI = {
  walkSpeed: 7.5,
  runSpeed: 15,
  turnRate: 3.4,
  accel: 26,
};

export class Kai {
  constructor(scene, world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.speed = 0;
    this.phase = 0;
    this.height = 1.05;              // eye-ish offset used by the camera

    const g = this.group = new THREE.Group();
    const M = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r === undefined ? 0.95 : r, flatShading: true });
    const coat = M(0x6b4a33);        // dust-caked canvas coat
    const shirt = M(0x8a6a4a);
    const trouser = M(0x4a4136);
    const boot = M(0x2a211c, 0.8);
    const skin = M(0xa8805c);
    const pack = M(0x5a4a35);
    const strap = M(0x3a2f24);
    const metal = new THREE.MeshStandardMaterial({ color: 0x7a7066, roughness: 0.5, metalness: 0.6, flatShading: true });

    const bx = (parent, m, x, y, z, w, h, d) => {
      const o = new THREE.Mesh(BOX, m);
      o.position.set(x, y, z); o.scale.set(w, h, d);
      o.castShadow = true; parent.add(o); return o;
    };

    // ---- torso, head, pack ----
    this.torso = new THREE.Group();
    this.torso.position.y = 1.18;
    g.add(this.torso);
    bx(this.torso, coat, 0, 0, 0, 0.52, 0.66, 0.3);            // chest
    bx(this.torso, shirt, 0, -0.34, 0, 0.44, 0.16, 0.26);      // waist
    bx(this.torso, coat, 0, -0.5, 0.02, 0.5, 0.3, 0.32);       // coat skirt
    bx(this.torso, strap, 0, 0.06, 0.17, 0.46, 0.1, 0.04);     // chest strap
    bx(this.torso, pack, 0, 0.02, -0.26, 0.42, 0.52, 0.22);    // backpack
    bx(this.torso, strap, 0, 0.3, -0.26, 0.44, 0.08, 0.24);    // pack lid
    bx(this.torso, metal, 0.2, -0.1, -0.3, 0.12, 0.2, 0.1);    // canteen
    bx(this.torso, metal, -0.24, 0.0, 0.1, 0.07, 0.3, 0.07);   // tool on the belt

    this.head = new THREE.Group();
    this.head.position.y = 0.52;
    this.torso.add(this.head);
    bx(this.head, skin, 0, 0, 0, 0.26, 0.3, 0.26);
    bx(this.head, coat, 0, 0.15, -0.02, 0.3, 0.1, 0.3);        // cap
    bx(this.head, coat, 0, 0.12, 0.16, 0.26, 0.05, 0.1);       // peak
    bx(this.head, strap, 0, -0.08, 0.12, 0.2, 0.12, 0.06);     // dust scarf

    // ---- limbs: each on its own pivot so the walk cycle is a rotation ----
    const limb = (x, y, parent) => {
      const p = new THREE.Group();
      p.position.set(x, y, 0);
      parent.add(p);
      return p;
    };
    this.armL = limb(-0.34, 0.2, this.torso);
    this.armR = limb(0.34, 0.2, this.torso);
    for (const [a, m] of [[this.armL, coat], [this.armR, coat]]) {
      bx(a, m, 0, -0.22, 0, 0.17, 0.46, 0.17);
      bx(a, skin, 0, -0.5, 0, 0.14, 0.14, 0.14);
    }
    this.legL = limb(-0.15, 0.68, g);
    this.legR = limb(0.15, 0.68, g);
    for (const l of [this.legL, this.legR]) {
      bx(l, trouser, 0, -0.3, 0, 0.21, 0.62, 0.21);
      bx(l, boot, 0, -0.66, 0.03, 0.23, 0.18, 0.3);
    }

    this.primitive = [this.torso, this.legL, this.legR];
    this.rig = null;
    this.model = null;
    this.mixer = null;
    this.stabbing = false;

    g.visible = false;
    scene.add(g);
  }

  // ------------------------------------------------------------
  // Optional Mixamo body. The FBX in /doubts carries a rigged, skinned
  // character plus ONE clip (a dagger stab), so the mesh and skeleton are
  // used for Kai and the stab is bound as its own action. Locomotion stays
  // procedural and drives the real bones - the stab clip is never used for
  // walking or running. If the file is missing the primitive body remains.
  async loadModel(url) {
    try {
      const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
      const obj = await new FBXLoader().loadAsync(url);

      let skin = null;
      obj.traverse((o) => { if (o.isSkinnedMesh && !skin) skin = o; });
      if (!skin) throw new Error('no skinned mesh in file');

      // scale the rig to Kai's established height (~1.8 world units)
      const box = new THREE.Box3().setFromObject(obj);
      const h = box.max.y - box.min.y;
      const k = h > 0.01 ? 1.82 / h : 1;
      obj.scale.setScalar(k);
      obj.position.y = -box.min.y * k;
      obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });

      // dust the character down so it sits in this palette
      const tint = (m) => {
        if (!m) return;
        if (m.color) m.color.lerp(new THREE.Color(0x9a8464), 0.35);
        m.roughness = 0.95; m.metalness = 0.05;
      };
      obj.traverse((o) => {
        if (!o.isMesh) return;
        Array.isArray(o.material) ? o.material.forEach(tint) : tint(o.material);
      });

      // map the bones the walk cycle needs
      const B = {};
      obj.traverse((o) => { if (o.isBone) B[o.name] = o; });
      const pick = (...names) => names.map((n) => B[n]).find(Boolean) || null;
      this.rig = {
        hips: pick('mixamorigHips', 'mixamorig:Hips'),
        spine: pick('mixamorigSpine', 'mixamorig:Spine'),
        head: pick('mixamorigHead', 'mixamorig:Head'),
        legL: pick('mixamorigLeftUpLeg', 'mixamorig:LeftUpLeg'),
        legR: pick('mixamorigRightUpLeg', 'mixamorig:RightUpLeg'),
        kneeL: pick('mixamorigLeftLeg', 'mixamorig:LeftLeg'),
        kneeR: pick('mixamorigRightLeg', 'mixamorig:RightLeg'),
        armL: pick('mixamorigLeftArm', 'mixamorig:LeftArm'),
        armR: pick('mixamorigRightArm', 'mixamorig:RightArm'),
        foreL: pick('mixamorigLeftForeArm', 'mixamorig:LeftForeArm'),
        foreR: pick('mixamorigRightForeArm', 'mixamorig:RightForeArm'),
        handL: pick('mixamorigLeftHand', 'mixamorig:LeftHand'),
        handR: pick('mixamorigRightHand', 'mixamorig:RightHand'),
      };
      this.rest = {};
      for (const [k2, b] of Object.entries(this.rig)) if (b) this.rest[k2] = b.rotation.clone();
      // The file ships a T-pose bind and carries no idle clip, so the arms would
      // stay out sideways. Fold them down into a natural stance and treat THAT as
      // rest; the walk cycle then swings from a believable pose.
      // Measured on this rig: +X folds the arm down out of the T-pose, and the
      // forward/back axis is Z - negative for the left side, positive for the
      // right. Everything below uses that convention.
      if (this.rest.armL) { this.rest.armL.x += 1.28; this.rest.armL.z += 0.10; }
      if (this.rest.armR) { this.rest.armR.x += 1.28; this.rest.armR.z -= 0.10; }
      // a relaxed elbow instead of a locked straight arm
      if (this.rest.foreL) this.rest.foreL.z -= 0.22;
      if (this.rest.foreR) this.rest.foreR.z += 0.22;
      // let the wrists hang instead of holding the T-pose palm
      if (this.rest.handL) { this.rest.handL.z -= 0.12; this.rest.handL.y += 0.10; }
      if (this.rest.handR) { this.rest.handR.z += 0.12; this.rest.handR.y -= 0.10; }
      for (const [k2, b] of Object.entries(this.rig)) if (b && this.rest[k2]) b.rotation.copy(this.rest[k2]);

      // the stab clip, bound but never used for locomotion
      const clip = obj.animations.find((a) => a.tracks.length > 0);
      if (clip) {
        this.mixer = new THREE.AnimationMixer(obj);
        this.stab = this.mixer.clipAction(clip);
        this.stab.loop = THREE.LoopOnce;
        this.stab.clampWhenFinished = true;
        this.stabName = clip.name;
        this.stabSeconds = clip.duration;
      }

      this.model = obj;
      this.group.add(obj);
      for (const m of this.primitive) m.visible = false;   // retire the block figure
      this.bones = Object.values(this.rig).filter(Boolean).length;
      return { ok: true, bones: this.bones, verts: skin.geometry.attributes.position.count,
        clip: this.stabName || null, seconds: this.stabSeconds || 0 };
    } catch (e) {
      console.warn('[kai] model not loaded, keeping the built-in body:', e.message);
      this.rig = null;
      return { ok: false, error: e.message };
    }
  }

  // Shoulder, elbow and wrist as one chain.
  // `d` is the swing on the mirrored Z axis: because the left and right bones
  // have opposite local frames, the SAME value swings one arm forward and the
  // other back, which is exactly the alternating gait we want.
  swingArms(d, run) {
    const R = this.rig, rest = this.rest;
    if (!R) return;
    const put = (bone, key, dz, dy) => {
      if (!bone || !rest[key]) return;
      bone.rotation.z = rest[key].z + dz;
      if (dy !== undefined) bone.rotation.y = rest[key].y + dy;
    };
    // shoulders drive the swing
    put(R.armL, 'armL', d);
    put(R.armR, 'armR', d);
    // elbows flex more as that arm comes forward (left forward = -d, right = +d)
    const fwdL = Math.max(0, -d), fwdR = Math.max(0, d);
    const extra = run ? 0.75 : 0.45;
    put(R.foreL, 'foreL', -(fwdL * extra));
    put(R.foreR, 'foreR', fwdR * extra);
    // wrists follow a beat late so the hands are not rigid
    const lag = Math.sin(this.phase - 0.6) * Math.abs(d) * 0.5;
    put(R.handL, 'handL', -lag * 0.5, lag * 0.3);
    put(R.handR, 'handR', lag * 0.5, -lag * 0.3);
  }

  playStab() {
    if (!this.stab) return false;
    this.stabbing = true;
    this.stab.reset();
    this.stab.play();
    setTimeout(() => {
      // release the clip so the procedural chain owns the bones again
      if (this.stab) this.stab.stop();
      this.stabbing = false;
    }, (this.stabSeconds || 1) * 1000);
    return true;
  }


  reset(x, z, heading) {
    this.pos.set(x, this.world.getHeight(x, z), z);
    this.vel.set(0, 0, 0);
    this.heading = heading || 0;
    this.speed = 0;
    this.endRide();
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.heading, 0);
  }

  forward() { return new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }
  show(on) { this.group.visible = on; }

  // ============================================================
  // Riding an open-cockpit vehicle (bike, buggy).
  // Kai is pinned to the chassis' own world transform every frame, so he
  // inherits its bob, pitch and roll with no lag. Limbs are then solved with
  // a real two-bone IK in WORLD space and applied as quaternion deltas, so it
  // does not depend on the rig's mirrored Euler axes (the walk cycle's z/x
  // conventions fall apart at the large angles a seated pose needs).
  // ============================================================
  _measureRide() {
    const R = this.rig, V = THREE.Vector3, Q = THREE.Quaternion;
    for (const [k, b] of Object.entries(R)) if (b && this.rest[k]) b.rotation.copy(this.rest[k]);
    this.group.updateMatrixWorld(true);
    const wp = (b) => b.getWorldPosition(new V());
    const kid = (b) => b.children.find((c) => c.isBone);
    const gq = this.group.getWorldQuaternion(new Q());
    this._ride = {
      hips: this.group.worldToLocal(wp(R.hips)),
      U: wp(R.armL).distanceTo(wp(R.foreL)), F: wp(R.foreL).distanceTo(wp(R.handL)),
      Th: wp(R.legL).distanceTo(wp(R.kneeL)), Sh: wp(R.kneeL).distanceTo(wp(kid(R.kneeL))),
      // how each foot sits relative to the body when standing, so it can be kept flat
      footRel: ['L', 'R'].map((sd) =>
        gq.clone().invert().multiply(kid(R['knee' + sd]).getWorldQuaternion(new Q()))),
    };
  }

  ride(car, cfg) {
    const R = this.rig, V = THREE.Vector3, Q = THREE.Quaternion;
    const body = car.bodyGroup;
    car.group.updateMatrixWorld(true);
    const q = body.getWorldQuaternion(new Q());
    this.riding = true;
    if (!R) {                                   // primitive fallback body: just seat it
      this.group.quaternion.copy(q);
      this.group.position.copy(body.localToWorld(new V(...cfg.hips))).y -= this.height;
      this.pos.copy(car.pos); this.heading = car.heading;
      return;
    }
    if (!this._ride) this._measureRide();
    const M = this._ride, rest = this.rest;
    for (const [k, b] of Object.entries(R)) if (b && this.rest[k]) b.rotation.copy(this.rest[k]);

    // pin the pelvis to the seat point
    this.group.quaternion.copy(q);
    this.group.position.copy(body.localToWorld(new V(...cfg.hips)))
      .sub(M.hips.clone().applyQuaternion(q));
    this.pos.copy(car.pos); this.heading = car.heading;

    R.spine.rotation.x = rest.spine.x - cfg.lean;                  // lean to the bars
    R.head.rotation.x = rest.head.x + cfg.lean * 0.8;              // but keep looking ahead
    this.group.updateMatrixWorld(true);

    const world = (b) => b.getWorldPosition(new V());
    const kid = (b) => b.children.find((c) => c.isBone);
    const dirs = {
      down: new V(0, -1, 0).applyQuaternion(q),
      fwd: new V(0, 0, -1).applyQuaternion(q),
      left: new V(1, 0, 0).applyQuaternion(q),
    };

    // rotate `bone` so the segment bone -> child points along `dir` (world)
    const aim = (bone, child, dir) => {
      this.group.updateMatrixWorld(true);
      const cur = world(child).sub(world(bone)).normalize();
      const dq = new Q().setFromUnitVectors(cur, dir.clone().normalize());
      const pq = bone.parent.getWorldQuaternion(new Q());
      bone.quaternion.copy(pq.clone().invert().multiply(dq).multiply(pq).multiply(bone.quaternion));
    };
    // elbow / knee position for a two-bone chain reaching T from S
    const solve = (S, T, A, B, pole) => {
      const v = T.clone().sub(S), len = Math.max(1e-4, v.length()), dir = v.clone().divideScalar(len);
      const d = clamp(len, Math.abs(A - B) * 1.01 + 0.01, (A + B) * 0.999);
      const a = (A * A - B * B + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, A * A - a * a));
      const pp = pole.clone().addScaledVector(dir, -pole.dot(dir));
      if (pp.lengthSq() < 1e-6) pp.copy(dirs.down);
      pp.normalize();
      return { E: S.clone().addScaledVector(dir, a).addScaledVector(pp, h),
               T: S.clone().addScaledVector(dir, d) };
    };

    this.rideErr = {};
    ['L', 'R'].forEach((sd, i) => {
      const m = sd === 'L' ? 1 : -1;                                 // +x is Kai's left
      const at = (x, y, z) => body.localToWorld(new V(m * x, y, z));

      // ---- leg: hip -> ankle on the peg / floor, knee pointing forward-out ----
      const hipB = R['leg' + sd], kneeB = R['knee' + sd], footB = kid(kneeB);
      const ft = at(...cfg.foot);
      let sol = solve(world(hipB), ft, M.Th, M.Sh,
        dirs.fwd.clone().addScaledVector(dirs.left, m * 0.35));
      aim(hipB, kneeB, sol.E.clone().sub(world(hipB)));
      aim(kneeB, footB, sol.T.clone().sub(sol.E));
      // keep the sole level with the chassis instead of following the shin
      this.group.updateMatrixWorld(true);
      const want = q.clone().multiply(M.footRel[i]);
      const pq = footB.parent.getWorldQuaternion(new Q());
      footB.quaternion.copy(pq.invert().multiply(want));
    });
    this.group.updateMatrixWorld(true);
    ['L', 'R'].forEach((sd) => {
      const m = sd === 'L' ? 1 : -1;
      const armB = R['arm' + sd], foreB = R['fore' + sd], handB = R['hand' + sd];
      const sh = world(armB);
      const gp = body.localToWorld(new V(m * cfg.grip[0], cfg.grip[1], cfg.grip[2]));
      // the wrist stops just short of the grip so the palm wraps it
      const wrist = gp.clone().addScaledVector(gp.clone().sub(sh).normalize(), -0.06);
      const sol = solve(sh, wrist, M.U, M.F, dirs.down.clone().addScaledVector(dirs.left, m * 0.45));
      aim(armB, foreB, sol.E.clone().sub(sh));
      aim(foreB, handB, sol.T.clone().sub(sol.E));
    });
    // report how close the hands/feet really got (used by the tests)
    this.group.updateMatrixWorld(true);
    ['L', 'R'].forEach((sd) => {
      const m = sd === 'L' ? 1 : -1;
      const gp = body.localToWorld(new V(m * cfg.grip[0], cfg.grip[1], cfg.grip[2]));
      const fp = body.localToWorld(new V(m * cfg.foot[0], cfg.foot[1], cfg.foot[2]));
      this.rideErr[sd] = {
        hand: +world(R['hand' + sd]).distanceTo(gp).toFixed(3),
        foot: +world(kid(R['knee' + sd])).distanceTo(fp).toFixed(3) };
    });
  }

  // back to a standing rest pose
  endRide() {
    if (!this.riding) return;
    this.riding = false;
    if (this.rig) for (const [k, b] of Object.entries(this.rig)) if (b && this.rest[k]) b.rotation.copy(this.rest[k]);
    this.group.rotation.set(0, this.heading || 0, 0);
  }

  // input: { throttle, steer, run }
  update(dt, input) {
    const w = this.world;
    const run = !!input.run;
    const maxSp = run ? KAI.runSpeed : KAI.walkSpeed;

    this.heading += (input.steer || 0) * KAI.turnRate * dt;

    const fwd = this.forward();
    const want = (input.throttle || 0) * maxSp;
    const target = fwd.clone().multiplyScalar(want);
    this.vel.lerp(target, Math.min(1, dt * (KAI.accel / 6)));
    if (Math.abs(input.throttle || 0) < 0.01) this.vel.multiplyScalar(1 - Math.min(1, dt * 9));

    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    this.pos.x = clamp(nx, -980, 980);
    this.pos.z = clamp(nz, -980, 980);

    // push out of the same colliders the vehicles use
    for (const c of w.queryColliders(this.pos.x, this.pos.z)) {
      if (c.r <= 0) continue;
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + 0.6;
      if (d < min && d > 0.001) {
        this.pos.x += (dx / d) * (min - d);
        this.pos.z += (dz / d) * (min - d);
        this.vel.multiplyScalar(0.4);
      }
    }

    this.pos.y = w.getHeight(this.pos.x, this.pos.z);
    this.speed = this.vel.length();

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;

    if (this.mixer) this.mixer.update(dt);

    // ---- procedural animation ----
    const moving = this.speed > 0.4;
    const cycle = run ? 11 : 7.5;
    this.phase += dt * (moving ? cycle * (0.5 + this.speed / maxSp) : 2.2);
    const sw = Math.sin(this.phase);
    const amp = moving ? clamp(this.speed / maxSp, 0.25, 1) * (run ? 1.15 : 0.8) : 0;

    if (moving) {
      this.legL.rotation.x = sw * amp;
      this.legR.rotation.x = -sw * amp;
      this.armL.rotation.x = -sw * amp * 0.85;
      this.armR.rotation.x = sw * amp * 0.85;
      this.torso.rotation.x = (run ? 0.22 : 0.08) + Math.abs(sw) * 0.03;
      this.torso.rotation.z = sw * 0.04;
      this.group.position.y = this.pos.y + Math.abs(sw) * (run ? 0.1 : 0.05);
      this.head.rotation.x = run ? -0.16 : -0.05;
    } else {
      // idle: breathing and a slow weight shift
      const b = Math.sin(this.phase * 0.5);
      this.legL.rotation.x *= 1 - Math.min(1, dt * 8);
      this.legR.rotation.x *= 1 - Math.min(1, dt * 8);
      this.armL.rotation.x = b * 0.05;
      this.armR.rotation.x = -b * 0.05;
      this.torso.rotation.x = 0.02 + b * 0.015;
      this.torso.rotation.z = b * 0.02;
      this.group.position.y = this.pos.y;
      this.head.rotation.x = 0;
    }
    // ---- same cycle, applied to the real bones when a rig is loaded ----
    if (this.rig && !this.stabbing) {
      const R = this.rig, rest = this.rest;
      const set = (bone, key, x, z) => {
        if (!bone || !rest[key]) return;
        bone.rotation.x = rest[key].x + x;
        if (z !== undefined) bone.rotation.z = rest[key].z + z;
      };
      if (moving) {
        set(R.legL, 'legL', sw * amp * 0.85);
        set(R.legR, 'legR', -sw * amp * 0.85);
        set(R.kneeL, 'kneeL', Math.max(0, -sw) * amp * 0.9);
        set(R.kneeR, 'kneeR', Math.max(0, sw) * amp * 0.9);
        this.swingArms(sw * amp * (run ? 0.52 : 0.4), run);
        set(R.spine, 'spine', (run ? 0.18 : 0.06) + Math.abs(sw) * 0.03, sw * 0.03);
        set(R.head, 'head', run ? -0.12 : -0.04);
      } else {
        const b2 = Math.sin(this.phase * 0.5);
        set(R.legL, 'legL', 0); set(R.legR, 'legR', 0);
        set(R.kneeL, 'kneeL', 0); set(R.kneeR, 'kneeR', 0);
        this.swingArms(b2 * 0.035, false);          // arms hang, breathing only
        set(R.spine, 'spine', 0.02 + b2 * 0.015, b2 * 0.015);
        set(R.head, 'head', 0);
      }
    }

    // lean into a turn
    this.group.rotation.z = -(input.steer || 0) * clamp(this.speed / maxSp, 0, 1) * 0.08;
    return { speed: this.speed, running: run && moving };
  }
}
