# AGENTS.md — SafeState (Realms 2.0, IND-03)

SafeState is an adaptive XR/3D training and competency assessment web app for electric two-wheeler (`Ola S1` platform) 54V battery isolation (`Vite 6` + `Vanilla JS` + `Three.js r174` + `N8AO` + `Rapier3D` + `three-mesh-bvh` + `troika-three-text` + `Vitest`, zero backend in production).

## Team Ownership & Branches

- **Person A (`src/logic/`, `tests/`, branch `logic`)** — Owns all state transitions, safety rules, traps (`charger`, `faulty_meter`, `open_lock`, `random`), Practice/Test hint timing (`8s`/`14s`/`20s`), and action logging. **Never writes 3D/DOM code.**
- **Person B (`src/scene/`, `src/ui/`, branch `scene`)** — Owns the Three.js EV hangar bay, GLTF + procedural Ola S1 scooter, Rapier3D gravity/physics, WASD/pointer-lock & Quest XR locomotion, BVH picking, Sarvam/Web Speech voice coach, WebXR `immersive-ar`, HUD, VRTSS competency report UI, and GitHub Pages deploy config. **Never decides safety verdicts.**
- **Person C & D** — Research/domain validation and architecture/slides/video (see [docs/PHASES.md](docs/PHASES.md)).
- **Integration point:** Merge `logic` and `scene` into `main` at each session sync point. GitHub Actions (`.github/workflows/deploy.yml`) auto-deploys `main` to `https://000wahab000.github.io/safestate/`.

## Scene, Physics, Locomotion & Audio Architecture (`src/scene/`, `src/ui/`)

| File | Responsibility |
|---|---|
| `src/main.js` | Async `boot()` awaits `createWorkbench` + `createHud`, ticks `tick(1)` every 1000ms, hides pushed scaffolds on a mastered Practice step until Need Hint (`fadePushedHints`), and triggers voice announcements. |
| `src/scene/workbench.js` | Async `createWorkbench` — WebGL2 + WebXR `immersive-ar` controller (`ARButton`, XR rays, `playerRig`, spatial board), `RoomEnvironment` PMREM IBL, `EffectComposer` + `N8AOPass` + `OutputPass` (4x MSAA, adaptive FPS fallback), `three-mesh-bvh` `acceleratedRaycast`, Verstraete non-tinting scaffolds (`hintRing`, `hintSpot`, `hintArrow`, `hoverRing`), probe animation, and arc-flash sparks. |
| `src/scene/locomotion.js` | First-person hangar walk & Quest XR rig controller (`createLocomotionState`, `applyMove`, `applyLook`, `applyStickMove`, `applyStickTurn`, `teleportToLook`, `applyCamera`, `applyXrRig`) clamped inside `HANGAR_BOUNDS` with lift/cart keep-out colliders. |
| `src/scene/hands.js` | `createMechanicHands` — first-person HV gloves with look sway, speed-smoothed walk bob, hover lean, jointed grip, and a same-frame reach spring. Hidden while WebXR is presenting. `Pick Up` / `Put Down` tool anchor (`E` shortcut). |
| `src/scene/hangar.js` | `buildHangarAndLift` — EV service hangar bay, epoxy floor markings, roll-up shutter, `troika-three-text` SDF signage (`EV SERVICE HANGAR / 54V ISOLATION BAY` & lift spec text), red hydraulic scissor lift (`deckY = 0.52`), rolling ESD diagnostic cart (`top y = 0.774`). |
| `src/scene/olaScooter.js` | `loadHeroScooter` (`GLTFLoader` loading `public/models/ola-s1.glb` under CC BY 4.0) + `buildOlaScooter` procedural fallback — true-scale Ola S1 (`1899 x 850 x 1288 mm`, `1359 mm` wheelbase, `160 mm` clearance, `791 mm` seat height), variant switching (`gen3` \| `gen2` \| `gen1` \| `hub`), and Blueprint X-Ray cutaway. |
| `src/scene/scooterParts.js`, `scooterInternals.js`, `scooterInspection.js` | Practice-only scooter inspection: lazy separation of the downloaded Ola mesh, illustrative internal components, step-by-step teardown, Gen 3 exploded view, labels, and component selection. |
| `src/scene/olaModels.js` | Verified catalog (`OLA_S1_BLUEPRINT`, `OLA_MODELS` active vs discontinued/shelved lineup, `OLA_SERVICE_FAULTS` 5 non-overheating manufacturing/service faults mapped to 3D `componentKey` targets). |
| `src/scene/physics.js` | `createPhysicsWorld` (`@dimforge/rapier3d-compat`, `-9.81 m/s^2` gravity) — static floor/lift/cart colliders, dynamic rigid bodies (`lock`, `meter`, `redProbe`, `blackProbe`, `wrench`, `driver`), kinematic overrides when lock is fitted or probes animate, `triggerGravityDrop`, and conductive-wrench arc-flash detection near live `Work Point`. |
| `src/scene/materials.js` | Procedural 512x512 / 1024x512 POT PBR textures (`makeWoodBenchTextures`, `makeEsdMatTexture`, `makeBrushedMetalMap`). |
| `src/scene/audio.js` | Web Audio API procedural sound synthesis (`playClick`, `playLockClack`, `playMeterBeep`, `playSparkZap`). |
| `src/scene/voice.js` & `sarvamVoice.js` | 3-tier voice coach (`public/voice/*.mp3` pre-baked clips via `npm run bake-voice` -> `/safestate/api/tts` Vite Sarvam proxy -> Web Speech API fallback). HUD language select plays Hindi and Marathi packs from `public/voice/hi/` and `public/voice/mr/`. |
| `src/ui/hud.js` | Low-clutter glass HUD, `Practice/Test` & trap selectors, camera POVs, `Blueprint` cutaway toggle, `Drop Tools` gravity button, collapsible `Ola Models & Faults` drawer, Push/Pull hint controls, and 2-tab Verdict / Instructor Competency modal with JSON download. |
| `src/ui/assessment.js` | Li et al. (2025) `VRTSS = 0.3*X + 0.2*Y + sqrt(0.25*X*Y)` scorer, 4 skill breakdown bars, Verstraete failure classifier (`Object Failure` \| `Target Failure` \| `Action Failure`), `localStorage` mastery & history (`safestate_mastery_v1`, `safestate_history_v1`). |
| `src/ui/guidance.js` | Practice subtask labels, mastered-step hint fading, Need Hint failure copy, Practice-only hidden-hazard reminder, and first-visit familiarization key `safestate_familiar_v1`. |
| `src/scene/fakeLogic.js` | Temporary stub for Person B (`charger` and `none` traps) until Person A merges `src/logic/index.js`. |
| `public/models/` & `public/voice/` | Bundled static assets: `ola-s1.glb` (hero scooter), `commuter-scooter.glb` (CC0 fallback), `LICENSE.txt`, and Sarvam TTS `index.json` + `.mp3` clips. |

## Shared Logic <-> Scene Contract (Do Not Break)

Person B reads ONLY from the `view` object returned by Person A's logic module. `src/main.js` imports `./logic/index.js`.

### 1. Required Exports from `src/logic/index.js`

```js
export function startRound(mode, trap)   // mode: 'practice' | 'test'; trap: 'none' | 'charger' | 'faulty_meter' | 'open_lock' | 'random'
export function doAction(name)           // name: one of ACTIONS (see src/scene/actions.js)
export function tick(seconds)            // advances elapsed time and Practice-mode idle hints
export function requestHint()            // optional (for Verstraete pull-hint button); UI falls back safely if omitted
```

Every function returns a fresh `view` snapshot object.

### 2. Canonical Action Names (`src/scene/actions.js`)

| Action string | 3D Object (`hintTarget`) | Meaning |
|---|---|---|
| `SWITCH_OFF` | `switch` | Turn scooter key switch OFF |
| `UNPLUG_CHARGER` | `charger_connector` | Disconnect hidden/live charger cable |
| `UNPLUG_BATTERY` | `battery_connector` | Disconnect main 54V battery plug |
| `FIT_LOCK` | `lock` | Place lockout cover over unplugged battery connector |
| `CHECK_LOCK` | `lock` | Tug/verify lockout latch is physically closed |
| `CLOSE_LOCK` | `lock` | Close a lockout latch detected as open, then verify with `CHECK_LOCK` |
| `CHECK_KNOWN_SOURCE` | `known_source` | Probe known 54V live source (Live-Dead-Live before & after) |
| `REPLACE_METER` | `meter` | Replace a meter detected as faulty, then repeat Live-Dead-Live |
| `TEST_WORK_POINT` | `work_point` | Probe controller work-point terminals |
| `DECLARE_SAFE` | `DECLARE_SAFE` | Trainee declares system safe to work |

### 3. `view` Snapshot Shape

```js
{
  mode: 'practice' | 'test',
  trap: 'none' | 'charger' | 'faulty_meter' | 'open_lock',
  // Physical state rendered by 3D scene:
  switchOff: boolean,
  batteryUnplugged: boolean,
  chargerConnected: boolean,
  lockFitted: boolean,
  lockClosed: boolean,
  needsLockClose: boolean,        // open lock detected and awaiting closure
  needsMeterReplacement: boolean, // faulty meter detected and awaiting replacement
  selectedTrap: string,           // original selection, including 'random'
  provenBefore: boolean,
  testedWork: boolean,
  provenAfter: boolean,
  // Multimeter:
  voltage: number | null,         // e.g. 54, 0, or null before first probe
  meterReading: string,           // '---', '54.0 V', '0.0 V'
  // Adaptive hints (must stay 0 / null / '' in 'test' mode):
  hintLevel: 0 | 1 | 2 | 3,       // 0=none, 1=outline/spotlight, 2=+3D arrow, 3=+text hint
  hintTarget: string | null,      // matches object key in table above or 'DECLARE_SAFE'
  hintText: string,
  expectedAction: string | null,  // next expected action from ACTIONS
  // Feedback & results:
  message: string,
  wrongActions: number,
  elapsedSeconds: number,
  done: boolean,
  verdict: 'SAFE' | 'NOT_SAFE' | null,
  grade: 'Ready for supervised hands-on' | 'Supervised' | 'Needs practice' | null,
  reasons: string[],              // plain-English list of failed conditions
  report: {
    mode: string,
    trap: string,
    verdict: string,
    grade: string,
    reasons: string[],
    elapsedSeconds: number,
    wrongActions: number,
    usedHints: boolean,
    log: Array<{ time: number, action: string, ok: boolean, expectedAction?: string, message: string }>
  } | null
}
```

## Coding & Verification Rules

- Keep changes minimal and modular (no backend server required in production, no unapproved paid APIs). Static TTS/GLB assets stay under `public/` with attribution in `public/models/LICENSE.txt`.
- Never tint whole target hardware green/red for hints (preserve Verstraete non-tinting scaffolds).
- Keep `@dimforge/rapier3d-compat` async initialization non-blocking (`physics.js`) and `loadHeroScooter` fallback safe (`olaScooter.js`) so headless/Vitest runs never fail.
- Keep `vite.config.js` `base: '/safestate/'` intact for GitHub Pages (with dev-only `sarvamTtsProxy` when `SARVAM_API_KEY` is set).
- Run `npx vitest run` (currently 6 test files / 19 tests under `tests/`) and `npm run build` after any change before merging into `main`.
