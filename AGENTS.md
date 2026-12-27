# AGENTS.md — SafeState (Realms 2.0, IND-03)

SafeState is an adaptive XR/3D training and competency assessment web app for electric two-wheeler battery isolation (`Vite` + `Vanilla JS` + `Three.js` + `Vitest`, zero backend).

## Team Ownership & Branches

- **Person A (`src/logic/`, `tests/`, branch `logic`)** — Owns all state transitions, safety rules, traps (`charger`, `faulty_meter`, `open_lock`), Practice/Test hint timing, and action logging. **Never writes 3D/DOM code.**
- **Person B (`src/scene/`, `src/ui/`, branch `scene`)** — Owns the Three.js scooter workbench, animations, audio, WebXR `immersive-ar`, HUD, VRTSS competency report UI, and GitHub Pages config. **Never decides safety verdicts.**
- **Integration point:** Merge `logic` and `scene` into `main` at each session sync point.

## Shared Logic <-> Scene Contract (Do Not Break)

Person B reads ONLY from the `view` object returned by Person A's logic module. Currently `src/main.js` imports `src/scene/fakeLogic.js`; at **Session 3**, Person A swaps that **single import line** in `src/main.js` to `./logic/index.js`.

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

- Keep changes minimal and modular (no backend, no external paid APIs, no unnecessary dependencies).
- Keep `vite.config.js` `base: '/safestate/'` intact for GitHub Pages.
- Run `npx vitest run` and `npm run build` after any change before merging into `main`.
