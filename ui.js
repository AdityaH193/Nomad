// ============================================================
// ui.js - every HTML/CSS overlay: HUD, dialogue, maps, menus,
// the judge Showcase, problem-statement screen and endings.
// ============================================================
import { audio, AudioManager } from './audio.js';
import { CHARACTERS, RESIDENTS } from './story.js';
import { UPGRADES, PS_ROWS, CREDITS, DIFFICULTY, fmtTime, SITE_RES, RES_COLOR, NODES } from './config.js';
import { TASKS, LOCATIONS } from './missions.js';
import { VEHICLES, VEHICLE_IDS } from './vehicle.js';

const $ = (id) => document.getElementById(id);
const METERS = [
  ['fuel', 'FUEL'], ['water', 'WATER'], ['food', 'FOOD'],
  ['hull', 'HULL'], ['scrap', 'SCRAP'], ['morale', 'MORALE'],
];

export const UI = {
  game: null,
  screen: null,
  _last: {},

  init(game) {
    this.game = game;

    // meter rows
    $('meters').innerHTML = METERS.map(([k, label]) => `
      <div class="meter" id="m-${k}">
        <span class="ic c-${k}">${label}</span>
        <span class="track"><i class="fill ${k}" id="f-${k}"></i></span>
        <span class="val" id="v-${k}">0</span>
      </div>`).join('');

    // glitch overlay (unreliable tech)
    const go = document.createElement('div');
    go.id = 'glitch-overlay';
    document.body.appendChild(go);
    this.glitchEl = go;

    // generic button wiring
    document.body.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      audio.sfx('click');
      const act = b.dataset.act;
      if (act) game.onMenuAction(act, b);
    });
    document.body.addEventListener('mouseover', (e) => {
      if (e.target.closest('button')) audio.sfx('hover');
    });

    $('intro-skip').onclick = () => game.skipIntro();
    $('ind-skip').onclick = () => game.stopTutorial(false);
    $('photo-exit').onclick = () => game.togglePhoto(false);
    $('photo-shot').onclick = () => game.screenshot();

    this.buildPS();
    this.buildShowcase();
    this.buildSettings();
    this.buildLegend();
  },

  // ---------------- screens ----------------
  showScreen(name) {
    ['title', 'intro', 'howto', 'ps', 'showcase', 'settings', 'pause',
      'craft', 'alloc', 'map', 'garage', 'ending', 'credits'].forEach((s) => {
      $('screen-' + s).classList.add('hidden');
    });
    this.screen = name || null;
    if (name && this.game) this.game.keys = {};   // never drive while a menu is open
    if (name) {
      $('screen-' + name).classList.remove('hidden');
      audio.sfx('menu_open');
    }
  },
  gameUI(on) { $('game-ui').classList.toggle('hidden', !on); },

  fade(on) {
    $('fader').classList.toggle('on', on);
    return new Promise((r) => setTimeout(r, 470));
  },
  letterbox(on) { $('letterbox').classList.toggle('hidden', !on); },

  glitch(ms = 700) {
    this.glitchEl.classList.add('on');
    clearTimeout(this._glT);
    this._glT = setTimeout(() => this.glitchEl.classList.remove('on'), ms);
  },

  hudGlitch(ms = 1200) {
    const h = $('hud');
    h.style.filter = 'hue-rotate(80deg) saturate(2.4) contrast(1.6)';
    h.style.transform = 'translate(2px,-1px) skewX(-1.2deg)';
    h.style.opacity = '0.65';
    clearTimeout(this._hgT);
    this._hgT = setTimeout(() => {
      h.style.filter = ''; h.style.transform = ''; h.style.opacity = '';
    }, ms);
  },

  // ---------------- HUD ----------------
  hud(s) {
    const set = (k, v, max) => {
      const pct = Math.max(0, Math.min(100, (v / max) * 100));
      const f = $('f-' + k), row = $('m-' + k), val = $('v-' + k);
      f.style.width = pct + '%';
      // never round a surviving meter down to 0 - it reads as dead
      val.textContent = v > 0 ? Math.max(1, Math.round(v)) : 0;
      row.classList.toggle('low', pct < 22);
      if (this._last[k] !== undefined && Math.abs(this._last[k] - v) > 0.8) {
        row.classList.remove('flash');
        void row.offsetWidth;
        row.classList.add('flash');
      }
      this._last[k] = v;
    };
    set('fuel', s.fuel, s.maxFuel);
    set('water', s.water, 100);
    set('food', s.food, 100);
    set('hull', s.hull, s.maxHull);
    set('scrap', s.scrap, 120);
    set('morale', s.morale, 100);

    $('day-label').textContent = 'SURVIVED ' + fmtTime(s.time);
    $('time-label').textContent = s.phase;
    const sp = $('stockpile');
    sp.textContent = `Community supplies: ${fmtTime(s.stockTime)} left`;
    sp.classList.toggle('bad', s.stockTime < 90);
    const pu = $('purifier');
    pu.textContent = `Purifier ${Math.round(s.purifier)}% \u00b7 fails in ${fmtTime(s.purifierTime)}`;
    pu.classList.toggle('bad', s.purifierTime < 300);
    if (s.vehicle) $('veh-line').innerHTML =
      `${s.vehicle} &middot; <b>${Math.round(s.speed * 1.8)}</b> km/h`;
    // mounted gun: rounds left, and the barrel-heat bar that forces burst fire
    const gl = $('gun-line');
    if (gl) {
      gl.classList.toggle('hidden', !s.gun);
      if (s.gun) {
        const pct = Math.round(Math.min(1, s.gun.heat) * 100);
        gl.classList.toggle('bad', s.gun.ammo <= 0 || s.gun.seized);
        gl.innerHTML = `${s.gun.name} &middot; <b>${s.gun.ammo}</b>/${s.gun.max}` +
          `<span class="heat"><i style="width:${pct}%" class="${s.gun.seized ? 'seized' : ''}"></i></span>` +
          (s.gun.seized ? '<span class="c-hull"> SEIZED</span>'
            : s.gun.ammo <= 0 ? '<span class="c-hull"> DRY</span>' : '');
      }
    }
    const ch = $('crosshair');
    if (ch) {
      ch.classList.toggle('hidden', !s.gun);
      if (s.gun) {
        ch.classList.toggle('hot', s.gun.seized || s.gun.ammo <= 0);
        ch.classList.toggle('onTarget', !!s.gun.onTarget);
        if (s.gun.sx !== null) { ch.style.left = s.gun.sx + 'px'; ch.style.top = s.gun.sy + 'px'; }
      }
    }

    const nav = $('nav-line');
    nav.classList.toggle('hidden', !s.nav);
    if (s.nav) nav.innerHTML = `NAV: <b>${s.nav.label}</b> &middot; ${Math.round(s.nav.dist)} m` +
      (s.nav.cps > 1 ? ` &middot; CP ${Math.min(s.nav.cp, s.nav.cps)}/${s.nav.cps}` : '');

    // standing low-resource warning: what is short, and where to fix it
    const wn = $('hud-warn');
    if (wn) {
      wn.classList.toggle('hidden', !s.warn);
      if (s.warn) wn.innerHTML = s.warn;
    }

    // vignette tightens as the hull drops
    const k = 1 - Math.min(1, s.hull / s.maxHull);
    $('vignette').style.boxShadow =
      `inset 0 0 ${140 + k * 180}px ${30 + k * 90}px rgba(${Math.round(k * 60)},0,0,${0.5 + k * 0.35})`;
  },

  objective(text) {
    if ($('objective-text').innerHTML === text) return;
    $('objective-text').innerHTML = text;
    audio.sfx('objective');
  },

  toast(msg, kind = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.innerHTML = msg;
    $('toasts').appendChild(d);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 420); }, 3400);
    const box = $('toasts');
    while (box.children.length > 5) box.firstChild.remove();
  },

  floater(text, color) {
    const d = document.createElement('div');
    d.className = 'floater';
    d.textContent = text;
    d.style.color = color || '#ffd9a8';
    d.style.left = (46 + Math.random() * 8) + '%';
    d.style.top = (58 + Math.random() * 6) + '%';
    $('floaters').appendChild(d);
    setTimeout(() => d.remove(), 1400);
  },

  interact(show, label, progress) {
    $('interact').classList.toggle('hidden', !show);
    if (!show) return;
    $('interact-text').innerHTML = label;
    $('interact-bar').firstChild.style.width = (progress * 100) + '%';
  },

  tutorial(text) {
    const t = $('tutorial');
    t.classList.toggle('hidden', !text);
    if (text) t.innerHTML = text;
  },

  warning(text) {
    const w = $('warning');
    w.classList.toggle('hidden', !text);
    if (text) w.innerHTML = text;
  },

  fps(v) { $('fps').textContent = v + ' FPS'; },

  // ---------------- dialogue ----------------
  // Resolves with the key of the picked choice (or null).
  dialogue(nodes, opts = {}) {
    return new Promise((resolve) => {
      const box = $('dialogue'), txt = $('dlg-text'), ch = $('dlg-choices');
      let i = 0, typing = false, timer = null, picked = null;
      box.classList.remove('hidden');
      audio.duck(true);
      this.letterbox(!!opts.cinematic);

      const finish = () => {
        if (this._finishCurrent === finish) this._finishCurrent = null;
        clearInterval(timer);
        box.classList.add('hidden');
        ch.innerHTML = '';
        audio.duck(false);
        this.letterbox(false);
        this.game.dialogueActive = false;
        window.removeEventListener('keydown', onKey);
        resolve(picked);
      };
      this._finishCurrent = finish;

      const show = () => {
        const n = nodes[i];
        if (!n) return finish();
        const c = CHARACTERS[n.who] || CHARACTERS.radio;
        $('dlg-name').textContent = c.name;
        $('dlg-name').style.color = c.color;
        const p = $('dlg-portrait');
        p.style.background = `linear-gradient(145deg,${c.color},#2a1a12)`;
        p.firstChild.textContent = c.initials;
        txt.classList.toggle('glitch', !!n.glitch);
        ch.innerHTML = '';
        $('dlg-hint').textContent = n.choices ? 'Choose. [1-3] or click' : '[Space] continue';

        // typewriter
        typing = true;
        txt.textContent = '';
        const full = n.text;
        let k = 0;
        if (n.glitch) audio.sfx('meridian');
        if (n.who === 'radio') audio.sfx('static', { dur: 0.9 });
        clearInterval(timer);
        timer = setInterval(() => {
          txt.textContent = full.slice(0, ++k);
          if (k % 2 === 0) audio.blip(c.pitch + (n.glitch ? Math.random() * 400 : 0));
          if (k >= full.length) { clearInterval(timer); typing = false; if (n.choices) renderChoices(n); }
        }, n.glitch ? 34 : 22);
      };

      const renderChoices = (n) => {
        ch.innerHTML = '';
        n.choices.forEach((c, idx) => {
          const locked = c.lockedIf && this.game.flags[c.lockedIf];
          const b = document.createElement('button');
          b.innerHTML = `<b>${idx + 1}.</b> ${c.label}` +
            `<span class="note">${locked
              ? (c.lockedNote || 'LOCKED &mdash; your earlier choices closed this road.')
              : (c.note || '')}</span>`;
          b.disabled = !!locked;
          b.onclick = () => {
            picked = c.key;
            audio.sfx('choice');
            this.game.onChoiceMade();
            setTimeout(() => { i++; advance(true); }, 520);
          };
          ch.appendChild(b);
        });
      };

      const advance = (fromChoice) => {
        if (!fromChoice && nodes[i] && nodes[i].choices && !typing) return;  // must choose
        if (typing && !fromChoice) {               // skip typing
          clearInterval(timer);
          txt.textContent = nodes[i].text;
          typing = false;
          if (nodes[i].choices) renderChoices(nodes[i]);
          return;
        }
        if (!fromChoice) i++;
        if (i >= nodes.length) return finish();
        show();
      };

      const onKey = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); advance(false); }
        if (/^Digit[1-3]$/.test(e.code)) {
          const idx = +e.code.slice(5) - 1;
          const btns = ch.querySelectorAll('button');
          if (btns[idx] && !btns[idx].disabled) btns[idx].click();
        }
      };
      window.addEventListener('keydown', onKey);
      box.onclick = () => advance(false);
      this.game.dialogueActive = true;
      show();
    });
  },

  // ---------------- minimap ----------------
  minimap(g) {
    const c = $('minimap'), x = c.getContext('2d');
    const R = 110, RANGE = 620;
    x.clearRect(0, 0, 220, 220);
    x.save();
    x.beginPath(); x.arc(R, R, R - 2, 0, 6.28); x.clip();
    x.fillStyle = 'rgba(20,12,8,0.6)'; x.fillRect(0, 0, 220, 220);

    const px = g.car.pos.x, pz = g.car.pos.z;
    const tx = (wx, wz) => [R + (wx - px) / RANGE * R, R + (wz - pz) / RANGE * R];

    // roads
    x.strokeStyle = 'rgba(190,140,80,0.5)'; x.lineWidth = 3;
    for (const r of g.world.roads) {
      x.beginPath();
      r.forEach((p, i) => { const [a, b] = tx(p[0], p[1]); i ? x.lineTo(a, b) : x.moveTo(a, b); });
      x.stroke();
    }
    // hazards
    for (const h of g.world.hazards) {
      const [a, b] = tx(h.pos.x, h.pos.z);
      x.fillStyle = h.type === 'radiation' ? 'rgba(154,70,255,0.3)' : 'rgba(90,60,30,0.5)';
      x.beginPath(); x.arc(a, b, h.r / RANGE * R, 0, 6.28); x.fill();
    }
    // potential scrap: wrecks you have driven past, or everything during a tower scan
    x.fillStyle = '#d9c08a';
    for (const w of g.world.wrecks) {
      if (w.looted || !g.lootKnown(w)) continue;
      const [a, b] = tx(w.pos.x, w.pos.z);
      x.fillRect(a - 1.5, b - 1.5, 3, 3);
    }
    // the checkpoint route
    if (g.route && g.route.length) {
      x.strokeStyle = 'rgba(111,216,255,0.9)'; x.lineWidth = 2;
      x.setLineDash([6, 5]);
      x.beginPath();
      const [sa, sb] = tx(px, pz); x.moveTo(sa, sb);
      for (let i = g.routeIdx; i < g.route.length; i++) {
        const [a, b] = tx(g.route[i].x, g.route[i].z); x.lineTo(a, b);
      }
      x.stroke(); x.setLineDash([]);
      const cp = g.route[g.routeIdx];
      if (cp) {
        const [a, b] = tx(cp.x, cp.z);
        x.strokeStyle = '#ffb45e'; x.lineWidth = 2.5;
        x.beginPath(); x.arc(a, b, 6, 0, 6.28); x.stroke();
      }
    }
    // POIs
    for (const p of g.world.pois) {
      if (!p.found) continue;
      const [a, b] = tx(p.pos.x, p.pos.z);
      x.fillStyle = p.looted ? '#6b5a44' : '#7ad9c6';
      x.beginPath(); x.arc(a, b, 3.4, 0, 6.28); x.fill();
    }
    // landmarks
    for (const lm of g.world.landmarks) {
      const [a, b] = tx(lm.pos.x, lm.pos.z);
      x.fillStyle = lm.color;
      x.beginPath();
      x.moveTo(a, b - 6); x.lineTo(a + 5, b + 4); x.lineTo(a - 5, b + 4);
      x.closePath(); x.fill();
    }
    // raiders
    x.fillStyle = '#ff3a2f';
    for (const r of g.raiders) {
      if (r.dead) continue;
      const [a, b] = tx(r.pos.x, r.pos.z);
      x.beginPath(); x.arc(a, b, 3, 0, 6.28); x.fill();
    }
    // objective arrow on the rim
    if (g.objectiveTarget) {
      const dx = g.objectiveTarget.x - px, dz = g.objectiveTarget.z - pz;
      const ang = Math.atan2(dz, dx);
      x.fillStyle = '#ffb45e';
      x.beginPath();
      x.arc(R + Math.cos(ang) * (R - 10), R + Math.sin(ang) * (R - 10), 5, 0, 6.28);
      x.fill();
    }
    // player
    x.save();
    x.translate(R, R); x.rotate(-g.car.heading + Math.PI);
    x.fillStyle = '#fff';
    x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 6); x.lineTo(-5, 6); x.closePath(); x.fill();
    x.restore();
    x.restore();
    x.strokeStyle = 'rgba(160,110,60,0.8)'; x.lineWidth = 2;
    x.beginPath(); x.arc(R, R, R - 2, 0, 6.28); x.stroke();
  },

  buildLegend() {
    $('map-legend').innerHTML = [
      ['#4fc3f7', 'Water site'], ['#b2d36a', 'Food site'], ['#ffb545', 'Fuel site'],
      ['#d9c08a', 'Scrap / salvage'], ['#7ad9c6', 'Radio relay'],
      ['#ff9a4d', 'Ember Hollow (home)'], ['#7ad96a', 'Tidewell Dam'],
      ['#ff3a2f', 'Rust Saints'], ['#4ff0ff', 'Grid Gate'],
      ['#7ad9c6', 'Point of interest'], ['#9a46ff', 'Radiation'],
      ['#d9c08a', 'Potential scrap'], ['#6fd8ff', 'Checkpoint route'],
      ['#5a3a20', 'Unexplored'],
    ].map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
  },

  // full map with fog of war
  bigmap(g) {
    const c = $('bigmap'), x = c.getContext('2d'), S = c.width;
    const W = 2000, k = S / W;
    const tx = (wx, wz) => [(wx + 1000) * k, (wz + 1000) * k];
    x.fillStyle = '#120b07'; x.fillRect(0, 0, S, S);

    // revealed cells
    const G = g.fogSize, cell = S / G;
    x.fillStyle = '#3a2516';
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++)
      if (g.fog[j * G + i]) x.fillRect(i * cell, j * cell, cell + 1, cell + 1);

    // roads (only over revealed ground)
    x.save();
    x.strokeStyle = 'rgba(200,150,90,0.75)'; x.lineWidth = 3;
    for (const r of g.world.roads) {
      x.beginPath();
      r.forEach((p, i) => { const [a, b] = tx(p[0], p[1]); i ? x.lineTo(a, b) : x.moveTo(a, b); });
      x.stroke();
    }
    x.restore();

    const revealed = (wx, wz) => {
      const i = Math.floor((wx + 1000) / W * g.fogSize), j = Math.floor((wz + 1000) / W * g.fogSize);
      return g.fog[j * g.fogSize + i];
    };

    for (const h of g.world.hazards) {
      if (!revealed(h.pos.x, h.pos.z)) continue;
      const [a, b] = tx(h.pos.x, h.pos.z);
      x.fillStyle = h.type === 'radiation' ? 'rgba(154,70,255,0.35)' : 'rgba(120,80,40,0.55)';
      x.beginPath(); x.arc(a, b, h.r * k, 0, 6.28); x.fill();
      x.fillStyle = '#cbb'; x.font = '12px Rajdhani';
      x.fillText(h.type === 'radiation' ? 'RAD' : 'SINK', a - 13, b + 4);
    }
    // salvage wrecks: diamond size shows how rich the pickings are out there
    let knownScrap = 0;
    for (const w of g.world.wrecks) {
      if (w.looted || !g.lootKnown(w)) continue;
      knownScrap++;
      const [a, b] = tx(w.pos.x, w.pos.z);
      const tier = g.tierAt(w.pos.x, w.pos.z);
      const sz = tier.mult >= 1.5 ? 6 : tier.mult >= 1 ? 4.5 : 3;
      x.fillStyle = w.rad ? '#c89aff' : tier.mult >= 1.5 ? '#ffd9a8' : '#d9c08a';
      x.beginPath();
      x.moveTo(a, b - sz); x.lineTo(a + sz, b); x.lineTo(a, b + sz); x.lineTo(a - sz, b);
      x.closePath(); x.fill();
    }
    // sites, coloured by the resource they actually pay out
    for (const p of g.world.pois) {
      if (!p.found) continue;
      const [a, b] = tx(p.pos.x, p.pos.z);
      const res = SITE_RES[p.id];
      const node = NODES[p.id];
      const live = node ? (p.id === 'tower' ? p.repaired
        : p.id === 'gas' ? g.flags.fuelNode : g.flags.waterNode) : false;
      const col = p.looted && !node ? '#6b5a44' : (RES_COLOR[res] || '#7ad9c6');
      x.fillStyle = col;
      x.beginPath(); x.arc(a, b, 6, 0, 6.28); x.fill();
      if (node) {                                   // ring = a restorable site
        x.strokeStyle = live ? '#7ad96a' : '#ff9a4d';
        x.lineWidth = 2;
        x.beginPath(); x.arc(a, b, 9.5, 0, 6.28); x.stroke();
      }
      x.fillStyle = '#e8c79a'; x.font = '13px Rajdhani';
      const tag = node ? (live ? ' \u2713' : ` (${node.cost} scrap)`) : '';
      x.fillText(p.name + tag, a + 12, b + 4);
    }
    if (g.flags.cacheMarked) {
      const [a, b] = tx(-840, -680);
      x.fillStyle = '#7ad9c6'; x.font = 'bold 13px Rajdhani';
      x.beginPath(); x.arc(a, b, 6, 0, 6.28); x.fill();
      x.fillText("NYRA'S CACHE", a + 9, b + 4);
    }
    for (const lm of g.world.landmarks) {
      const [a, b] = tx(lm.pos.x, lm.pos.z);
      x.fillStyle = lm.color;
      x.beginPath(); x.moveTo(a, b - 9); x.lineTo(a + 7, b + 6); x.lineTo(a - 7, b + 6); x.closePath(); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 14px Orbitron,Rajdhani';
      x.fillText(lm.name, a + 11, b + 5);
    }
    // player
    const [pa, pb] = tx(g.car.pos.x, g.car.pos.z);
    x.save(); x.translate(pa, pb); x.rotate(-g.car.heading + Math.PI);
    x.fillStyle = '#fff';
    x.beginPath(); x.moveTo(0, -10); x.lineTo(7, 8); x.lineTo(-7, 8); x.closePath(); x.fill();
    x.restore();

    // ---- the checkpoint route ----
    if (g.route && g.route.length) {
      x.strokeStyle = 'rgba(111,216,255,0.95)'; x.lineWidth = 3; x.setLineDash([9, 7]);
      x.beginPath(); x.moveTo(pa, pb);
      for (let i = g.routeIdx; i < g.route.length; i++) {
        const [a, b] = tx(g.route[i].x, g.route[i].z); x.lineTo(a, b);
      }
      x.stroke(); x.setLineDash([]);
      for (let i = 0; i < g.route.length; i++) {
        const [a, b] = tx(g.route[i].x, g.route[i].z);
        const done = i < g.routeIdx, next = i === g.routeIdx;
        x.fillStyle = done ? 'rgba(120,100,80,.6)' : next ? '#ffb45e' : '#6fd8ff';
        x.beginPath(); x.arc(a, b, next ? 8 : 6, 0, 6.28); x.fill();
        x.fillStyle = '#140c08'; x.font = 'bold 11px Rajdhani';
        x.fillText(String(i + 1), a - 3, b + 4);
      }
    }
    // ---- lead markers ----
    (g._leads || []).forEach((l, i) => {
      if (l.kind === 'mission') return;
      const [a, b] = tx(l.pos.x, l.pos.z);
      x.strokeStyle = l.color; x.lineWidth = 2;
      x.beginPath(); x.arc(a, b, 9, 0, 6.28); x.stroke();
      x.fillStyle = l.color; x.font = 'bold 11px Rajdhani';
      x.fillText(String(i + 1), a - 3, b + 4);
    });

    const pct = Math.round(g.fog.reduce((a, b) => a + b, 0) / g.fog.length * 100);
    x.fillStyle = '#ffb45e'; x.font = 'bold 16px Orbitron,Rajdhani';
    x.fillText(`WASTE EXPLORED: ${pct}%`, 14, S - 38);
    x.fillStyle = '#d9c08a'; x.font = '15px Rajdhani';
    x.fillText(`POTENTIAL SCRAP MARKED: ${knownScrap}`, 14, S - 16);

    this.mapPanel(g);
  },

  // mission card + ranked leads beside the map
  mapPanel(g) {
    const leads = g.buildLeads();
    const nav = g.navTarget;
    const cps = g.route || [];
    $('map-mission').innerHTML = `
      <div class="mission-card">
        <div class="t">MISSION</div>
        <div class="o">${g.objectiveText || 'Stay alive. Keep the Hollow drinking.'}</div>
        ${nav ? `<div class="m">Navigating to <b>${nav.label}</b> &middot;
          ${Math.round(g.navDistance())} m &middot; ${g.bearing(nav.pos.x, nav.pos.z)}</div>
          <div class="cp-chips">${cps.map((c, i) =>
            `<i class="${i < g.routeIdx ? 'done' : i === g.routeIdx ? 'on' : ''}">CP${i + 1}</i>`).join('')}</div>`
        : '<div class="m">No destination set. Pick a lead below and a route is plotted along the highway.</div>'}
      </div>`;

    this.supplyPanel(g);
    this.taskPanel(g);

    $('map-leads').innerHTML = leads.map((l, i) => {
      const active = nav && Math.hypot(nav.pos.x - l.pos.x, nav.pos.z - l.pos.z) < 30;
      return `<button class="lead ${active ? 'active' : ''}" data-act="nav:${i}">
        <span class="pip" style="background:${l.color}"></span>
        <span class="body"><span class="l">${i + 1}. ${l.label}</span>
          <span class="n">${l.note}</span></span>
        <span class="d">${Math.round(l.dist)} m<br><span style="opacity:.7">${l.dir}</span></span>
      </button>`;
    }).join('') || '<p class="small">No leads. Drive and the map will fill in.</p>';
  },

  // ---------------- crafting ----------------
  craft(g) {
    $('craft-scrap').textContent = Math.floor(g.state.scrap);
    $('craft-list').innerHTML = UPGRADES.map((u) => {
      const owned = g.state.upgrades[u.id];
      const dur = owned ? Math.round(owned.dur) : 0;
      const can = g.state.scrap >= u.cost;
      return `<div class="row">
        <div class="txt"><b>${u.name}</b><span>${u.desc}</span>
          ${owned ? `<span class="${dur < 30 ? 'c-hull' : 'on'}">Installed &middot; durability ${dur}%</span>` : ''}</div>
        <button class="sm" data-act="buy:${u.id}" ${(!can || (owned && dur > 60)) ? 'disabled' : ''}>
          ${owned ? 'REBUILD' : 'BUILD'} &middot; ${u.cost}</button>
      </div>`;
    }).join('') + `
      <div class="row">
        <div class="txt"><b>Patch the Purifier</b><span>Spend 15 scrap to push Ember Hollow's purifier integrity back up by 18%.</span></div>
        <button class="sm" data-act="patch" ${g.state.scrap < 15 ? 'disabled' : ''}>PATCH &middot; 15</button>
      </div>
      <div class="row">
        <div class="txt"><b>Repair the Drifter</b><span>Spend 12 scrap to weld 35 hull back on.</span></div>
        <button class="sm" data-act="repair" ${g.state.scrap < 12 ? 'disabled' : ''}>REPAIR &middot; 12</button>
      </div>`;
  },

  // Where each resource actually comes from right now, with live distances.
  supplyPanel(g) {
    const el = $('map-supply');
    if (!el) return;
    const s = g.state;
    const rows = [
      ['water', s.water, 100], ['food', s.food, 100],
      ['fuel', s.fuel, s.maxFuel], ['scrap', s.scrap, 60],
    ].map(([res, have, max]) => {
      const src = g.resourceSource(res);
      const low = have / max < 0.3;
      return `<button class="supply ${low ? 'low' : ''}" ${src ? `data-act="goto:${res}"` : 'disabled'}>
        <span class="sp-res" style="color:${RES_COLOR[res]}">${res.toUpperCase()}</span>
        <span class="sp-have">${Math.round(have)}</span>
        <span class="sp-src">${src ? `${src.name} &middot; ${Math.round(src.d)} m` : 'nothing mapped yet'}</span>
        ${src ? '<span class="sp-go">TRACK</span>' : ''}
      </button>`;
    }).join('');
    el.innerHTML = `<h2 class="side-h">SUPPLIES &mdash; WHERE TO GET THEM</h2>${rows}
      <p class="small" style="margin:6px 0 0;opacity:.75">Hold <b>E</b> at a wreck or site to strip it.
      Restorable sites (ringed) become permanent supply points.</p>`;
  },

  // Tasks grouped by location: what the place is for, and what it is asking of you.
  taskPanel(g) {
    // any location with tasks shows up, in a sensible reading order
    const order = ['rescue', 'ember', 'tidewell', 'rust', 'grid', 'city',
      'tower', 'gas', 'oasis', 'bunker', 'yard', 'drone'];
    const byLoc = {};
    for (const t of TASKS) (byLoc[t.loc] = byLoc[t.loc] || []).push(t);

    const html = order.filter((loc) => byLoc[loc]).map((loc) => {
      const L = LOCATIONS[loc] || { name: loc, role: '', purpose: '', standing: '' };
      const rows = byLoc[loc].map((t) => {
        const st = g.taskState(t.id);
        const need = t.need || 1;
        const blocked = g.taskBlockedBy(t);
        const pct = Math.min(100, (st.p / need) * 100);
        const rew = Object.entries(t.reward || {}).filter(([, v]) => v)
          .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${k}`).join(' · ');
        if (st.done) return `<div class="task done">
            <span class="tick">&#10003;</span>
            <span class="tb"><span class="tt">${t.title}</span>
              <span class="tn">${t.done}</span></span></div>`;
        if (blocked) return `<div class="task locked">
            <span class="tick">&#128274;</span>
            <span class="tb"><span class="tt">${t.title}</span>
              <span class="tn">${blocked}</span></span></div>`;
        return `<div class="task">
            <span class="tick">&#9654;</span>
            <span class="tb"><span class="tt">${t.title}</span>
              <span class="tn">${t.brief}</span>
              ${need > 1 ? `<span class="bar"><i style="width:${pct}%"></i></span>
                <span class="tn">${Math.min(st.p, need)} / ${need}</span>` : ''}
              ${rew ? `<span class="rew">Pays: ${rew}</span>` : ''}
            </span>
            <button data-act="task:${t.id}">GO</button></div>`;
      }).join('');

      return `<div class="loc">
        <div class="head" style="color:${L.color || '#ffd9a8'}">
          <span class="role">${L.role || ''}</span>
          <span class="n">${L.name}</span>
          <div class="p">${L.purpose || ''}</div>
          <div class="st">${L.standing || ''}</div>
        </div>${rows}</div>`;
    }).join('');

    const done = TASKS.filter((t) => g.taskDone(t.id)).length;
    $('map-tasks').innerHTML =
      `<p class="small" style="margin:0 0 8px">${done} of ${TASKS.length} tasks complete.</p>` + html;
  },

  // ---------------- guided induction ----------------
  induction(g, step, idx, total, pct, complete) {
    const el = $('induction');
    el.classList.toggle('hidden', !step);
    if (!step) return;
    el.classList.toggle('done', !!complete);
    el.querySelector('.ind-step').textContent = `STEP ${idx + 1} / ${total}`;
    el.querySelector('.ind-title').textContent = step.title;
    el.querySelector('.ind-text').innerHTML = step.text;
    el.querySelector('.ind-why').textContent = step.why;
    el.querySelector('.ind-goal span').textContent = step.goal;
    el.querySelector('.ind-goal i').innerHTML = `<u style="width:${Math.round(pct * 100)}%"></u>`;
    el.querySelector('.ind-dots').innerHTML =
      Array.from({ length: total }, (_, i) => `<b class="${i <= idx ? 'on' : ''}"></b>`).join('');
  },
  hideInduction() { $('induction').classList.add('hidden'); },

  // ---------------- garage ----------------
  garage(g) {
    const cur = g.car.vehicleId;
    const bar = (label, v, max) =>
      `<span class="st"><b>${label}</b><i><u style="width:${Math.round(Math.min(1, v / max) * 100)}%"></u></i></span>`;
    $('garage-list').innerHTML = VEHICLE_IDS.map((id) => {
      const v = VEHICLES[id];
      const on = id === cur;
      return `<div class="veh ${on ? 'active' : ''}">
        <div class="vb">
          <div class="vn">${v.name}<span class="vt">${v.tag}</span></div>
          <div class="vd">${v.desc}</div>
          <div class="stats">
            ${bar('TOP SPEED', v.maxSpeed, 70)}
            ${bar('ACCELERATION', v.thrust, 60)}
            ${bar('STEERING', v.steer, 2.4)}
            ${bar('GRIP', v.grip, 1.35)}
            ${bar('DURABILITY', 2 - v.armor, 1.6)}
            <span class="st"><b>CARGO</b>${v.cargo >= 0 ? '+' : ''}${v.cargo}</span>
          </div>
        </div>
        <button class="sm" data-act="veh:${id}" ${on ? 'disabled' : ''}>${on ? 'IN USE' : 'DRIVE'}</button>
      </div>`;
    }).join('');
  },

  // ---------------- allocation ----------------
  alloc(g) {
    $('alloc-day').textContent = fmtTime(g.state.time);
    const s = g.state;
    $('alloc-body').innerHTML = `
      <p class="lead">Cargo: <b>${Math.round(g.cargoUsed())}/${Math.round(g.cargoMax())}</b>.
      Ember Hollow drinks on a timer whether you are here or not.</p>
      <div class="row"><div class="txt"><b>Community water</b>
        <span>Stockpile: ${Math.round(s.stockWater)} &middot; on the Drifter: ${Math.round(s.water)}</span></div>
        <button class="sm" data-act="give:water" ${s.water < 10 ? 'disabled' : ''}>DELIVER 20 WATER</button></div>
      <div class="row"><div class="txt"><b>Community food</b>
        <span>Stockpile: ${Math.round(s.stockFood)} &middot; on the Drifter: ${Math.round(s.food)}</span></div>
        <button class="sm" data-act="give:food" ${s.food < 10 ? 'disabled' : ''}>DELIVER 20 FOOD</button></div>
      <div class="row"><div class="txt"><b>Purifier repair</b>
        <span>Integrity ${Math.round(s.purifier)}%. Scrap: ${Math.floor(s.scrap)}</span></div>
        <button class="sm" data-act="patch" ${s.scrap < 15 ? 'disabled' : ''}>PATCH &middot; 15 SCRAP</button></div>
      <div class="row"><div class="txt"><b>Refuel the Drifter</b>
        <span>The Hollow keeps a small reserve. Taking it costs morale.</span></div>
        <button class="sm" data-act="takefuel" ${s.morale < 12 ? 'disabled' : ''}>TAKE 25 FUEL (-8 MORALE)</button></div>
      <div class="row"><div class="txt"><b>Crafting bench</b><span>Wren is at the bench. Scrap buys upgrades.</span></div>
        <button class="sm" data-act="craft">OPEN BENCH [C]</button></div>`;
  },

  // ---------------- problem statement ----------------
  buildPS() {
    $('ps-list').innerHTML = PS_ROWS.map(([req, how, jump]) => `
      <div class="row">
        <span class="chk">&#10003;</span>
        <div class="txt"><b>${req}</b><span>${how}</span></div>
        <button class="sm" data-act="jump:${jump}">SHOW ME</button>
      </div>`).join('') +
      `<p class="small" style="margin-top:14px">Tagline: <b>SURVIVE THE WASTELANDS</b> &mdash;
       problem statement <b>${CREDITS.problemStatement}</b>.</p>`;
  },

  // ---------------- judge showcase ----------------
  buildShowcase() {
    const grp = (title, items) =>
      `<div class="sc-group">${title}</div><div class="grid">` +
      items.map(([label, act]) => `<button data-act="${act}">${label}</button>`).join('') + '</div>';

    $('showcase-body').innerHTML =
      grp('STORY START POINTS', [
        ['Act 1 &middot; The Dry Tap', 'jump:act1'],
        ['Act 2 &middot; The Long Road', 'jump:act2'],
        ['Act 3 &middot; The Signal', 'jump:act3'],
        ['Act 4 &middot; The Last Run', 'jump:act4'],
      ]) +
      grp('MORAL CHOICES', [
        ['Choice 1 &middot; The Wanderer', 'jump:wanderer'],
        ['Choice 2 &middot; Rust Saints Deal', 'jump:rustdeal'],
        ['Choice 3 &middot; MERIDIAN Offer', 'jump:meridian'],
        ['Minor &middot; The Medicine', 'jump:medicine'],
        ['Minor &middot; The Grave', 'jump:grave'],
        ['Minor &middot; The Trader', 'jump:trader'],
      ]) +
      grp('WEATHER &amp; TIME', [
        ['Clear', 'wx:clear'], ['Sandstorm', 'wx:sandstorm'],
        ['Acid Rain', 'wx:acidrain'], ['Heatwave', 'wx:heatwave'],
        ['Force Night', 'time:night'], ['Force Day', 'time:day'],
      ]) +
      grp('SYSTEMS', [
        ['Crafting bench (999 scrap)', 'jump:craft'],
        ['Raider chase (3 buggies)', 'jump:chase'],
        ['Force engine stall', 'mal:stall'],
        ['Force HUD glitch', 'mal:hud'],
        ['Break a crafted part', 'mal:part'],
        ['Teleport: radiation zone', 'jump:rad'],
        ['Teleport: quicksand', 'jump:quick'],
        ['Teleport: Grid Gate', 'jump:gridgate'],
        ['Teleport: Tidewell Dam', 'jump:tidewell'],
        ['Teleport: Ember Hollow', 'jump:ember'],
        ['Supply allocation', 'jump:alloc'],
        ['Task board (per location)', 'jump:tasks'],
        ['Restart guided tutorial', 'tutorialrestart'],
        ['Garage (switch vehicle)', 'jump:garage'],
        ['Teleport: Drowned District', 'jump:city'],
        ['Rescue: start FOUR SOULS', 'rescue'],
        ['Teleport: rescue site', 'jump:rescue'],
        ['Settlement: stage 1 / 2 / 3', 'tog:stage'],
        ['Complete next task', 'tog:tasks'],
        ['Full map (fog of war)', 'jump:map'],
        ['Reveal all loot (tower scan)', 'jump:scan'],
      ]) +
      grp('ENDINGS', [
        ['Ending: The Free Hollow', 'ending:freedom'],
        ['Ending: Behind the Wall', 'ending:safety'],
        ['Ending: One Tribe', 'ending:loyalty'],
        ['Ending: Dust (fail)', 'ending:dust'],
      ]) +
      grp('TOGGLES', [
        ['God mode', 'tog:god'], ['Infinite resources', 'tog:inf'],
        ['+50 all resources', 'tog:plus50'], ['Time speed x1 / x5', 'tog:speed'],
        ['FPS counter', 'tog:fps'], ['Show / hide HUD', 'tog:hud'],
        ['Low graphics', 'tog:low'],
      ]) +
      '<div class="sc-group">SOUND BOARD &middot; every sound is synthesized live</div><div class="grid">' +
      AudioManager.soundBoard().map((s) => `<button data-act="sfx:${s}">${s}</button>`).join('') +
      '</div><div class="sc-group">MUSIC STATES</div><div class="grid">' +
      ['title', 'explore', 'chase', 'storm', 'finale', 'none']
        .map((m) => `<button data-act="mus:${m}">music: ${m}</button>`).join('') +
      '</div><div id="sc-flags" class="small" style="margin-top:16px"></div>';
  },

  showcaseFlags(g) {
    const f = g.flags, s = g.state;
    $('sc-flags').innerHTML = `<b>LIVE STATE</b> &mdash;
      survived ${fmtTime(s.time)}, act ${g.act}, weather ${g.weather},
      choice1: <b>${f.choice1 || '-'}</b>, choice2: <b>${f.choice2 || '-'}</b>,
      choice3: <b>${f.choice3 || '-'}</b>, medicine: <b>${f.medicine || '-'}</b>,
      grave: <b>${f.grave || '-'}</b>, trader: <b>${f.trader || '-'}</b>,
      loyalty ${Math.round(g.state.loyalty)}, freedom ${Math.round(g.state.freedom)},
      god ${g.cheats.god ? 'ON' : 'off'}, infinite ${g.cheats.inf ? 'ON' : 'off'},
      timescale x${g.cheats.speed}`;
  },

  // ---------------- settings ----------------
  buildSettings() {
    $('settings-body').innerHTML = `
      <h2 class="side-h">AUDIO</h2>
      ${[['master', 'Master volume', 'All sound'],
         ['music', 'Music', 'Score and stings'],
         ['sfx', 'Sound effects', 'Everything below at once'],
         ['engine', 'Vehicle engines', 'Your chassis and raider buggies'],
         ['gun', 'Gunfire', 'Mounted gun, impacts, hits'],
         ['world', 'World &amp; interface', 'Looting, crafting, alarms, menus']].map(([b, label, hint]) => `
      <div class="toggle vol"><span>${label}<br><i class="small">${hint}</i></span>
        <input type="range" min="0" max="1" step="0.05" value="${audio.vols[b]}" data-vol="${b}">
        <button class="sm test" data-test="${b}" title="Preview">&#9654;</button></div>`).join('')}
      <h2 class="side-h">GAME</h2>
      <div class="toggle"><span>Mute everything</span><button class="sm" data-act="tog:mute">TOGGLE</button></div>
      <div class="toggle"><span>Low graphics (no bloom / shadows)</span><button class="sm" data-act="tog:low">TOGGLE</button></div>
      <div class="toggle"><span>Screen shake</span><button class="sm" data-act="tog:shake">TOGGLE</button></div>
      <div class="toggle"><span>Invert camera</span><button class="sm" data-act="tog:invert">TOGGLE</button></div>
      <div class="toggle"><span>Colourblind-safe HUD (icons + shapes)</span><button class="sm" data-act="tog:cb">TOGGLE</button></div>
      <div class="toggle"><span>Tutorial hints</span><button class="sm" data-act="tog:hints">TOGGLE</button></div>
      <div class="toggle"><span>Subtitle size</span>
        <select data-sel="subs"><option value="21">Normal</option><option value="25">Large</option><option value="30">Huge</option></select></div>
      <div class="toggle"><span>Difficulty</span>
        <select data-sel="diff">${Object.entries(DIFFICULTY).map(([k, v]) =>
          `<option value="${k}" ${k === 'survivor' ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
      <div id="set-state" class="small"></div>`;

    $('settings-body').addEventListener('click', (e) => {
      const t = e.target.closest('[data-test]');
      if (t) { e.stopPropagation(); audio.preview(t.dataset.test); }
    });
    $('settings-body').addEventListener('input', (e) => {
      const v = e.target.dataset.vol, s = e.target.dataset.sel;
      if (v) { audio.setVolume(v, +e.target.value); this.settingsState(this.game); }
      if (s === 'subs') $('dlg-text').style.fontSize = e.target.value + 'px';
      if (s === 'diff') this.game.setDifficulty(e.target.value);
    });
  },
  settingsState(g) {
    const el = $('set-state');
    if (el) el.innerHTML = `Shake ${g.opts.shake ? 'on' : 'off'} &middot;
      invert ${g.opts.invert ? 'on' : 'off'} &middot; colourblind ${g.opts.cb ? 'on' : 'off'} &middot;
      hints ${g.opts.hints ? 'on' : 'off'} &middot; graphics ${g.opts.low ? 'low' : 'high'} &middot;
      difficulty ${DIFFICULTY[g.opts.diff].label} &middot; ${audio.muted ? 'MUTED' : 'sound on'}<br>
      master ${Math.round(audio.vols.master * 100)}% &middot; music ${Math.round(audio.vols.music * 100)}% &middot;
      effects ${Math.round(audio.vols.sfx * 100)}% &middot; engines ${Math.round(audio.vols.engine * 100)}% &middot;
      gunfire ${Math.round(audio.vols.gun * 100)}% &middot; world ${Math.round(audio.vols.world * 100)}%`;
  },

  pauseMeters(g) {
    const s = g.state;
    const survival = Math.round(
      (Math.min(1, s.water / 100) * 0.3 + Math.min(1, s.fuel / s.maxFuel) * 0.2 +
       Math.min(1, s.hull / s.maxHull) * 0.2 + Math.min(1, g.stockTime() / 540) * 0.3) * 100);
    $('pause-meters').innerHTML = `<div class="bars">
      ${this.bar('SURVIVAL', survival, '#ffbe6a')}
      ${this.bar('FREEDOM', s.freedom, '#9fd6ff')}
      ${this.bar('LOYALTY', s.loyalty, '#ff9ad5')}
      </div><p class="small">${fmtTime(s.time)} survived &middot; ${Math.round(s.morale)} morale &middot;
      purifier ${Math.round(s.purifier)}% (fails in ${fmtTime(g.purifierTime())}) &middot;
      ${(g.car.odometer / 1000).toFixed(2)} km driven</p>`;
  },
  bar(label, v, color) {
    const p = Math.max(0, Math.min(100, v));
    return `<div class="b"><div class="lab"><span>${label}</span><span>${Math.round(p)}</span></div>
      <div class="track"><i style="width:${p}%;background:linear-gradient(90deg,#3a2316,${color})"></i></div></div>`;
  },

  // ---------------- endings ----------------
  ending(g, e, stats) {
    const recap = stats.choices.map((c) =>
      `<div class="statline"><span>${c.q}</span><b style="color:${c.good ? '#7ad96a' : '#ff9a7a'}">${c.a}</b></div>
       <div class="small" style="opacity:.75;margin:-2px 0 8px">${c.consequence}</div>`).join('');

    $('ending-body').innerHTML = `
      <h1 class="ending-title" style="color:${e.color};text-shadow:0 0 40px ${e.color}66">${e.title}</h1>
      <div class="theme-row"><span class="tag free">FREEDOM ${Math.round(g.state.freedom)}</span>
        <span class="tag surv">SURVIVAL ${stats.survival}</span>
        <span class="tag loy">LOYALTY ${Math.round(g.state.loyalty)}</span></div>
      <div class="ending-flavour">${e.flavour}</div>
      <h2>THE RUN</h2>
      <div class="statline"><span>Time survived</span><b>${stats.time}</b></div>
      <div class="statline"><span>Distance driven</span><b>${(g.car.odometer / 1000).toFixed(2)} km</b></div>
      <div class="statline"><span>Wrecks and sites stripped</span><b>${stats.looted}</b></div>
      <div class="statline"><span>Supplies delivered to Ember Hollow</span><b>${Math.round(stats.delivered)}</b></div>
      <div class="statline"><span>Raiders destroyed</span><b>${stats.raiders}</b></div>
      <div class="statline"><span>Waste explored</span><b>${stats.explored}%</b></div>
      <div class="statline"><span>Population of Ember Hollow</span><b>${g.state.population} / 40</b></div>
      <h2>CHOICES YOU MADE</h2>
      ${recap || '<p class="small">No major choices were reached on this run.</p>'}
      <div class="bars" style="margin-top:18px">
        ${this.bar('SURVIVAL', stats.survival, '#ffbe6a')}
        ${this.bar('FREEDOM', g.state.freedom, '#9fd6ff')}
        ${this.bar('LOYALTY', g.state.loyalty, '#ff9ad5')}
      </div>
      <div class="menu">
        <button data-act="credits">CREDITS</button>
        <button data-act="restart">RUN IT AGAIN</button>
        <button data-act="quit">TITLE SCREEN</button>
      </div>`;
    this.showScreen('ending');
  },

  credits() {
    $('credits-body').innerHTML = `
      <h1>THE NOMAD</h1>
      <div class="tagline" style="letter-spacing:.2em;font-size:17px;color:#ff9a4d">SURVIVE THE WASTELANDS</div>
      <h2>${CREDITS.teamName}</h2>
      <p>${CREDITS.members.join(' &middot; ')}</p>
      <h2>Made for</h2>
      <p>${CREDITS.hackathon} &mdash; problem statement <b>${CREDITS.problemStatement}</b></p>
      <h2>Tech</h2>
      <p class="small">${CREDITS.tech}</p>
      <p class="small">Terrain, vehicles, landmarks, textures, weather and every single sound are
      generated at runtime. The repository contains no model, image or audio assets.</p>
      <h2>Cast</h2>
      <p class="small">${Object.values(CHARACTERS).map((c) => c.name).join(' &middot; ')}</p>
      <p class="small">The five on MERIDIAN's list: ${RESIDENTS.map((r) => r.name).join(', ')}.</p>
      <div class="menu"><button data-act="quit">TITLE SCREEN</button></div>`;
    this.showScreen('credits');
  },

  // Force-close whatever dialogue is open (act jumps, restarts, endings).
  // Without this an interrupted scene leaves dialogueActive stuck and freezes the sim.
  closeDialogue() {
    if (this._finishCurrent) this._finishCurrent();
    this.hideResidents();
    this.game.dialogueActive = false;
    $('dialogue').classList.add('hidden');
    this.letterbox(false);
  },

  // The four stranded survivors, shown while you decide who rides home.
  // Rendered inside the dialogue body so it can never overlap the choices.
  survivorCards(list, taken) {
    this.hideSurvivorCards();
    const host = document.createElement('div');
    host.id = 'residents';
    host.className = 'inline-cards';
    host.innerHTML = list.map((s) => {
      const ini = s.name.replace('Dr. ', '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      const on = taken && taken.includes(s.id);
      return `<div class="r" style="opacity:${on ? 0.35 : 1}">
        <div class="face" style="background:linear-gradient(145deg,${s.colour},#2a1a12);
          border-color:${s.colour}">${ini}</div>
        <div class="nm" style="color:${s.colour}">${s.name.toUpperCase()}</div>
        <div class="no"><b>${s.role}</b><br>${s.gives}</div>
      </div>`;
    }).join('');
    $('dlg-body').insertBefore(host, $('dlg-choices'));
  },
  hideSurvivorCards() { const e = $('residents'); if (e) e.remove(); },

  // MERIDIAN names five residents - show their faces while it talks
  residents(list, ms = 14000) {
    this.hideResidents();
    const d = document.createElement('div');
    d.id = 'residents';
    d.className = 'inline-cards';
    d.innerHTML = list.map((r) => {
      const ini = r.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
      return `<div class="r">
        <div class="face" style="background:linear-gradient(145deg,#4ff0ff,#0d3a44)">${ini}</div>
        <div class="nm">${r.name.toUpperCase()}</div>
        <div class="no">${r.note.split(',')[0]}</div>
      </div>`;
    }).join('');
    $('dlg-body').insertBefore(d, $('dlg-choices'));
    clearTimeout(this._resT);
    if (ms < 100000) this._resT = setTimeout(() => this.hideResidents(), ms);
  },
  hideResidents() { const e = $('residents'); if (e) e.remove(); },

  // intro crawl: types each line, skippable at any point
  async intro(lines, onDone) {
    const el = $('intro-text');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    el.textContent = '';
    this.showScreen('intro');
    this._introAbort = false;
    let body = '';
    for (const line of lines) {
      if (this._introAbort) break;
      for (let i = 0; i < line.length; i++) {
        if (this._introAbort) break;
        el.textContent = body + line.slice(0, i + 1);
        if (i % 2 === 0) audio.blip(290 + Math.random() * 130);
        await sleep(25);
      }
      body += line + '\n';
      el.textContent = body;
      if (!this._introAbort) await sleep(line ? 430 : 170);
    }
    onDone();
  },
  abortIntro() { this._introAbort = true; },
};
