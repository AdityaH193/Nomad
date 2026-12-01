// ============================================================
// tutorial.js - "THE RUNNER'S INDUCTION"
// A guided first run. Every step names a system, says why it matters,
// then waits for the player to actually do it. Nothing is faked: each
// step completes off real game state.
// ============================================================

// done(g, mem) -> boolean. init(g, mem) runs once when the step opens.
export const TUTORIAL = [
  {
    id: 'drive', title: 'DRIVE THE DRIFTER', keys: 'W A S D',
    text: 'Hold <kbd>W</kbd> to pull away, <kbd>A</kbd> and <kbd>D</kbd> to steer, <kbd>S</kbd> to brake.',
    why: 'The Drifter hovers. It carries its weight into corners, so aim early and let it drift.',
    goal: 'Drive 90 metres',
    init: (g, m) => { m.odo = g.car.odometer; },
    progress: (g, m) => Math.min(1, (g.car.odometer - m.odo) / 90),
    done: (g, m) => g.car.odometer - m.odo >= 90,
  },
  {
    id: 'boost', title: 'BOOST', keys: 'SPACE',
    text: 'Tap <kbd>Space</kbd> to boost.',
    why: 'Boost burns fuel fast, and fuel is a resource nobody out here is selling. Use it to escape, not to cruise.',
    goal: 'Use the boost once',
    done: (g) => !!g.tutFlags.boost,
  },
  {
    id: 'loot', title: 'STRIP A WRECK', keys: 'E',
    text: 'Drive up to the marked wreck and hold <kbd>E</kbd> until the bar fills.',
    why: 'Salvage is scrap, fuel, water and food. Wrecks near home are picked clean — the good ones are far out.',
    goal: 'Loot one wreck',
    init: (g, m) => {
      m.looted = g.state.looted;
      const w = g.world.nearestWreck(g.car.pos, 900);
      if (w) g.setNav(w.pos, 'NEAREST WRECK', 'lead');
    },
    done: (g, m) => g.state.looted > m.looted,
  },
  {
    id: 'map', title: 'READ THE MAP', keys: 'M',
    text: 'Press <kbd>M</kbd> to open the wasteland map.',
    why: 'The map plots a checkpoint route along the highway and ranks live leads: salvage fields, known sites, unexplored ground.',
    goal: 'Open the map',
    done: (g) => !!g.tutFlags.map,
  },
  {
    id: 'supply', title: 'FIND WATER', keys: 'M',
    text: 'With the map open, read <b>SUPPLIES &mdash; WHERE TO GET THEM</b> and press <b>TRACK</b> next to WATER.',
    why: 'Water drains faster than anything else you carry, and nothing out here sells it. '
       + 'That panel always names the nearest place that actually pays out each resource, and how far it is. '
       + 'A row turns red when you are under 30 per cent.',
    goal: 'Track a resource from the supply panel',
    done: (g) => !!g.tutFlags.supply,
  },
  {
    id: 'lead', title: 'TAKE A LEAD',
    text: 'On the map, click any lead in the right-hand list, then close the map with <kbd>M</kbd>.',
    why: 'Picking a lead plots a route for you. Diamonds on the map are salvage you have already spotted.',
    goal: 'Set a destination from the leads list',
    done: (g) => !!g.tutFlags.lead,
  },
  {
    id: 'checkpoint', title: 'FOLLOW THE ROUTE',
    text: 'Drive to the glowing ring ahead of you.',
    why: 'The beacon always sits on your next checkpoint. Stray far from the route and it quietly replots itself.',
    goal: 'Reach one checkpoint',
    done: (g) => g.routeIdx > 0 || !g.navTarget,
  },
  {
    id: 'home', title: 'GO HOME', keys: 'G',
    text: 'Return to Ember Hollow, then press <kbd>G</kbd> and deliver water to the stockpile.',
    why: 'Forty people drink from what you carry. The community eats on a timer whether you are there or not.',
    goal: 'Deliver supplies at Ember Hollow',
    init: (g, m) => {
      m.delivered = g.state.delivered;
      g.setNav(g.world.landmarks[0].pos, 'EMBER HOLLOW', 'lead');
      if (g.state.water < 25) g.add('water', 30, true);
    },
    done: (g, m) => g.state.delivered > m.delivered,
  },
  {
    id: 'purifier', title: 'HOLD THE STACK',
    text: 'Still at the allocation screen, spend 15 scrap to patch the purifier.',
    why: 'The purifier is your clock. It bleeds integrity the whole run, and when it hits zero the Hollow is dry. Scrap buys you minutes.',
    goal: 'Patch the purifier once',
    init: (g, m) => { m.p = g.state.patches || 0; if (g.state.scrap < 18) g.add('scrap', 20, true); },
    done: (g, m) => (g.state.patches || 0) > m.p,
  },
  {
    id: 'craft', title: "WREN'S BENCH", keys: 'C',
    text: 'Press <kbd>C</kbd> at Ember Hollow and build any upgrade.',
    why: 'Five upgrades, all with durability. Parts wear out and snap, so do not get attached to any of them.',
    goal: 'Build one upgrade',
    init: (g, m) => { m.b = g.state.builds || 0; if (g.state.scrap < 38) g.add('scrap', 40, true); },
    done: (g, m) => (g.state.builds || 0) > m.b,
  },
  {
    id: 'garage', title: 'THE GARAGE', keys: 'Y',
    text: 'Press <kbd>Y</kbd> to open the garage and look at what else you could be driving.',
    why: 'Five chassis, from the armoured truck to the motorcycle. They trade speed against cargo and durability.',
    goal: 'Open the garage',
    done: (g) => !!g.tutFlags.garage,
  },
  {
    id: 'node', title: 'RESTORE A SUPPLY SITE', keys: 'E',
    text: 'Drive to the tracked site and hold <kbd>E</kbd> to restore it. '
        + 'The relay costs 8 scrap, the well head and the fuel pump 12 each.',
    why: 'Three sites can be repaired instead of stripped, and a repaired site pays out forever: '
       + '30 water at the oasis or 35 fuel at the gas station every supply cycle, '
       + 'and the relay maps every wreck in the waste for four minutes. '
       + 'They are ringed on the map &mdash; orange while broken, green once restored. '
       + 'Scrap first: about four wrecks pays for one.',
    goal: 'Reach a restorable site (and repair it if you can afford it)',
    init: (g, m) => {
      const ids = ['tower', 'oasis', 'gas'];
      const live = (p) => (p.id === 'tower' ? p.repaired
        : p.id === 'gas' ? g.flags.fuelNode : g.flags.waterNode);
      const open = g.world.pois.filter((p) => ids.includes(p.id) && !live(p));
      open.sort((a, b) => a.pos.distanceTo(g.car.pos) - b.pos.distanceTo(g.car.pos));
      m.target = open[0] || null;
      if (m.target) {
        m.target.found = true;                       // it is on the map now, honestly
        g.setNav(m.target.pos, m.target.name.toUpperCase(), 'lead');
      }
    },
    progress: (g, m) => {
      if (!m.target) return 1;
      const d0 = m.d0 || (m.d0 = Math.max(60, m.target.pos.distanceTo(g.car.pos)));
      return Math.min(1, 1 - (m.target.pos.distanceTo(g.car.pos) - 55) / d0);
    },
    done: (g, m) => {
      if (!m.target) return true;
      if (g.flags.waterNode || g.flags.fuelNode || m.target.repaired) return true;
      return m.target.pos.distanceTo(g.car.pos) < 55;
    },
  },
  {
    id: 'survive', title: 'STAY ALIVE',
    text: 'That is the whole job. Watch the weather warnings and shelter beside a ruin when the sand comes.',
    why: 'Fuel, water, food and hull all drain. Raiders hunt the roads. The purifier countdown never stops. '
       + 'When something runs low the HUD names the nearest place to refill it &mdash; '
       + 'open the map and press TRACK to route there.',
    goal: 'Induction complete',
    done: () => true,
    autoAfter: 5.5,
  },
];
