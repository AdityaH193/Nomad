// ============================================================
// story.js - all dialogue, characters and endings live here so
// the writing can be edited without touching game code.
// Node shapes:
//   { who, text }                       a line
//   { who, text, choices:[{label,note,key,lockedIf}] }
//   { who, text, glitch:true }          MERIDIAN / radio distortion
// ============================================================

export const CHARACTERS = {
  kai:      { name: 'KAI ROOK',   color: '#d9a05a', initials: 'KR', pitch: 460 },
  wren:     { name: 'WREN',       color: '#e08a3c', initials: 'WR', pitch: 330 },
  pip:      { name: 'PIP',        color: '#f2d06b', initials: 'PP', pitch: 760 },
  sol:      { name: 'ELDER SOL',  color: '#b98ad9', initials: 'SO', pitch: 300 },
  nyra:     { name: 'NYRA',       color: '#7ad9c6', initials: 'NY', pitch: 540 },
  marrow:   { name: 'MARROW',     color: '#d94a2a', initials: 'MA', pitch: 220 },
  asha:     { name: 'ASHA VENN',  color: '#7ad96a', initials: 'AV', pitch: 480 },
  meridian: { name: 'MERIDIAN',   color: '#4ff0ff', initials: 'M',  pitch: 880, glitch: true },
  trader:   { name: 'LONE TRADER',color: '#c9a37a', initials: 'LT', pitch: 400 },
  radio:    { name: 'RADIO',      color: '#8a8a8a', initials: '((', pitch: 250 },
  bex:      { name: 'BEX',        color: '#c2752a', initials: 'BX', pitch: 350 },
  ansel:    { name: 'DR. ANSEL',  color: '#8ab5c9', initials: 'AN', pitch: 290 },
  ruth:     { name: 'RUTH VAYNE', color: '#7ad96a', initials: 'RV', pitch: 500 },
  juno:     { name: 'JUNO',       color: '#f2d06b', initials: 'JU', pitch: 820 },
};

// FOUR SOULS IN THE DUST - who they are and what they bring home
export const SURVIVORS = [
  { id: 'bex',   name: 'Bex',        role: 'Mechanic',       colour: '#c2752a',
    note: 'Convoy mechanic, 38. Tore the axle out trying to limp them clear of a dune.',
    gives: 'Free hull repairs at Ember Hollow, and 25% off everything at the bench.' },
  { id: 'ansel', name: 'Dr. Ansel',  role: 'Doctor',         colour: '#8ab5c9',
    note: 'Field surgeon, 61. Has kept three people alive on two litres a day.',
    gives: 'Opens a clinic at the Hollow: heal the Drifter and stop people dying of thirst.' },
  { id: 'ruth',  name: 'Ruth Vayne', role: 'Water engineer', colour: '#7ad96a',
    note: 'Hydrologist, 44. Built the stack at Tidewell before she left it.',
    gives: 'Maintains the purifier: it loses integrity 30% slower, for the rest of the run.' },
  { id: 'juno',  name: 'Juno',       role: 'Scavenger',      colour: '#f2d06b',
    note: 'Thirteen. Has walked more of this waste than most Runners have driven.',
    gives: 'Reads salvage: +25% loot from every wreck, and she maps wrecks as you drive.' },
];

// The five residents MERIDIAN offers to take inside.
export const RESIDENTS = [
  { name: 'Wren',      note: 'mechanic, 54. Keeps the Drifter alive.' },
  { name: 'Pip',       note: 'child, 10. Draws maps of roads he has never driven.' },
  { name: 'Elder Sol', note: 'leader, 71. Remembers the gates open.' },
  { name: 'Tam',       note: 'well-digger, 29. Pregnant.' },
  { name: 'Odo',       note: 'cook, 46. Feeds forty on nothing.' },
];

export const INTRO_LINES = [
  '2091.',
  'The megacities built a wall and called it the Grid.',
  'For eleven years they rationed the water, the power, the law.',
  'Then, on a Tuesday, without a word to anyone outside...',
  '...the Grid locked its gates.',
  '',
  'Out here the rivers went first. Then the satellites. Then the people.',
  'What is left is highway, dust, and whoever is still driving it.',
  '',
  'You are KAI ROOK. Runner for Ember Hollow: forty souls under a buried overpass.',
  'Your water purifier is failing. The gauge only goes one way.',
  '',
  'Nobody is coming.',
];

export const SCRIPTS = {
  // ---------------- ACT 1 ----------------
  act1_open: [
    { who: 'wren', text: 'Kai. Get up. The purifier made a sound last night I have never heard it make, and I have heard every sound it has.' },
    { who: 'wren', text: 'Membrane stack is shot. The integrity gauge is falling while we stand here talking, and when it hits zero we are forty people with no water.' },
    { who: 'kai',  text: 'Then I drive.' },
    { who: 'wren', text: 'Then you drive. Take the Drifter out along the highway, strip every wreck you find. Scrap, fuel, water, food, I will take all of it.' },
    { who: 'wren', text: 'Watch your meters. Fuel burns while you move, water burns while you live, and the hull burns every time you kiss a rock. Hold E at a wreck to strip it.' },
    { who: 'pip',  text: 'Kai! Kai. Is it true you went past the pylons once? Past ALL of them?' },
    { who: 'kai',  text: 'Once. Nothing out there but more out there.' },
    { who: 'wren', text: 'Go. And bring my car back in one piece, Runner. It is older than you and twice as useful.' },
  ],

  tutorial_storm: [
    { who: 'radio', text: 'kkzzt -- ...dust front, north face, moving fast. Anyone on the open highway, find stone and sit it out...' },
    { who: 'wren', text: 'Sandstorm. Visibility goes to nothing and the sand will strip your paint and then your hull. Get beside a ruin or a big rock and stop. Storms pass. You do not.' },
  ],

  wanderer: [
    { who: 'nyra', text: 'Hey. HEY. Do not -- please do not drive past me.' },
    { who: 'nyra', text: 'Three days on foot from the north wells. They are dry. All of them are dry.' },
    { who: 'nyra', text: 'I am not asking for a ride. I am asking for water. Enough to get me to shade.' },
    { who: 'kai',  text: '...' },
    { who: 'wren', text: '(over radio) Kai. Whatever you are about to do, the tank reads what it reads. Forty people drink from the same number.' },
    { who: 'nyra', text: 'I know what I am asking. I know exactly what I am asking.',
      choices: [
        { label: 'Share your water.', note: '-10 water. She walks on, and she remembers it.', key: 'share' },
        { label: 'Take her with you.', note: 'She rides in the bay: -20 cargo and faster water burn, but she reads ground nobody else can.', key: 'carry' },
        { label: 'Drive on.', note: 'Keep everything. The Hollow will hear about it on the open channel.', key: 'drive' },
      ] },
  ],
  wanderer_carry: [
    { who: 'nyra', text: 'You are -- wait. Wait, you mean it? In the car?' },
    { who: 'nyra', text: 'Nyra. I scout. Thirty-one months walking this waste and I have never once been in a vehicle that worked.' },
    { who: 'nyra', text: 'I will earn the seat. Keep your eyes on the road and I will keep mine on the ground -- I can read a wreck field from a kilometre out.' },
    { who: 'wren', text: '(over radio) You took on a passenger. Kai. That is weight, and water, and a share of the stockpile.' },
    { who: 'kai',  text: 'She is forty-one now instead of forty.' },
  ],
  nyra_home: [
    { who: 'nyra', text: 'So this is it. The Hollow.' },
    { who: 'nyra', text: 'It is smaller than you made it sound and warmer than you made it sound.' },
    { who: 'sol',  text: 'You brought someone back. Kai. In eleven years nobody has driven out and come home with more people than they left with.' },
    { who: 'nyra', text: 'I am going to be useful. Give me a map and a week and I will have every road out there named.' },
  ],
  wanderer_share: [
    { who: 'nyra', text: 'Oh. Oh, you actually -- ' },
    { who: 'nyra', text: 'Nyra. My name is Nyra. I scout. I read ground better than anyone you have met.' },
    { who: 'nyra', text: 'There is a cache out in the deep waste nobody has touched. When I get my legs back, I will put it on your map. That is a promise, Runner.' },
  ],
  wanderer_drive: [
    { who: 'nyra', text: 'No -- no, do not you DARE -- ' },
    { who: 'wren', text: '(over radio) ...Kai. I heard that on the open channel. So did everyone else at the fire.' },
    { who: 'sol',  text: 'We are forty people who decided to stay forty people. Remember what that was supposed to mean.' },
  ],

  // ---------------- ACT 2 ----------------
  act2_open: [
    { who: 'radio', text: 'kzzt -- repeating: Tidewell Collective to any Runner. We hold the old dam. We have purifier stock. We have a problem. Terms available. Repeating --' },
    { who: 'wren', text: 'Tidewell. Farmers at the dam, southeast. If they have a purifier core, that is the whole ball game, Kai.' },
    { who: 'wren', text: 'Also: come home when you can and I will bolt things onto this car. Press C at a settlement. Scrap buys armour, tanks, storm shielding. Parts wear out, so do not get attached.' },
  ],

  tidewell_arrive: [
    { who: 'asha', text: 'Close enough. I can see your hull from here and it tells me you are a Runner, not a Saint.' },
    { who: 'asha', text: 'Asha Venn. These forty hectares, that dam, and the only working reverse-osmosis stack in three hundred kilometres.' },
    { who: 'kai',  text: 'I need a purifier core.' },
    { who: 'asha', text: 'Of course you do. Everyone needs something from the people with water.' },
    { who: 'asha', text: 'Here are my terms, Runner. The Rust Saints come for our fuel every ninth day. Keep their eyes off us. Do that, and the core is yours.' },
    { who: 'asha', text: 'And do not take this the wrong way: I will know if you talk to them. The desert is small and loud.' },
  ],

  rust_ambush: [
    { who: 'marrow', text: 'Listen to that engine. Hear it? Four cylinders and a prayer.' },
    { who: 'marrow', text: 'Marrow. I keep the Rust Saints fed. You are driving through my intake, little one.' },
  ],
  rust_deal: [
    { who: 'marrow', text: 'Pull over, Runner. Nobody has to get mechanical about this.' },
    { who: 'marrow', text: 'Simple trade. There are farmers at a dam somewhere south. Tell me which way their gate faces.' },
    { who: 'marrow', text: 'Thirty fuel. Safe passage on every road I own. You drive home a hero with a full tank.' },
    { who: 'kai',  text: 'And Tidewell?' },
    { who: 'marrow', text: 'Tidewell becomes fuel. Everything becomes fuel, eventually. That is just the engine turning over.',
      choices: [
        { label: 'Give him Tidewell.', note: '+30 fuel, safe roads. They are farmers.', key: 'betray' },
        { label: 'Buy him off instead.', note: '-30 scrap, -20 fuel. The farmers live. You paid for that; you did not earn it.',
          key: 'buyoff', lockedIf: 'cantPayMarrow',
          lockedNote: 'You do not have it. He wants 30 scrap and 20 fuel, today.' },
        { label: 'Refuse.', note: 'Nothing changes hands. He hunts you for the rest of the run.', key: 'refuse' },
      ] },
  ],
  rust_buyoff: [
    { who: 'kai',  text: 'You want value. Take it off my car instead of off theirs.' },
    { who: 'marrow', text: 'Hah. HAH. Look at this one, negotiating.' },
    { who: 'marrow', text: 'Fine. Scrap and fuel today, and I keep my nose out of the south until it runs out.' },
    { who: 'marrow', text: 'But understand me, Runner: you did not save those farmers. You rented them. Rent comes due.' },
  ],
  rust_betray: [
    { who: 'marrow', text: 'Good. GOOD. You hear that? That is a man choosing to keep running.' },
    { who: 'marrow', text: 'Fuel is in your tank. Roads are yours. Try not to look south for a day or two.' },
  ],
  rust_refuse: [
    { who: 'marrow', text: 'No? No.' },
    { who: 'marrow', text: 'Then you are not cargo, you are competition. I will see you on every road from here, Runner. Every single one.' },
  ],

  tidewell_burned: [
    { who: 'asha', text: 'You came back. To look, I suppose.' },
    { who: 'asha', text: 'They came at dusk and they knew exactly where the gate faced. Eleven dead. The stack is slag.' },
    { who: 'asha', text: 'Take your core. It is in the spill house. I will not watch you carry it out.' },
  ],
  tidewell_ally: [
    { who: 'asha', text: 'Marrow offered you something and you said no. He told us so himself, shouting it from a dune.' },
    { who: 'asha', text: 'Here is your core. And every dawn, a cart of our water goes to Ember Hollow. That is not payment. That is what neighbours are.' },
  ],

  tidewell_bought: [
    { who: 'asha', text: 'Marrow came to the fence line and then, strangely, went away again.' },
    { who: 'asha', text: 'He was in a very good mood. He said to thank the Runner for the scrap.' },
    { who: 'asha', text: 'So. You paid him. With what you had, which is not nothing, and I will not pretend it is nothing.' },
    { who: 'asha', text: 'But he still knows where we are, and he still knows we are worth something. Take the core. We are square, you and I. We are not close.' },
  ],

  // ---------------- ACT 3 ----------------
  meridian_hail: [
    { who: 'meridian', text: 'GOOD EVENING, KAI ROOK. RUNNER. EMBER HOLLOW. FORTY RESIDENTS, DECLINING.', glitch: true },
    { who: 'meridian', text: 'I AM MERIDIAN. I HOLD THE GATE. I HAVE BEEN LISTENING TO YOUR RADIO FOR ELEVEN YEARS.', glitch: true },
    { who: 'meridian', text: 'YOU ARE CARRYING A RECLAMATION CORE. THE GRID BUILT IT. THE GRID WOULD LIKE IT BACK.', glitch: true },
    { who: 'meridian', text: 'IN EXCHANGE: THE GATE OPENS ONCE. FIVE OF YOUR PEOPLE WALK IN. CLEAN WATER. POWER. WALLS. FOREVER.', glitch: true },
    { who: 'meridian', text: 'I HAVE SELECTED THEM FOR YOU, BY VALUE. WREN. PIP. ELDER SOL. TAM. ODO.', glitch: true },
    { who: 'kai',  text: 'And the other thirty-five?' },
    { who: 'meridian', text: 'THE OTHER THIRTY-FIVE ARE NOT PART OF THE OFFER. I AM BEING PRECISE SO THAT YOU CANNOT MISUNDERSTAND ME LATER.', glitch: true },
  ],
  meridian_sixth: [
    { who: 'meridian', text: 'CORRECTION. YOU ARE CARRYING THREE PIECES OF GRID HARDWARE. SURVEY CORE. RECLAMATION PARTS.', glitch: true },
    { who: 'meridian', text: 'THAT MATERIAL IS NOT YOURS AND I WANT IT BACK MORE THAN I WANT TO BE PRECISE WITH YOU.', glitch: true },
    { who: 'meridian', text: 'THE GATE WILL ADMIT S-S-SIX. YOU WILL NAME THE SIXTH YOURSELF. DO NOT ASK ME FOR SEVEN.', glitch: true },
  ],

  meridian_choice: [
    { who: 'meridian', text: 'DECIDE, RUNNER. THE GATE IS A DOOR, NOT A PROMISE.', glitch: true,
      choices: [
        { label: 'FREEDOM - take the core home to Ember Hollow.',
          note: 'Forty people, no walls, no guarantees.', key: 'freedom' },
        { label: 'SAFETY - give the core to the Grid.',
          note: 'Five live behind the wall. You watch the gate close on the rest.', key: 'safety' },
        { label: 'LOYALTY - give the core to Tidewell and merge the settlements.',
          note: 'Needs Nyra alive and Tidewell unburned.', key: 'loyalty', lockedIf: 'loyaltyLocked' },
      ] },
  ],
  meridian_refused: [
    { who: 'meridian', text: 'NOTED. RE-C-C-CALCULATING. YOUR SETTLEMENT HAS A FOUR PERCENT PROJECTED SURVIVAL WINDOW.', glitch: true },
    { who: 'meridian', text: 'I WILL LEAVE THE CHANNEL OPEN. YOU WILL USE IT. THEY ALL USE IT EVENTUALLY.', glitch: true },
  ],
  meridian_accepted: [
    { who: 'meridian', text: 'TRANSFER CONFIRMED. THE FIVE WILL BE ADMITTED AT THE EAST GATE AT DAWN.', glitch: true },
    { who: 'meridian', text: 'YOU ARE NOT ON THE LIST, KAI ROOK. YOU UNDERSTOOD THAT. I CHECKED.', glitch: true },
  ],

  // ---------------- ACT 4 ----------------
  act4_open: [
    { who: 'wren', text: 'Kai. Storm front out of the northwest, biggest I have seen, and it is walking straight down the highway at you.' },
    { who: 'pip',  text: 'There are engines behind it! I can hear engines in the dust!' },
    { who: 'wren', text: 'Run for home. Do not stop for anything, do not loot anything, do not be clever. Just come home.' },
  ],

  // ---------------- FOUR SOULS IN THE DUST ----------------
  rescue_signal: [
    { who: 'radio', text: 'kzzt -- ...anyone, any Runner, any convoy. Transport Aurelia, axle gone, four aboard. We are two days off the water we packed for.' },
    { who: 'radio', text: '-- east of the drowned towers. There is a fire lit. Please. Four of us. kkzzt --' },
    { who: 'wren', text: 'Kai. That is a real signal, not a Saints lure -- the carrier tone is convoy standard, I would know it anywhere.' },
    { who: 'wren', text: 'Four people. And before you ask: no, we cannot feed four more. And yes, I know what you are going to do anyway.' },
  ],

  rescue_arrive: [
    { who: 'bex',   text: 'You are real. Tell me you are real and not the heat doing it again.' },
    { who: 'bex',   text: 'Bex. Convoy mechanic. I put us in a dune at speed and took the front axle clean off doing it, so you can skip the part where you ask whose fault this was.' },
    { who: 'ansel', text: 'Ansel Okonjo. I am a doctor, which out here mostly means I am the one who decides who drinks next.' },
    { who: 'ruth',  text: 'Ruth Vayne. Water engineer. I built the osmosis stack at Tidewell Dam, for whatever that is worth to you.' },
    { who: 'juno',  text: 'Juno. I am not a kid, before you say it. I have walked further than your car has driven today.' },
    { who: 'kai',   text: 'Kai Rook. Ember Hollow. Forty people under a road.' },
    { who: 'bex',   text: 'Forty-four, if you have the room.' },
    { who: 'kai',   text: '...The Drifter has room for two. Two, and the cargo I am carrying for forty people who are also out of water.' },
  ],

  rescue_choice: [
    { who: 'ansel', text: 'Then say it plainly, Runner, and let us hear it. Nobody here will think less of you for arithmetic.',
      choices: [
        { label: 'Take Bex and Ruth. The ones who can rebuild.',
          note: 'Mechanic + water engineer. The doctor and the child wait for a second run.', key: 'builders' },
        { label: 'Take Ansel and Juno. The healer and the child.',
          note: 'Doctor + scavenger. Bex and Ruth wait for a second run.', key: 'healers' },
        { label: 'Dump the cargo. Take all four.',
          note: 'Everyone lives. You throw out most of what you were carrying, and drive home overloaded.', key: 'all' },
      ] },
  ],

  rescue_two: [
    { who: 'bex',   text: 'Right. Right, that is the sensible call and I hate it.' },
    { who: 'ansel', text: 'We will keep the fire lit. Do not take the scenic route, Runner.' },
    { who: 'kai',   text: 'I am coming back for you.' },
    { who: 'juno',  text: 'Everyone says that.' },
  ],

  rescue_all: [
    { who: 'kai',   text: 'Get in. All of you. Push the crates off the back -- water, food, scrap, I do not care, push it off.' },
    { who: 'ruth',  text: 'That is weeks of supply going into the sand.' },
    { who: 'kai',   text: 'It is. Get in.' },
    { who: 'bex',   text: 'She is going to drive like a brick with that load. I can hear the hover coils already.' },
  ],

  rescue_second_run: [
    { who: 'ansel', text: 'You came back. You actually came back.' },
    { who: 'juno',  text: 'I said everyone says that. I did not say nobody ever does it.' },
  ],

  rescue_too_late: [
    { who: 'radio', text: 'The fire at the transport is out. The tarp is still strung, the crates are still stacked, and there is nobody under it.' },
    { who: 'wren', text: '(over radio) ...Kai. There are tracks heading north. Boot tracks, not tyres. They tried to walk it.' },
    { who: 'kai',  text: 'How far is the nearest water on foot from there?' },
    { who: 'wren', text: 'There is not any. That is why they waited as long as they did.' },
  ],

  rescue_home: [
    { who: 'sol',  text: 'Kai. You have passengers.' },
    { who: 'kai',  text: 'Transport Aurelia. Their axle went east of the towers.' },
    { who: 'sol',  text: 'And you brought them to a settlement that is already rationing. Do you know what that means for the stockpile?' },
    { who: 'sol',  text: 'It means we are bigger. Get them inside. Odo, find them something hot.' },
  ],

  bex_settled: [
    { who: 'bex',  text: 'I have seen what Wren is doing with that bench and I have opinions. Loud ones.' },
    { who: 'bex',  text: 'Bring the Drifter in whenever. Welding is free, Runner -- you do not charge the person who carried you out of a dune.' },
  ],
  ansel_settled: [
    { who: 'ansel', text: 'I have a corner, a lamp and eleven litres of clean water. That is a clinic.' },
    { who: 'ansel', text: 'Bring the car in and I will patch what the sand has done to it, and nobody in this settlement dies of thirst while I am standing up.' },
  ],
  ruth_settled: [
    { who: 'ruth',  text: 'Your membrane stack is an antique and whoever has been patching it has been doing it with love and no idea.' },
    { who: 'ruth',  text: 'I can slow the bleed. Not stop it -- slow it. It will last noticeably longer with me watching it.' },
  ],
  juno_settled: [
    { who: 'juno',  text: 'I found two wrecks on the way in that you drove straight past.' },
    { who: 'juno',  text: 'Take me out with you sometime. I will double what you come back with. I am not being cute, I mean it literally.' },
  ],

  // ---------------- minor moral choices ----------------
  medicine: [
    { who: 'sol',  text: 'Kai. One vial of broad-spectrum left in the Hollow, and two people who need it tonight.' },
    { who: 'sol',  text: 'Pip has a fever that will not break. Wren has an infected hand and will not stop working with it.' },
    { who: 'sol',  text: 'Wren says give it to the boy. The boy says give it to Wren. So it falls to the Runner, as these things do.',
      choices: [
        { label: 'Give it to Pip.', note: 'The child lives. Wren works through it.', key: 'pip' },
        { label: 'Give it to Wren.', note: 'The car keeps running. The boy sweats it out.', key: 'wren' },
        { label: 'Split the vial.', note: 'Half a dose each. Neither is safe.', key: 'split' },
      ] },
  ],
  grave: [
    { who: 'radio', text: 'A cairn beside the road. Stones stacked with care. A full canteen, a wrench and a child-sized boot laid on top.' },
    { who: 'kai',  text: 'Someone carried all this out here on purpose.',
      choices: [
        { label: 'Take all of it.', note: '+18 water, +10 scrap. The dead do not drink.', key: 'loot' },
        { label: 'Take the wrench only.', note: '+10 scrap. Tools are for the living. The water was not meant for you.', key: 'tool' },
        { label: 'Leave it. Stack another stone.', note: 'Nothing gained. Something kept.', key: 'leave' },
      ] },
  ],
  trader: [
    { who: 'trader', text: 'Easy, Runner. Easy. Just me and a handcart and a bad knee.' },
    { who: 'trader', text: 'Axle sheared forty kilometres back. I have fuel cells I cannot carry and no way to carry them.' },
    { who: 'trader', text: 'Weld me an axle plate -- twelve scrap, that is all -- and half the cells are yours. Or do the other thing. You have the engine and I have the knee.',
      choices: [
        { label: 'Weld his axle.', note: '-12 scrap, +22 fuel, +8 food. He talks.', key: 'help' },
        { label: 'Take the cells.', note: '+34 fuel. He walks.', key: 'rob' },
        { label: 'Leave him be.', note: 'Nothing either way.', key: 'leave' },
      ] },
  ],

  // ---------------- flavour / reactive ----------------
  nyra_cache: [
    { who: 'nyra', text: 'Runner! You are a hard man to flag down twice.' },
    { who: 'nyra', text: 'I said I would pay you in ground, and I read ground. There is a cache in the deep northwest waste, under a drone wing. It is on your map now.' },
    { who: 'nyra', text: 'If you need a scout for whatever you are building out here, I am done walking alone.' },
  ],
  nyra_traitor: [
    { who: 'nyra', text: 'Recognise the voice, Runner? I had three days to think about yours.' },
    { who: 'nyra', text: 'Marrow found me at the dry wells. He gave me water. You gave me your exhaust.' },
    { who: 'nyra', text: 'I told them which road you run. All of them. Drive fast.' },
  ],
  home_welcome: [
    { who: 'pip',  text: 'YOU CAME BACK! Sol said maybe, I said definitely. Did you see the Grid? Was it lit up?' },
    { who: 'wren', text: 'Hull looks like a chewed can. Bring it here. Press G and tell me where the supplies go.' },
  ],
  home_low_morale: [
    { who: 'sol',  text: 'Two families packed up this morning, Kai. Walked north. I did not have an argument to give them.' },
    { who: 'sol',  text: 'Will we make it? Say something true, not something kind.' },
  ],
  purifier_patch: [
    { who: 'wren', text: 'I can patch the stack with scrap, but a patch is a patch. It buys hours, not days. Your call how much we burn on it.' },
  ],
};

// ---------------- endings ----------------
export const ENDINGS = {
  freedom: {
    id: 'freedom', title: 'THE FREE HOLLOW', color: '#ffb45e', sting: 'sting_free', music: 'explore',
    flavour: `The core goes into Wren's hands at 04:10 and into the stack by dawn.

It is not clean water. It is water. Forty people drink it standing in the dust under a road that goes nowhere, and nobody says anything for a long minute.

Pip asks if the Grid will come looking for their machine. Wren says let them come, we are busy.

No walls. No guarantees. The radio stays open and nobody answers it.`,
  },
  safety: {
    id: 'safety', title: 'BEHIND THE WALL', color: '#4ff0ff', sting: 'sting_wall', music: 'none',
    flavour: `The east gate opens exactly as wide as five people and not one centimetre wider.

Wren will not look at you. Pip waves with both arms the whole way in, because he is ten, and because nobody has told him what the number five means.

Then the gate closes. The sound it makes is not dramatic. It is a door.

Thirty-five people are standing behind you in the dark, and you are the one holding the empty radio. The purifier at Ember Hollow fails nine days later.`,
  },
  loyalty: {
    id: 'loyalty', title: 'ONE TRIBE', color: '#ff9ad5', sting: 'sting_tribe', music: 'explore',
    flavour: `The core goes to the dam, because the dam already has the stack to hold it, and arguing about whose name is on it is a luxury for people with water.

Ember Hollow comes south in eleven trips. Asha Venn gives up her own house to the well-diggers and complains about it loudly for a week.

That night the two settlements share one fire under the overpass arch, which is far too large a fire, and nobody puts it out early.

Nyra sits on the Drifter's hood with a map of everything she has walked, and starts naming the roads after people instead of numbers.

The camera lifts. Stars, dust, and far off on the horizon the Grid, burning its light on nobody.

"Beyond the Grid, we are free."`,
  },
  dust: {
    id: 'dust', title: 'DUST', color: '#8a6a4a', sting: 'sting_dust', music: 'none',
    flavour: `The Drifter stops.

Out here that is the whole story: a car that stops, a gauge that reads nothing, and a horizon that does not care which one of you it was.

Ember Hollow holds out for a while on what is in the tank. The radio calls for a Runner for six days.

Then it stops calling.`,
  },
};

export function moraleComment(morale, stockLeft) {
  if (morale > 75) return { who: 'sol', text: 'They are singing at the fire tonight, Kai. Badly. It is the best sound in the world.' };
  if (morale > 45) return { who: 'sol', text: `We are holding. ${stockLeft} of supplies in the store and forty mouths who know it.` };
  if (morale > 25) return { who: 'sol', text: 'People are quiet. Quiet is what comes before packing, in my experience.' };
  return { who: 'sol', text: 'I cannot hold them much longer, Runner. Bring something back. Anything.' };
}
