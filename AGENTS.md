# AGENTS.md — SafeState (Realms 2.0, IND-03)

SafeState is an adaptive XR/3D training and competency assessment web app for electric two-wheeler (`Ola S1` platform) 54V battery isolation (`Vite 6` + `Vanilla JS` + `Three.js r174` + `N8AO` + `Rapier3D` + `three-mesh-bvh` + `camera-controls` + `troika-three-text` + `Vitest`, zero backend).

## Team Ownership & Branches

- **Person A (`src/logic/`, `tests/`, branch `logic`)** — Owns all state transitions, safety rules, traps (`charger`, `faulty_meter`, `open_lock`, `random`), Practice/Test hint timing (`8s`/`14s`/`20s`), and action logging. **Never writes 3D/DOM code.**
- **Person B (`src/scene/`, `src/ui/`, branch `scene`)** — Owns the Three.js EV hangar bay, true-scale Ola S1 scooter, Rapier3D gravity/physics, camera/BVH picking, audio/voice coach, WebXR `immersive-ar`, HUD, VRTSS competency report UI, and GitHub Pages deploy config. **Never decides safety verdicts.**
- **Person C & D** — Research/domain validation and architecture/slides/video (see [docs/PHASES.md](docs/PHASES.md)).
- **Integration point:** Merge `logic` and `scene` into `main` at each session sync point. GitHub Actions (`.github/workflows/deploy.yml`) auto-deploys `main` to `https://000wahab000.github.io/safestate/`.

## Scene, Physics & Ola Architecture (`src/scene/`, `src/ui/`)

| File | Responsibility |
|---|---|
| `src/main.js` | Boots `createWorkbench` + `createHud`, ticks `tick(1)` every 1000ms, applies Verstraete cross-round mastery fading (`getMasteredSteps`), triggers Web Speech announcements. |
| `src/scene/workbench.js` | WebGL2 + WebXR `immersive-ar` controller (`ARButton`, XR rays, `spatialBoard`), `RoomEnvironment` PMREM IBL, `EffectComposer` + `N8AOPass` + `OutputPass` (4x MSAA, adaptive FPS fallback), `CameraControls` presets/fault focus, `three-mesh-bvh` `acceleratedRaycast`, Verstraete non-tinting scaffolds (`hintRing`, `hintSpot`, `hintArrow`, `hoverRing`), probe animation, and arc-flash sparks. |
| `src/scene/hangar.js` | `buildHangarAndLift` — EV service hangar bay, epoxy floor markings, roll-up shutter, `troika-three-text` SDF signage (`EV SERVICE HANGAR / 54V ISOLATION BAY` & lift spec text), red hydraulic scissor lift (`deckY = 0.52`), rolling ESD diagnostic cart (`top y = 0.774`). |
| `src/scene/olaScooter.js` | `buildOlaScooter` — 1:1 true-scale Ola S1 procedural scooter (`1899 x 850 x 1288 mm`, `1359 mm` wheelbase, `160 mm` clearance, `791 mm` seat height), tubular Etergo cradle, open floorboard 54V pack bay & hinged seat, 12V DC-DC converter, CAN/LIN & HV conduits, variant switching (`gen3` \| `gen2` \| `gen1` \| `hub`), and toggleable Blueprint X-Ray cutaway + dimension tags. |
| `src/scene/olaModels.js` | Verified catalog (`OLA_S1_BLUEPRINT`, `OLA_MODELS` active vs discontinued/shelved lineup, `OLA_SERVICE_FAULTS` 5 non-overheating manufacturing/service faults mapped to 3D `componentKey` targets). |
| `src/scene/physics.js` | `createPhysicsWorld` (`@dimforge/rapier3d-compat`, `-9.81 m/s^2` gravity) — static floor/lift/cart colliders, dynamic rigid bodies (`lock`, `meter`, `redProbe`, `blackProbe`, `wrench`, `driver`), kinematic overrides when lock is fitted or probes animate, `triggerGravityDrop`, and conductive-wrench arc-flash detection near live `Work Point`. |
| `src/scene/materials.js` | Procedural 512x512 / 1024x512 POT PBR textures (`makeWoodBenchTextures`, `makeEsdMatTexture`, `makeBrushedMetalMap`). |
| `src/scene/audio.js` | Web Audio API procedural sound synthesis (`playClick`, `playLockClack`, `playMeterBeep`, `playSparkZap`). |
| `src/scene/voice.js` | Web Speech API voice coach (`announceTransition`, `buildVoiceLine`, `setVoiceEnabled`). |
| `src/ui/hud.js` | Low-clutter glass HUD, `Practice/Test` & trap selectors, camera POVs, `Blueprint` cutaway toggle, `Drop Tools` gravity button, collapsible `Ola Models & Faults` drawer, Push/Pull hint controls, and 2-tab Verdict / Instructor Competency modal with JSON download. |
| `src/ui/assessment.js` | Li et al. (2025) `VRTSS = 0.3*X + 0.2*Y + sqrt(0.25*X*Y)` scorer, 4 skill breakdown bars, Verstraete failure classifier (`Object Failure` \| `Target Failure` \| `Action Failure`), `localStorage` mastery & history (`safestate_mastery_v1`, `safestate_history_v1`). |
| `src/scene/fakeLogic.js` | Temporary stub for Person B (`charger` and `none` traps) until Person A merges `src/logic/index.js`. |

## Shared Logic <-> Scene Contract (Do Not Break)

Person B reads ONLY from the `view` object returned by Person A's logic module. Currently `src/main.js` imports `./scene/fakeLogic.js`; at **Session 3**, Person A swaps that **single import line** in `src/main.js` to `./logic/index.js` and adds `faulty_meter`, `open_lock`, and `random` `<option>` values inside `#trap-select` in `src/ui/hud.js`.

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
| `CHECK_KNOWN_SOURCE` | `known_source` | Probe known 54V live source (Live-Dead-Live before & after) |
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

- Keep changes minimal and modular (no backend, no external paid APIs, no external `.glb` downloads).
- Never tint whole target hardware green/red for hints (preserve Verstraete non-tinting scaffolds).
- Keep `@dimforge/rapier3d-compat` async initialization non-blocking so `createWorkbench` stays synchronous and Vitest/headless runs remain safe.
- Keep `vite.config.js` `base: '/safestate/'` intact for GitHub Pages.
- Run `npx vitest run` (currently 5 test files / 12 tests under `tests/`) and `npm run build` after any change before merging into `main`.
