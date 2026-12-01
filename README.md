# THE NOMAD: SURVIVE THE WASTELANDS

> One road. One failing purifier. Three endings that matter.

A complete 3D browser game built for the **"Survive Beyond the Grid"** problem statement.
Three.js + Web Audio API, plain ES modules, **no bundler, no npm, and not a single
asset file** — every mesh, texture, sound and piece of music is generated at runtime.

---

## The pitch

2091. The walled megacities — *the Grid* — locked their gates eleven years ago and
never opened them again. Outside is highway, dust, and whoever is still driving it.

You are **Kai Rook**, Runner for **Ember Hollow**: forty survivors living under a
buried overpass. The settlement's water purifier is dying — its **integrity falls for
the whole run**, and when it reaches zero, forty people have no water. That countdown
is your clock. You drive **the Drifter**, a scrap hover-car, out into the waste to find
parts, water and allies — and to decide what your people become: **free**, **safe**,
or **dead**.

There are no days and no turns. There is **survival time**: one clock counting up,
one purifier counting down, and scrap to patch it with if you want more of the first.

## How to run

```bash
python -m http.server 8000
```

then open <http://localhost:8000>.

On Windows you can just double-click **`run.bat`**, which starts the server and opens
the browser for you.

ES modules need HTTP, so opening `index.html` directly from the file system will not work.

**It runs fully offline.** Three.js and its post-processing addons are vendored in
`/lib`, and the Google Fonts link falls back to system fonts if there is no network.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` / arrows | Drive and steer |
| `Space` | Boost (burns fuel fast) |
| `E` (hold) | Loot a wreck / interact with a site |
| `R` (hold) | Restart a stalled engine |
| `C` | Crafting bench (at Ember Hollow or Tidewell) |
| `G` | Supply allocation (at Ember Hollow) |
| `M` | Full map: route, checkpoints, scrap marks and leads · `Shift+M` mutes audio |
| `V` | Camera: chase / hood |
| `P` | Photo mode (orbit, hide UI, save PNG) |
| `H` | Show / hide HUD |
| `N` | Debug: skip ahead three minutes |
| `F2` | **Judge Showcase menu** |
| `F3` | FPS counter |
| `Esc` | Pause |

**Gamepad:** left stick steers, right trigger throttle, left trigger brake,
`A` interact, `B` boost, `Start` pause.

## Features

- **Open 2000×2000 wasteland** with noise-generated dune terrain, a cracked highway
  ribbon with guard rails, instanced rocks, pylons and collapsed towers, and four
  landmarks visible as silhouettes through the haze.
- **Hover-car driving**: terrain-following hover physics, momentum, drift, boost,
  slope tilt, bank into turns, dune jumps, collision, visible damage.
- **Survival-time loop** with Fuel / Water / Food / Hull / Scrap / Morale, a cargo
  limit, and a community stockpile the settlement eats through on a timer whether you
  are home or not. The purifier's integrity is the run timer: patch it to buy minutes.
- **Map navigation**: a checkpoint route plotted along the highway by Dijkstra over the
  road network, 3D checkpoint rings and an objective beacon in the world, a live
  **leads** panel ranking salvage fields, known sites and unexplored sectors, and
  **potential-scrap marks** for every wreck you have spotted.
- **Dynamic weather**: clear, sandstorm (with a visible rolling dust front), acid rain,
  heatwave — each with a radio warning, its own ambience bed and its own gameplay effect.
- **Full day/night cycle**: moving sun, amber→purple→black sky, stars, headlights that matter.
- **Unreliable technology**: engine stalls, HUD glitches, boost misfires, headlight
  failures, crafted parts that wear out and snap, and a purifier whose integrity falls for the
  entire run.
- **Crafting**: five upgrades with durability, plus purifier patches and hull welds.
- **Rust Saints raiders** with steering AI, 3D-panned engine loops, ramming, and
  explosions. Ram one while boosting to destroy it.
- **Exploration**: fog-of-war map, six hidden points of interest with lore logs, a
  repairable radio tower that reveals all loot for four minutes, and loot that only gets
  rich far from home.
- **Six moral choices** (3 major + 3 minor), **every one with three roads**, each
  changing something you can see later. No choice is a straight yes/no.
- **Four endings** with a full stats and choice recap.
- **100% synthesized audio**: engine loop that tracks speed, boost whoosh, stall
  sputter, loot chimes, war horns, explosions, Geiger clicks, weather ambience, and
  five procedural music states that crossfade and duck under dialogue.
- **Judge tooling**: Showcase menu, Problem Statement screen, sound board, god mode,
  photo mode, FPS counter, low-graphics toggle, save/continue.

## The Drowned District

A sand-drowned city in the north-east, reached by its own highway branch off the
Tidewell road. Built from the reference art: towers standing in their own burnt-out
skeletons, sheared-off upper floors leaning where they fell, mid-rises with the ground
floor already taken by the dunes, and a toppled slab lying across the sand.

Also in there: a **broken elevated highway** that marches in and stops in mid-air with
one span nose-down below it; a **collapsed transit station** you can drive into, with
derailed carriages and fallen roof ribs; a **ruined medical facility** with a red cross
on what is left of the facade and beds still in rows; a **tower lobby** you can drive
through; sand-reclaimed streets; and a queue of **22 cars still pointed out of the city**
with the luggage dropped around them.

Three lootable sites sit inside it, each with its own log entry.

## FOUR SOULS IN THE DUST

A distress signal from Transport Aurelia: a convoy hauler east of the towers with its
front axle torn out and four people rationing what is left of their water.

**The Drifter has room for two.** That is the mission.

| Survivor | Role | What they actually change |
|---|---|---|
| **Bex** | Mechanic | Hull repairs become free and stronger (+55 instead of +35), and the bench charges 25% less |
| **Dr. Ansel** | Doctor | Opens a clinic at Ember Hollow: hold `E` to patch the Drifter, +10 max hull, and nobody dies of thirst on a dry supply draw |
| **Ruth Vayne** | Water engineer | Maintains the purifier: it loses integrity **30% slower for the rest of the run** |
| **Juno** | Scavenger | +25% loot from every wreck, and she maps wrecks within 260 m as you drive |

Three roads, as everywhere else in this game:

- **Take Bex and Ruth** — the ones who can rebuild. The other two wait by the fire.
- **Take Ansel and Juno** — the healer and the child. Bex and Ruth wait.
- **Dump the cargo, take all four** — everyone lives, you throw ~60% of your water and
  food and half your scrap into the sand, and the Drifter drives home at 72% speed.

If you leave two behind you have about **seven minutes** to come back for them. Miss it
and they walk, and they do not make it. Rescued survivors appear at Ember Hollow with
their own structures: Bex's welding gantry, Ansel's lit clinic tent, Ruth's filtration
rig, Juno's salvage pile.

## Ember Hollow, in three states

The settlement visibly rebuilds as you earn it. Stage is scored from population, morale,
stockpile buffer, purifier integrity, tasks finished, survivors rescued and supplies
delivered — four of seven for stage 2, six for stage 3.

| Stage | What is standing |
|---|---|
| **1 Barely surviving** | A few tents under the overpass, one fire, the failing purifier rig |
| **2 Growing community** | Six proper shelters, a second fire, water tanks on a rack, drying racks, a trading stall with an awning |
| **3 Rebuilt** | Roofed houses, a wind turbine turning on the overpass, greenhouses with crops under glass, lights strung the length of the arch, a defensive berm, and a second vehicle up on blocks being prepared for the road |

## What each location is for

Locations are not scenery. Each one states its role when you arrive, and each one asks
specific work of you. The task board (`M`) groups every task by location.

| Location | Role | What it does for you | Tasks |
|---|---|---|---|
| **Ember Hollow** | HOME | Stockpile, allocation screen (`G`), crafting bench (`C`), the purifier you are racing | The Dry Tap · Mouths to Feed · Hold the Stack · Wren's Bench |
| **Tidewell Dam** | ALLY | The purifier core, and a standing water delivery once you help them | Terms of Water · Saints off the Dam · Filter Media |
| **Rust Saints Camp** | HOSTILE | Buy safe roads with fuel, or break the convoy and thin them out permanently | The Fuel Tithe · Break the Convoy |
| **Grid Gate** | THE WALL | Where MERIDIAN's offer is answered; Grid tech bought leverage there | Grid Salvage · Answer the Gate |
| **Radio Tower** | INTEL NODE | Repaired, it maps every wreck in the waste; rescan whenever you pass | Relay Online |
| **Dry Gas Station** | FUEL NODE | Welded, it becomes a refuelling point: 35 fuel per supply cycle | Last Fuel Before the Wall |
| **Dried-up Oasis** | WATER NODE | Dug out, it becomes a well: 30 water per supply cycle | Dig the Jetty |
| **Abandoned Bunker** | SURVIVORS | Two people still alive in there; they raise your population | Forty-one Names |
| **Car Graveyard** | SALVAGE NODE | Strip four wrecks for a chassis: one free build at the bench | Two Hundred Cars |
| **Crashed Grid Drone** | GRID TECH | A memory core. Three pieces of Grid tech makes MERIDIAN admit a sixth person | Core Memory |

**17 tasks, and they compound.** Repairing the gas station and the oasis turns the far
road survivable, which is what lets you reach the rich loot. Grid Salvage changes the
central choice of the game: with three pieces of Grid tech, MERIDIAN's offer goes from
five seats to six, and you name the sixth.

## The six choices, and the third road in each

Every scenario offers three options. The third is never a shrug: it is the costly
middle, the one that gets you part of what you want and charges you for the rest.

| Scenario | Option 1 | Option 2 (the third road) | Option 3 |
|---|---|---|---|
| **The wanderer** | Share your water (−10 water) | **Take her with you** — Nyra rides along: −20 cargo, +15% water burn, but she spots salvage through the fog and widens your map reveal. Drop her at home for +1 population and every site revealed | Drive on |
| **Marrow's deal** | Sell out Tidewell (+30 fuel, the dam burns) | **Buy him off** — −30 scrap, −20 fuel. The farmers live, raiders back off for a while, but you rented their safety instead of earning it, so the One Tribe ending stays locked | Refuse (Tidewell allies with you, Marrow hunts you) |
| **MERIDIAN's offer** | Freedom — core goes home | **Safety** — five walk into the Grid (six, if you finished Grid Salvage) | Loyalty — unite the settlements (must be earned) |
| **The medicine** | Give it to Pip | **Split the vial** — half a dose each, neither recovers properly | Give it to Wren |
| **The roadside grave** | Take all of it (+18 water, +10 scrap) | **Take the wrench only** — +10 scrap. Tools are for the living; the canteen was not meant for you | Leave it, stack another stone |
| **The lone trader** | Weld his axle (−12 scrap, +22 fuel, +8 food) | **Leave him alone** — nothing either way | Take the cells (+34 fuel) |

The **One Tribe** ending needs you to have stood by *both* Nyra (share **or** carry) and
Tidewell (refuse — not buy off). Paying your way out is a real option with real benefits,
and it quietly closes the best ending. That is the point.

## Problem statement → feature mapping

| Requirement | Where it is in the game |
|---|---|
| Civilisation collapsed beyond city limits | The **Grid Gate** landmark: a lit 120 m wall with cyan spires and a broken statue torch that you can drive to but never enter |
| Isolated communities | **Ember Hollow** (40 survivors under an overpass) and the **Tidewell Collective** (farmers at a dam) — both can be saved or lost |
| Limited resources | Fuel, Water, Food, Hull, Scrap + a cargo cap + a community stockpile with a visible "time left" readout |
| Unreliable technology | Engine stalls (hold `R`), HUD glitches, boost misfires, headlight failures, crafted parts breaking, purifier integrity falling the whole run |
| Hostile surroundings | Rust Saints raiders, sandstorms, acid rain, heatwaves, quicksand patches, radiation zones |
| Protect the community | Morale, population, purifier integrity, deliveries; below 25 morale families start leaving and population drops |
| Survival depends on **exploration** | Fog-of-war map (`M`), 6 hidden points of interest with lore, ranked leads pointing at salvage fields and unexplored sectors, loot tiers that scale with distance from home, radio tower full-map scan |
| Survival depends on **resource management** | Cargo limit (upgradeable), timed community consumption, allocation screen (`G`) splitting supplies between the car, the people and the purifier |
| Survival depends on **consequential decisions** | 3 major + 3 minor choices, each with a visible later consequence, feeding 4 endings and a choice recap |
| Resource collection | Hold `E` to strip wrecks and sites; richer loot further out, richest inside radiation zones |
| Dynamic weather | 4 weather states + day/night, each with radio warning, particles, fog, ambience and mechanical effect |
| Vehicle traversal | The Drifter: hover physics, drift, boost, chase/hood cameras, dune jumps, chases |
| Crafting | 5 scrap-bought upgrades with durability, purifier patching, hull repair |
| Moral choices | Six scenarios, three options each: the wanderer, Marrow's deal, MERIDIAN's offer, the medicine, the grave, the trader |
| Mission structure | 17 tasks across 10 locations, each with a stated role, a brief, progress tracking, rewards and a visible outcome line |

## Theme mapping

| Theme | Where it lives |
|---|---|
| **FREEDOM** | Refusing the Grid, the open road, choosing your own route, the Free Hollow ending. A live Freedom meter rises when you take the independent path. |
| **SURVIVAL** | Six resource meters, weather, raiders, and the purifier countdown that ends the run. Time survived is scored at the end. |
| **LOYALTY** | The wanderer, Tidewell, deliveries and morale, and the One Tribe ending. A live Loyalty meter is moved by every moral choice. |

All three are shown on the pause screen and scored in the ending recap.

## Tech stack

- **Three.js 0.160** via an import map (vendored in `/lib` for offline play)
- `EffectComposer` + `UnrealBloomPass` + `OutputPass` for the glow on tail-lights,
  the sun and the Grid spires; ACES Filmic tone mapping; `FogExp2` haze
- **Web Audio API** for all sound: oscillators, filtered noise buffers, envelopes,
  a generated convolution reverb, stereo panners and a look-ahead music scheduler
- Plain HTML/CSS overlay UI — no framework
- `localStorage` save at the start of each day

### Files

| File | What it holds |
|---|---|
| `index.html` / `style.css` | Shell and all overlay UI |
| `main.js` | Game loop, state, story director, camera, input |
| `world.js` | Terrain, highway, props, landmarks, POIs, hazards, weather, sky, road graph + routing |
| `vehicle.js` | The Drifter, Rust Saints buggies, particle pools |
| `audio.js` | AudioManager: every SFX, ambience bed and music state |
| `story.js` | Characters, dialogue, choices, endings — edit the writing here |
| `missions.js` | What every location is FOR, and the 17 tasks they ask of you |
| `ui.js` | HUD, dialogue, minimap, maps, menus, Showcase, endings |
| `config.js` | Team/credits, balance numbers, upgrades, PS table |

## Judging in a hurry

Press **`F2`** anywhere, or hit **JUDGE SHOWCASE** on the title screen. One click
jumps to any act, any moral choice, any weather state, the crafting bench with 999
scrap, a raider chase, a forced malfunction, a radiation zone, any of the four
endings, and a sound board that plays all 37 synthesized sound effects.

The **PROBLEM STATEMENT** screen lists every requirement with a "Show me" button
that jumps straight to the feature.

See `DEMO_SCRIPT.md` for a timed five-minute run-through.

## Known limitations

- Dialogue is text-only; there is no voice acting (every sound is synthesized, and
  synthesizing speech was out of scope).
- NPCs are stylised capsules and portraits are coloured initials, not art.
- Raider AI is a steering-and-ramming behaviour, not tactical.
- Music is procedural and generative rather than composed, so it varies per playthrough.
- The world is a fixed seed: the layout is the same every run (deliberate, so the
  demo is repeatable).
- A full playthrough is 15–20 minutes; the Showcase exists so judges never have to
  wait that long.

## Team

**TEAM NAME** — Member One · Member Two · Member Three · Member Four
Made for **HACKATHON NAME**.
Edit these in one place: the `CREDITS` object at the top of `config.js`.
