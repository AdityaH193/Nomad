// ============================================================
// missions.js - what every location is FOR, and the work it asks
// of you. Locations are not scenery: each one has a stated role,
// a standing purpose, and tasks that change what the place does.
// ============================================================

export const LOCATIONS = {
  ember: {
    name: 'EMBER HOLLOW', role: 'HOME', color: '#ff9a4d',
    purpose: 'Forty people under a buried overpass. Everything you carry ends up here, '
      + 'and the purifier here is the clock you are racing.',
    standing: 'Deliver water and food (G) · patch the purifier · build at the bench (C)',
  },
  tidewell: {
    name: 'TIDEWELL DAM', role: 'ALLY', color: '#7ad96a',
    purpose: 'Farmers holding the last working reverse-osmosis stack. They have the '
      + 'purifier core you need. They want to still be standing when you leave.',
    standing: 'Earn the core by keeping the Saints off them · trade scrap for water',
  },
  rust: {
    name: 'RUST SAINTS CAMP', role: 'HOSTILE', color: '#ff3a2f',
    purpose: 'A convoy cult that runs on other people. Marrow sells safe roads, and the '
      + 'price is always somebody else.',
    standing: 'Pay the fuel tithe for safe passage · or break the convoy for good',
  },
  grid: {
    name: 'GRID GATE', role: 'THE WALL', color: '#4ff0ff',
    purpose: 'A hundred-metre wall and a gate that has not opened in eleven years. '
      + 'MERIDIAN is behind it, counting you.',
    standing: 'Salvage Grid tech to bargain with · answer the gate when it calls',
  },
  tower: {
    name: 'RADIO TOWER', role: 'INTEL NODE', color: '#7ad9c6',
    purpose: 'A relay with power still in it. Repaired, it paints every wreck in the '
      + 'waste onto your map.',
    standing: 'Costs 8 scrap to repair \u00b7 then rescan whenever you pass',
  },
  gas: {
    name: 'DRY GAS STATION', role: 'FUEL NODE', color: '#ffb545',
    purpose: 'Dry pumps over a reservoir nobody drained. Weld the lines and it becomes '
      + 'the only refuelling point on the far road.',
    standing: 'Costs 12 scrap to weld \u00b7 then 35 fuel every supply cycle',
  },
  oasis: {
    name: 'DRIED-UP OASIS', role: 'WATER NODE', color: '#4fc3f7',
    purpose: 'Someone built a jetty here before the water left. The table is still down '
      + 'there, three metres under the silt.',
    standing: 'Costs 12 scrap to dig \u00b7 then 30 water every supply cycle',
  },
  bunker: {
    name: 'ABANDONED BUNKER', role: 'SURVIVORS', color: '#b98ad9',
    purpose: 'Forty-one names scratched into the wall. Thirty-nine crossed out. '
      + 'Two were not.',
    standing: 'Open it and find out who is still in there',
  },
  yard: {
    name: 'CAR GRAVEYARD', role: 'SALVAGE NODE', color: '#d9c08a',
    purpose: 'Two hundred cars nose-down in the sand, all pointed at the Grid. '
      + 'Enough chassis here to rebuild the Drifter twice.',
    standing: 'Strip 4 wrecks here \u00b7 earns one free build at Ember Hollow',
  },
  city: {
    name: 'DROWNED DISTRICT', role: 'RUINS', color: '#9aa7b0',
    purpose: 'A city the sand took floor by floor. Towers standing in their own skeletons, '
      + 'an elevated road that stops in mid-air, and a queue of cars still pointed at the way out.',
    standing: 'Strip the clinic, the station and the tower lobby · the deep ruins pay best',
  },
  rescue: {
    name: 'TRANSPORT AURELIA', role: 'RESCUE', color: '#ffb45e',
    purpose: 'A convoy hauler east of the towers with its front axle torn out and four '
      + 'people sitting in its shadow, rationing what is left of their water.',
    standing: 'Reach them, decide who rides, and get them to Ember Hollow',
  },
  drone: {
    name: 'CRASHED GRID DRONE', role: 'GRID TECH', color: '#4ff0ff',
    purpose: 'A survey drone the Grid never came back for. Its memory core is worth '
      + 'more to MERIDIAN than anything else in the waste.',
    standing: 'Pull the core memory · Grid tech buys leverage at the gate',
  },
};

// type/key drive a generic matcher in main.js; need is the target count.
export const TASKS = [
  // ---------------- EMBER HOLLOW ----------------
  {
    id: 'ember_water', loc: 'ember', title: 'The Dry Tap', act: 1,
    type: 'deliver', key: 'water', need: 40,
    brief: 'Forty people drink before you do. Put 40 water into the community stockpile.',
    reward: { morale: 14, loyalty: 8, scrap: 10 },
    done: 'Odo filled every container in the Hollow and then went looking for more containers.',
  },
  {
    id: 'ember_food', loc: 'ember', title: 'Mouths to Feed', act: 1,
    type: 'deliver', key: 'food', need: 40,
    brief: 'The stockpile eats on a timer whether you are home or not. Deliver 40 food.',
    reward: { morale: 12, loyalty: 6, scrap: 8 },
    done: 'Hot food, twice in one cycle. Pip asks whether this is what the Grid is like.',
  },
  {
    id: 'ember_patch', loc: 'ember', title: 'Hold the Stack', act: 1,
    type: 'patch', need: 2,
    brief: 'Patch the purifier twice. Every patch is minutes bought with scrap.',
    reward: { loyalty: 10, freedom: 4, purifier: 8 },
    done: 'Wren says the stack will hold. Wren says a lot of things, but she said this one twice.',
  },
  {
    id: 'ember_craft', loc: 'ember', title: "Wren's Bench", act: 1,
    type: 'craft', need: 1,
    brief: 'Build anything at the bench. Wren needs to see the car come back better than it left.',
    reward: { scrap: 15, freedom: 6, morale: 4 },
    done: 'Wren walks around the Drifter twice without saying anything. That is approval.',
  },

  // ---------------- TIDEWELL DAM ----------------
  {
    id: 'tide_reach', loc: 'tidewell', title: 'Terms of Water', act: 2,
    type: 'reach', key: 'tidewell', need: 1,
    brief: 'Drive to the dam and hear what Asha Venn wants for a purifier core.',
    reward: { freedom: 2 },
    done: 'Terms stated. The core is earnable, not free.',
  },
  {
    id: 'tide_saints', loc: 'tidewell', title: 'Saints off the Dam', act: 2,
    requires: 'tide_reach', type: 'kill', need: 3,
    brief: 'Destroy 3 Rust Saints buggies. Ram them while boosting, or let them ram a rock.',
    reward: { loyalty: 14, fuel: 25, scrap: 15 },
    done: 'Asha heard the engines stop one by one. The core is yours when you come for it.',
  },
  {
    id: 'tide_media', loc: 'tidewell', title: 'Filter Media', act: 2,
    requires: 'tide_reach', type: 'scrapgift', need: 25,
    brief: 'Their intake screens are shot. Carry 25 scrap to the dam bench and hand it over.',
    reward: { water: 30, loyalty: 10, food: 10 },
    unlock: 'tidewell_water',
    done: 'Tidewell sends a cart of water to Ember Hollow every supply draw from now on.',
  },

  // ---------------- RUST SAINTS ----------------
  {
    id: 'rust_tithe', loc: 'rust', title: 'The Fuel Tithe', act: 2,
    type: 'tithe', need: 1,
    brief: 'Marrow sells safe roads for fuel. Carry 40 fuel into the camp and hold E to pay.',
    reward: { scrap: 20, freedom: -4, loyalty: -4 },
    unlock: 'safe_passage',
    done: 'The Saints wave you through for a while. You can feel exactly how temporary that is.',
  },
  {
    id: 'rust_break', loc: 'rust', title: 'Break the Convoy', act: 2,
    type: 'kill', need: 5,
    brief: 'Destroy 5 Saints buggies in total. Take enough engines and the convoy thins out.',
    reward: { loyalty: 12, freedom: 10, scrap: 25 },
    unlock: 'convoy_broken',
    done: 'Marrow is down five engines and short of drivers. The roads get quieter.',
  },

  // ---------------- GRID GATE ----------------
  {
    id: 'grid_tech', loc: 'grid', title: 'Grid Salvage', act: 2,
    type: 'tech', need: 3,
    brief: 'Recover 3 pieces of Grid tech: the crashed drone, and wrecks inside radiation zones.',
    reward: { freedom: 6, scrap: 20 },
    unlock: 'sixth_seat',
    done: 'Grid-stamped hardware in your cargo bay. MERIDIAN will want it badly enough to bargain.',
  },
  {
    id: 'grid_answer', loc: 'grid', title: 'Answer the Gate', act: 3,
    type: 'reach', key: 'grid', need: 1,
    brief: 'Drive to the wall itself. Stand under it once before you decide anything.',
    reward: { freedom: 8 },
    done: 'Close up, the wall is just concrete. That is somehow worse.',
  },

  // ---------------- POINT-OF-INTEREST NODES ----------------
  {
    id: 'poi_tower', loc: 'tower', title: 'Relay Online', act: 1,
    type: 'service', key: 'tower', need: 1,
    brief: 'Repair the relay for 8 scrap. It maps every wreck in the waste while it runs.',
    reward: { freedom: 6, scrap: 0 },
    done: 'The relay hums. Every piece of metal in the waste is a dot on your map now.',
  },
  {
    id: 'poi_gas', loc: 'gas', title: 'Last Fuel Before the Wall', act: 1,
    type: 'service', key: 'gas', need: 1,
    brief: 'Weld the pump lines for 12 scrap and the reservoir underneath becomes yours.',
    reward: { freedom: 8, fuel: 20 },
    unlock: 'fuel_node',
    done: 'The pump runs. You can refuel out here now instead of limping home on fumes.',
  },
  {
    id: 'poi_oasis', loc: 'oasis', title: 'Dig the Jetty', act: 1,
    type: 'service', key: 'oasis', need: 1,
    brief: 'Dig out the old well head for 12 scrap. There is still water under the silt.',
    reward: { loyalty: 8, water: 20 },
    unlock: 'water_node',
    done: 'Silt, then mud, then water. Not clean, but it is water, and it is yours.',
  },
  {
    id: 'poi_bunker', loc: 'bunker', title: 'Forty-one Names', act: 1,
    type: 'loot_poi', key: 'bunker', need: 1,
    brief: 'Open the bunker. Somebody wrote forty-one names on that wall for a reason.',
    reward: { morale: 10, loyalty: 10, population: 2 },
    unlock: 'survivors',
    done: 'Two of the uncrossed names are still breathing. They ride home on the Drifter.',
  },
  {
    id: 'poi_yard', loc: 'yard', title: 'Two Hundred Cars', act: 1,
    type: 'loot_yard', need: 4,
    brief: 'Strip 4 wrecks in the car graveyard. There is a whole chassis in there somewhere.',
    reward: { scrap: 30, freedom: 4 },
    unlock: 'free_build',
    done: 'You have a clean chassis section. Wren can build one upgrade off it for nothing.',
  },
  {
    id: 'rescue_four', loc: 'rescue', title: 'Four Souls in the Dust', act: 2,
    type: 'rescue', need: 1,
    brief: 'Answer the distress signal east of the drowned towers. Four people, one broken hauler, '
      + 'and room in the Drifter for two.',
    reward: { morale: 10, loyalty: 12, scrap: 20 },
    done: 'The Aurelia survivors are living at Ember Hollow, and each of them brought a trade with them.',
  },
  {
    id: 'city_sites', loc: 'city', title: 'Read the District', act: 1,
    type: 'citysite', need: 3,
    brief: 'Strip all three sites in the ruins: the medical facility, the transit station and the tower lobby.',
    reward: { scrap: 30, freedom: 8, water: 10 },
    done: 'You have been through what is left of the city. It was a place, once, with a plan for all of this.',
  },
  {
    id: 'poi_drone', loc: 'drone', title: 'Core Memory', act: 1,
    type: 'loot_poi', key: 'drone', need: 1,
    brief: 'Pull the memory core out of the crashed Grid drone.',
    reward: { freedom: 4, scrap: 10 },
    done: 'Survey log 4471, recovered. The Grid wrote your people off years ago, in writing.',
  },
];

// task id -> the line an NPC says when it completes
export const TASK_VOICE = {
  ember_water: 'wren', ember_food: 'sol', ember_patch: 'wren', ember_craft: 'wren',
  tide_reach: 'asha', tide_saints: 'asha', tide_media: 'asha',
  rust_tithe: 'marrow', rust_break: 'marrow',
  grid_tech: 'meridian', grid_answer: 'meridian',
  poi_bunker: 'sol', poi_drone: 'meridian',
  rescue_four: 'sol', city_sites: 'wren',
};
