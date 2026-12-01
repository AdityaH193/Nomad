// ============================================================
// THE NOMAD: SURVIVE THE WASTELANDS
// main.js - game loop, state, story director, camera, input.
// ============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { World } from './world.js';
import { Drifter, Raider, ParticlePool, VEHICLES } from './vehicle.js';
import { Kai } from './character.js';
import { audio } from './audio.js';
import { UI } from './ui.js';
import { SCRIPTS, ENDINGS, INTRO_LINES, RESIDENTS, SURVIVORS, moraleComment } from './story.js';
import { BALANCE, DIFFICULTY, UPGRADES, fmtTime, NODES, SITE_RES, RES_COLOR, GUN } from './config.js';
import { TASKS, LOCATIONS, TASK_VOICE } from './missions.js';
import { TUTORIAL } from './tutorial.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SAVE_KEY = 'thenomad.save.v1';

class Game {
  constructor() {
    this.mode = 'boot';
    this.act = 0;
    this.weather = 'clear';
    this.raiders = [];
    this.dialogueActive = false;
    this.objectiveTarget = null;
    this.storyTok = 0;
    this.camMode = 'chase';
    this.shake = 0;
    this.hitStop = 0;
    this.slowmo = 0;
    this.fogSize = 64;
    this.fog = new Uint8Array(this.fogSize * this.fogSize);
    this.cheats = { god: false, inf: false, speed: 1, hud: true, fps: false };
    this.opts = { low: false, shake: true, invert: false, cb: false, hints: true, diff: 'survivor' };
    this.lootHold = 0;
    this.restartHold = 0;
    this.events = [];
    this.tutorialSeen = {};
    this.resetState();
  }

  resetState() {
    this.state = {
      time: 0, phaseOffset: 0, nextUpkeep: BALANCE.upkeepInterval,
      fuel: 70, maxFuel: 100,
      water: 60, food: 55, hull: 100, maxHull: 100, scrap: BALANCE.startScrap,
      morale: 65, population: 40, purifier: 100,
      stockWater: 52, stockFood: 44,
      freedom: 50, loyalty: 50,
      delivered: 0, looted: 0, raidersKilled: 0, tasksDone: 0, gridTech: 0,
      maxHullBonus: 0, settlementStage: 1, patches: 0, builds: 0,
      ammo: GUN.startAmmo, maxAmmo: GUN.maxAmmo,
      rescue: { stage: 'none', taken: [], waiting: [], settled: [], lost: [],
        choice: null, deadline: 0, overloaded: false, complete: false },
      upgrades: {}, tasks: {},
    };
    this.flags = {
      choice1: null, choice2: null, choice3: null,
      medicine: null, grave: null, trader: null,
      loyaltyLocked: true, cacheMarked: false, towerScanUntil: -1,
      nyraAlly: false, coreHeld: false, leftEventAt: -999,
      fuelNode: false, waterNode: false, tidewellWater: false, convoyBroken: false,
      safePassageUntil: -1, freeBuild: false, sixthSeat: false,
      nyraAboard: false, nyraScout: false, cantPayMarrow: false,
      freeRepairs: false, clinic: false, waterEngineer: false, scavenger: false,
    };
    this.pinnedTask = null;
    this.onFoot = false;
    // drop the previous run's parked vehicles OUT OF THE SCENE before losing the
    // references, otherwise every restart orphans a full set of meshes
    if (this.parked && this.scene) {
      for (const p of this.parked) if (p.mesh) this.scene.remove(p.mesh);
    }
    this.parked = [];
    this.tutFlags = {};
    this.tut = { active: false, i: 0, mem: {}, holdT: 0, complete: false };
    this.navTarget = null;
    this.route = [];
    this.routeIdx = 0;
    this._navArrived = false;
    this._leads = [];
    this.fog.fill(0);
    if (this.gun) { this.gun.firing = false; this.gun.heat = 0; this.gun.seized = false; this.gun.cd = 0; this.gun.shots = 0; }
    this.ending = null;
  }

  // Kai has lived at Ember Hollow his whole life: the ground around home is not
  // a mystery to him. Seeding it means the map and the supply panel have real
  // salvage to point at from the first second, instead of "nothing mapped yet".
  seedHomeFog() {
    const G = this.fogSize, home = this.world.landmarks[0].pos;
    const ci = Math.floor((home.x + 1000) / 2000 * G);
    const cj = Math.floor((home.z + 1000) / 2000 * G);
    const reach = 5;                                   // ~155 m of familiar ground
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const a = ci + i, b = cj + j;
      if (a >= 0 && a < G && b >= 0 && b < G && i * i + j * j <= reach * reach)
        this.fog[b * G + a] = 1;
    }
  }

  // ================= boot =================
  async boot() {
    const canvas = document.getElementById('scene');
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance',
      });
      if (!this.renderer.getContext()) throw new Error('no gl context');
    } catch (e) {
      console.error(e);
      document.getElementById('webgl-error').classList.remove('hidden');
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 3000);
    this.camera.position.set(0, 30, 60);

    this.world = new World(this.scene, { lowGfx: this.opts.low });
    this.pools = {
      dust: new ParticlePool(this.scene, { count: 420, size: 1.5, gravity: -1.2, drag: 1.1, opacity: 0.4 }),
      smoke: new ParticlePool(this.scene, { count: 220, size: 3.4, gravity: 1.2, drag: 1.3, opacity: 0.26 }),
      sparks: new ParticlePool(this.scene, { count: 320, size: 1.9, gravity: -14, drag: 0.5, opacity: 1 }),
    };
    this.car = new Drifter(this.scene, this.world, this.pools);
    this.player = new Kai(this.scene, this.world);
    // The rigged body in /doubts is optional: if it loads Kai wears it, if not
    // the built-in figure stays and nothing else changes.
    this.player.loadModel('./doubts/Double%20Dagger%20Stab.fbx').then((r) => {
      this.kaiModel = r;
      if (r.ok) console.info(`[kai] rigged body loaded: ${r.bones} mapped bones, ` +
        `clip "${r.clip}" (${r.seconds.toFixed(2)}s) bound to F`);
    });
    this.world.setTimeOfDay(0.3);

    this.buildComposer();
    UI.init(this);
    this.bindInput();
    window.addEventListener('resize', () => this.onResize());

    document.getElementById('btn-continue').disabled = !localStorage.getItem(SAVE_KEY);

    // title screen: camera orbits the car parked on the highway at sunset
    const home = this.world.landmarks[0];
    this.car.reset(home.pos.x + 90, home.pos.z - 40, 2.4);
    this.world.setTimeOfDay(0.68);
    this.mode = 'title';
    UI.showScreen('title');
    this.clock = new THREE.Clock();
    this.frames = 0; this.fpsT = 0;
    this.loop();

    // audio can only start after a gesture
    const unlock = () => {
      audio.init(); audio.resume();
      if (this.mode === 'title') {
        audio.setMusic('title', true);
        audio.sfx('choice');          // the bass hit under the logo
        document.querySelector('.logo').style.animation = 'none';
        void document.querySelector('.logo').offsetWidth;
        document.querySelector('.logo').style.animation = 'slam .9s cubic-bezier(.2,1.6,.4,1) both';
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  buildComposer() {
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    this.renderer.shadowMap.enabled = !this.opts.low;
    if (this.opts.low) return;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight), 0.5, 0.55, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.composer) this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  // ================= input =================
  bindInput() {
    this.keys = {};
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (this.keys[e.code]) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyE') this._eDown = performance.now();
      this.onKey(e.code, e);
    });
    window.addEventListener('keyup', (e) => {
      // a TAP of E gets in or out of a vehicle; HOLDING E still loots
      if (e.code === 'KeyE' && this.mode === 'play' && !this.dialogueActive && !UI.screen) {
        const held = performance.now() - (this._eDown || 0);
        if (held < 320) this.toggleRide();
      }
      this.keys[e.code] = false;
    });
    window.addEventListener('blur', () => { this.keys = {}; });

    // ---- mounted gun: the mouse aims, the left button fires. Nothing here
    // touches the keyboard, so steering and boost are untouched. ----
    this.gun = { aimX: 0, aimY: 0, firing: false, cd: 0, heat: 0, seized: false, shots: 0 };
    const canvas = this.renderer.domElement;
    const trackAim = (e) => {
      const r = canvas.getBoundingClientRect();
      this.gun.aimX = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.gun.aimY = -((e.clientY - r.top) / r.height) * 2 + 1;
    };
    canvas.addEventListener('pointermove', trackAim);
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.mode !== 'play' || UI.screen || this.dialogueActive) return;
      if (this.onFoot || !this.car.turret) return;
      trackAim(e);
      this.gun.firing = true;
      e.preventDefault();
    });
    window.addEventListener('pointerup', (e) => { if (e.button === 0) this.gun.firing = false; });
    canvas.addEventListener('contextmenu', (e) => { if (this.mode === 'play') e.preventDefault(); });

    // photo mode orbit
    const c = this.renderer.domElement;
    this.photoCam = { yaw: 0, pitch: 0.3, dist: 16 };
    let drag = false, lx = 0, ly = 0;
    c.addEventListener('pointerdown', (e) => { drag = true; lx = e.clientX; ly = e.clientY; });
    window.addEventListener('pointerup', () => { drag = false; });
    window.addEventListener('pointermove', (e) => {
      if (!drag || this.mode !== 'photo') return;
      this.photoCam.yaw -= (e.clientX - lx) * 0.006;
      this.photoCam.pitch = clamp(this.photoCam.pitch + (e.clientY - ly) * 0.004, -0.3, 1.3);
      lx = e.clientX; ly = e.clientY;
    });
    c.addEventListener('wheel', (e) => {
      if (this.mode !== 'photo') return;
      this.photoCam.dist = clamp(this.photoCam.dist + e.deltaY * 0.02, 4, 90);
    }, { passive: true });
  }

  onKey(code, e) {
    if (code === 'F2') { e.preventDefault(); this.toggleShowcase(); return; }
    if (this.mode === 'intro' && code === 'Escape') { this.skipIntro(); return; }
    if (this.dialogueActive) return;

    if (code === 'Escape') {
      if (UI.screen && UI.screen !== 'pause' && UI.screen !== 'title'
        && UI.screen !== 'ending' && UI.screen !== 'credits') { this.closeScreen(); return; }
      if (this.mode === 'play') this.pause(true);
      else if (this.mode === 'paused') this.pause(false);
      return;
    }
    if (this.mode === 'photo') {
      if (code === 'KeyP') this.togglePhoto(false);
      return;
    }
    if (this.mode !== 'play') return;

    switch (code) {
      case 'KeyM':
        if (this.keys.ShiftLeft || this.keys.ShiftRight) {
          UI.toast(audio.toggleMute() ? 'Audio muted' : 'Audio on');
        } else if (UI.screen === 'map') this.closeScreen();
        else { audio.sfx('map'); this.tutFlags.map = true; UI.bigmap(this); UI.showScreen('map'); }
        break;
      case 'KeyV':
        this.camMode = this.camMode === 'chase' ? 'hood' : 'chase';
        UI.toast(this.camMode === 'hood' ? 'Hood camera' : 'Chase camera');
        break;
      case 'KeyC': {
        if (UI.screen === 'craft') { this.closeScreen(); break; }
        const lm = this.world.landmarkAt(this.car.pos, 1.3);
        if (lm && (lm.id === 'ember' || lm.id === 'tidewell')) { UI.craft(this); UI.showScreen('craft'); }
        else UI.toast('The bench is at Ember Hollow or Tidewell Dam.', 'bad');
        break;
      }
      case 'KeyG': {
        if (UI.screen === 'alloc') { this.closeScreen(); break; }
        const lm = this.world.landmarkAt(this.car.pos, 1.3);
        if (lm && lm.id === 'ember') { UI.alloc(this); UI.showScreen('alloc'); }
        else UI.toast('Supply allocation happens at Ember Hollow.', 'bad');
        break;
      }
      case 'KeyY':
        if (UI.screen === 'garage') { this.closeScreen(); break; }
        this.tutFlags.garage = true;
        UI.garage(this); UI.showScreen('garage'); break;
      case 'KeyF':
        if (this.onFoot && this.player.playStab()) audio.sfx('scrape');
        break;
      case 'KeyP': this.togglePhoto(true); break;
      case 'KeyH': this.cheats.hud = !this.cheats.hud; UI.gameUI(this.cheats.hud); break;
      case 'KeyN': this.state.time += BALANCE.upkeepInterval; this.upkeep(true);
        UI.toast('[debug] Skipped ahead ' + fmtTime(BALANCE.upkeepInterval)); break;
      case 'F3': this.cheats.fps = !this.cheats.fps;
        document.getElementById('fps').classList.toggle('hidden', !this.cheats.fps); break;
      default: break;
    }
  }

  closeScreen() { UI.showScreen(null); audio.sfx('menu_close'); }

  pause(on) {
    if (on) {
      this.mode = 'paused';
      UI.pauseMeters(this);
      UI.showScreen('pause');
    } else {
      this.mode = 'play';
      UI.showScreen(null);
    }
  }

  toggleShowcase() {
    if (UI.screen === 'showcase') { UI.showScreen(this.mode === 'paused' ? 'pause' : null); return; }
    UI.showcaseFlags(this);
    UI.showScreen('showcase');
    if (this.mode === 'play') this.mode = 'paused';
  }

  // ================= menu / showcase actions =================
  onMenuAction(act, btn) {
    const [cmd, arg] = act.split(':');
    switch (cmd) {
      case 'start': this.newRun(); break;
      case 'tutorial': this.newRun(true, 1, true); break;
      case 'continue': this.loadGame(); break;
      case 'howto': this.prevScreen = UI.screen; UI.showScreen('howto'); break;
      case 'ps': this.prevScreen = UI.screen; UI.showScreen('ps'); break;
      case 'showcase': this.prevScreen = UI.screen; UI.showcaseFlags(this); UI.showScreen('showcase'); break;
      // Settings editing removed: the screen and its builders are left intact
      // in ui.js, so restoring it is just this line plus the two menu buttons.
      case 'settings': break;
      case 'fullscreen':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.body.requestFullscreen?.();
        break;
      case 'back':
        if (this.mode === 'paused' && ['howto', 'showcase'].includes(UI.screen)
          && this.prevScreen === 'pause') UI.showScreen('pause');
        else if (this.mode === 'title' || this.mode === 'boot') UI.showScreen('title');
        else { UI.showScreen(null); if (this.mode === 'paused') this.mode = 'play'; }
        break;
      case 'resume': this.pause(false); break;
      case 'restart': this.newRun(); break;
      case 'quit': this.toTitle(); break;
      case 'credits': UI.credits(); break;
      case 'buy': this.buyUpgrade(arg); break;
      case 'patch': this.patchPurifier(); break;
      case 'repair': this.repairCar(); break;
      case 'give': this.deliver(arg); break;
      case 'takefuel': this.takeFuel(); break;
      case 'craft': UI.craft(this); UI.showScreen('craft'); break;
      case 'rescue': this.startRescue(true); break;
      case 'clinic': this.useClinic(); break;
      case 'veh': this.switchVehicle(arg); break;
      case 'goto': {
        const src = this.resourceSource(arg);
        if (!src) { UI.toast('No ' + arg + ' source mapped yet. Explore the waste.', 'bad'); break; }
        this.tutFlags.supply = true;
        this.setNav(src.pos, src.name.toUpperCase(), 'lead');
        UI.toast(`Tracking <b>${src.name}</b> for ${arg} &mdash; ${src.how}.`, 'cy');
        UI.showScreen(null);
        break;
      }
      case 'nav': this.navToLead(arg); break;
      case 'task': this.navToTask(arg); break;
      case 'jump': this.jump(arg); break;
      case 'wx': this.setWeather(arg, true); UI.toast('Weather forced: ' + arg); break;
      case 'time': {
        const want = arg === 'night' ? 0.92 : 0.35;
        const base = (this.state.time / BALANCE.cycleLength) % 1;
        this.state.phaseOffset = want - base;
        UI.toast('Light cycle set: ' + arg); break;
      }
      case 'mal': this.forceMalfunction(arg); break;
      case 'ending': this.finish(arg, true); break;
      case 'sfx': audio.sfx(arg); break;
      case 'mus': audio.setMusic(arg, true); break;
      case 'tog': this.toggle(arg); break;
      default: break;
    }
    if (UI.screen === 'showcase') UI.showcaseFlags(this);
    if (UI.screen === 'settings') UI.settingsState(this);
    if (UI.screen === 'craft') UI.craft(this);
    if (UI.screen === 'alloc') UI.alloc(this);
  }

  toggle(what) {
    const s = this.state;
    switch (what) {
      case 'god': this.cheats.god = !this.cheats.god; UI.toast('God mode ' + (this.cheats.god ? 'ON' : 'off')); break;
      case 'inf': this.cheats.inf = !this.cheats.inf; UI.toast('Infinite resources ' + (this.cheats.inf ? 'ON' : 'off')); break;
      case 'tasks': {
        const open = this.activeTasks();
        if (!open.length) { UI.toast('No tasks currently open.'); break; }
        this.completeTask(open[0]);
        UI.toast('[showcase] Completed: ' + open[0].title, 'good');
        break;
      }
      case 'stage': {
        this.ensureRun();
        const next = ((this.state.settlementStage || 1) % 3) + 1;
        this.state.settlementStage = next;
        this.world.setSettlementStage(next);
        this.world._settlementStage = next;
        UI.toast('Settlement visual stage: ' + next + ' / 3', 'good');
        break;
      }
      case 'plus50':
        s.fuel = Math.min(s.maxFuel, s.fuel + 50); s.water += 50; s.food += 50;
        s.scrap += 50; s.hull = Math.min(s.maxHull, s.hull + 50);
        UI.toast('+50 all resources', 'good'); break;
      case 'speed': this.cheats.speed = this.cheats.speed === 1 ? 5 : 1; UI.toast('Time speed x' + this.cheats.speed); break;
      case 'fps': this.cheats.fps = !this.cheats.fps;
        document.getElementById('fps').classList.toggle('hidden', !this.cheats.fps); break;
      case 'hud': this.cheats.hud = !this.cheats.hud; UI.gameUI(this.cheats.hud); break;
      case 'low':
        this.opts.low = !this.opts.low; this.buildComposer();
        UI.toast('Graphics: ' + (this.opts.low ? 'LOW (no bloom/shadows)' : 'HIGH')); break;
      case 'shake': this.opts.shake = !this.opts.shake; break;
      case 'invert': this.opts.invert = !this.opts.invert; break;
      case 'cb': this.opts.cb = !this.opts.cb; document.body.classList.toggle('cb', this.opts.cb); break;
      case 'hints': this.opts.hints = !this.opts.hints; if (!this.opts.hints) UI.tutorial(null); break;
      case 'mute': UI.toast(audio.toggleMute() ? 'Audio muted' : 'Audio on'); break;
      default: break;
    }
  }

  setDifficulty(d) {
    this.opts.diff = d;
    UI.toast('Difficulty: ' + DIFFICULTY[d].label);
  }

  // showcase teleports / scene jumps
  ensureRun() {
    UI.closeDialogue();
    if (!this.runActive) { this.beginPlay(false); return false; }
    UI.showScreen(null);
    this.mode = 'play';
    return true;
  }

  jump(what) {
    const W = this.world;
    const go = (x, z, h) => {
      this.ensureRun();
      this.car.reset(x, z, h === undefined ? 0 : h);
      UI.showScreen(null); this.mode = 'play';
    };
    switch (what) {
      case 'act1': this.newRun(true); break;
      case 'act2': this.newRun(true, 2); break;
      case 'act3': this.newRun(true, 3); break;
      case 'act4': this.newRun(true, 4); break;
      case 'ember': go(W.landmarks[0].pos.x + 30, W.landmarks[0].pos.z + 30, 2.2); break;
      case 'tidewell': go(W.landmarks[1].pos.x + 40, W.landmarks[1].pos.z + 50, 3.1); break;
      case 'gridgate': go(W.landmarks[3].pos.x + 60, W.landmarks[3].pos.z + 120, 3.14); break;
      case 'rad': go(W.hazards[3].pos.x + 60, W.hazards[3].pos.z + 60, 2.4); break;
      case 'city': go(W.landmarks[4].pos.x + 40, W.landmarks[4].pos.z + 230, 0); break;
      case 'rescue':
        this.ensureRun();
        if (this.state.rescue.stage === 'none') this.startRescue(true);
        W.showRescueSite(true);
        go(W.rescuePos.x + 24, W.rescuePos.z + 26, 2.4);
        break;
      case 'quick': go(W.hazards[0].pos.x + 60, W.hazards[0].pos.z, 1.57); break;
      case 'craft':
        this.state.scrap = 999;
        go(W.landmarks[0].pos.x + 20, W.landmarks[0].pos.z + 20, 2.2);
        UI.craft(this); UI.showScreen('craft'); break;
      case 'alloc':
        go(W.landmarks[0].pos.x + 20, W.landmarks[0].pos.z + 20, 2.2);
        UI.alloc(this); UI.showScreen('alloc'); break;
      case 'map': this.ensureRun();
        this.fog.fill(1); UI.bigmap(this); UI.showScreen('map'); break;
      case 'garage': this.ensureRun(); UI.garage(this); UI.showScreen('garage'); break;
      case 'tutorialrestart': this.ensureRun(); this.startTutorial(true); break;
      case 'tasks': this.ensureRun();
        this.act = Math.max(this.act, 2);
        UI.bigmap(this); UI.showScreen('map');
        setTimeout(() => { const e = document.getElementById('map-tasks'); if (e) e.scrollIntoView({ block: 'start' }); }, 60);
        break;
      case 'scan':
        this.ensureRun();
        this.flags.towerScanUntil = this.state.time + BALANCE.towerScanTime;
        UI.toast('Radio tower scan active: every wreck on the map for ' +
          fmtTime(BALANCE.towerScanTime), 'good'); break;
      case 'chase':
        this.ensureRun();
        this.spawnRaiders(3, true); break;
      case 'malfunction': this.forceMalfunction('stall'); break;
      case 'sandstorm': this.ensureRun(); this.setWeather('sandstorm'); break;
      case 'ending3': this.finish('loyalty', true); break;
      case 'wanderer': this.scene_wanderer(true); break;
      case 'rustdeal': this.scene_rustdeal(true); break;
      case 'meridian': this.scene_meridian(true); break;
      case 'medicine': this.scene_minor('medicine', true); break;
      case 'grave': this.scene_minor('grave', true); break;
      case 'trader': this.scene_minor('trader', true); break;
      default: break;
    }
  }

  // ================= run lifecycle =================
  async newRun(skipIntro, fromAct, withTutorial) {
    this.wantTutorial = !!withTutorial;
    this.storyTok++;
    UI.closeDialogue();
    this.resetState();
    this.raiders.forEach((r) => r.explode(null, this.scene));
    this.raiders = [];
    this.world.clearHighlights();
    this.world.resetForNewRun();
    this.car.setVehicle('drifter');          // every run starts in Wren's car
    for (const w of this.world.wrecks) { w.looted = false; w.mesh.visible = true; }
    for (const p of this.world.pois) { p.looted = false; p.found = false; p.repaired = false; }
    this.ending = null;
    this.tutorialSeen = {};
    await UI.fade(true);
    UI.showScreen(null);

    if (fromAct && fromAct > 1) {
      // Showcase act jumps: fast-forward the state so the act makes sense
      const s = this.state, f = this.flags;
      if (fromAct >= 2) { s.time = 300; s.purifier = 76; s.scrap = 45; f.choice1 = 'share'; f.nyraAlly = true; f.cacheMarked = true; }
      if (fromAct >= 3) { s.time = 720; s.purifier = 44; s.scrap = 70; f.choice2 = 'refuse'; f.loyaltyLocked = false; f.coreHeld = true; s.loyalty = 72; }
      if (fromAct >= 4) { s.time = 1020; s.purifier = 22; f.choice3 = f.choice3 || 'freedom'; }
      s.nextUpkeep = s.time + BALANCE.upkeepInterval;
      this.fog.fill(1);
    }
    this.beginPlay(!skipIntro, fromAct || 1);
  }

  async beginPlay(playIntro, fromAct = 1) {
    const home = this.world.landmarks[0];
    this.car.reset(home.pos.x + 40, home.pos.z + 20, 2.2);
    this.seedHomeFog();
    if (!fromAct || fromAct <= 1) { this.state.time = 0; this.state.nextUpkeep = BALANCE.upkeepInterval; }
    this.state.phaseOffset = 0;
    this._warn120 = this._warn300 = false;
    this.world.setTimeOfDay(this.cyclePhase());
    this.setWeather('clear', true);
    this.mode = 'play';
    this.runActive = true;
    UI.gameUI(!playIntro);
    UI.showScreen(null);
    audio.init(); audio.resume();
    audio.startEngine();
    audio.setMusic('explore');
    await UI.fade(false);
    if (playIntro) { await this.playIntro(); UI.gameUI(this.cheats.hud); }
    this.weatherTimer = 42;
    this.malfTimer = 50;
    this.onFoot = false;
    this.player.show(false);
    this.car.group.visible = true;
    this.initParkedVehicles();
    if (this.wantTutorial) { this.wantTutorial = false; this.startTutorial(); }
    else { this.tut.active = false; UI.hideInduction(); }
    this.saveGame();
    this.startStory(fromAct);
  }

  playIntro() {
    return new Promise((resolve) => {
      this.mode = 'intro';
      this.introT = 0;
      audio.setMusic('title');
      this._introDone = () => { this._introDone = null; this.mode = 'play'; UI.showScreen(null); resolve(); };
      UI.intro(INTRO_LINES, () => { if (this._introDone) this._introDone(); });
    });
  }
  skipIntro() { UI.abortIntro(); if (this._introDone) this._introDone(); }

  async toTitle() {
    this.storyTok++;
    this.tut.active = false;
    UI.hideInduction();
    UI.closeDialogue();
    await UI.fade(true);
    this.mode = 'title';
    this.runActive = false;
    this.raiders.forEach((r) => r.explode(null, this.scene));
    this.raiders = [];
    audio.stopEngine();
    audio.setMusic('title');
    audio.setAmbience('clear');
    UI.gameUI(false);
    UI.showScreen('title');
    const home = this.world.landmarks[0];
    this.car.reset(home.pos.x + 90, home.pos.z - 40, 2.4);
    this.world.setTimeOfDay(0.68);
    document.getElementById('btn-continue').disabled = !localStorage.getItem(SAVE_KEY);
    await UI.fade(false);
  }

  // ================= save / load =================
  saveGame() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        state: this.state, flags: this.flags, act: this.act,
        fog: Array.from(this.fog), pos: [this.car.pos.x, this.car.pos.z],
      }));
      audio.sfx('save');
    } catch (e) {}
  }
  async loadGame() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!d) return;
      this.storyTok++;
      this.state = d.state; this.flags = d.flags;
      this.fog = new Uint8Array(d.fog);
      await UI.fade(true);
      // beginPlay zeroes the clock for an Act 1 start; a LOAD must keep the
      // time and upkeep timer the save actually carries, or the restored run
      // reads 0:00 survived while the toast claims otherwise.
      const keepTime = d.state.time, keepUpkeep = d.state.nextUpkeep;
      this.beginPlay(false, Math.max(1, d.act || 1));
      this.state.time = keepTime;
      if (keepUpkeep !== undefined) this.state.nextUpkeep = keepUpkeep;
      this.car.reset(d.pos[0], d.pos[1], 0);
      UI.toast('Run restored at ' + fmtTime(this.state.time) + ' survived', 'good');
    } catch (e) { UI.toast('No readable save found.', 'bad'); }
  }

  // ================= resources =================
  diff() { return DIFFICULTY[this.opts.diff]; }
  cargoMax() {
    return BALANCE.cargoBase + (this.state.upgrades.tank ? BALANCE.cargoUpgrade : 0)
      - (this.flags.nyraAboard ? 20 : 0) + (this.car.spec ? this.car.spec.cargo : 0);
  }
  cargoUsed() { const s = this.state; return s.water + s.food + s.scrap; }
  // 0 = dawn ... 1 = deep night, looping forever. No day number attached.
  cyclePhase() {
    const p = (this.state.time / BALANCE.cycleLength) + (this.state.phaseOffset || 0);
    return p - Math.floor(p);
  }
  phaseName() {
    const p = this.cyclePhase();
    return p < 0.18 ? 'DAWN' : p < 0.6 ? 'DAY' : p < 0.82 ? 'DUSK' : 'NIGHT';
  }
  // seconds of community upkeep still in the stockpile
  stockTime() {
    const u = BALANCE.stockpileUse;
    const cycles = Math.min(this.state.stockWater / u.water, this.state.stockFood / u.food);
    return cycles * BALANCE.upkeepInterval;
  }
  // seconds until the purifier fails and Ember Hollow runs dry
  purifierTime() {
    return (this.state.purifier / 100) * BALANCE.purifierLife / this.diff().drain;
  }
  has(id) { const u = this.state.upgrades[id]; return u && u.dur > 0; }

  add(kind, amount, silent) {
    const s = this.state;
    if (amount > 0 && ['water', 'food', 'scrap'].includes(kind)) {
      const room = this.cargoMax() - this.cargoUsed();
      if (room <= 0) {
        if (!silent) UI.toast(
          `<b>Cargo full</b> &mdash; ${Math.round(this.cargoUsed())}/${this.cargoMax()}. ` +
          'Deliver water or food at Ember Hollow [G], or build the Long-range Tank for +70.', 'bad');
        return 0;
      }
      amount = Math.min(amount, room);
    }
    if (kind === 'ammo') {
      const before = s.ammo;
      s.ammo = clamp(s.ammo + amount, 0, s.maxAmmo);
      amount = s.ammo - before;
    } else if (kind === 'fuel') s.fuel = clamp(s.fuel + amount, 0, s.maxFuel);
    else if (kind === 'hull') s.hull = clamp(s.hull + amount, 0, s.maxHull);
    else s[kind] = Math.max(0, s[kind] + amount);
    if (!silent && amount) {
      const col = { fuel: '#ffb545', water: '#4fc3f7', food: '#b2d36a', scrap: '#d9c08a',
        hull: '#ff7a5e', ammo: '#ffe08a' }[kind];
      UI.floater(`${amount > 0 ? '+' : ''}${Math.round(amount)} ${kind.toUpperCase()}`, col);
      if (amount > 0) audio.sfx('pickup', { kind });
    }
    return amount;
  }

  damage(amount, reason) {
    if (this.cheats.god) return;
    let a = amount * this.diff().damage * (this.car.spec ? this.car.spec.armor : 1);
    if (this.has('armor')) a *= 0.68;
    if ((reason === 'storm' || reason === 'acid') && this.has('shield')) a *= 0.5;
    this.state.hull = Math.max(0, this.state.hull - a);
    this.wearPart(reason === 'ram' ? 'armor' : null, a * 0.5);
    if (this.state.hull <= 0) this.finish('dust');
  }

  wearPart(id, amount) {
    const ups = this.state.upgrades;
    const ids = id ? [id] : Object.keys(ups);
    for (const k of ids) {
      const u = ups[k]; if (!u) continue;
      const def = UPGRADES.find((x) => x.id === k);
      u.dur -= amount * (def ? def.wear : 1) * 0.35;
      if (u.dur <= 0) {
        delete ups[k];
        this.applyUpgrades();
        audio.sfx('part_break');
        UI.toast(`<b>${def.name}</b> has broken. Rebuild it at a bench.`, 'bad');
      }
    }
  }

  applyUpgrades() {
    const s = this.state;
    s.maxHull = 100 + (this.has('armor') ? 40 : 0) + (s.maxHullBonus || 0);
    s.maxFuel = 100 + (this.has('tank') ? 40 : 0);
    s.hull = Math.min(s.hull, s.maxHull);
    s.fuel = Math.min(s.fuel, s.maxFuel);
  }

  buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    const free = this.flags.freeBuild;
    const cost = Math.round(def.cost * this.craftDiscount());
    if (!free && this.state.scrap < cost) return;
    if (free) { this.flags.freeBuild = false; UI.toast('Built off the graveyard chassis. No scrap spent.', 'good'); }
    else {
      this.state.scrap -= cost;
      if (cost < def.cost) UI.toast(`Bex knocked ${def.cost - cost} scrap off the price.`, 'good');
    }
    this.state.upgrades[id] = { dur: 100 };
    this.state.builds = (this.state.builds || 0) + 1;
    this.applyUpgrades();
    audio.sfx('craft_hit');
    setTimeout(() => audio.sfx('craft_hit'), 220);
    setTimeout(() => audio.sfx('craft_ok'), 520);
    UI.toast(`<b>${def.name}</b> installed. ${def.desc}`, 'good');
    this.state.freedom = clamp(this.state.freedom + 2, 0, 100);
    this.taskEvent('craft');
    UI.craft(this);
  }
  patchPurifier() {
    if (this.state.scrap < 15) return;
    this.state.scrap -= 15;
    this.state.patches = (this.state.patches || 0) + 1;
    this.state.purifier = Math.min(100, this.state.purifier + 18);
    this.world.purifierPct = this.state.purifier;
    audio.sfx('craft_ok');
    UI.toast('Purifier patched. Integrity ' + Math.round(this.state.purifier) + '%', 'good');
    this.state.loyalty = clamp(this.state.loyalty + 3, 0, 100);
    this.taskEvent('patch');
  }
  repairCar() {
    const cost = this.flags.freeRepairs ? 0 : 12;
    if (this.state.scrap < cost) return;
    this.state.scrap -= cost;
    this.add('hull', this.flags.freeRepairs ? 55 : 35);
    this.repairDamage();
    audio.sfx('craft_hit');
    UI.toast(cost ? 'Hull welded.' : 'Bex welded it, and waved the scrap away.', 'good');
  }
  // placeholder until the damage system lands; safe to call now
  repairDamage() {}
  deliver(kind) {
    const s = this.state;
    const amt = Math.min(20, s[kind]);
    if (amt < 1) return;
    s[kind] -= amt;
    if (kind === 'water') s.stockWater += amt; else s.stockFood += amt;
    s.delivered += amt;
    this.taskEvent('deliver', kind, amt);
    s.morale = clamp(s.morale + amt * 0.5, 0, 100);
    s.loyalty = clamp(s.loyalty + amt * 0.25, 0, 100);
    audio.sfx('deliver');
    audio.sfx('meter_up');
    UI.toast(`Delivered ${Math.round(amt)} ${kind} to Ember Hollow. Morale up.`, 'good');
    UI.alloc(this);
  }
  takeFuel() {
    const s = this.state;
    if (s.morale < 12) return;
    this.add('fuel', 25);
    s.morale = clamp(s.morale - 8, 0, 100);
    s.freedom = clamp(s.freedom + 2, 0, 100);
    s.loyalty = clamp(s.loyalty - 4, 0, 100);
    audio.sfx('meter_down');
    UI.toast('You took the reserve. They watched you do it.', 'bad');
    UI.alloc(this);
  }

  // ================= weather =================
  setWeather(w, immediate) {
    this.weather = w;
    this.world.setWeather(w);
    audio.setAmbience(w);
    const names = { clear: 'Clear skies', sandstorm: 'SANDSTORM', acidrain: 'ACID RAIN', heatwave: 'HEATWAVE' };
    if (!immediate) UI.toast('Weather: <b>' + names[w] + '</b>', w === 'clear' ? 'good' : 'bad');
    if (w === 'sandstorm') {
      audio.setMusic('storm');
      UI.warning('SANDSTORM &mdash; FIND SHELTER BESIDE A RUIN');
      setTimeout(() => UI.warning(null), 6000);
      this.hint('storm', 'Storm hit: stop near a ruin or big rock to shelter, or the sand strips your hull.');
      if (!this.tutorialSeen.stormDlg && this.act <= 2) {
        this.tutorialSeen.stormDlg = true;
        UI.dialogue(SCRIPTS.tutorial_storm);
      }
    } else if (this.weather !== 'sandstorm' && audio.musicState === 'storm') {
      audio.setMusic(this.chaseActive ? 'chase' : 'explore');
    }
    if (w === 'acidrain') this.hint('acid', 'Acid rain: hull drains slowly, but every drop of looted water counts double.');
    if (w === 'heatwave') this.hint('heat', 'Heatwave: water drains twice as fast. Head for shade or get home.');
  }

  scheduleWeather(dt) {
    this.weatherTimer -= dt;
    if (this.weatherWarn > 0) {
      this.weatherWarn -= dt;
      if (this.weatherWarn <= 0) { this.setWeather(this.nextWeather); this.weatherTimer = 55 + Math.random() * 45; }
      return;
    }
    if (this.weatherTimer <= 0) {
      const pool = ['clear', 'sandstorm', 'heatwave'];
      if (this.act >= 3) pool.push('acidrain', 'acidrain');
      if (this.weather !== 'clear') pool.push('clear', 'clear');
      let w = pool[Math.floor(Math.random() * pool.length)];
      if (w === this.weather) w = 'clear';
      this.nextWeather = w;
      this.weatherWarn = 5;
      audio.sfx('radio_warn');
      const names = { clear: 'clear skies', sandstorm: 'a dust front', acidrain: 'acid rain', heatwave: 'a heat spike' };
      UI.toast(`<span class="cyan">RADIO:</span> ...reading ${names[w]} inbound, five seconds...`, 'cy');
    }
  }

  // ================= malfunctions (unreliable technology) =================
  forceMalfunction(kind) {
    this.ensureRun();
    if (kind === 'stall') this.stall();
    else if (kind === 'hud') { UI.hudGlitch(1800); UI.glitch(700); UI.toast('HUD fault: readings unreliable.', 'bad'); }
    else if (kind === 'part') {
      const keys = Object.keys(this.state.upgrades);
      if (!keys.length) { this.state.upgrades.shield = { dur: 1 }; this.applyUpgrades(); }
      this.wearPart(Object.keys(this.state.upgrades)[0], 400);
    }
  }

  stall() {
    if (this.car.stalled) return;
    this.car.stalled = true;
    audio.sfx('stall');
    audio.stopEngine();
    UI.toast('<b>Engine stalled.</b> Hold <b>R</b> to restart.', 'bad');
    UI.hudGlitch(900);
  }

  malfunctions(dt) {
    const s = this.state;
    this.malfTimer -= dt;
    const risk = 1 - s.hull / s.maxHull;                 // worse at low hull
    if (this.malfTimer <= 0) {
      this.malfTimer = 34 + Math.random() * 40 - risk * 18;
      const roll = Math.random();
      if (this.cheats.god) return;
      if (roll < 0.28 + risk * 0.3 && this.car.speed > 6) this.stall();
      else if (roll < 0.62) { UI.hudGlitch(1100 + risk * 900); UI.toast('HUD flicker.', 'bad'); }
      else if (roll < 0.78) { this.misfire = true; UI.toast('Boost coil misfiring.', 'bad'); }
      else if (roll < 0.9 && this.car.nightFactor > 0.3) {
        this.car.headlightsOn = false;
        UI.toast('Headlights cut out.', 'bad');
        setTimeout(() => { this.car.headlightsOn = true; }, 7000);
      } else if (Object.keys(s.upgrades).length) {
        this.wearPart(Object.keys(s.upgrades)[0], 45);
      }
    }
    // restart a stalled engine
    if (this.car.stalled) {
      if (this.keys.KeyR) {
        this.restartHold += dt;
        UI.interact(true, 'Hold <b>R</b> &mdash; restarting engine', clamp(this.restartHold / 1.3, 0, 1));
        if (this.restartHold > 0.25 && !this._starterPlayed) { audio.sfx('starter'); this._starterPlayed = true; }
        if (this.restartHold >= 1.3) {
          this.car.stalled = false; this.restartHold = 0; this._starterPlayed = false;
          audio.sfx('catch'); audio.startEngine();
          UI.interact(false);
          UI.toast('Engine caught.', 'good');
        }
      } else { this.restartHold = 0; this._starterPlayed = false; UI.interact(true, 'Hold <b>R</b> to restart the engine', 0); }
      return true;
    }
    return false;
  }

  // ================= raiders =================
  spawnRaiders(n, close) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = close ? 60 + Math.random() * 40 : 170 + Math.random() * 90;
      const x = clamp(this.car.pos.x + Math.cos(a) * d, -960, 960);
      const z = clamp(this.car.pos.z + Math.sin(a) * d, -960, 960);
      this.raiders.push(new Raider(this.scene, this.world, x, z));
    }
    audio.sfx('warhorn');
    audio.setMusic('chase');
    this.chaseActive = true;
    UI.toast('<b>Rust Saints.</b> Engines closing.', 'bad');
    this.hint('raid', 'Outrun them, or ram one while boosting to destroy it.');
  }

  // The reticle is drawn where the turret is ACTUALLY pointing, not where the
  // cursor is, so you can see the barrel lag behind a hard turn.
  gunHud() {
    const t = this.car.turret;
    if (!t || this.onFoot || !this.aimTarget) return null;
    const p = this.aimTarget.clone().project(this.camera);
    const on = p.z < 1;
    const spec = this.car.spec.gun || {};
    const near = this.raiders.some((r) => !r.dead && !r.disabled
      && Math.hypot(r.pos.x - this.aimTarget.x, r.pos.z - this.aimTarget.z) < 7);
    return {
      name: spec.name || 'MOUNTED GUN',
      ammo: Math.max(0, Math.round(this.state.ammo)), max: this.state.maxAmmo,
      heat: this.gun.heat, seized: this.gun.seized, onTarget: near,
      sx: on ? Math.round((p.x * 0.5 + 0.5) * window.innerWidth) : null,
      sy: on ? Math.round((-p.y * 0.5 + 0.5) * window.innerHeight) : null,
    };
  }

  // Kai is hidden inside an enclosed cab, but on an open chassis (the bike, the
  // buggy) hiding him left an empty seat. Decided every frame from the chassis
  // that is actually in use, so entering, the garage and loading all agree.
  updateRider() {
    const spec = this.car.spec;
    const riding = !this.onFoot && this.runActive && this.mode !== 'title' && this.mode !== 'boot'
      && spec && spec.rider;
    if (riding) {
      this.player.show(true);
      this.player.ride(this.car, spec.rider);
    } else if (this.player.riding) {
      this.player.endRide();
      if (!this.onFoot) this.player.show(false);
    }
  }

  // ================= mounted gun =================
  // Aim is a ray from the camera through the cursor, dropped onto the plane the
  // raiders drive on. The turret is then told where to point in VEHICLE-LOCAL
  // radians, so it swings with the truck instead of fighting it.
  aimPoint() {
    const t = this.car.turret;
    const muzzle = new THREE.Vector3(), dir = new THREE.Vector3();
    t.muzzleWorld(muzzle, dir);
    this._ray = this._ray || new THREE.Raycaster();
    this._ray.setFromCamera({ x: this.gun.aimX, y: this.gun.aimY }, this.camera);
    const r = this._ray.ray;
    const plane = muzzle.y;                       // the height the guns trade at
    const denom = r.direction.y;
    let p;
    if (Math.abs(denom) > 1e-4) {
      const k = (plane - r.origin.y) / denom;
      p = k > 1 ? r.origin.clone().addScaledVector(r.direction, Math.min(k, 600)) : null;
    }
    if (!p) p = muzzle.clone().addScaledVector(dir, 120);

    // light magnetism onto a live raider near the cursor - enough that a moving
    // target is hittable from a moving truck, not enough to aim for you
    let best = null, bd = 26;
    for (const rd of this.raiders) {
      if (rd.dead || rd.disabled) continue;
      const d = Math.hypot(rd.pos.x - p.x, rd.pos.z - p.z);
      if (d < bd) { bd = d; best = rd; }
    }
    if (best) p.lerp(new THREE.Vector3(best.pos.x, best.pos.y + 1.1, best.pos.z), 0.45);
    return p;
  }

  updateGun(dt) {
    const t = this.car.turret;
    const g = this.gun;
    if (!t || this.onFoot) { g.firing = false; return; }
    const s = this.state;

    // heat: fire in bursts or the barrel seizes
    g.heat = Math.max(0, g.heat - GUN.coolRate * dt);
    if (g.seized && g.heat < 0.45) g.seized = false;

    const target = this.aimPoint();
    const local = Math.atan2(-(target.x - this.car.pos.x), -(target.z - this.car.pos.z)) - this.car.heading;
    const flat = Math.hypot(target.x - this.car.pos.x, target.z - this.car.pos.z);
    const muzzle = new THREE.Vector3(), dir = new THREE.Vector3();
    t.muzzleWorld(muzzle, dir);
    t.aim(local, Math.atan2(target.y - muzzle.y, Math.max(6, flat)), dt);
    t.update(dt);
    this.aimTarget = target;

    // the wind steps back while the gun is live, and for a beat afterwards
    this._gunHot = g.firing ? 1.6 : Math.max(0, (this._gunHot || 0) - dt);
    audio.setCombat(this._gunHot > 0 || this.chaseActive);

    g.cd = Math.max(0, g.cd - dt);
    if (!g.firing || g.cd > 0) return;
    if (g.seized) { g.cd = 0.5; audio.sfx('misfire'); return; }
    if (s.ammo <= 0) {
      g.cd = 0.6;
      audio.sfx('loot_empty');
      UI.toast('<b>Belt empty.</b> Rounds come out of wrecks and raider hulks.', 'bad');
      return;
    }
    this.fireGun(muzzle, dir);
    g.cd = 1 / GUN.rps;
  }

  fireGun(muzzle, dir) {
    const s = this.state;
    const g = this.gun;
    s.ammo--;
    g.shots++;
    g.heat = Math.min(1.2, g.heat + GUN.heatPerShot);
    if (g.heat >= 1) { g.seized = true; UI.toast('<b>Barrel glowing.</b> Let it cool.', 'bad'); }

    // cone of fire, wider the faster you are going and the hotter it is
    const sp = GUN.spread * (1 + Math.abs(this.car.speed) / 70 + g.heat * 0.8);
    const shot = dir.clone()
      .add(new THREE.Vector3((Math.random() - 0.5) * sp * 2, (Math.random() - 0.5) * sp, (Math.random() - 0.5) * sp * 2))
      .normalize();

    this.car.turret.fired();
    audio.sfx('gunshot');
    this.shake = Math.min(1.4, this.shake + 0.055);
    this.pools.smoke.burst(muzzle.clone(), 2, 2.5, 0.5, { r: 0.42, g: 0.4, b: 0.38 }, 1.2);

    // ---- hitscan against the raiders, nearest first ----
    let hit = null, hitD = GUN.range;
    const rel = new THREE.Vector3();
    for (const r of this.raiders) {
      if (r.dead) continue;
      rel.set(r.pos.x - muzzle.x, (r.pos.y + 1.1) - muzzle.y, r.pos.z - muzzle.z);
      const along = rel.dot(shot);
      if (along <= 2 || along > hitD) continue;
      const perp = Math.sqrt(Math.max(0, rel.lengthSq() - along * along));
      if (perp > GUN.hitRadius) continue;
      hit = r; hitD = along;
    }

    const spec = this.car.spec.gun || {};
    if (hit) {
      const point = muzzle.clone().addScaledVector(shot, hitD);
      this.pools.sparks.burst(point, 6, 11, 0.3, { r: 1, g: 0.78, b: 0.36 }, 1.1);
      audio.sfx('bullet_hit');
      const killed = hit.takeHit(spec.dmg || 1, this.pools);
      if (killed) this.onRaiderDisabled(hit);
      return;
    }

    // a miss still reads: dust kicks up where the round lands
    const far = muzzle.clone().addScaledVector(shot, GUN.range);
    const gy = this.world.getHeight(far.x, far.z);
    if (far.y <= gy + 2.5) {
      far.y = gy + 0.2;
      this.pools.dust.burst(far, 4, 5, 0.5, { r: 0.6, g: 0.46, b: 0.32 }, 1.3);
    }
  }

  // a raider shot to a stop: it is a smoking hulk you can strip, not confetti
  onRaiderDisabled(r) {
    const s = this.state;
    s.raidersKilled++;
    this.taskEvent('kill');
    this.state.freedom = clamp(this.state.freedom + 2, 0, 100);
    audio.sfx('explosion');
    this.hitStop = 0.05;
    this.shake = Math.min(1.5, this.shake + 0.9);

    const scrap = 6 + Math.floor(Math.random() * 7);
    const fuel = 5 + Math.floor(Math.random() * 8);
    const ammo = 4 + Math.floor(Math.random() * 7);
    this.add('scrap', scrap);
    this.add('fuel', fuel);
    this.add('ammo', ammo);
    UI.toast(`<b>Raider disabled.</b> Stripped the hulk: ${scrap} scrap, ${fuel} fuel, ${ammo} rounds.`, 'good');
  }

  updateRaiders(dt) {
    const cheats = this.cheats;
    let nearest = 1e9;
    const audioList = [];
    const fwd = this.car.forward();
    for (const r of this.raiders) {
      if (r.dead) continue;
      const pre = Math.hypot(r.pos.x - this.car.pos.x, r.pos.z - this.car.pos.z);
      const dist = r.update(dt, this.car.pos, pre < 300);
      nearest = Math.min(nearest, dist);
      // stereo bearing for the engine loop
      const to = new THREE.Vector3(r.pos.x - this.car.pos.x, 0, r.pos.z - this.car.pos.z).normalize();
      const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
      if (!r.disabled) audioList.push({ dist, pan: to.dot(side) });
      if (r.disabled) {
        // a dead hulk still smokes for a while, then the desert takes it
        if (Math.random() < dt * 2.5)
          this.pools.smoke.burst(r.pos.clone().setY(r.pos.y + 1.5), 2, 2.2, 2.4,
            { r: 0.24, g: 0.22, b: 0.21 }, 1.5);
        if (r.disabledT > 14) r.explode(this.pools, this.scene);
        continue;
      }
      if (dist < 6) {
        const now = performance.now();
        if (this.car.speed > 26 && this.keys.Space && !this.car.stalled) {
          // ram it while boosting
          r.explode(this.pools, this.scene);
          this.state.raidersKilled++;
          this.taskEvent('kill');
          this.add('scrap', 8 + Math.floor(Math.random() * 7));
          audio.sfx('ram'); audio.sfx('explosion');
          this.hitStop = 0.06; this.shake = Math.min(1.4, this.shake + 1.1);
          this.state.freedom = clamp(this.state.freedom + 2, 0, 100);
        } else if (now - r.rammedAt > 1200) {
          r.rammedAt = now;
          this.damage(9, 'ram');
          audio.sfx('ram');
          this.hitStop = 0.05; this.shake = Math.min(1.4, this.shake + 0.9);
        }
      }
    }
    this.raiders = this.raiders.filter((r) => !r.dead);
    audio.setRaiders(audioList.sort((a, b) => a.dist - b.dist).slice(0, 3));

    const chasing = this.raiders.length > 0 && nearest < 220;
    if (chasing !== this.chaseActive) {
      this.chaseActive = chasing;
      if (chasing) audio.setMusic('chase');
      else audio.setMusic(this.act >= 4 ? 'finale' : this.weather === 'sandstorm' ? 'storm' : 'explore');
    }
    // raiders give up if far away
    this.raiders = this.raiders.filter((r) => {
      const d = Math.hypot(r.pos.x - this.car.pos.x, r.pos.z - this.car.pos.z);
      if (d > 620) { this.scene.remove(r.group); return false; }
      return true;
    });

    // ambient spawns
    this.raidTimer = (this.raidTimer || 60) - dt;
    if (this.raidTimer <= 0) {
      const rate = this.diff().raiders * (this.flags.choice2 === 'refuse' ? 1.9 : 1)
        * (this.flags.choice1 === 'drive' ? 1.3 : 1) * (this.act >= 4 ? 2.2 : 1)
        * (this.flags.convoyBroken ? 0.55 : 1)
        * (this.flags.safePassageUntil > this.state.time ? 0.3 : 1);
      this.raidTimer = Math.max(22, 95 / rate);
      const homeD = Math.hypot(this.car.pos.x - this.world.landmarks[0].pos.x,
        this.car.pos.z - this.world.landmarks[0].pos.z);
      if (this.act >= 2 && this.raiders.length < 4 && homeD > 180) this.spawnRaiders(this.act >= 4 ? 2 : 1);
    }
  }

  // ================= looting =================
  // ================= interaction =================
  // What does holding E do right here? Locations offer services and nodes,
  // not just loot piles.
  getInteraction() {
    const s = this.state;
    const lm = this.world.landmarkAt(this.car.pos, 1.25);
    const tithe = TASKS.find((t) => t.id === 'rust_tithe');

    // --- settlement services ---
    if (lm && lm.id === 'rust' && !this.taskDone('rust_tithe') && this.taskAvailable(tithe))
      return s.fuel >= 40
        ? { kind: 'tithe', label: 'Hold <b>E</b> to pay Marrow the fuel tithe (40 fuel)' }
        : { kind: 'none', label: 'The Saints want 40 fuel for safe passage. You do not have it.' };
    if (lm && lm.id === 'tidewell' && !this.taskDone('tide_media') && this.taskDone('tide_reach'))
      return s.scrap >= 25
        ? { kind: 'scrapgift', label: 'Hold <b>E</b> to hand Tidewell filter media (25 scrap)' }
        : { kind: 'none', label: 'Tidewell needs 25 scrap for intake screens.' };

    if (lm && lm.id === 'ember' && this.flags.clinic) {
      const cool = BALANCE.upkeepInterval;
      const ready = this.flags.clinicUsed === undefined || s.time - this.flags.clinicUsed > cool;
      if (s.hull < s.maxHull - 5)
        return ready
          ? { kind: 'clinic', label: "Hold <b>E</b> at Dr. Ansel's clinic to patch the Drifter" }
          : { kind: 'none', label: 'The clinic is busy &mdash; ' + fmtTime(cool - (s.time - this.flags.clinicUsed)) };
    }

    // --- points of interest: services and nodes ---
    const poi = this.world.nearestPOI(this.car.pos, 30);
    if (poi) {
      const cool = BALANCE.upkeepInterval;
      const ready = (poi.lastUse === undefined) || (s.time - poi.lastUse > cool);
      const node = NODES[poi.id];
      const needLine = (n) => {
        const short = Math.max(0, n.cost - Math.floor(s.scrap));
        return short > 0
          ? `<span class="c-hull">Need ${n.cost} scrap &mdash; you have ${Math.floor(s.scrap)}.</span>` +
            `<br><span style="font-size:14px;opacity:.85">Strip about ${Math.ceil(short / 4)} more wreck(s).</span>`
          : `Hold <b>E</b> &mdash; ${n.verb} (${n.cost} scrap)` +
            `<br><span style="font-size:14px;opacity:.85">Then: ${n.gives}.</span>`;
      };
      if (poi.id === 'tower')
        return poi.repaired
          ? { kind: 'rescan', poi, label: 'Hold <b>E</b> to rescan &mdash; maps every wreck for ' + fmtTime(BALANCE.towerScanTime) }
          : (s.scrap >= node.cost
              ? { kind: 'service', poi, cost: node.cost, label: needLine(node) }
              : { kind: 'none', label: needLine(node) });
      if (poi.id === 'gas') {
        if (!this.flags.fuelNode)
          return s.scrap >= node.cost
            ? { kind: 'service', poi, cost: node.cost, label: needLine(node) }
            : { kind: 'none', label: needLine(node) };
        return ready
          ? { kind: 'draw', poi, res: 'fuel', amount: 35, label: 'Hold <b>E</b> to draw 35 fuel from the reservoir' }
          : { kind: 'none', label: 'Pump recharging &mdash; ' + fmtTime(cool - (s.time - poi.lastUse)) };
      }
      if (poi.id === 'oasis') {
        if (!this.flags.waterNode)
          return s.scrap >= node.cost
            ? { kind: 'service', poi, cost: node.cost, label: needLine(node) }
            : { kind: 'none', label: needLine(node) };
        return ready
          ? { kind: 'draw', poi, res: 'water', amount: 30, label: 'Hold <b>E</b> to draw 30 water from the well' }
          : { kind: 'none', label: 'Well refilling &mdash; ' + fmtTime(cool - (s.time - poi.lastUse)) };
      }
      if (poi.id === 'yard') {
        const st = this.taskState('poi_yard');
        const need = (TASKS.find((t) => t.id === 'poi_yard') || {}).need || 4;
        const done = Math.min(st.p, need);
        if (this.flags.freeBuild)
          return { kind: poi.looted ? 'none' : 'poi', poi,
            label: 'Chassis recovered &mdash; <b>one free build waiting at Ember Hollow</b> (press C there)' };
        const tail = `<br><span style="font-size:14px;opacity:.85">Wrecks stripped here: ` +
          `<b>${done}/${need}</b> &mdash; strip ${need} for a free upgrade at the bench.</span>`;
        if (!poi.looted) return { kind: 'poi', poi, label: 'Hold <b>E</b> to strip ' + poi.name + tail };
        return { kind: 'none', label: 'Car Graveyard' + tail };
      }
      if (!poi.looted) {
        const r = SITE_RES[poi.id];
        const give = r && r !== 'intel'
          ? `<br><span style="font-size:14px;opacity:.85">Mostly <b style="color:${RES_COLOR[r]}">${r}</b> here.</span>` : '';
        return { kind: 'poi', poi, label: 'Hold <b>E</b> to strip ' + poi.name + give };
      }
    }

    const w = this.world.nearestWreck(this.car.pos, 11);
    if (w) return { kind: 'wreck', wreck: w, label: 'Hold <b>E</b> to strip the wreck' };
    return null;
  }

  updateInteract(dt) {
    if (this.car.stalled) return;
    this.world.clearHighlights();
    const it = this.getInteraction();
    if (!it || this.car.speed > 7) { this.lootHold = 0; UI.interact(false); return; }
    if (it.poi) this.world.setHighlight(it.poi, true);
    if (it.wreck) this.world.setHighlight(it.wreck, true);

    const poi = it.poi || this.world.nearestPOI(this.car.pos, 30);
    if (poi && !poi.found) {
      poi.found = true;
      audio.sfx('objective');
      const L = LOCATIONS[poi.id];
      UI.toast('<b>' + poi.name + ' discovered.</b>' + (L ? '<br>' + L.purpose : ''), 'good');
    }

    if (it.kind === 'none') { this.lootHold = 0; UI.interact(true, it.label, 0); return; }

    if (this.keys.KeyE) {
      this.lootHold += dt;
      audio.sfx('loot_tick', { k: this.lootHold / 1.5 });
      UI.interact(true, it.label, clamp(this.lootHold / 1.5, 0, 1));
      if (this.lootHold >= 1.5) { this.lootHold = 0; this.doInteract(it); }
    } else {
      this.lootHold = 0;
      UI.interact(true, it.label, 0);
      this.hint('loot', 'Hold <b>E</b> to work a site. Loot gets richer the further you are from home.');
    }
  }

  doInteract(it) {
    const s = this.state;
    switch (it.kind) {
      case 'wreck': this.lootTarget(it.wreck, false); break;
      case 'poi': this.lootTarget(it.poi, true); break;
      case 'rescan':
        this.flags.towerScanUntil = s.time + BALANCE.towerScanTime;
        audio.sfx('objective');
        UI.toast('<b>Relay rescan.</b> Every wreck in the waste is on your map for ' +
          fmtTime(BALANCE.towerScanTime) + '.', 'good');
        break;
      case 'service': {
        if (s.scrap < it.cost) { UI.toast('Needs ' + it.cost + ' scrap.', 'bad'); audio.sfx('loot_empty'); return; }
        s.scrap -= it.cost;
        it.poi.repaired = true;
        audio.sfx('craft_hit');
        setTimeout(() => audio.sfx('craft_ok'), 400);
        if (it.poi.id === 'tower') this.flags.towerScanUntil = s.time + BALANCE.towerScanTime;
        // The node goes live because the work was done, not because a task
        // happened to be active. taskEvent below still pays its own reward.
        if (it.poi.id === 'gas') this.flags.fuelNode = true;
        if (it.poi.id === 'oasis') this.flags.waterNode = true;
        const n2 = NODES[it.poi.id];
        if (n2) UI.toast(`<b>${it.poi.name} restored.</b><br>${n2.gives[0].toUpperCase()}${n2.gives.slice(1)}.`, 'good');
        this.taskEvent('service', it.poi.id);
        break;
      }
      case 'draw':
        it.poi.lastUse = s.time;
        this.add(it.res, it.amount);
        audio.sfx('deliver');
        UI.toast('Drew ' + it.amount + ' ' + it.res + ' from <b>' + it.poi.name + '</b>.', 'good');
        break;
      case 'clinic':
        this.flags.clinicUsed = s.time;
        this.add('hull', 45);
        this.repairDamage();
        audio.sfx('deliver');
        UI.toast('Dr. Ansel patched the hull and told you to sleep. You will not.', 'good');
        break;
      case 'tithe':
        if (s.fuel < 40) return;
        this.add('fuel', -40, true);
        audio.sfx('choice');
        this.taskEvent('tithe');
        break;
      case 'scrapgift':
        if (s.scrap < 25) return;
        s.scrap -= 25;
        audio.sfx('deliver');
        this.taskEvent('scrapgift', null, 25);
        break;
      default: break;
    }
  }

  lootTier() {
    const home = this.world.landmarks[0].pos;
    const d = Math.hypot(this.car.pos.x - home.x, this.car.pos.z - home.z);
    for (const t of BALANCE.lootTiers) if (d < t.dist) return t;
    return BALANCE.lootTiers[BALANCE.lootTiers.length - 1];
  }

  lootTarget(t, isPoi) {
    const tier = this.lootTier();
    const rad = this.world.hazardAt(this.car.pos.x, this.car.pos.z).rad;
    const mult = tier.mult * (1 + rad * 1.2) * (this.flags.scavenger ? 1.25 : 1);
    let got = 0;
    const give = (kind, base) => {
      let amt = Math.round(base * mult * (0.7 + Math.random() * 0.7));
      if (kind === 'water' && this.weather === 'acidrain') amt *= 2;
      if (amt > 0) got += this.add(kind, amt);
    };
    if (isPoi) {
      for (const [k, v] of Object.entries(t.loot)) give(k, v);
      t.looted = true;
      if (t.note) UI.toast(`<span class="cyan">LOG:</span> ${t.note}`, 'cy');
      this.state.looted++;
      audio.sfx('loot_ok');
      this.taskEvent('loot_poi', t.id);
      if (t.id === 'clinic' || t.id === 'station' || t.id === 'lobby') this.taskEvent('citysite');
      if (t.id === 'drone') {
        this.state.freedom = clamp(this.state.freedom + 3, 0, 100);
        this.state.gridTech++;
        this.taskEvent('tech');
      }
      if (t.id === 'yard') this.taskEvent('loot_yard');
      return;
    }
    if (Math.random() < 0.12 * (1 / tier.mult)) {
      audio.sfx('loot_empty');
      UI.toast(`Picked clean. (This close to home everything is ${tier.label}.)`);
      t.looted = true;
      t.ring.visible = false;
      // an empty wreck still counts as a wreck stripped on site - otherwise the
      // graveyard task can eat its own wrecks and become impossible
      const yd = this.world.pois.find((p) => p.id === 'yard');
      if (yd && Math.hypot(t.pos.x - yd.pos.x, t.pos.z - yd.pos.z) < 170)
        this.taskEvent('loot_yard');
      return;
    }
    give('scrap', 7); give('fuel', 6); give('water', 6); give('food', 5);
    // loose belts and boxes in the footwells
    if (Math.random() < 0.55)
      this.add('ammo', GUN.lootAmmo[0] + Math.floor(Math.random() * (GUN.lootAmmo[1] - GUN.lootAmmo[0] + 1)));
    t.looted = true;
    t.ring.visible = false;
    this.state.looted++;
    audio.sfx('loot_ok');
    // Grid hardware only survives inside the radiation zones
    if (t.rad) {
      this.state.gridTech++;
      this.taskEvent('tech');
      UI.toast('<span class="cyan">Grid-stamped hardware recovered.</span>', 'cy');
    }
    const yard = this.world.pois.find((p) => p.id === 'yard');
    if (yard && Math.hypot(t.pos.x - yard.pos.x, t.pos.z - yard.pos.z) < 170)
      this.taskEvent('loot_yard');
    if (got === 0) UI.toast('No room in the cargo bay.', 'bad');
  }

  // ---------- settlement development ----------
  // Stage is earned: people, supplies, a working purifier and finished work.
  settlementScore() {
    const s = this.state;
    let n = 0;
    if (s.population >= 42) n++;                               // more mouths, more hands
    if (s.morale >= 60) n++;
    if (this.stockTime() >= BALANCE.upkeepInterval * 2) n++;   // a real buffer, not a day
    if (s.purifier >= 60) n++;
    if (s.tasksDone >= 4) n++;
    if (s.rescue.settled.length >= 1) n++;
    if (s.delivered >= 80) n++;
    return n;
  }
  settlementStage() {
    const n = this.settlementScore();
    return n >= 6 ? 3 : n >= 4 ? 2 : 1;
  }
  refreshSettlement() {
    const stage = this.settlementStage();
    if (this.world.setSettlementStage(stage) && stage > (this.state.settlementStage || 1)) {
      this.state.settlementStage = stage;
      audio.sfx('deliver');
      const names = { 2: 'A GROWING COMMUNITY', 3: 'EMBER HOLLOW REBUILT' };
      const blurb = {
        2: 'New shelters, a second fire, water tanks on the rack and a stall that is ' +
           'actually trading. Drive home and look at it.',
        3: 'Roofed houses, a turbine turning on the overpass, greenhouses under glass, ' +
           'lights strung the length of the arch, and a second vehicle up on blocks.',
      };
      UI.toast(`<b>${names[stage]}</b><br>${blurb[stage]}`, 'good');
      if (!this.dialogueActive && !this.ending)
        UI.dialogue([{ who: 'sol', text: stage === 3
          ? 'Forty-odd people, light after dark, and food that we grew. Kai, this is a town now. Say it out loud once.'
          : 'There are more tents than there were, and somebody is trading again. It is starting to look like somewhere.' }]);
    }
    this.state.settlementStage = stage;
  }

  // ================= FOUR SOULS IN THE DUST =================
  // Signal -> drive out -> triage decision -> carry them home -> they live there.
  rescueState() { return this.state.rescue; }

  async startRescue(forced) {
    const R = this.state.rescue;
    if (R.stage !== 'none' && !forced) return;
    if (forced) this.ensureRun();
    R.stage = 'signal';
    this.world.showRescueSite(true);
    audio.sfx('radio_warn');
    await this.say(SCRIPTS.rescue_signal, { cinematic: true });
    if (!this.alive() && !forced) return;
    this.objective('FOUR SOULS IN THE DUST &mdash; reach the stranded transport.',
      this.world.rescuePos, 'TRANSPORT AURELIA');
    R.stage = 'enroute';
    R.deadline = this.state.time + 420;      // they have about seven minutes of water
    UI.toast('<b>FOUR SOULS IN THE DUST</b><br>A convoy transport is down east of the ' +
      'drowned towers. Four people, and they are out of water.', 'cy');
  }

  // called from checkEvents when the player is at the site
  async rescueArrival() {
    const R = this.state.rescue;
    if (this.dialogueActive) return;

    if (R.stage === 'enroute') {
      R.stage = 'met';
      await this.say(SCRIPTS.rescue_arrive, { cinematic: true });
      UI.survivorCards(SURVIVORS, R.taken);
      const pick = await UI.dialogue(SCRIPTS.rescue_choice, { cinematic: true });
      UI.hideSurvivorCards();
      R.choice = pick || 'builders';
      if (pick === 'all') {
        // the cost of taking everyone: the cargo goes into the sand
        const dumpedW = Math.round(this.state.water * 0.6);
        const dumpedF = Math.round(this.state.food * 0.6);
        const dumpedS = Math.round(this.state.scrap * 0.5);
        this.add('water', -dumpedW, true); this.add('food', -dumpedF, true);
        this.state.scrap = Math.max(0, this.state.scrap - dumpedS);
        R.taken = ['bex', 'ansel', 'ruth', 'juno'];
        R.overloaded = true;
        await UI.dialogue(SCRIPTS.rescue_all);
        UI.toast(`Cargo dumped: ${dumpedW} water, ${dumpedF} food, ${dumpedS} scrap. ` +
          'The Drifter is overloaded and slow.', 'bad');
        this.state.loyalty = clamp(this.state.loyalty + 20, 0, 100);
      } else {
        R.taken = pick === 'healers' ? ['ansel', 'juno'] : ['bex', 'ruth'];
        R.waiting = SURVIVORS.map((s) => s.id).filter((id) => !R.taken.includes(id));
        await UI.dialogue(SCRIPTS.rescue_two);
        this.state.loyalty = clamp(this.state.loyalty + 10, 0, 100);
        UI.toast(`Aboard: <b>${R.taken.map(this.survivorName).join(' and ')}</b>. ` +
          `<b>${R.waiting.map(this.survivorName).join(' and ')}</b> are waiting at the fire ` +
          `&mdash; come back before their water runs out.`, 'cy');
      }
      for (const id of R.taken) this.world.setSurvivorPresent(id, false);
      R.stage = 'carrying';
      this.objective('Carry the survivors home to Ember Hollow.',
        this.world.landmarks[0].pos, 'EMBER HOLLOW');
      return;
    }

    if (R.stage === 'second' && R.waiting.length) {
      await UI.dialogue(SCRIPTS.rescue_second_run);
      for (const id of R.waiting) this.world.setSurvivorPresent(id, false);
      R.taken = R.taken.concat(R.waiting);
      R.waiting = [];
      R.stage = 'carrying';
      this.state.loyalty = clamp(this.state.loyalty + 16, 0, 100);
      this.objective('Carry them home to Ember Hollow.', this.world.landmarks[0].pos, 'EMBER HOLLOW');
      UI.toast('Everyone is aboard. Drive.', 'good');
    }
  }

  survivorName(id) {
    const s = SURVIVORS.find((x) => x.id === id);
    return s ? s.name : id;
  }

  // dropping them at the Hollow is what actually makes the benefits real
  async rescueHomecoming() {
    const R = this.state.rescue;
    if (!R.taken.length || this.dialogueActive) return;
    const arrived = R.taken.slice();
    R.taken = [];
    for (const id of arrived) {
      if (!R.settled.includes(id)) R.settled.push(id);
      this.state.population += 1;
      this.world.addSettler(id);
    }
    R.overloaded = false;
    this.state.morale = clamp(this.state.morale + 8 * arrived.length, 0, 100);
    this.add('scrap', 20);
    audio.sfx('deliver');
    await this.say(SCRIPTS.rescue_home, { cinematic: true });
    for (const id of arrived) {
      const s = SURVIVORS.find((x) => x.id === id);
      UI.toast(`<b>${s.name} &middot; ${s.role}</b> joined Ember Hollow.<br>` +
        `<span class="cyan">${s.gives}</span>`, 'good');
      const sc = SCRIPTS[id + '_settled'];
      if (sc) await this.say(sc);
    }
    this.applySurvivorBenefits();
    this.refreshSettlement();

    if (R.waiting.length) {
      R.stage = 'second';
      this.objective('Go back for the others before their water runs out.',
        this.world.rescuePos, 'TRANSPORT AURELIA');
      UI.toast(`<b>${R.waiting.map(this.survivorName).join(' and ')}</b> are still out there.`, 'bad');
    } else {
      R.stage = 'done';
      R.complete = true;
      this.taskEvent('rescue');
      this.objective('Ember Hollow is bigger than you left it.', null);
      UI.toast('<b>MISSION COMPLETE &middot; FOUR SOULS IN THE DUST</b>', 'good');
      audio.sfx('craft_ok');
    }
  }

  // the survivors who did not make it back in time
  rescueTimeout() {
    const R = this.state.rescue;
    if (!R.waiting.length || R.lost.length) return;
    R.lost = R.waiting.slice();
    R.waiting = [];
    for (const id of R.lost) this.world.setSurvivorPresent(id, false);
    this.state.loyalty = clamp(this.state.loyalty - 14, 0, 100);
    this.state.morale = clamp(this.state.morale - 10, 0, 100);
    R.stage = R.settled.length ? 'done' : 'failed';
    R.complete = true;
    audio.sfx('meter_down');
    UI.dialogue(SCRIPTS.rescue_too_late);
    UI.toast(`<b>${R.lost.map(this.survivorName).join(' and ')}</b> left the transport on foot. ` +
      'They are not out there any more.', 'bad');
    this.objective('Ember Hollow.', this.world.landmarks[0].pos, 'EMBER HOLLOW');
  }

  has_survivor(id) { return this.state.rescue.settled.includes(id); }

  // Every benefit is a real state change, not a line of dialogue.
  applySurvivorBenefits() {
    const R = this.state.rescue;
    this.flags.freeRepairs = R.settled.includes('bex');     // Bex: free welds, cheaper bench
    this.flags.clinic = R.settled.includes('ansel');        // Ansel: clinic + nobody dies of thirst
    this.flags.waterEngineer = R.settled.includes('ruth');  // Ruth: purifier decays slower
    this.flags.scavenger = R.settled.includes('juno');      // Juno: better loot, wrecks mapped
    if (this.flags.clinic) this.state.maxHullBonus = 10;
    this.applyUpgrades();
  }

  craftDiscount() { return this.flags.freeRepairs ? 0.75 : 1; }

  // ================= ON FOOT / PARKED VEHICLES =================
  // One physics body still does the driving. Kai is a separate actor, and the
  // vehicles you are not in are parked display meshes carrying their own
  // fuel and condition.
  initParkedVehicles() {
    for (const p of this.parked) if (p.mesh) this.scene.remove(p.mesh);
    this.parked = [];
    const W = this.world;
    const city = W.landmarks[4].pos;
    const spots = [
      { id: 'pickup', x: city.x + 60,  z: city.z + 70,  h: 2.2,  fuel: 0.58, cond: 0.62 },
      { id: 'buggy',  x: city.x - 120, z: city.z + 40,  h: 0.6,  fuel: 0.84, cond: 0.35 },
      { id: 'truck',  x: city.x + 150, z: city.z + 110, h: 3.5,  fuel: 0.34, cond: 0.93 },
      { id: 'bike',   x: W.pois[2].pos.x + 14, z: W.pois[2].pos.z + 10, h: 1.2, fuel: 0.72, cond: 0.46 },
      { id: 'pickup', x: W.landmarks[0].pos.x + 54, z: W.landmarks[0].pos.z - 24, h: 2.0, fuel: 0.45, cond: 0.78 },
      { id: 'buggy',  x: W.pois[5].pos.x + 18, z: W.pois[5].pos.z - 12, h: 4.1, fuel: 0.66, cond: 0.52 },
    ];
    for (const s of spots) {
      const spec = VEHICLES[s.id];
      if (!spec) continue;
      const g = new THREE.Group();
      g.userData.wheels = [];
      spec.build(g);
      const holder = new THREE.Group();
      holder.add(g);
      holder.position.set(s.x, W.getHeight(s.x, s.z) + spec.hoverH, s.z);
      holder.rotation.y = s.h;
      this.scene.add(holder);
      this.parked.push({
        id: s.id, mesh: holder, pos: new THREE.Vector3(s.x, 0, s.z), heading: s.h,
        fuel: s.fuel, cond: s.cond,
      });
      this.world._addCollider(s.x, s.z, 2.4);
    }
  }

  nearestParked(range = 9) {
    let best = null, bd = range;
    const p = this.onFoot ? this.player.pos : this.car.pos;
    for (const v of this.parked) {
      const d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // E taps toggle between walking and driving
  toggleRide() {
    if (this.onFoot) {
      const v = this.nearestParked(9);
      if (!v) { UI.toast('Nothing to drive here.', 'bad'); return; }
      this.enterVehicle(v);
    } else {
      this.exitVehicle();
    }
  }

  enterVehicle(v) {
    const spec = VEHICLES[v.id];
    // stash whatever Kai was driving before, if anything
    this.car.setVehicle(v.id);
    this.car.reset(v.pos.x, v.pos.z, v.heading);
    this.state.fuel = Math.round(v.fuel * this.state.maxFuel);
    this.state.hull = Math.round(v.cond * this.state.maxHull);
    this.scene.remove(v.mesh);
    this.parked = this.parked.filter((p) => p !== v);
    this.activeParked = v;
    this.onFoot = false;
    this.player.show(false);
    this.car.group.visible = true;
    audio.startEngine();
    audio.sfx('catch');
    UI.toast(`Driving <b>${spec.name}</b> &middot; fuel ${Math.round(v.fuel * 100)}% ` +
      `&middot; condition ${Math.round(v.cond * 100)}%`, 'good');
  }

  exitVehicle() {
    if (this.car.speed > 4) { UI.toast('Stop first.', 'bad'); return; }
    const spec = this.car.spec;
    // park the car you were in, carrying its current fuel and condition
    const g = new THREE.Group();
    g.userData.wheels = [];
    spec.build(g);
    const holder = new THREE.Group();
    holder.add(g);
    holder.position.copy(this.car.group.position);
    holder.rotation.y = this.car.heading;
    this.scene.add(holder);
    const rec = {
      id: this.car.vehicleId, mesh: holder,
      pos: new THREE.Vector3(this.car.pos.x, 0, this.car.pos.z), heading: this.car.heading,
      fuel: clamp(this.state.fuel / this.state.maxFuel, 0, 1),
      cond: clamp(this.state.hull / this.state.maxHull, 0, 1),
    };
    this.parked.push(rec);

    const side = new THREE.Vector3(-this.car.forward().z, 0, this.car.forward().x);
    this.player.reset(this.car.pos.x + side.x * 2.6, this.car.pos.z + side.z * 2.6, this.car.heading);
    this.player.show(true);
    this.car.group.visible = false;
    this.onFoot = true;
    audio.stopEngine();
    audio.sfx('click');
    UI.toast('On foot. Press <b>E</b> beside a vehicle to drive it.', 'cy');
  }

  // prompt + interaction while walking
  updateFoot(dt) {
    const input = this.readInput();
    this.player.update(dt, { throttle: input.throttle, steer: input.steer, run: !!this.keys.ShiftLeft || !!this.keys.ShiftRight });

    // Kai still drinks and eats
    const dr = this.diff().drain * dt * this.cheats.speed;
    if (!this.cheats.inf) {
      this.state.water = Math.max(0, this.state.water - BALANCE.waterPerSec * dr * 0.6
        * (this.weather === 'heatwave' ? 2 : 1));
      this.state.food = Math.max(0, this.state.food - BALANCE.foodPerSec * dr * 0.6);
    }
    if (this.state.water <= 0) this.damage(2.0 * dt, 'thirst');

    const v = this.nearestParked(9);
    if (v) {
      const spec = VEHICLES[v.id];
      UI.interact(true, `Press <b>E</b> to drive <b>${spec.name}</b><br>` +
        `<span style="font-size:15px;opacity:.85">fuel ${Math.round(v.fuel * 100)}% ` +
        `&middot; condition ${Math.round(v.cond * 100)}%</span>`, 0);
    } else UI.interact(false);

    // fog of war still reveals as Kai walks
    const G = this.fogSize;
    const fi = clamp(Math.floor((this.player.pos.x + 1000) / 2000 * G), 0, G - 1);
    const fj = clamp(Math.floor((this.player.pos.z + 1000) / 2000 * G), 0, G - 1);
    this.fog[fj * G + fi] = 1;
  }

  // ================= guided induction =================
  startTutorial(fromMenu) {
    this.tut = { active: true, i: -1, mem: {}, holdT: 0, complete: false };
    this.tutFlags = {};
    this.advanceTutorial();
    if (fromMenu) UI.toast('<b>Runner\u2019s Induction started.</b> Follow the panel on the left.', 'cy');
  }
  stopTutorial(finished) {
    this.tut.active = false;
    UI.hideInduction();
    if (finished) {
      audio.sfx('craft_ok');
      UI.toast('<b>Induction complete.</b> You are a Runner. Everything from here is yours to lose.', 'good');
    } else UI.toast('Tutorial skipped. Press F2 to restart it any time.');
  }
  advanceTutorial() {
    const t = this.tut;
    t.i++;
    t.holdT = 0;
    t.complete = false;
    if (t.i >= TUTORIAL.length) { this.stopTutorial(true); return; }
    t.mem = {};
    const step = TUTORIAL[t.i];
    if (step.init) { try { step.init(this, t.mem); } catch (e) { console.warn('[tutorial]', e); } }
    audio.sfx('objective');
  }
  tutorialTick(dt) {
    const t = this.tut;
    if (!t.active || this.ending) return;
    const step = TUTORIAL[t.i];
    if (!step) return;
    let pct = 0;
    try { pct = step.progress ? step.progress(this, t.mem) : (t.complete ? 1 : 0); } catch (e) {}
    if (!t.complete) {
      let ok = false;
      try { ok = !!step.done(this, t.mem); } catch (e) {}
      if (ok) {
        t.complete = true;
        pct = 1;
        audio.sfx('loot_ok');
      }
    }
    if (t.complete) {
      t.holdT += dt;
      if (t.holdT > (step.autoAfter || 1.6)) {
        this.advanceTutorial();
        if (!t.active) return;          // the last step closed the panel; leave it closed
        return;                         // the new step renders on the next tick
      }
    }
    UI.induction(this, step, t.i, TUTORIAL.length, t.complete ? 1 : pct, t.complete);
  }

  // ================= tasks =================
  // Each location states what it is for; tasks are the work it asks of you.
  taskState(id) {
    if (!this.state.tasks[id]) this.state.tasks[id] = { p: 0, done: false };
    return this.state.tasks[id];
  }
  taskDone(id) { return !!(this.state.tasks[id] && this.state.tasks[id].done); }
  taskAvailable(t) {
    if (this.act < (t.act || 1)) return false;
    if (t.requires && !this.taskDone(t.requires)) return false;
    return true;
  }
  taskBlockedBy(t) {
    if (t.requires && !this.taskDone(t.requires)) {
      const r = TASKS.find((x) => x.id === t.requires);
      return r ? 'needs: ' + r.title : 'locked';
    }
    if (this.act < (t.act || 1)) return 'opens in act ' + t.act;
    return null;
  }
  activeTasks() {
    return TASKS.filter((t) => !this.taskDone(t.id) && this.taskAvailable(t));
  }

  // Generic progress matcher. Everything that happens in the world calls this.
  taskEvent(type, key, amount = 1) {
    for (const t of TASKS) {
      if (t.type !== type) continue;
      if (t.key && t.key !== key) continue;
      const st = this.taskState(t.id);
      if (st.done || !this.taskAvailable(t)) continue;
      st.p += amount;
      const need = t.need || 1;
      if (st.p >= need) this.completeTask(t);
      else {
        audio.sfx('meter_up');
        UI.toast(`<b>${t.title}</b> &middot; ${Math.min(st.p, need)}/${need}`, 'cy');
      }
    }
  }

  completeTask(t) {
    const st = this.taskState(t.id);
    st.done = true;
    st.p = t.need || 1;
    const r = t.reward || {};
    if (r.scrap) this.add('scrap', r.scrap, true);
    if (r.fuel) this.add('fuel', r.fuel, true);
    if (r.water) this.add('water', r.water, true);
    if (r.food) this.add('food', r.food, true);
    if (r.purifier) { this.state.purifier = Math.min(100, this.state.purifier + r.purifier); this.world.purifierPct = this.state.purifier; }
    if (r.morale) this.state.morale = clamp(this.state.morale + r.morale, 0, 100);
    if (r.loyalty) this.state.loyalty = clamp(this.state.loyalty + r.loyalty, 0, 100);
    if (r.freedom) this.state.freedom = clamp(this.state.freedom + r.freedom, 0, 100);
    if (r.population) this.state.population = Math.min(60, this.state.population + r.population);
    if (t.unlock) this.applyUnlock(t.unlock);
    this.state.tasksDone = (this.state.tasksDone || 0) + 1;

    audio.sfx('craft_ok');
    const bits = Object.entries(r).filter(([, v]) => v)
      .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k}`).join(', ');
    UI.toast(`<b>TASK COMPLETE &middot; ${t.title}</b><br>${t.done}` +
      (bits ? `<br><span class="cyan">${bits}</span>` : ''), 'good');
    const who = TASK_VOICE[t.id];
    if (who && !this.dialogueActive && !this.ending)
      setTimeout(() => { if (!this.dialogueActive && !this.ending) UI.dialogue([{ who, text: t.done, glitch: who === 'meridian' }]); }, 900);
  }

  applyUnlock(id) {
    switch (id) {
      case 'fuel_node': this.flags.fuelNode = true; break;
      case 'water_node': this.flags.waterNode = true; break;
      case 'tidewell_water': this.flags.tidewellWater = true; break;
      case 'safe_passage': this.flags.safePassageUntil = this.state.time + 300; break;
      case 'convoy_broken': this.flags.convoyBroken = true; break;
      case 'survivors': break;
      case 'free_build': this.flags.freeBuild = true;
        UI.toast('A free build is waiting at the bench.', 'good'); break;
      case 'sixth_seat': this.flags.sixthSeat = true;
        UI.toast('<span class="cyan">Grid tech secured.</span> MERIDIAN now has something to lose.', 'cy'); break;
      default: break;
    }
  }

  // Arriving somewhere should tell you what the place is for and what it wants.
  announceLocation(id) {
    const L = LOCATIONS[id];
    if (!L) return;
    const mine = TASKS.filter((t) => t.loc === id && !this.taskDone(t.id) && this.taskAvailable(t));
    const done = TASKS.filter((t) => t.loc === id && this.taskDone(t.id)).length;
    const total = TASKS.filter((t) => t.loc === id).length;
    audio.sfx('objective');
    let body = `<b>${L.name}</b> &middot; <span class="cyan">${L.role}</span><br>${L.purpose}`;
    if (mine.length) {
      body += `<br><b>Here:</b> ${mine.map((t) => t.title).join(' &middot; ')}`;
      body += `<br><span class="cyan">${mine[0].brief}</span>`;
    } else if (total) {
      body += `<br><span class="cyan">Everything this place asked of you is done (${done}/${total}).</span>`;
    }
    UI.toast(body, 'cy');
  }

  checkLocationArrival() {
    const lm = this.world.landmarkAt(this.car.pos, 1.25);
    const poi = this.world.nearestPOI(this.car.pos, 34);
    const id = lm ? lm.id : (poi ? poi.id : null);
    if (id === this._atLoc) return;
    this._atLoc = id;
    if (id) this.announceLocation(id);
  }

  // Nearest REAL source of a resource: a restored node first, then a site whose
  // loot table actually contains it, then the settlement stockpile.
  resourceSource(res) {
    const p = this.car.pos;
    const out = [];
    const add = (name, pos, how) => out.push({ name, how,
      d: Math.hypot(p.x - pos.x, p.z - pos.z), pos });

    if (res === 'water' && this.flags.waterNode) {
      const o = this.world.pois.find((x) => x.id === 'oasis');
      add('Dried-up Oasis', o.pos, 'hold E to draw 30 water');
    }
    if (res === 'fuel' && this.flags.fuelNode) {
      const g = this.world.pois.find((x) => x.id === 'gas');
      add('Dry Gas Station', g.pos, 'hold E to draw 35 fuel');
    }
    for (const poi of this.world.pois) {
      if (poi.looted || !poi.loot || !poi.loot[res]) continue;
      // same discovery rule the leads list uses: never point at a site the
      // player has no way of knowing about yet
      if (!poi.found && !this.revealedAt(poi.pos.x, poi.pos.z)) continue;
      add(poi.name, poi.pos, `hold E to strip it (about ${poi.loot[res]} ${res})`);
    }
    // the one withdrawal Ember Hollow actually allows: siphon the town's fuel
    const ember = this.world.landmarks.find((l) => l.id === 'ember');
    if (res === 'fuel' && ember && this.state.morale >= 12)
      add('Ember Hollow', ember.pos, 'siphon 25 fuel from the town (costs 8 morale)');
    // any wreck pays a little of everything, but only ones you can see on the map
    let w = null, wd = 1e9;
    for (const k of this.world.wrecks) {
      if (k.looted || !this.lootKnown(k)) continue;
      const d = Math.hypot(p.x - k.pos.x, p.z - k.pos.z);
      if (d < wd) { wd = d; w = k; }
    }
    if (w) add('salvage wreck', w.pos, 'hold E to strip it');
    out.sort((a, b) => a.d - b.d);
    return out[0] || null;
  }

  // The persistent HUD warning. Worst shortage first, and it always names a
  // real place to fix it, so the player is never told "low water" with no answer.
  warnLine() {
    const s = this.state;
    const rows = [
      [s.water / 100, 'WATER', 'water'],
      [s.fuel / s.maxFuel, 'FUEL', 'fuel'],
      [s.food / 100, 'FOOD', 'food'],
    ].filter(([f]) => f < 0.3).sort((a, b) => a[0] - b[0]);
    const pur = this.purifierTime();
    if (!rows.length && !(pur < 300 && s.scrap < 15)) return null;
    const [frac, name, res] = rows.length ? rows[0] : [0, 'PURIFIER', 'scrap'];
    const src = this.resourceSource(res);
    const head = rows.length
      ? `<b>${name} ${Math.round(frac * 100)}%</b>`
      : `<b>PURIFIER FAILS IN ${fmtTime(pur)}</b> &mdash; a patch costs 15 scrap`;
    return head + (src
      ? ` &rarr; ${src.name}, ${Math.round(src.d)} m &middot; ${src.how}`
      : ' &rarr; nothing mapped. Strip any wreck, or open the map [M] and track it.');
  }

  // one actionable line when something runs low, at most once a minute each
  survivalAdvice(dt) {
    const s = this.state;
    this._adviceAt = this._adviceAt || {};
    const say = (key, res, body) => {
      if (s.time - (this._adviceAt[key] || -999) < 60) return;
      this._adviceAt[key] = s.time;
      const src = this.resourceSource(res);
      const where = src
        ? `<br>Nearest: <b>${src.name}</b>, ${Math.round(src.d)} m &mdash; ${src.how}.`
        : '<br>Strip any wreck you pass.';
      UI.toast(body + where, 'bad');
      if (src) this.adviceTarget = src;
    };
    if (s.water / 100 < 0.25) say('water', 'water', '<b>Water low.</b> You are drinking faster than you are finding it.');
    if (s.food / 100 < 0.22) say('food', 'food', '<b>Food low.</b>');
    if (s.fuel / s.maxFuel < 0.25) say('fuel', 'fuel', '<b>Fuel low.</b>');
    if (this.purifierTime() < 420 && s.scrap < 15)
      say('pur', 'scrap', '<b>Purifier failing and you cannot patch it.</b> A patch costs 15 scrap.');
  }

  // the task the player should probably be doing, used for the HUD line
  suggestedTask() {
    const act = this.activeTasks();
    if (!act.length) return null;
    const pos = this.car.pos;
    const here = (t) => {
      const l = this.world.landmarks.find((x) => x.id === t.loc)
        || this.world.pois.find((p) => p.id === t.loc);
      return l ? Math.hypot(pos.x - l.pos.x, pos.z - l.pos.z) : 9999;
    };
    return act.slice().sort((a, b) => here(a) - here(b))[0];
  }

  taskLocationPos(loc) {
    const lm = this.world.landmarks.find((x) => x.id === loc);
    if (lm) return lm.pos;
    const p = this.world.pois.find((x) => x.id === loc);
    return p ? p.pos : null;
  }

  navToTask(id) {
    const t = TASKS.find((x) => x.id === id);
    if (!t) return;
    const pos = this.taskLocationPos(t.loc);
    if (!pos) return;
    this.pinnedTask = t.id;
    this.setNav(pos, (LOCATIONS[t.loc] || {}).name || t.loc, 'task');
    UI.toast(`<b>TASK:</b> ${t.title}<br>${t.brief}`, 'cy');
    UI.bigmap(this);
  }

  switchVehicle(id) {
    if (!VEHICLES[id] || this.car.vehicleId === id) return;
    const spec = this.car.setVehicle(id);
    this.car.reset(this.car.pos.x, this.car.pos.z, this.car.heading);
    audio.sfx('craft_ok');
    UI.toast(`Now driving <b>${spec.name}</b>. ${spec.desc}`, 'good');
    const over = this.cargoUsed() - this.cargoMax();
    if (over > 0) UI.toast(`This chassis carries less &mdash; ${Math.round(over)} of cargo ` +
      'will not fit and spills next time you load up.', 'bad');
    UI.garage(this);
  }

  // ================= navigation =================
  // Every objective and every lead becomes a checkpoint route along the highway.
  labelFor(pos) {
    const lm = this.world.landmarks.find((l) => Math.hypot(pos.x - l.pos.x, pos.z - l.pos.z) < 110);
    if (lm) return lm.name;
    const poi = this.world.pois.find((p) => Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) < 60);
    return poi ? poi.name : 'Waypoint';
  }

  setNav(target, label, kind) {
    if (!target) {
      this.navTarget = null; this.route = []; this.routeIdx = 0; this._navArrived = false;
      this.world.setCheckpoints([]); this.world.setBeacon(null);
      return;
    }
    this.navTarget = {
      pos: new THREE.Vector3(target.x, 0, target.z),
      label: label || this.labelFor(target),
      kind: kind || 'lead',
    };
    this.recomputeRoute(true);
  }

  recomputeRoute(announce) {
    if (!this.navTarget) return;
    this.route = this.world.routeTo(this.car.pos, this.navTarget.pos);
    this._routeOrigin = { x: this.car.pos.x, z: this.car.pos.z };
    this.routeIdx = 0;
    this._navArrived = false;
    this.world.setCheckpoints(this.route, 0);
    if (announce) {
      const n = this.route.length;
      UI.toast('<b>NAV SET:</b> ' + this.navTarget.label + ' &middot; ' + n +
        ' checkpoint' + (n > 1 ? 's' : '') + ' &middot; ' + Math.round(this.navDistance()) + ' m', 'cy');
      audio.sfx('objective');
    }
  }

  // distance along the remaining route, not as the crow flies
  navDistance() {
    if (!this.navTarget) return 0;
    let d = 0, px = this.car.pos.x, pz = this.car.pos.z;
    for (let i = this.routeIdx; i < this.route.length; i++) {
      d += Math.hypot(this.route[i].x - px, this.route[i].z - pz);
      px = this.route[i].x; pz = this.route[i].z;
    }
    return d;
  }

  // Perpendicular distance to the leg we are currently driving, NOT the distance
  // to the next checkpoint - otherwise the route would recalculate constantly.
  distToRoute() {
    if (!this.route.length || this.routeIdx >= this.route.length) return 0;
    const px = this.car.pos.x, pz = this.car.pos.z;
    const from = this.routeIdx > 0 ? this.route[this.routeIdx - 1]
      : (this._routeOrigin || { x: px, z: pz });
    const to = this.route[this.routeIdx];
    const dx = to.x - from.x, dz = to.z - from.z;
    const l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((px - from.x) * dx + (pz - from.z) * dz) / l2, 0, 1) : 0;
    return Math.hypot(px - (from.x + dx * t), pz - (from.z + dz * t));
  }

  updateNav(dt) {
    if (!this.navTarget) return;
    if (this.routeIdx >= this.route.length) {
      this.world.setBeacon(this.navTarget.pos, '#ffb45e');
      if (!this._navArrived) { this._navArrived = true; this.onNavArrived(); }
      return;
    }
    const cp = this.route[this.routeIdx];
    const last = this.routeIdx === this.route.length - 1;
    const d = Math.hypot(this.car.pos.x - cp.x, this.car.pos.z - cp.z);
    if (d < (last ? BALANCE.arriveRadius : BALANCE.checkpointRadius)) {
      this.routeIdx++;
      if (this.routeIdx < this.route.length) {
        audio.sfx('objective');
        UI.toast('Checkpoint ' + this.routeIdx + '/' + this.route.length + ' &middot; ' +
          Math.round(this.navDistance()) + ' m to ' + this.navTarget.label, 'cy');
      }
    }
    this.world.setCheckpoints(this.route, this.routeIdx);
    const next = this.route[this.routeIdx] || this.navTarget.pos;
    this.world.setBeacon(next, this.routeIdx >= this.route.length - 1 ? '#ffb45e' : '#6fd8ff');

    this._reT = (this._reT || 0) - dt;
    if (this._reT <= 0) {
      this._reT = 2.5;
      if (this.distToRoute() > BALANCE.rerouteDistance) this.recomputeRoute(false);
    }
  }

  onNavArrived() {
    const t = this.navTarget;
    audio.sfx('loot_ok');
    UI.toast('<b>Arrived:</b> ' + t.label, 'good');
    this.world.setCheckpoints([]);
    if (t.kind !== 'mission') setTimeout(() => {
      if (this.navTarget === t && this.objectiveTarget)
        this.setNav(this.objectiveTarget, this.objectiveLabel, 'mission');
    }, 2500);
  }

  // ---------- leads: where it is worth driving right now ----------
  bearing(x, z) {
    const a = Math.atan2(x - this.car.pos.x, -(z - this.car.pos.z)) * 180 / Math.PI;
    const i = Math.round(((a + 360) % 360) / 45) % 8;
    return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i];
  }
  revealedAt(x, z) {
    const G = this.fogSize;
    const i = Math.floor((x + 1000) / 2000 * G), j = Math.floor((z + 1000) / 2000 * G);
    if (i < 0 || j < 0 || i >= G || j >= G) return false;
    return !!this.fog[j * G + i];
  }
  lootKnown(w) {
    if (this.flags.towerScanUntil > this.state.time) return true;
    // Nyra reads ground: riding along, she calls out salvage before you see it
    if (this.flags.nyraAboard &&
      Math.hypot(w.pos.x - this.car.pos.x, w.pos.z - this.car.pos.z) < 320) return true;
    if (this.flags.scavenger &&
      Math.hypot(w.pos.x - this.car.pos.x, w.pos.z - this.car.pos.z) < 260) return true;
    return this.revealedAt(w.pos.x, w.pos.z);
  }

  buildLeads() {
    const leads = [];
    const px = this.car.pos.x, pz = this.car.pos.z;
    const D = (x, z) => Math.hypot(x - px, z - pz);
    const push = (o) => { o.dist = D(o.pos.x, o.pos.z); o.dir = this.bearing(o.pos.x, o.pos.z); leads.push(o); };

    // 1. the mission itself always sits on top
    if (this.objectiveTarget) push({
      kind: 'mission', pri: 0, color: '#ffb45e',
      label: this.objectiveLabel || this.labelFor(this.objectiveTarget),
      note: this.objectiveText || 'Current mission objective.',
      pos: { x: this.objectiveTarget.x, z: this.objectiveTarget.z },
    });

    // 2. settlements: home is where supplies and the bench are
    for (const lm of this.world.landmarks) {
      if (lm.id === 'rust') continue;
      if (lm.id === 'grid' && this.act < 3) continue;
      const heavy = this.cargoUsed() > this.cargoMax() * 0.6;
      push({
        kind: 'place', pri: lm.id === 'ember' ? 1 : 2, color: lm.color, label: lm.name,
        note: lm.id === 'ember'
          ? (heavy ? 'Cargo is heavy. Deliver supplies and patch the purifier.' : 'Home: bench, allocation, deliveries.')
          : lm.id === 'tidewell'
            ? (lm.burned ? 'Burned. The stack is slag.' : 'Farmers, water tech, the purifier core.')
            : 'The Grid Gate. MERIDIAN is listening.',
        pos: { x: lm.pos.x, z: lm.pos.z },
      });
    }

    // 3. known points of interest, plus a vague signal for undiscovered ones
    for (const p of this.world.pois) {
      if (p.looted && !p.repairable) continue;
      const known = p.found || this.revealedAt(p.pos.x, p.pos.z);
      if (known) push({
        kind: 'site', pri: 3, color: '#7ad9c6', label: p.name,
        color: RES_COLOR[SITE_RES[p.id]] || '#7ad9c6',
        note: NODES[p.id]
          ? ((p.id === 'tower' ? p.repaired : p.id === 'gas' ? this.flags.fuelNode : this.flags.waterNode)
              ? `Restored &mdash; ${NODES[p.id].gives}.`
              : `${NODES[p.id].verb} for ${NODES[p.id].cost} scrap &mdash; then ${NODES[p.id].gives}.`)
          : 'Unlooted site. Mostly ' + (SITE_RES[p.id] || 'salvage') + ' here.',
        pos: { x: p.pos.x, z: p.pos.z },
      });
      else if (D(p.pos.x, p.pos.z) < 620) push({
        kind: 'signal', pri: 5, color: '#9a8ad9', label: 'Unidentified structure',
        note: 'Something out there does not read as rock.',
        pos: { x: Math.round(p.pos.x / 90) * 90, z: Math.round(p.pos.z / 90) * 90 },
      });
    }

    // 4. salvage fields: cluster the wrecks you know about
    const cells = new Map();
    for (const w of this.world.wrecks) {
      if (w.looted || !this.lootKnown(w)) continue;
      const k = Math.floor(w.pos.x / 230) + ',' + Math.floor(w.pos.z / 230);
      if (!cells.has(k)) cells.set(k, { n: 0, x: 0, z: 0, rad: 0 });
      const c = cells.get(k);
      c.n++; c.x += w.pos.x; c.z += w.pos.z; if (w.rad) c.rad++;
    }
    const fields = [...cells.values()].map((c) => ({ n: c.n, rad: c.rad, x: c.x / c.n, z: c.z / c.n }));
    fields.sort((a, b) => (b.n / (1 + D(b.x, b.z) / 450)) - (a.n / (1 + D(a.x, a.z) / 450)));
    for (const f of fields.slice(0, 3)) {
      const tier = this.tierAt(f.x, f.z);
      push({
        kind: 'scrap', pri: 4, color: '#d9c08a',
        label: 'Salvage field &middot; ' + f.n + ' wreck' + (f.n > 1 ? 's' : ''),
        note: 'Pickings are ' + tier.label + '.' + (f.rad ? ' ' + f.rad + ' sit inside a radiation zone.' : ''),
        pos: { x: f.x, z: f.z },
      });
    }

    // 5. the nearest worthwhile piece of unexplored map
    const blob = this.nearestUnexplored();
    if (blob) push({
      kind: 'explore', pri: 6, color: '#8a6a4a', label: 'Unexplored sector',
      note: 'Nothing mapped here. Loot is richest where nobody has been.',
      pos: blob,
    });

    leads.sort((a, b) => (a.pri - b.pri) || (a.dist - b.dist));
    this._leads = leads.slice(0, 9);
    return this._leads;
  }

  tierAt(x, z) {
    const home = this.world.landmarks[0].pos;
    const d = Math.hypot(x - home.x, z - home.z);
    for (const t of BALANCE.lootTiers) if (d < t.dist) return t;
    return BALANCE.lootTiers[BALANCE.lootTiers.length - 1];
  }

  nearestUnexplored() {
    const G = this.fogSize, cell = 2000 / G;
    let best = null, bd = Infinity;
    for (let j = 1; j < G - 1; j++) for (let i = 1; i < G - 1; i++) {
      if (this.fog[j * G + i]) continue;
      let dark = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
        if (!this.fog[(j + b) * G + (i + a)]) dark++;
      if (dark < 7) continue;                       // want a real blob, not a seam
      const x = -1000 + (i + 0.5) * cell, z = -1000 + (j + 0.5) * cell;
      const d = Math.hypot(x - this.car.pos.x, z - this.car.pos.z);
      if (d > 90 && d < bd) { bd = d; best = { x, z }; }
    }
    return best;
  }

  navToLead(i) {
    const l = this._leads[+i];
    if (!l) return;
    this.tutFlags.lead = true;
    this.setNav(l.pos, l.label.replace(/&middot;/g, '-'), l.kind === 'mission' ? 'mission' : 'lead');
    UI.bigmap(this);
  }

  // ================= survival clock =================
  // The purifier bleeds integrity the whole run; the community eats on a timer.
  tickUpkeep(ds) {
    const s = this.state;
    if (this.ending) return;

    if (!this.cheats.god) {
      s.purifier = Math.max(0, s.purifier - (100 / BALANCE.purifierLife) * ds * this.diff().drain
        * (this.flags.waterEngineer ? 0.7 : 1));
      this.world.purifierPct = s.purifier;
    }
    if (s.purifier <= 0) {
      UI.toast('<b>The purifier is dead.</b> Ember Hollow has no water left.', 'bad');
      this.finish('dust');
      return;
    }
    // low-purifier warnings
    const left = this.purifierTime();
    if (left < 120 && !this._warn120) { this._warn120 = true; audio.sfx('radio_warn');
      UI.toast('<span class="cyan">WREN:</span> Two minutes of filter left, Kai. Two.', 'bad'); }
    else if (left < 300 && !this._warn300) { this._warn300 = true; audio.sfx('radio_warn');
      UI.toast('<span class="cyan">WREN:</span> Five minutes on the stack. Whatever you are doing, do it now.', 'bad'); }

    if (s.time >= s.nextUpkeep) {
      s.nextUpkeep += BALANCE.upkeepInterval;
      this.upkeep();
    }
  }

  upkeep(manual) {
    const s = this.state;
    const u = BALANCE.stockpileUse;
    s.stockWater -= u.water; s.stockFood -= u.food;
    let starved = false;
    if (s.stockWater < 0) { s.stockWater = 0; starved = true; }
    if (s.stockFood < 0) { s.stockFood = 0; starved = true; }
    if (this.flags.tidewellWater && !this.world.landmarks[1].burned) {
      s.stockWater += 12;
      UI.toast('Tidewell filter media is paying for itself: extra water in the store.', 'good');
    }
    if (this.flags.choice2 === 'refuse' && !this.world.landmarks[1].burned) {
      s.stockWater += 16;
      UI.toast('A Tidewell cart reached the Hollow with water. Asha keeps her word.', 'good');
      s.loyalty = clamp(s.loyalty + 2, 0, 100);
    }
    if (starved) {
      s.morale = clamp(s.morale - (this.flags.clinic ? 10 : 18), 0, 100);
      if (!this.flags.clinic) s.population = Math.max(1, s.population - 2);
      else UI.toast("Dr. Ansel kept everyone standing through the dry draw.", 'cy');
      audio.sfx('meter_down');
      UI.toast('<b>The stockpile ran dry.</b> Two people walked north.', 'bad');
    }
    if (s.morale < 25 && s.time - this.flags.leftEventAt > BALANCE.upkeepInterval) {
      this.flags.leftEventAt = s.time;
      s.population = Math.max(1, s.population - 3);
      s.loyalty = clamp(s.loyalty - 6, 0, 100);
      UI.toast('<b>Three more families left Ember Hollow.</b> Morale is bottoming out.', 'bad');
    }

    audio.sfx('newday');
    this.saveGame();
    UI.toast(`<b>SUPPLY DRAW</b> &middot; the Hollow ate. Stockpile holds ${fmtTime(this.stockTime())}`,
      this.stockTime() < BALANCE.upkeepInterval ? 'bad' : '');
  }

  // ================= story director =================
  async startStory(from = 1) {
    const tok = ++this.storyTok;
    this.alive = () => tok === this.storyTok && (this.mode === 'play' || this.mode === 'paused') && !this.ending;
    try {
      if (from <= 1) await this.act1();
      if (from <= 2) await this.act2();
      if (from <= 3) await this.act3();
      await this.act4();
    } catch (e) { console.warn('[story]', e); }
  }

  waitFor(pred, timeoutSec) {
    return new Promise((res) => {
      const t0 = performance.now();
      const tick = () => {
        if (!this.alive()) return res(false);
        if (this.dialogueActive) return setTimeout(tick, 200);
        if (pred()) return res(true);
        if (timeoutSec && (performance.now() - t0) / 1000 > timeoutSec) return res(false);
        setTimeout(tick, 220);
      };
      tick();
    });
  }
  async say(nodes, opts) {
    if (!this.alive()) return null;
    while (UI.screen && this.alive()) await sleep(300);   // do not talk over a menu
    return UI.dialogue(nodes, opts);
  }
  objective(text, target, label) {
    this.objectiveTarget = target || null;
    this.objectiveText = text.replace(/&mdash;/g, '-');
    this.objectiveLabel = label || (target ? this.labelFor(target) : null);
    UI.objective(text);
    if (target) this.setNav(target, this.objectiveLabel, 'mission');
    else this.setNav(null);
  }
  homeDist() {
    const h = this.world.landmarks[0].pos;
    return Math.hypot(this.car.pos.x - h.x, this.car.pos.z - h.z);
  }
  atLandmark(id, pad = 1.2) {
    const lm = this.world.landmarkAt(this.car.pos, pad);
    return lm && lm.id === id;
  }

  // ---------- ACT 1 ----------
  async act1() {
    this.act = 1;
    await sleep(600);
    await this.say(SCRIPTS.act1_open, { cinematic: true });
    if (!this.alive()) return;
    this.objective('Strip wrecks along the highway. Bring back 30 scrap.', null);
    this.hint('drive', 'WASD to drive. Space boosts and burns fuel. Hold E at a wreck to loot it.');
    await this.waitFor(() => this.homeDist() > 260, 90);
    if (!this.alive()) return;
    await this.scene_wanderer();
    if (!this.alive()) return;
    this.objective('Fill the Drifter, then head home to Ember Hollow.', this.world.landmarks[0].pos);
    await this.waitFor(() => this.state.time > 170 || this.state.scrap >= 30);
  }

  async scene_wanderer(forced) {
    if (this.flags.choice1 && !forced) return;
    if (forced) this.ensureRun();
    UI.toast('Someone is standing in the road, waving both arms.', 'bad');
    audio.setMusic('explore');
    const pick = await UI.dialogue(SCRIPTS.wanderer, { cinematic: true });
    this.flags.choice1 = pick || 'drive';
    if (this.flags.choice1 === 'carry') {
      this.add('water', -5);
      this.flags.nyraAboard = true;
      this.flags.nyraAlly = true;
      this.state.loyalty = clamp(this.state.loyalty + 18, 0, 100);
      this.state.freedom = clamp(this.state.freedom - 4, 0, 100);
      audio.sfx('meter_up');
      await UI.dialogue(SCRIPTS.wanderer_carry);
      UI.toast('<b>Nyra is aboard.</b> Cargo down 20, water burns faster, ' +
        'and she marks wrecks for you as you drive. Take her home to Ember Hollow.', 'good');
      this.hint('nyra', 'Nyra rides with you: she spots salvage, but she drinks. Drop her at Ember Hollow.');
    } else if (this.flags.choice1 === 'share') {
      this.add('water', -10);
      this.state.loyalty = clamp(this.state.loyalty + 14, 0, 100);
      this.state.morale = clamp(this.state.morale + 6, 0, 100);
      this.flags.nyraAlly = true;
      audio.sfx('meter_up');
      await UI.dialogue(SCRIPTS.wanderer_share);
      UI.toast('Nyra will remember this. <b>Loyalty up.</b>', 'good');
    } else {
      this.state.morale = clamp(this.state.morale - 15, 0, 100);
      this.state.freedom = clamp(this.state.freedom + 8, 0, 100);
      this.state.loyalty = clamp(this.state.loyalty - 16, 0, 100);
      audio.sfx('meter_down');
      await UI.dialogue(SCRIPTS.wanderer_drive);
      UI.toast('The Hollow heard it on the open channel. <b>Morale down.</b>', 'bad');
    }
    this.updateLoyaltyLock();
  }

  // The One Tribe ending has to be earned: you stood by the wanderer AND by Tidewell.
  // Buying Marrow off saves the farmers but does not earn their trust.
  updateLoyaltyLock() {
    const stoodByNyra = this.flags.choice1 === 'share' || this.flags.choice1 === 'carry';
    this.flags.loyaltyLocked = !(stoodByNyra && this.flags.choice2 === 'refuse');
  }

  // ---------- ACT 2 ----------
  async act2() {
    this.act = 2;
    if (!this.alive()) return;
    await this.say(SCRIPTS.act2_open);
    const tide = this.world.landmarks[1];
    this.objective('Reach Tidewell Dam &mdash; follow the beacon.', tide.pos);
    this.hint('craft', 'At a settlement press C for the crafting bench and G at home for supply allocation.');
    await this.waitFor(() => this.atLandmark('tidewell', 1.4));
    if (!this.alive()) return;
    await this.say(SCRIPTS.tidewell_arrive, { cinematic: true });
    this.objective('Keep the Rust Saints off Tidewell. Then come back for the core.', null);

    // the ambush on the way out
    await this.waitFor(() => !this.atLandmark('tidewell', 1.8), 60);
    if (!this.alive()) return;
    this.spawnRaiders(3, false);
    await this.say(SCRIPTS.rust_ambush);
    await this.waitFor(() => {
      const r = this.raiders.find((x) => !x.dead);
      return !r || Math.hypot(r.pos.x - this.car.pos.x, r.pos.z - this.car.pos.z) < 45;
    }, 45);
    if (!this.alive()) return;
    await this.scene_rustdeal();
    if (!this.alive()) return;

    this.flags.coreHeld = false;
    this.objective('Collect the purifier core at Tidewell Dam.', this.world.landmarks[1].pos);
    await this.waitFor(() => this.atLandmark('tidewell', 1.4));
    if (!this.alive()) return;
    if (this.flags.choice2 === 'betray') {
      this.world.burnTidewell();
      await this.say(SCRIPTS.tidewell_burned, { cinematic: true });
      this.state.loyalty = clamp(this.state.loyalty - 20, 0, 100);
    } else if (this.flags.choice2 === 'buyoff') {
      await this.say(SCRIPTS.tidewell_bought, { cinematic: true });
      this.state.loyalty = clamp(this.state.loyalty + 4, 0, 100);
    } else {
      await this.say(SCRIPTS.tidewell_ally, { cinematic: true });
      this.state.loyalty = clamp(this.state.loyalty + 12, 0, 100);
    }
    this.flags.coreHeld = true;
    UI.toast('<b>Purifier core secured.</b> It is in the cargo bay.', 'good');
    this.objective('You have the core. Keep your people alive until the Grid calls.', this.world.landmarks[0].pos);
    await this.waitFor(() => this.state.time > 700, 180);
  }

  async scene_rustdeal(forced) {
    if (this.flags.choice2 && !forced) return;
    if (forced) {
      this.ensureRun();
      if (!this.raiders.length) this.spawnRaiders(2, true);
    }
    this.flags.cantPayMarrow = !(this.state.scrap >= 30 && this.state.fuel >= 20);
    const pick = await UI.dialogue(SCRIPTS.rust_deal, { cinematic: true });
    this.flags.choice2 = pick || 'refuse';
    if (this.flags.choice2 === 'buyoff') {
      this.state.scrap = Math.max(0, this.state.scrap - 30);
      this.add('fuel', -20, true);
      this.state.loyalty = clamp(this.state.loyalty + 4, 0, 100);
      this.state.freedom = clamp(this.state.freedom - 2, 0, 100);
      this.flags.safePassageUntil = this.state.time + 420;
      await UI.dialogue(SCRIPTS.rust_buyoff);
      this.raiders.forEach((r) => { this.scene.remove(r.group); r.dead = true; });
      this.raiders = [];
      this.chaseActive = false;
      audio.setMusic('explore');
      UI.toast('Tidewell stands. You rented them seven minutes of peace and a long memory.', 'bad');
    } else if (this.flags.choice2 === 'betray') {
      this.add('fuel', 30);
      this.state.freedom = clamp(this.state.freedom + 10, 0, 100);
      this.state.loyalty = clamp(this.state.loyalty - 24, 0, 100);
      await UI.dialogue(SCRIPTS.rust_betray);
      this.raiders.forEach((r) => { this.scene.remove(r.group); r.dead = true; });
      this.raiders = [];
      this.chaseActive = false;
      audio.setMusic('explore');
      UI.toast('Safe passage bought. <b>Loyalty down hard.</b>', 'bad');
    } else {
      this.state.loyalty = clamp(this.state.loyalty + 10, 0, 100);
      this.state.freedom = clamp(this.state.freedom + 6, 0, 100);
      await UI.dialogue(SCRIPTS.rust_refuse);
      UI.toast('Marrow will hunt you now. Raiders spawn far more often.', 'bad');
      if (this.flags.choice1 === 'drive' && !this.flags.nyraSeen) {
        this.flags.nyraSeen = true;
        await UI.dialogue(SCRIPTS.nyra_traitor);
        this.spawnRaiders(2, true);
      }
    }
    this.updateLoyaltyLock();
  }

  // ---------- ACT 3 ----------
  async act3() {
    this.act = 3;
    if (!this.alive()) return;
    await this.waitFor(() => this.state.time > 700, 120);
    if (!this.alive()) return;
    await this.scene_meridian();
  }

  async scene_meridian(forced) {
    if (this.flags.choice3 && !forced) return;
    if (forced) {
      this.ensureRun();
      this.flags.coreHeld = true;
      this.act = 3;
      this.updateLoyaltyLock();
    }
    // signature moment: everything slows, the screen glitches cyan
    this.slowmo = 6;
    UI.glitch(9000);
    audio.setMusic('none');
    audio.sfx('static', { dur: 1.6 });
    UI.residents(RESIDENTS, 999000);
    await UI.dialogue(SCRIPTS.meridian_hail, { cinematic: true });
    if (this.flags.sixthSeat && this.alive())
      await UI.dialogue(SCRIPTS.meridian_sixth, { cinematic: true });
    UI.toast('<span class="cyan">MERIDIAN names them:</span> ' +
      RESIDENTS.map((r) => `<b>${r.name}</b>`).join(' &middot; '), 'cy');
    const pick = await UI.dialogue(SCRIPTS.meridian_choice, { cinematic: true });
    UI.hideResidents();
    this.flags.choice3 = pick || 'freedom';
    this.slowmo = 0;
    const W = this.world;
    if (this.flags.choice3 === 'safety') {
      this.state.freedom = clamp(this.state.freedom - 26, 0, 100);
      this.state.loyalty = clamp(this.state.loyalty - 18, 0, 100);
      await UI.dialogue(SCRIPTS.meridian_accepted);
      this.objective('Deliver the core to the Grid Gate.', W.landmarks[3].pos);
      this.deliverTarget = 'grid';
    } else if (this.flags.choice3 === 'loyalty') {
      this.state.loyalty = clamp(this.state.loyalty + 26, 0, 100);
      this.state.freedom = clamp(this.state.freedom + 10, 0, 100);
      await UI.dialogue(SCRIPTS.meridian_refused);
      this.objective('Take the core to Tidewell Dam and unite the settlements.', W.landmarks[1].pos);
      this.deliverTarget = 'tidewell';
    } else {
      this.state.freedom = clamp(this.state.freedom + 24, 0, 100);
      await UI.dialogue(SCRIPTS.meridian_refused);
      this.objective('Take the core home to Ember Hollow.', W.landmarks[0].pos);
      this.deliverTarget = 'ember';
    }
    audio.setMusic('explore');
  }

  // ---------- ACT 4 ----------
  async act4() {
    this.act = 4;
    if (!this.alive()) return;
    await this.waitFor(() => this.flags.choice3 || this.state.time > 1020, 240);
    if (!this.alive()) return;
    await this.say(SCRIPTS.act4_open, { cinematic: true });
    audio.setMusic('finale');
    this.setWeather('sandstorm');
    this.world.launchStormFront();
    this.spawnRaiders(3, false);
    const target = { grid: 3, tidewell: 1, ember: 0 }[this.deliverTarget || 'ember'];
    const lm = this.world.landmarks[target];
    this.objective(`THE LAST RUN &mdash; ${lm.name}. Do not stop.`, lm.pos, lm.name);
    UI.warning('THE LAST RUN');
    setTimeout(() => UI.warning(null), 4000);
    await this.waitFor(() => this.atLandmark(lm.id, 1.5));
    if (!this.alive()) return;
    this.finish(this.flags.choice3 || 'freedom');
  }

  // ---------- minor moral choices ----------
  async scene_minor(which, forced) {
    if (this.flags[which] && !forced) return;
    if (forced) this.ensureRun();
    const pick = await UI.dialogue(SCRIPTS[which], { cinematic: true });
    this.flags[which] = pick || 'leave';
    const s = this.state;
    if (which === 'medicine') {
      if (pick === 'pip') { s.loyalty += 10; s.morale += 8; UI.toast("Pip's fever broke before dawn. <b>Loyalty up.</b>", 'good'); }
      else if (pick === 'wren') { s.freedom += 8; s.morale -= 4; UI.toast('Wren is back at the bench by morning. Repairs cost less.', ''); this.wrenHappy = true; }
      else { s.loyalty += 3; s.morale -= 2; UI.toast('Half a dose each. Both of them are still sick.', 'bad'); }
    }
    if (which === 'grave') {
      if (pick === 'loot') { this.add('water', 18); this.add('scrap', 10); s.freedom += 8; s.loyalty -= 12; UI.toast('You took it. <b>Loyalty down.</b>', 'bad'); }
      else if (pick === 'tool') { this.add('scrap', 10); s.freedom += 4; s.loyalty += 2; UI.toast('The wrench rides with you. The canteen stays where it was put.', ''); }
      else { s.loyalty += 10; UI.toast('You stacked another stone. <b>Loyalty up.</b>', 'good'); }
    }
    if (which === 'trader') {
      if (pick === 'help') {
        if (s.scrap >= 12) { s.scrap -= 12; this.add('fuel', 22); this.add('food', 8); s.loyalty += 12; UI.toast('He talks the whole time. <b>Loyalty up.</b>', 'good'); }
        else UI.toast('Not enough scrap to weld anything. He waves you on.', 'bad');
      } else if (pick === 'rob') { this.add('fuel', 34); s.freedom += 12; s.loyalty -= 16; UI.toast('You took the cells. He is still walking. <b>Loyalty down.</b>', 'bad'); }
    }
    s.loyalty = clamp(s.loyalty, 0, 100);
    s.freedom = clamp(s.freedom, 0, 100);
    s.morale = clamp(s.morale, 0, 100);
    audio.sfx(s.loyalty > 50 ? 'meter_up' : 'meter_down');
  }

  onChoiceMade() {
    this.slowmo = 1.6;
    this.shake = Math.min(1.2, this.shake + 0.5);
  }

  // roadside events that fire on their own while you drive
  checkEvents() {
    if (this.dialogueActive || this.ending || this.mode !== 'play') return;
    this.checkLocationArrival();

    // ---- FOUR SOULS IN THE DUST ----
    const R = this.state.rescue;
    if (R.stage === 'none' && this.act >= 2 && this.state.time > 150) { this.startRescue(); return; }
    if ((R.stage === 'enroute' || R.stage === 'second')
      && Math.hypot(this.car.pos.x - this.world.rescuePos.x, this.car.pos.z - this.world.rescuePos.z) < 26) {
      this.rescueArrival(); return;
    }
    if (R.taken.length && this.atLandmark('ember', 1.3)) { this.rescueHomecoming(); return; }
    if (R.waiting.length && this.state.time > R.deadline) { this.rescueTimeout(); return; }
    this.refreshSettlement();
    const d = this.homeDist();
    if (this.act >= 1 && !this.flags.grave && d > 430 && Math.random() < 0.02) this.scene_minor('grave');
    else if (this.act >= 2 && !this.flags.trader && d > 330 && Math.random() < 0.02) this.scene_minor('trader');
    else if (this.act >= 2 && !this.flags.medicine && this.state.time > 280 && this.atLandmark('ember', 1.4))
      this.scene_minor('medicine');
    else if (this.flags.nyraAlly && !this.flags.cacheMarked && this.state.time > 280 && d > 300 && Math.random() < 0.02) {
      this.flags.cacheMarked = true;
      UI.dialogue(SCRIPTS.nyra_cache).then(() => {
        UI.toast("Nyra's cache is marked on your map (northwest deep waste).", 'good');
        this.state.loyalty = clamp(this.state.loyalty + 6, 0, 100);
      });
    } else if (this.atLandmark('tidewell', 1.3)) {
      this.taskEvent('reach', 'tidewell');
    } else if (this.atLandmark('grid', 1.3)) {
      this.taskEvent('reach', 'grid');
    } else if (this.flags.nyraAboard && this.atLandmark('ember', 1.3)) {
      this.flags.nyraAboard = false;
      this.flags.nyraScout = true;
      this.flags.cacheMarked = true;
      this.state.population += 1;
      this.state.morale = clamp(this.state.morale + 10, 0, 100);
      this.state.loyalty = clamp(this.state.loyalty + 8, 0, 100);
      for (const p of this.world.pois) p.found = true;
      audio.sfx('deliver');
      UI.dialogue(SCRIPTS.nyra_home).then(() => {
        UI.toast('<b>Nyra joined Ember Hollow.</b> She mapped every site she walked past ' +
          'on the way in, and marked her cache. Population 41.', 'good');
      });
    } else if (this.atLandmark('ember', 1.3) && !this._homeGreeted) {
      this._homeGreeted = true;
      setTimeout(() => { this._homeGreeted = false; }, 60000);
      if (this.state.morale < 25) UI.dialogue(SCRIPTS.home_low_morale);
      else if (this.state.time > 60) UI.dialogue([moraleComment(this.state.morale, fmtTime(this.stockTime()))]);
    }
  }

  hint(id, text) {
    if (!this.opts.hints || this.tutorialSeen[id]) return;
    this.tutorialSeen[id] = true;
    UI.tutorial(text);
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => UI.tutorial(null), 7000);
  }

  // ================= endings =================
  async finish(id, showcase) {
    if (this.ending && !showcase) return;
    this.ending = id;
    const e = ENDINGS[id] || ENDINGS.dust;
    this.storyTok++;
    UI.closeDialogue();
    audio.setMusic('none', true);
    audio.stopEngine();
    audio.setRaiders([]);
    await UI.fade(true);
    this.mode = 'ending';
    UI.gameUI(false);
    audio.sfx(e.sting);
    const s = this.state;
    const survival = Math.round((clamp(s.water / 100, 0, 1) * 0.25 + clamp(s.fuel / s.maxFuel, 0, 1) * 0.15
      + clamp(s.hull / s.maxHull, 0, 1) * 0.2 + clamp(this.stockTime() / (BALANCE.upkeepInterval * 3), 0, 1) * 0.2
      + clamp(s.purifier / 100, 0, 1) * 0.2) * 100);
    const f = this.flags;
    const choices = [];
    if (f.choice1) choices.push({
      q: 'The stranded wanderer',
      a: { share: 'Shared your water', carry: 'Took her with you', drive: 'Drove on' }[f.choice1],
      good: f.choice1 !== 'drive',
      consequence: {
        share: 'Nyra scouted for you and marked a cache nobody else had found.',
        carry: f.nyraScout
          ? 'Nyra rode home in the Drifter and stayed. Ember Hollow gained a scout and a mapmaker.'
          : 'Nyra was still riding with you at the end, reading ground nobody else could.',
        drive: 'Nyra reached the Rust Saints instead, and told them which roads you run.',
      }[f.choice1],
    });
    if (f.choice2) choices.push({
      q: "Marrow's offer",
      a: { betray: "Sold Tidewell's location", buyoff: 'Bought him off', refuse: 'Refused the deal' }[f.choice2],
      good: f.choice2 !== 'betray',
      consequence: {
        betray: 'Tidewell burned. Eleven dead, the stack destroyed, the One Tribe road closed.',
        buyoff: 'Tidewell lived on your scrap instead of your spine. Asha took the core and kept her distance.',
        refuse: 'Tidewell sent water to Ember Hollow every supply draw, and Marrow hunted you the whole run.',
      }[f.choice2],
    });
    if (f.choice3) choices.push({
      q: "MERIDIAN's offer", a: { freedom: 'Took the core home', safety: 'Gave the core to the Grid', loyalty: 'United the settlements' }[f.choice3],
      good: f.choice3 !== 'safety',
      consequence: { freedom: 'Forty people, no walls, no guarantees.',
        safety: 'Five behind the wall. Thirty-five in the dust.',
        loyalty: 'Two communities, one fire, one water supply.' }[f.choice3],
    });
    if (f.medicine) choices.push({
      q: 'The last vial of medicine', a: { pip: 'Gave it to Pip', wren: 'Gave it to Wren', split: 'Split the dose' }[f.medicine],
      good: f.medicine !== 'split',
      consequence: { pip: 'The boy lived. Wren worked with a bad hand all week.',
        wren: 'The Drifter never missed a repair. Pip sweated it out alone.',
        split: 'Neither of them properly recovered.' }[f.medicine],
    });
    if (f.grave) choices.push({
      q: 'The roadside grave',
      a: { loot: 'Took the offerings', tool: 'Took only the wrench', leave: 'Left them and stacked a stone' }[f.grave],
      good: f.grave !== 'loot',
      consequence: {
        loot: 'Water is water. You did not look back at the cairn.',
        tool: 'A tool for the living, a canteen for the dead. You can hold both of those ideas.',
        leave: 'Nobody saw you do it. That was rather the point.',
      }[f.grave],
    });
    if (f.trader) choices.push({
      q: 'The lone trader', a: { help: 'Welded his axle', rob: 'Took his fuel cells', leave: 'Left him alone' }[f.trader],
      good: f.trader !== 'rob',
      consequence: { help: 'He is still out there trading, and he tells people your name kindly.',
        rob: 'He is still out there walking, and he tells people your name too.',
        leave: 'He fixed it himself, eventually.' }[f.trader],
    });
    const stats = {
      time: fmtTime(s.time), survival, looted: s.looted,
      delivered: s.delivered, raiders: s.raidersKilled,
      explored: Math.round(this.fog.reduce((a, b) => a + b, 0) / this.fog.length * 100),
      choices,
    };
    UI.ending(this, e, stats);
    await UI.fade(false);
    if (e.music && e.music !== 'none') setTimeout(() => audio.setMusic(e.music), 4000);
  }

  // ================= photo mode =================
  togglePhoto(on) {
    if (on) {
      if (this.mode !== 'play' && this.mode !== 'paused') return;
      this.prevMode = this.mode;
      this.mode = 'photo';
      UI.gameUI(false);
      UI.showScreen(null);
      document.getElementById('photo-bar').classList.remove('hidden');
      this.photoCam.yaw = this.car.heading + Math.PI;
    } else {
      this.mode = this.prevMode || 'play';
      if (this.mode === 'paused') this.mode = 'play';
      UI.gameUI(this.cheats.hud);
      document.getElementById('photo-bar').classList.add('hidden');
    }
  }
  screenshot() {
    try {
      const url = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `the-nomad-${Date.now()}.png`;
      a.click();
      UI.toast('Screenshot saved.', 'good');
    } catch (e) { UI.toast('Screenshot failed in this browser.', 'bad'); }
  }

  // ================= input gathering =================
  readInput() {
    const k = this.keys;
    let throttle = 0, steer = 0, boost = false, handbrake = false;
    if (k.KeyW || k.ArrowUp) throttle += 1;
    if (k.KeyS || k.ArrowDown) throttle -= 1;
    if (k.KeyA || k.ArrowLeft) steer += 1;
    if (k.KeyD || k.ArrowRight) steer -= 1;
    if (k.Space) boost = true;
    if (k.ShiftLeft) handbrake = true;

    // gamepad
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    if (p) {
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.15) steer = -ax;
      const rt = p.buttons[7] ? p.buttons[7].value : 0;
      const lt = p.buttons[6] ? p.buttons[6].value : 0;
      if (rt > 0.1 || lt > 0.1) throttle = rt - lt;
      if (p.buttons[1] && p.buttons[1].pressed) boost = true;
      if (p.buttons[0] && p.buttons[0].pressed) this.keys.KeyE = true;
      else if (this._padE) this.keys.KeyE = false;
      this._padE = p.buttons[0] && p.buttons[0].pressed;
      if (p.buttons[9] && p.buttons[9].pressed && !this._padStart) this.pause(this.mode === 'play');
      this._padStart = p.buttons[9] && p.buttons[9].pressed;
    }
    return { throttle, steer, boost, handbrake };
  }

  // ================= per-frame =================
  loop() {
    requestAnimationFrame(() => this.loop());
    let dt = Math.min(0.05, this.clock.getDelta());
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) {
      if (this.cheats.fps) UI.fps(Math.round(this.frames / this.fpsT));
      this.frames = 0; this.fpsT = 0;
    }
    try { this.update(dt); } catch (e) { console.error('[update]', e); }
    try { this.render(); } catch (e) { console.error('[render]', e); }
  }

  update(dt) {
    const raw = dt;
    if (this.hitStop > 0) { this.hitStop -= raw; dt = 0; }
    if (this.slowmo > 0) { this.slowmo -= raw; dt *= 0.35; }

    const sim = this.mode === 'play' && !UI.screen && !this.dialogueActive;
    const s = this.state;

    if (this.mode === 'title') {
      // slow orbit around the parked car at sunset
      this.titleT = (this.titleT || 0) + raw * 0.12;
      const r = 17 + Math.sin(this.titleT * 0.5) * 3;
      this.camera.position.set(
        this.car.pos.x + Math.cos(this.titleT) * r,
        this.car.pos.y + 4.2 + Math.sin(this.titleT * 0.7) * 1.4,
        this.car.pos.z + Math.sin(this.titleT) * r);
      this.camera.lookAt(this.car.pos.x, this.car.pos.y + 1.1, this.car.pos.z);
      this.camera.fov += (58 - this.camera.fov) * 0.05;
      this.camera.updateProjectionMatrix();
      this.world.update(raw, this.camera, this.car.pos);
      this.pools.dust.update(raw);
      this.car.nightFactor = 0.4;
      this.car.update(raw, { throttle: 0, steer: 0 }, {});
      return;
    }

    if (this.mode === 'intro') {
      // signature opening: start on the Grid spires, sweep down to the car
      this.introT = (this.introT || 0) + raw;
      const t = Math.min(1, this.introT / 26);
      const grid = this.world.landmarks[3].pos;
      const from = new THREE.Vector3(grid.x + 120, 230, grid.z + 520);
      const to = new THREE.Vector3(this.car.pos.x + 14, this.car.pos.y + 4, this.car.pos.z + 16);
      const ease = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(from, to, ease);
      const look = new THREE.Vector3().lerpVectors(
        new THREE.Vector3(grid.x, 90, grid.z - 60),
        new THREE.Vector3(this.car.pos.x, this.car.pos.y + 1, this.car.pos.z), ease);
      this.camera.lookAt(look);
      this.world.setTimeOfDay(0.8 - ease * 0.45);
      this.world.update(raw, this.camera, this.car.pos);
      this.pools.dust.update(raw);
      this.car.nightFactor = 0.8;
      this.car.update(raw, { throttle: 0, steer: 0 }, {});
      return;
    }

    if (this.mode === 'photo') {
      const c = this.photoCam;
      this.camera.position.set(
        this.car.pos.x + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist,
        this.car.pos.y + Math.sin(c.pitch) * c.dist + 1,
        this.car.pos.z + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist);
      this.camera.lookAt(this.car.pos.x, this.car.pos.y + 1, this.car.pos.z);
      this.world.update(raw * 0.25, this.camera, this.car.pos);
      return;
    }

    // ---------- simulation ----------
    if (sim) {
      // survival clock - counts up, never resets
      const ds = dt * this.cheats.speed;
      s.time += ds;
      const t01 = this.cyclePhase();
      this.world.setTimeOfDay(t01);
      this.car.nightFactor = clamp((t01 - 0.62) / 0.3, 0, 1);
      this.car.stormDark = this.weather === 'sandstorm';
      audio.setNight(t01 > 0.8);
      this.tickUpkeep(ds);
      this.survivalAdvice(dt);
      this.updateNav(dt);
      this.tutorialTick(dt);

      this.scheduleWeather(dt * this.cheats.speed);
      if (this.onFoot) {
        this.updateFoot(dt);
        this.world.update(raw, this.camera, this.player.pos);
        this.pools.dust.update(raw); this.pools.smoke.update(raw); this.pools.sparks.update(raw);
        this.updateCamera(raw, dt);
        UI.hud({
          fuel: s.fuel, maxFuel: s.maxFuel, water: s.water, food: s.food,
          hull: s.hull, maxHull: s.maxHull, scrap: s.scrap, morale: s.morale,
          vehicle: 'ON FOOT', speed: this.player.speed,
          time: s.time, phase: this.phaseName(), stockTime: this.stockTime(),
          purifier: s.purifier, purifierTime: this.purifierTime(), nav: null,
        });
        UI.minimap(this);
        return;
      }
      const stalled = this.malfunctions(dt);

      // ---- drive ----
      const input = this.readInput();
      if (s.fuel <= 0 || this.car.stalled) { input.throttle = 0; input.boost = false; }
      if (this.misfire && input.boost) {
        this.misfire = false; input.boost = false;
        audio.sfx('misfire');
        UI.toast('Boost misfired.', 'bad');
      }
      const haz = this.world.hazardAt(this.car.pos.x, this.car.pos.z);
      this.car.hazQuick = haz.quick > 0.05;
      this.car.stormGrip = this.weather === 'sandstorm' ? 0.55 : 1;
      this.car.hullPct = (s.hull / s.maxHull) * 100;
      const mods = {
        maxSpeed: (this.car.spec.maxSpeed + (this.has('nitro') ? 6 : 0))
          * (s.rescue.overloaded ? 0.72 : 1),
        grip: 1,
        boostAllowed: s.fuel > 0,
      };
      const r = this.car.update(dt, input, mods);

      // fuel / water / food drain
      const dr = this.diff().drain * dt * this.cheats.speed;
      if (!this.cheats.inf) {
        if (input.throttle > 0 && !this.car.stalled)
          s.fuel = Math.max(0, s.fuel - BALANCE.fuelPerSec * dr * (0.5 + this.car.speed / 54));
        if (r.boosting)
          s.fuel = Math.max(0, s.fuel - BALANCE.boostFuelPerSec * dr * (this.has('nitro') ? 0.7 : 1));
        s.water = Math.max(0, s.water - BALANCE.waterPerSec * dr
          * (this.weather === 'heatwave' ? 2 : 1) * (this.has('recyc') ? 0.55 : 1)
          * (this.flags.nyraAboard ? 1.15 : 1));
        s.food = Math.max(0, s.food - BALANCE.foodPerSec * dr);
      } else { s.fuel = s.maxFuel; s.water = 100; s.food = 100; }

      // thirst and weather damage
      if (s.water <= 0) this.damage(2.4 * dt, 'thirst');
      if (s.food <= 0) this.damage(1.1 * dt, 'hunger');
      if (this.weather === 'sandstorm') {
        const sheltered = this.car.speed < 5 && this.nearShelter();
        if (!sheltered) this.damage(2.2 * dt, 'storm');
        else this.hint('shelter2', 'Sheltered. The storm will pass.');
      }
      if (this.weather === 'acidrain') this.damage(1.1 * dt, 'acid');
      if (haz.rad > 0) {
        this.damage(haz.rad * 3.4 * dt, 'rad');
        audio.setGeiger(haz.rad);
        this.hint('rad', 'Radiation zone: it eats your hull, but the loot in here is the best in the waste.');
      } else audio.setGeiger(0);
      if (haz.quick > 0.05) this.hint('quick', 'Quicksand: it drags the hover field down. Steer out of the dark patch.');

      // collisions and juice
      if (r.impact > 3) {
        this.damage(r.impact * 0.55, 'crash');
        audio.sfx('thud', { s: clamp(r.impact / 16, 0.3, 1.4) });
        if (this.opts.shake) this.shake = Math.min(1.5, this.shake + r.impact * 0.05);
        if (r.impact > 9) this.hitStop = 0.05;
      }
      if (r.landed) audio.sfx('land');
      if (r.slip > 9 && this.car.speed > 14) audio.skid(clamp(r.slip / 22, 0, 1));
      audio.updateEngine(this.car.speed / 54, r.boosting, input.throttle > 0);
      if (r.boosting) this.tutFlags.boost = true;
      if (r.boosting && !this._boostSfx) { audio.sfx('boost'); this._boostSfx = true; }
      if (!r.boosting) this._boostSfx = false;

      // low warnings
      this.warnT = (this.warnT || 0) - dt;
      if (this.warnT <= 0) {
        if (s.hull / s.maxHull < 0.25) { audio.sfx('alarm_hull'); this.warnT = 1.6; }
        else if (s.fuel / s.maxFuel < 0.15) { audio.sfx('alarm_fuel'); this.warnT = 2.2; }
        else this.warnT = 1;
      }
      if (s.fuel <= 0) {
        UI.warning('OUT OF FUEL &mdash; loot a wreck on foot is not an option out here');
        if (!this._dryFuel) { this._dryFuel = true; UI.toast('<b>Fuel dry.</b> Find a way, or the week ends here.', 'bad'); }
      } else { this._dryFuel = false; if (!this.weatherWarn) UI.warning(null); }

      // fog of war
      const G = this.fogSize;
      const fi = clamp(Math.floor((this.car.pos.x + 1000) / 2000 * G), 0, G - 1);
      const fj = clamp(Math.floor((this.car.pos.z + 1000) / 2000 * G), 0, G - 1);
      const reach = this.flags.nyraAboard ? 3 : 2;       // she sees further than you do
      for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
        const a = fi + i, b = fj + j;
        if (a >= 0 && a < G && b >= 0 && b < G && i * i + j * j <= reach * reach + 1)
          this.fog[b * G + a] = 1;
      }

      this.updateInteract(dt);
      this.updateGun(dt);
      this.updateRaiders(dt);
      this.eventT = (this.eventT || 3) - dt;
      if (this.eventT <= 0) { this.eventT = 3; this.checkEvents(); }

      // camp fire ambience when near the Rust Saints
      const camp = this.world.landmarks[2].pos;
      audio.setFireNear(Math.hypot(this.car.pos.x - camp.x, this.car.pos.z - camp.z) < 120
        || this.atLandmark('ember', 1.2));
    } else {
      audio.updateEngine(0, false, false);
    }

    // world + particles always animate so menus look alive
    this.world.update(raw, this.camera, this.car.pos);
    this.pools.dust.update(raw);
    this.pools.smoke.update(raw);
    this.pools.sparks.update(raw);

    this.updateRider();
    this.updateCamera(raw, dt);
    if (this.mode === 'play' || this.mode === 'paused') {
      UI.hud({
        fuel: s.fuel, maxFuel: s.maxFuel, water: s.water, food: s.food,
        hull: s.hull, maxHull: s.maxHull, scrap: s.scrap, morale: s.morale,
        vehicle: this.car.spec.name, speed: this.car.speed,
        time: s.time, phase: this.phaseName(), stockTime: this.stockTime(),
        purifier: s.purifier, purifierTime: this.purifierTime(),
        nav: this.navTarget ? { label: this.navTarget.label, dist: this.navDistance(),
          cp: this.routeIdx + 1, cps: this.route.length } : null,
        warn: this.warnLine(),
        gun: this.gunHud(),
      });
      UI.minimap(this);
      if (!this.objectiveTarget && !this.dialogueActive) {
        const t = this.suggestedTask();
        if (t) UI.objective(`${t.title} &mdash; ${(LOCATIONS[t.loc] || {}).name || ''}`);
      }
    }
  }

  nearShelter() {
    for (const c of this.world.queryColliders(this.car.pos.x, this.car.pos.z)) {
      if (c.r < 2.2) continue;
      if (Math.hypot(this.car.pos.x - c.x, this.car.pos.z - c.z) < c.r + 14) return true;
    }
    return !!this.world.landmarkAt(this.car.pos, 1.1);
  }

  updateCamera(raw, dt) {
    const car = this.onFoot ? this.player : this.car, cam = this.camera;
    if (this.onFoot) {
      const fwd2 = car.forward();
      const tgt = car.pos.clone()
        .add(fwd2.clone().multiplyScalar(-6.2))
        .add(new THREE.Vector3(0, 3.4, 0));
      tgt.y = Math.max(tgt.y, this.world.getHeight(tgt.x, tgt.z) + 2.2);
      cam.position.lerp(tgt, Math.min(1, raw * 6));
      cam.lookAt(car.pos.x, car.pos.y + 1.5, car.pos.z);
      cam.fov += (58 - cam.fov) * Math.min(1, raw * 4);
      cam.updateProjectionMatrix();
      return;
    }
    const fwd = car.forward();
    let target, look;
    if (this.camMode === 'hood') {
      target = car.pos.clone().add(fwd.clone().multiplyScalar(0.6)).add(new THREE.Vector3(0, 1.55, 0));
      look = car.pos.clone().add(fwd.clone().multiplyScalar(30)).add(new THREE.Vector3(0, 1.2, 0));
      cam.position.lerp(target, Math.min(1, raw * 18));
    } else {
      const back = 12.5 + clamp(car.speed / 54, 0, 1) * 3.5;
      const inv = this.opts.invert ? -1 : 1;
      target = car.pos.clone()
        .add(fwd.clone().multiplyScalar(-back * inv))
        .add(new THREE.Vector3(0, 4.8 + clamp(car.speed / 54, 0, 1) * 1.2, 0));
      target.y = Math.max(target.y, this.world.getHeight(target.x, target.z) + 2.6);
      look = car.pos.clone().add(fwd.clone().multiplyScalar(9)).add(new THREE.Vector3(0, 1.4, 0));
      cam.position.lerp(target, Math.min(1, raw * 4.6));
    }
    // shake
    if (this.shake > 0.002) {
      this.shake *= Math.pow(0.0015, raw);
      const k = this.opts.shake ? this.shake : 0;
      cam.position.x += (Math.random() - 0.5) * k * 1.6;
      cam.position.y += (Math.random() - 0.5) * k * 1.6;
      cam.position.z += (Math.random() - 0.5) * k * 1.6;
    }
    cam.lookAt(look);
    if (this.camMode === 'chase') cam.rotation.z += -car.group.rotation.z * 0.25;
    const wantFov = 62 + (this.keys.Space && this.car.speed > 20 ? 9 : 0) + clamp(car.speed / 54, 0, 1) * 4;
    cam.fov += (wantFov - cam.fov) * Math.min(1, raw * 4);
    cam.updateProjectionMatrix();
  }

  render() {
    if (this.composer && !this.opts.low) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

// ---------------- bootstrap ----------------
const game = new Game();
window.NOMAD = game;
window.addEventListener('error', (e) => console.error('[nomad]', e.message));
game.boot();
