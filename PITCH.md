# PITCH DECK — THE NOMAD: SURVIVE THE WASTELANDS

Eight slides. Copy each block onto a slide; speaker notes are in italics.

---

## Slide 1 — Title

# THE NOMAD
## SURVIVE THE WASTELANDS

*One road. One failing purifier. Three endings that matter.*

**TEAM NAME** · HACKATHON NAME · Problem statement: **Survive Beyond the Grid**

> *Visual: the title screen screenshot — logo over the Drifter on the highway at sunset.*

---

## Slide 2 — The problem

**"Survive Beyond the Grid"**

Civilisation has collapsed outside the city limits. Isolated communities must survive
with **limited resources**, **unreliable technology** and **hostile surroundings**.

Survival has to depend on three things:
- **Exploration**
- **Resource management**
- **Consequential decisions**

Required mechanics: resource collection · dynamic weather · vehicle traversal ·
crafting · moral choices
Theme: **Freedom · Survival · Loyalty**

> *Say: most survival games make you choose between resources. We wanted one where the
> hardest choices cost you nothing material at all.*

---

## Slide 3 — Our game

**2091.** The walled megacities — the Grid — locked their gates eleven years ago.

You are **Kai Rook**, Runner for **Ember Hollow**: forty survivors under a buried
highway overpass. The water purifier is dying, and its integrity gauge is the run
clock: **survival time counts up, the purifier counts down, and scrap buys minutes.**

You drive **the Drifter**, a scrap hover-car, across a 2000×2000 wasteland to find a
purifier core — and then decide what your people become: **free**, **safe**, or **dead**.

**Four factions:** Ember Hollow (home) · the Rust Saints (raider convoy) ·
the Tidewell Collective (farmers at a dam) · MERIDIAN (the Grid's gate AI)

> *Visual: the four landmark screenshots in a 2×2 grid.*

---

## Slide 4 — How it meets the problem statement

| Requirement | In the game |
|---|---|
| Collapsed civilisation | The Grid Gate: a lit wall you can reach but never enter |
| Isolated communities | Ember Hollow and Tidewell — both can be saved or lost |
| Limited resources | 6 meters, a cargo cap, a stockpile eaten on a timer |
| Unreliable technology | Stalls, HUD glitches, misfires, parts that snap, a dying purifier |
| Hostile surroundings | Raiders, sandstorms, acid rain, heat, quicksand, radiation |
| Exploration | Fog-of-war map, ranked leads, 6 hidden sites, loot only rich far from home |
| Resource management | Allocation screen: car vs. people vs. purifier |
| Consequential decisions | 6 choices, each with a visible later consequence → 4 endings |

**Every row has a "Show me" button inside the game.** There is a Problem Statement
screen in the menu that jumps straight to each feature.

---

## Slide 5 — Gameplay mechanics

**The loop:** open the map → pick a lead → follow the checkpoint route → loot and
survive the weather and the Saints → drive home → allocate supplies, craft, patch the
purifier → the stockpile timer ticks and your people eat → repeat until the purifier
dies or you deliver the core.

- **Hover driving** with momentum, drift, boost, dune jumps and terrain tilt
- **Six resources** plus community morale and population
- **Map navigation**: highway routing with numbered checkpoints, plus leads ranking
  salvage fields, known sites and unexplored ground by distance and value
- **Four weather states** + a full day/night cycle, each mechanical, not cosmetic
- **Five crafted upgrades** — all with durability, all breakable
- **Raider chases** you can win by outrunning or by ramming while boosting
- **Exploration pays**: loot multipliers scale with distance; the best loot is inside
  radiation zones that are eating your hull while you take it

> *Say: the risk curve is the design. Every system pushes you further from home than
> is safe, and the clock pulls you back.*

---

## Slide 6 — Tech and audio

**Three.js + Web Audio API. No engine, no bundler, no asset files.**

- Procedural value-noise terrain, highway ribbon, instanced props, four hand-built
  landmarks, bloom + ACES tone mapping, exponential amber fog
- Canvas-generated sand and asphalt textures
- **Every sound is synthesized live**: the engine is a saw + square through a filter
  tracking speed; explosions are swept noise plus a sine pitch drop; the music is a
  look-ahead step scheduler with 5 crossfading states that duck under dialogue
- Vendored Three.js in `/lib` — **works with the Wi-Fi off**
- 60 fps on a laptop: capped pixel ratio, instancing, pooled particles, one shadow light

> *Visual: the sound board screenshot — 37 buttons, every sound in the game.*

---

## Slide 7 — Choices and endings

**Three major choices, three minor ones, and they compound.**

**Every scenario has three roads — the third is always the costly middle.**

| Choice | If you… | What you see later |
|---|---|---|
| The wanderer | Share your water | Nyra scouts for you and marks a hidden cache |
| | **Take her with you** | She rides along: −20 cargo, more thirst, but she spots salvage. Drop her home: +1 population, every site mapped |
| | Drive on | She joins the Rust Saints and leads an ambush |
| Marrow's deal | Sell out Tidewell | The dam is blackened and smoking when you return |
| | **Buy him off** | −30 scrap, −20 fuel. The farmers live, but you rented them — the best ending stays locked |
| | Refuse | Tidewell sends water every draw; Marrow hunts you all run |
| MERIDIAN | Freedom / Safety / **Loyalty** | **Loyalty is locked** unless you stood by Nyra *and* refused Marrow |

**Four endings:** The Free Hollow · Behind the Wall · **One Tribe** · Dust

The ending screen recaps every choice next to the consequence it actually had, and
scores **Freedom**, **Survival** and **Loyalty** — the three theme words, tracked as
live meters all game.

---

## Slide 8 — Future scope and team

**Next:**
- Convoy missions — escort other Runners, lose them for real
- A visible settlement-building layer: delivered scrap extends Ember Hollow on screen
- Seeded worlds so every run has a new map
- Co-op: one player drives, one runs the allocation screen
- Mobile touch controls and a WebGPU renderer path

**Why it scales:** world, story and audio are all data-driven. A new landmark is one
array entry, a new scene is one entry in `story.js`, a new act is one async function.

**TEAM NAME**
Member One · Member Two · Member Three · Member Four

*Built for HACKATHON NAME. Runs in any browser, offline, in 30 seconds.*
