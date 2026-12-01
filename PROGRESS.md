# PROGRESS — THE NOMAD: SURVIVE THE WASTELANDS

Status: **playable end to end, P0 and P1 complete.** Read this file first if you are a
new session, then `README.md` for the feature map.

> **Design change since the first build:** the day counter is gone. The game now runs on
> **survival time** (one clock counting up) against a **purifier countdown** (the run
> timer), and the map gained a full **navigation layer**: checkpoint routing along the
> highway, potential-scrap marks and a ranked leads panel. See "Survival time +
> navigation" below.

---

## Done

### Step 1 — Scene, terrain, driving (P0) ✅
- `world.js`: 2000×2000 value-noise terrain, flattened along the highway and under the
  landmarks; canvas sand/asphalt textures; `FogExp2` amber haze; ACES tone mapping.
- Four road polylines with a generated ribbon mesh and instanced guard-rail posts.
- `vehicle.js`: the Drifter — hover physics (terrain-following, bob, slope tilt, bank
  into turns, brake dip), momentum, drift via forward/lateral velocity split, boost,
  dune jumps with landing detection, bounding-circle collisions against a spatial grid.
- Chase camera with lag, FOV kick on boost, roll on drift, shake; hood camera on `V`.
- Sun that follows the player (shadow budget), sun sprite, stars, day/night lerp.

### Step 2 — HUD, resources, looting, minimap (P0) ✅
- Six meters + survival clock + stockpile "time left" + purifier countdown, vignette tied to hull.
- Hold-`E` looting with a progress bar; loot tiers scale with distance from home.
- Round minimap with roads, hazards, POIs, landmarks, raiders, objective bearing.
- 3D objective beacon (light column) over the current target.

### Step 3 — Story, choices, endings (P0) ✅
- `story.js` holds every line; `ui.js` runs typewriter dialogue with portraits,
  per-speaker blip pitch, glitch styling for MERIDIAN, numbered choice buttons.
- Async story director in `main.js`: acts 1–4 awaiting world conditions.
- 3 major + 3 minor choices; Loyalty ending locked unless choice1=share AND choice2=refuse.
- 4 endings with stats + per-choice consequence recap + Freedom/Survival/Loyalty scores.

### Step 4 — Weather, day/night, hazards (P0) ✅
- Clear / sandstorm / acid rain / heatwave with a 5-second radio warning, fog and
  ambience crossfade, particle systems, and a visible rolling storm front.
- Quicksand patches (grip + drag) and radiation zones (hull drain, best loot, Geiger).

### Step 5 — Crafting, malfunctions, community, raiders (P0/P1) ✅
- 5 upgrades with durability that wear and break; purifier patching; hull repair.
- Malfunctions: stalls (hold `R`, starter audio), HUD glitch, boost misfire, headlight
  failure, part breakage — probability rises as hull drops.
- Dusk consumption, morale, population loss, "families left" event under 25 morale.
- Rust Saints buggies: steering AI, ram damage, destroyed by boost-ramming, scrap drops.

### Step 6 — Exploration, POIs, meters (P1) ✅
- 64×64 fog-of-war revealed by driving, drawn on the full map (`M`) with % explored.
- 6 points of interest with lore logs; repairable radio tower reveals all loot for a day.
- Nyra's cache marker; live Freedom and Loyalty meters.

### Step 7 — Audio (P0/P1) ✅
- `audio.js`: master/music/SFX/ambience buses, generated convolution reverb,
  37 SFX, 6 ambience beds, speed-tracking engine loop, stereo-panned raider engines,
  5 procedural music states with 2-second crossfade and ducking under dialogue.

### Step 8 — Screens, save, polish (P0) ✅
- Title (orbiting camera + bass hit), skippable 30 s cinematic intro, how-to-play,
  settings, pause, ending, credits. `localStorage` save at each day start + Continue.

### Step 9 — Judge tooling and deliverables (P0) ✅
- Showcase menu (`F2`): act jumps, every choice scene, weather, malfunctions,
  teleports, crafting with 999 scrap, chases, all 4 endings, sound board, toggles,
  live flag readout.
- Problem Statement screen with a "Show me" button per requirement.
- Photo mode (`P`) with orbit + PNG download; FPS counter; low-graphics toggle;
  WebGL failure message; fullscreen button.
- `README.md`, `DEMO_SCRIPT.md`, `PITCH.md`, `run.bat`, offline `/lib`.

### Step 10 — Game feel, signature moments, accessibility (P1/P2) ✅
- Hit-stop on heavy rams, slow-motion on major choices, screen shake, toasts,
  floating pickup numbers, meter flash, dust trail, damage smoke and sparks,
  tumbleweeds, circling birds, wandering NPCs, waving flag, flickering fires.
- Signature moments: intro fly-down to the Grid wall; rolling sandstorm front;
  MERIDIAN slow-motion with cyan glitch and five named resident portraits;
  day-7 storm-and-raiders finale; One Tribe ending.
- Gamepad support; difficulty, shake, invert, colourblind, hints, subtitle size settings.

---

## Survival time + navigation (replaces the 7-day system)

### Time
- `state.day` / `state.hour` are gone. There is `state.time` (seconds survived, counts
  up) and `cyclePhase()`, which drives the dawn/day/dusk/night lighting on a loop with
  no day number attached. `BALANCE.cycleLength` is one light cycle.
- The **purifier is the run timer**: integrity falls continuously
  (`BALANCE.purifierLife`, 1260 s at Survivor) and hitting zero ends the run in *Dust*.
  Patching it with scrap at the bench or the allocation screen literally buys minutes,
  so the HUD shows `Purifier 76% - fails in 15:57`.
- The community eats from the stockpile every `BALANCE.upkeepInterval` seconds instead
  of "every dusk"; the stockpile reads as time (`Community supplies: 6:00 left`).
- Story beats that used to gate on a day number now gate on elapsed time or on player
  progress. Warnings fire at 5 minutes and 2 minutes of purifier life.
- `N` now skips ahead three minutes; ending stats report **Time survived**.

### Navigation
- `world.js` builds a **road graph** from the highway polylines (points two roads share
  become junctions) and runs Dijkstra in `routeTo()`, falling back to a straight line
  when the road detour exceeds 1.65x the direct distance.
- Every objective and every lead sets a nav target: numbered checkpoints, 3D checkpoint
  rings in the world, the beacon moving to the next one, a HUD line
  (`NAV: TIDEWELL DAM - 1323 m - CP 1/6`), and automatic re-routing when the player
  strays more than 95 m from the leg they are driving.
- The full map (`M`) now has a **mission card** (objective, destination, distance,
  bearing, checkpoint chips) and a **leads panel** ranking: the mission, home, salvage
  fields (clustered unlooted wrecks with a count and a richness note), known sites,
  unidentified signals, and the nearest unexplored sector. Clicking a lead plots a
  route to it.
- **Potential scrap marks**: wrecks are drawn as diamonds once you have driven near
  them (fog reveal) or during a radio-tower scan, on both the minimap and the full map,
  with a running "POTENTIAL SCRAP MARKED" count.

---

## Location roles + task system (missions.js)

Every location now states **what it is for** and asks specific work of you.

- `missions.js` holds `LOCATIONS` (name, role, purpose, standing instruction) and
  **17 `TASKS`** across 10 locations. Tasks declare `type`/`key`/`need`, rewards, an
  unlock, and the outcome line shown when they complete.
- A generic matcher, `taskEvent(type, key, amount)`, is called from delivery, crafting,
  purifier patching, raider kills, looting, POI services and landmark arrival. Nothing
  else needs to know tasks exist.
- Arriving anywhere fires `announceLocation()`: role, purpose, and what that place is
  currently asking of you. The objective banner falls back to the nearest open task.
- Several POIs become **infrastructure** rather than one-off loot:
  gas station -> refuel node (35 fuel per supply cycle), oasis -> water node (30 water),
  radio tower -> map scan, car graveyard -> one free build, bunker -> +2 population.
- Tasks feed the story: **Grid Salvage** (3 pieces of Grid tech, from the drone and
  radiation-zone wrecks) makes MERIDIAN open a **sixth seat** in act 3, with its own
  scene. **Break the Convoy** permanently cuts raider spawns; **The Fuel Tithe** buys
  temporary safe passage; **Filter Media** adds a recurring water delivery to the
  Hollow's stockpile.
- The map gained a **task board** grouped by location, showing each place's purpose,
  per-task progress bars, what each pays, lock reasons, and a GO button that routes there.

---

## Three options in every scenario

All six moral scenarios now offer three roads; the three that were binary gained a
costly middle option rather than a filler one.

- **The wanderer -> "Take her with you."** Nyra becomes a passenger: `cargoMax()` drops
  20, water drains 15% faster, but `lootKnown()` marks every wreck within 320 units and
  the fog-reveal radius grows. Reaching Ember Hollow disembarks her: +1 population,
  morale and loyalty up, her cache marked, and every point of interest revealed.
- **Marrow's deal -> "Buy him off."** Costs 30 scrap + 20 fuel, clears the ambush and
  grants 7 minutes of safe passage. Tidewell survives but Asha stays cool (her own
  scene, `tidewell_bought`), and the One Tribe ending stays locked - you paid for their
  safety instead of standing for it. The option locks with its own reason line when you
  cannot afford it (`lockedNote`, new in the dialogue system).
- **The grave -> "Take the wrench only."** +10 scrap, small freedom gain, loyalty
  untouched: tools for the living, the canteen left where it was put.
- `updateLoyaltyLock()` now accepts share **or** carry for choice 1, but still requires
  refuse (not buyoff) for choice 2.
- The ending recap carries distinct consequence text for all nine branches.

---

## Upgrade pass: city, rescue, settlement (from the `doubts` references)

**Reference images inspected (all 5).** Three are art direction; two turned out to be
screenshots of the game itself reporting bugs, both now fixed.

| File | Used for |
|---|---|
| `WhatsApp...17.45.58.jpeg` | The Drowned District: tower silhouettes, skeletal frames, toppled slab, half-buried mid-rises, storm-over-amber palette |
| `WhatsApp...17.46.32.jpeg` | Transport Aurelia: angular plate body, exposed roll cage, oversized knobbly tyres with yellow hubs, strapped drums, mesh basket |
| `WhatsApp...17.46.47.jpeg` | Convoy/dust staging, antennae and roof racks, tyre tracks, haze |
| `image.png` | **Bug report** - the old 2-option wanderer scene (already given a third option) |
| `Screenshot...165021.png` | **Bug report** - HULL reading 0 while alive, and sun glare blowing out the frame |

No reference images exist for survivors, settlement stages, interiors or characters, so
those were designed to match the established direction rather than a claimed reference.

### Built
- **FEATURE 1 Drowned District** at (180, -680), 150 m radius, with its own highway
  branch off the Tidewell road so routing and checkpoints reach it. 10 core towers in
  three styles (slab / burnt-out frame / sheared top), 16 half-buried mid-rises, the
  toppled slab, a broken elevated highway with a fallen span, a drive-in transit station
  with derailed carriages, a drive-in medical facility, a tower lobby, sand-reclaimed
  streets, 22 cars queued facing out of the city, 3 lootable sites with logs.
- **FEATURE 2 FOUR SOULS IN THE DUST**: signal -> navigation -> triage decision (three
  roads) -> return trip -> optional second run under a ~7 minute deadline -> homecoming.
  Four survivors with distinct silhouettes and four real mechanical unlocks.
- **Survivors live at Ember Hollow**: each builds their own structure and wanders as an
  NPC. Bex's gantry flickers with welding light, Ansel's clinic is lit and has a cross.
- **FEATURE 3 Settlement states**: three tiers built once and toggled by group, scored
  from seven conditions. Stage 2 and 3 each announce themselves with an Elder Sol line.

### Bugs fixed from the screenshots
1. HUD rounded a hull of 0.4 down to "0", which reads as dead while alive. Surviving
   meters now floor at 1.
2. The low sun behind the car blew the whole frame out through the bloom pass. The sun
   disc is smaller, fades as it drops toward the horizon, and bloom is gentler
   (strength 0.62 -> 0.5, threshold 0.74 -> 0.82).
3. A fresh run started at settlement stage 2; thresholds retuned so an untouched
   settlement is stage 1.
4. Restarting left the previous run's settlers, settlement stage and revealed rescue
   site in the world. `world.resetForNewRun()` now clears all three.
5. The task board had a hardcoded location order that silently hid the two new
   locations' tasks (19 existed, 17 rendered).

---

## Verified in-browser (Chrome, local server)

- Fresh load produces a **completely clean console** — no errors, no warnings.
- **All 83 Showcase buttons** clicked in a scripted pass (75 systems/weather/sound/music
  plus the 4 act jumps and 4 endings separately): zero exceptions.
- Title, 30 s intro, act 1 dialogue, choice scenes, MERIDIAN portraits, all 4 ending
  screens, crafting, allocation, map, minimap and photo mode all render correctly.
- Choice-lock logic confirmed live: the Loyalty option renders disabled until earned.
- Navigation verified: a route to Tidewell plots 6 checkpoints, every one sitting on the
  highway (distance-to-road 0); checkpoints tick 1-2-3-4 as the car reaches them; the
  route stays stable while parked between checkpoints; shoving the car 400 m off the
  leg triggers a clean re-route back to 6 checkpoints.
- Time verified: upkeep fires on the interval, the purifier countdown reaches zero and
  ends the run in *Dust*, and the ending screen reports "Time survived 10:40".
- **Rescue mission played start to finish twice in the running game**: once taking two
  and returning for the rest (settled 2, then 2 more, population 40 -> 44), once dumping
  cargo for all four (34 water / 32 food / 5 scrap thrown out, top speed 54 -> 39).
  Benefits measured, not assumed: repair cost 0 scrap and +55 hull, bench price 35 -> 26,
  purifier decay 0.794 -> 0.556 per 10s (30% slower), max hull 100 -> 110.
- Settlement verified visually at all three stages, and the stage 1 -> 2 promotion fired
  on its own from the rescue.
- District verified by driving in: geometry, drive-in interiors, the "Hold E to strip
  Drowned Tower Lobby" prompt, and tower silhouettes readable on approach.
- Sandstorm verified inside the district: fog 0.0012 -> 0.0082, dust opacity 0.91, storm
  front visible, headlights needed, HUD/objective/minimap all still readable.
- **75-95 FPS** measured in the running game with the district, rescue site and
  settlement tiers all loaded (~795 meshes, ~98k triangles).
- Restart from the title verified clean: rescue state, population, benefits, settlers,
  settlement stage and rescue-site visibility all reset.
- Third options verified: the wanderer's carry path drops cargo 120 -> 100, spots
  wrecks through unrevealed fog, and on reaching home gives population 41 with all 6
  POIs revealed; Marrow's buy-off charges exactly 30 scrap and 20 fuel, clears the
  ambush, leaves Tidewell unburned and keeps the One Tribe ending locked; it shows
  "You do not have it. He wants 30 scrap and 20 fuel, today." when you are short.
- Tasks verified end to end through real gameplay calls, not stubs: delivering water
  completed The Dry Tap, crafting completed Wren's Bench, two patches completed Hold the
  Stack; the gas station went repair -> fuel node -> draw 35 fuel -> 3:00 cooldown; the
  oasis became a water node; the bunker gave +2 population; the drone gave Grid tech;
  the fuel tithe granted safe passage; filter media turned on the recurring Tidewell
  water delivery. 10 tasks completed in one scripted pass with no errors.

### Bugs found and fixed during testing
1. **Car mesh never moved to its reset position** — the camera followed `car.pos` while
   the mesh sat at the origin, so the Drifter was invisible after any teleport or new
   run. `Drifter.reset()` now syncs the group transform.
2. **Interrupted dialogue froze the game** — jumping acts from the Showcase while a
   scene was on screen left `dialogueActive` stuck true, which permanently blocked the
   simulation. Added `UI.closeDialogue()`, called from act jumps, restarts and endings.
3. **HUD meter fills were invisible** — the `<i>` fill elements were inline, so width
   and height did not apply. Now `display:block`.
4. Objective text rendered raw HTML entities (`textContent` → `innerHTML`).
5. HUD was visible during the cinematic intro; dawn palette was too dark to read;
   dust-trail particles were oversized blobs near the camera. All three tuned.
6. **The route recalculated every 2.5 s while driving** - `distToRoute()` measured the
   distance to the next checkpoint instead of the perpendicular distance to the leg
   being driven, so normal driving looked like straying and checkpoint progress kept
   resetting. Now it is a point-to-segment distance from the previous checkpoint (or
   the position the route was plotted from) to the next one.
7. A patch script that deleted `repairTower` by slicing to the next section marker
   also deleted the navigation and task blocks that sat between them. Caught by a
   grep for the method definitions; restored from the generating scripts.
8. Routes listed the destination twice when the last road node was the destination;
   lead label and note rendered on one line (inline `<span>`); the map overflowed
   short or narrow windows; the objective banner overlapped the HUD under 1250 px.

### Performance
- ~110k triangles, ~500 meshes, 6 instanced meshes (917 instances), 9 point clouds.
- Static point lights are now distance-culled: 14 in the world, only **2–5 active**
  at a time instead of all of them.
- Frame rate could **not** be measured under browser automation — the harness throttles
  the tab to ~2 rAF ticks/second, which is an environment limit, not the game. Verify on
  the demo laptop with `F3`, and use the Low Graphics toggle if an older GPU struggles.

## Known gaps / next if time allows

- Portraits are coloured initials, NPCs are capsules (deliberate: no asset files).
- Raider AI is steer-and-ram, not tactical; they do not use the roads.
- Music is generative, so it differs slightly per run.
- Fixed world seed — same layout every run (deliberate, keeps the demo repeatable).
- Not tested on a touch device; no mobile controls.

## Before the demo

- [ ] Fill in `CREDITS` in `config.js` (team name, members, hackathon name).
- [ ] Tune the run length if the demo wants it shorter: `BALANCE.purifierLife` is the
      whole clock (1260 s), `upkeepInterval` is the supply tick.
- [ ] Test `run.bat` on the demo laptop **with Wi-Fi off**.
- [ ] Record a backup video of a full demo.
- [ ] Take 5–6 screenshots from photo mode (`P`) for slides.
- [ ] Rehearse `DEMO_SCRIPT.md` twice with a timer; turn God mode on before presenting.
