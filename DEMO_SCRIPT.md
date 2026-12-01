# DEMO SCRIPT — THE NOMAD

**Before you start:** game open in fullscreen at 100% zoom, sound on, notifications off,
`F2` tested once. In the Showcase, turn **God mode ON** so you cannot die mid-demo.

---

## The 5-minute demo

### 0:00–0:30 — The hook (title screen)
**Click:** nothing yet. Let the camera orbit the Drifter at sunset.

> "2091. The megacities locked their gates and everything outside them died.
> This is THE NOMAD: Survive the Wastelands. Forty people, one failing water purifier,
> and every choice you make is one you have to live with.
> It is Three.js and the Web Audio API — no engine, no asset files. Every rock, every
> sound, every note of music is generated when the page loads."

### 0:30–1:00 — Problem statement screen
**Click:** PROBLEM STATEMENT.

> "Before we play — this is the brief, line by line. Collapsed civilisation, isolated
> communities, limited resources, unreliable tech, hostile surroundings. Exploration,
> resource management, consequential decisions. Every row here has a 'Show me' button
> that jumps straight into that feature. That is what the next four minutes are."

**Click:** BACK → START RUN. Let the 30-second intro fly over the waste toward the
Grid wall, then press `Esc` to skip into the game.

### 1:00–2:00 — Live driving, looting, survival
**Drive** with WASD, boost with Space, drift around a rock.

> "This is the Drifter — hover physics, it follows the terrain, it drifts, and boost
> costs fuel you do not have. Top left: fuel, water, food, hull, scrap, and the
> morale of the people back home.
> Two clocks: time survived counting up, and the purifier counting down. When that
> purifier hits zero, forty people have no water. Scrap buys you minutes."

**Press `M`** for the map.

> "And this is how you decide where to go. The map plots a checkpoint route along the
> highway - Dijkstra over the road network - and ranks live leads: salvage fields with
> a wreck count, sites you have found, unexplored sectors. The diamonds are potential
> scrap I have already spotted. Click a lead and it navigates: rings in the world, a
> beacon on the next one, distance in the HUD."

**Close the map, drive the route, hold `E`** on a wreck.

> "Resource collection. And here is the exploration hook: loot near home is picked
> clean. It only gets rich the further out you go — the map is a risk curve."

### 2:00–2:40 — Weather + unreliable technology
**Press `F2` → Weather: Sandstorm.**

> "Dynamic weather. Radio warning, a visible wall of dust rolling across the desert,
> fog closes to nothing, handling degrades, and the sand eats your hull unless you
> stop beside a ruin. Listen — the entire ambience bed crossfaded."

**Press `F2` → Force engine stall.**

> "And the technology is unreliable on purpose. The engine stalls more often the worse
> your hull is. Hold R." *(hold R, let the starter motor catch)*
> "HUD glitches, boost misfires, headlights cut out at night, crafted parts snap."

### 2:40–3:10 — Crafting and the community
**Press `F2` → Crafting bench (999 scrap).** Build **Storm Shield**.

> "Scrap is currency. Five upgrades, all with durability — they break and you rebuild.
> Hammer, weld, done: all synthesized."

**Press `F2` → Supply allocation.**

> "This is the resource-management heart. On a timer, Ember Hollow eats from the
> stockpile whether you are there or not. You split what you bring back between the
> car, the people, and patching the purifier. Take their fuel reserve and morale drops —
> and under 25 morale, families start leaving and the population number goes down."

### 3:10–3:40 — Raider chase
**Press `F2` → Raider chase (3 buggies).**

> "The Rust Saints. Their engines are 3D-panned, so you hear which side they are on.
> The music crossfaded into the chase track by itself."

**Ram one while boosting.**

> "Ram them while boosting and they explode and drop scrap. Or outrun them."

### 3:40–4:20 — The MERIDIAN choice
**Press `F2` → Choice 3: MERIDIAN Offer.**

> "This is the decision the whole game is built around. MERIDIAN is the Grid's gate AI.
> It wants the purifier core, and it offers to take five of your forty people inside —
> and it names them, out loud, by name and by job."

**Point at the locked third option.**

> "Three roads. Freedom: take the core home. Safety: five live behind the wall and you
> watch the gate close on thirty-five. And Loyalty — which is **locked right now**,
> because it only unlocks if you shared your water with the wanderer in act one *and*
> refused to sell out Tidewell in act two. The choices compound. That is the point."

### 4:20–5:00 — The ending
**Press `F2` → Ending: One Tribe.**

> "The best ending: both settlements merge around one fire. And then the recap —
> time survived, distance driven, raiders destroyed, waste explored, and every choice
> you made with the consequence it actually had. Freedom, Survival and Loyalty scored
> at the bottom: the three theme words, as live meters, all game."

**Close on the ending screen.**

> "One failing purifier, three endings that matter, and one fail state called Dust.
> Thank you — THE NOMAD: Survive the Wastelands."

---

## The 2-minute version

| Time | Do | Say |
|---|---|---|
| 0:00–0:20 | Title screen | The pitch: 2091, Grid locked, a dying purifier, forty people |
| 0:20–0:50 | START RUN, skip intro, press `M`, click a lead, drive the route, loot a wreck | Hover driving, six resources, checkpoint navigation, loot gets richer further out |
| 0:50–1:15 | `F2` → Sandstorm, then Force stall, hold `R` | Dynamic weather + unreliable technology, both mechanical not cosmetic |
| 1:15–1:35 | `F2` → Raider chase, ram one | Hostile surroundings, positional audio, chase music |
| 1:35–2:00 | `F2` → MERIDIAN Offer (show the locked option), then Ending: One Tribe | Consequential decisions compounding into four endings + the theme scores |

---

## Likely judge questions

**Why this tech?**
Zero install and zero build. It opens in any browser from a 30-second download, runs
offline, and the whole thing is readable source. Three.js gives us real 3D, and the
Web Audio API lets us ship a full soundscape without a single megabyte of audio.

**Is anything pre-made? Did you use assets?**
No models, no textures, no audio files, no sprite sheets. The terrain is value noise,
the vehicles are composed primitives, the sand and asphalt are drawn into canvases at
load, and every sound is oscillators and filtered noise. The repo is ~4,500 lines of
our own code plus vendored Three.js.

**How is the sound made?**
One `AudioManager` with master/music/SFX/ambience buses and a generated convolution
reverb. The engine is a sawtooth plus a square through a low-pass filter whose cutoff
and pitch follow speed. Explosions are a noise burst through a sweeping low-pass plus
a sine pitch drop. The music is a look-ahead step scheduler — pads, bass ostinato,
a noise snare and a sine-drop kick — with five states that crossfade over two seconds
and duck under dialogue. Press `F2` and hit the sound board to hear all 37 of them.

**What makes the choices meaningful rather than cosmetic?**
Every choice changes something the player can *see*. Share your water and Nyra turns
up later and marks a cache on your map; drive past her and she is with the Rust Saints
leading an ambush. Sell out Tidewell and the dam is visibly blackened and smoking when
you return, eleven people are dead, and the best ending is permanently locked. That
lock is the mechanic we are proudest of: the Loyalty ending is not a menu option, it
is something you have to have *earned* two acts earlier.

**How do you stop it being a 20-minute demo nobody finishes?**
The Showcase menu. Every feature is one click away in a set-up state, which is also
how we test. A real playthrough is 15–20 minutes; a judged one is five.

**What is the performance story?**
Pixel ratio capped at 1.5, instanced meshes for all repeated props, pooled particles,
analytic terrain height instead of raycasts, one shadow-casting light with a 1024 map
that follows the player, and a Low Graphics toggle that drops bloom and shadows. 60 fps
on a normal laptop; `F3` shows the counter.

**Why survival time instead of days?**
Days are bookkeeping; a countdown is pressure. One clock counts up, so the player owns
a score. The purifier counts down, so every piece of scrap is a real question: patch
the stack, or build the armour? It also makes the leads panel a decision rather than a
list - that salvage field is 900 metres away and the purifier has six minutes left.

**How does the navigation work?**
The highway polylines double as a navigation graph; points two roads share become
junctions. Dijkstra over about twenty nodes plots the route, and it falls back to a
straight line when the road detour is more than 1.65x the direct distance. Checkpoints
tick off as you reach them, and the route recalculates if you stray 95 metres off it.

**What would you add next?**
Multi-vehicle convoys so you escort other Runners; a settlement-building layer where
delivered scrap visibly extends Ember Hollow; procedural seeds so each run has a new
map; and co-op, where one player drives and one manages the allocation screen.

**How does it scale?**
The world, the story and the audio are all data-driven. New landmarks are one entry in
the landmark array, new dialogue is one entry in `SCRIPTS`, new sounds are one case in
the SFX switch. Adding an act is adding an async function to the story director.
