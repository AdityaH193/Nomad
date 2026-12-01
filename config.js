// ============================================================
// THE NOMAD - one place to edit everything presentational.
// ============================================================

export const CREDITS = {
  teamName: 'TEAM NAME',
  members: ['Member One', 'Member Two', 'Member Three', 'Member Four'],
  hackathon: 'HACKATHON NAME',
  problemStatement: 'Survive Beyond the Grid',
  tech: 'Three.js (ES modules, no bundler) · Web Audio API (100% synthesized sound) · HTML/CSS overlay UI',
};

export const BALANCE = {
  // ---- survival time ----
  // There are no days. One clock counts up (time survived) and the purifier
  // counts down. When the purifier reaches zero, Ember Hollow runs dry.
  cycleLength: 180,        // seconds for one full dawn -> night light cycle
  purifierLife: 1260,      // seconds of survival time a healthy purifier buys you
  upkeepInterval: 180,     // the community eats from the stockpile this often
  // base drain rates per second of survival time
  fuelPerSec: 0.085,       // while driving at full throttle
  boostFuelPerSec: 0.55,
  waterPerSec: 0.105,
  foodPerSec: 0.055,
  startScrap: 18,          // enough to restore ONE node immediately, not two
  // The opening loadout is 60 water + 55 food + 18 scrap = 133, so a cap of
  // 120 meant every pickup was refused from the first second of the run.
  // 175 leaves real headroom to salvage while still forcing a choice once
  // the tanks are near full (100 water + 100 food + 40 scrap = 240).
  cargoBase: 175,          // total of water+food+scrap carried
  cargoUpgrade: 70,
  stockpileUse: { water: 26, food: 20 },   // consumed every upkeepInterval
  towerScanTime: 240,      // how long a radio-tower scan keeps loot on the map
  // ---- navigation ----
  checkpointRadius: 34,    // how close you must get to tick a checkpoint off
  arriveRadius: 46,        // how close counts as reaching a lead
  rerouteDistance: 95,     // stray this far from the route and it recalculates
  lootTiers: [
    // distance from Ember Hollow -> loot multiplier
    { dist: 350, mult: 0.55, label: 'picked clean' },
    { dist: 800, mult: 1.0, label: 'thin' },
    { dist: 1e9, mult: 1.9, label: 'rich' },
  ],
};

// mm:ss for every clock in the game
export const fmtTime = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Restorable sites. One definition drives the interaction prompt, the map,
// the leads list and the task text, so a cost can never disagree with itself.
export const NODES = {
  tower: { cost: 8,  verb: 'Repair the relay',
           gives: 'maps every wreck in the waste for 4 minutes', res: 'intel' },
  gas:   { cost: 12, verb: 'Weld the pump lines',
           gives: 'draw 35 fuel here every supply cycle', res: 'fuel' },
  oasis: { cost: 12, verb: 'Dig out the well head',
           gives: 'draw 30 water here every supply cycle', res: 'water' },
};

// What each site actually pays out, for map colouring and the "where do I find
// X" advice. Values mirror the loot tables in world.js.
export const SITE_RES = {
  oasis: 'water', bunker: 'water', clinic: 'water',
  gas: 'fuel', drone: 'fuel', yard: 'scrap', lobby: 'scrap',
  station: 'food', tower: 'intel',
};

export const RES_COLOR = {
  water: '#4fc3f7', food: '#b2d36a', fuel: '#ffb545',
  scrap: '#d9c08a', intel: '#7ad9c6',
};

// Mounted gun. Deliberately scarce: a full belt is roughly two raider kills,
// so the gun is a tool for a bad moment, not the way you play the whole run.
export const GUN = {
  maxAmmo: 120,
  startAmmo: 45,
  rps: 8.5,            // rounds per second
  range: 185,
  spread: 0.022,       // radians of cone at the muzzle
  hitRadius: 2.4,      // how close the ray must pass to a raider hull
  heatPerShot: 0.055,  // 1.0 = seized; it cools at 0.34/s
  coolRate: 0.34,
  lootAmmo: [3, 7],    // rounds found per wreck
};

export const DIFFICULTY = {
  story:    { label: 'Story',    drain: 0.6, damage: 0.5, raiders: 0.6 },
  survivor: { label: 'Survivor', drain: 1.0, damage: 1.0, raiders: 1.0 },
  nomad:    { label: 'Nomad',    drain: 1.35, damage: 1.5, raiders: 1.5 },
};

export const UPGRADES = [
  { id: 'armor',  name: 'Armor Plating',   cost: 30, desc: '+40 max hull. Rams hurt less.',         wear: 0.9 },
  { id: 'tank',   name: 'Long-range Tank', cost: 25, desc: '+40 max fuel, +70 cargo capacity.',     wear: 0.5 },
  { id: 'shield', name: 'Storm Shield',    cost: 35, desc: 'Halves sandstorm and acid damage.',     wear: 1.4 },
  { id: 'recyc',  name: 'Water Recycler',  cost: 28, desc: 'Water drains 45% slower.',              wear: 0.8 },
  { id: 'nitro',  name: 'Nitro Coil',      cost: 32, desc: 'Stronger boost, 30% less fuel burned.', wear: 1.6 },
];

// Problem-statement screen: requirement -> where it lives.
export const PS_ROWS = [
  ['Civilisation collapsed beyond the city limits', 'The Grid Gate landmark: a lit wall you can drive to but never enter, visible from anywhere in the haze.', 'gridgate'],
  ['Isolated communities', 'Ember Hollow (40 survivors) and the Tidewell Collective. Both can be saved or lost by your choices.', 'tidewell'],
  ['Limited resources', 'Fuel, Water, Food, Hull, Scrap, a cargo cap, and a community stockpile the settlement eats through on a timer.', 'alloc'],
  ['Unreliable technology', 'Engine stalls (hold R), HUD glitches, boost misfires, headlights cutting out, crafted parts breaking, and a purifier whose integrity falls the whole run.', 'malfunction'],
  ['Hostile surroundings', 'Rust Saints raiders, sandstorms, acid rain, heatwaves, quicksand and radiation zones.', 'chase'],
  ['Protect the community', 'Morale, population, purifier integrity and deliveries. Below 25 morale people start leaving.', 'alloc'],
  ['Survival depends on EXPLORATION', 'Fog-of-war map, 6 hidden points of interest with lore, live salvage leads, and loot that only gets rich far from home.', 'map'],
  ['Survival depends on RESOURCE MANAGEMENT', 'Cargo limit, timed community consumption, and an allocation screen splitting supplies between car, people and purifier.', 'alloc'],
  ['Survival depends on CONSEQUENTIAL DECISIONS', '3 major + 3 minor choices. Each one changes something you can SEE later. 4 endings.', 'meridian'],
  ['Resource collection', 'Hold E to loot wrecks and points of interest. Richer loot sits deeper in the waste.', 'act1'],
  ['Dynamic weather', 'Clear / Sandstorm / Acid Rain / Heatwave plus a full day-night cycle, each with its own radio warning and ambience.', 'sandstorm'],
  ['Vehicle traversal', 'The Drifter: a hover-car with momentum, drift, terrain-following, boost and chase cameras.', 'act1'],
  ['Crafting', '5 upgrades bought with scrap at a settlement bench. Every part has durability and can break.', 'craft'],
  ['Moral choices', 'The wanderer, the Rust Saints deal, the MERIDIAN offer, the medicine, the grave, the trader.', 'wanderer'],
  ['Navigation under pressure', 'The map plots a checkpoint route along the highway to your mission, and ranks live leads: salvage fields, unexplored sectors and known sites.', 'map'],
  ['Theme: FREEDOM / SURVIVAL / LOYALTY', 'Three live meters, shown on pause and scored in the ending recap.', 'ending3'],
];
