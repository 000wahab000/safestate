# SafeState Phases & Team Integration Guide

Aligned with `SafeState_Session_Workbook.pdf`, `SafeState_Build_Plan.pdf`, and Realms 2.0 **IND-03** (*Adaptive XR-Based Workforce Training and Competency Assessment System*).

---

## Phase Overview

| Session | Person A (`src/logic`, `tests`, branch `logic`) | Person B (`src/scene`, `src/ui`, branch `scene`) | Sync Check at End of Session |
|---|---|---|---|
| **S0 (45m)** | Clone repo, `npm install`, agree action & object names | Create repo, scaffold Vite + Three.js + Vitest, push `main` | Both run `npm run dev` and see workbench |
| **S1** | `src/logic/state.js`: `startRound(mode, trap)` & `doAction(name)` | `src/scene/workbench.js`: EV scooter bay, routed cables, 8 labeled objects, multi-POV camera | Names & actions match `src/scene/actions.js` |
| **S2** | `src/logic/rules.js` + 4 Vitest tests (`SAFE` / `NOT_SAFE` + `DECLARE_SAFE` reasons) | `src/scene/fakeLogic.js`, raycaster picking, animated probes, spark consequences | A's tests pass; B's 3D clicks trigger animations |
| **S3** | `faulty_meter` & `open_lock` traps + `hints.js` (`8s/14s/20s`, Test=no hints) | Diegetic HUD, Push+Pull scaffolding, VRTSS Competency Report, swap `fakeLogic.js` -> `src/logic` | Full round works end-to-end with real logic |
| **S4** | `report.js` (`log`, `verdict`, `grade`, `reasons`, JSON download) + bug hunt | Set `base: '/safestate/'`, deploy via `.github/workflows/deploy.yml`, send screenshots to C & D | Live GitHub Pages demo works in fresh browser |
| **S5** | 5 clean retry/reset passes with external tester; freeze logic | Record **90s charger-trap backup video** first; add WebXR `immersive-ar` on separate branch | Frozen desktop + backup video (+ Quest test if available) |
| **S6** | Verify PPT claims match real demo; pass architecture/rules to C & D | Final readability check, screenshots + video link to D, freeze public release | Submitted before deadline |

---

## Exact Connection Steps for Person A (Session 3)

1. **Pull latest `main`** (which contains `AGENTS.md`, `src/scene/`, `src/ui/`, and `src/scene/actions.js`).
2. **Create your branch:** `git checkout -b logic`.
3. **Import `ACTIONS`** directly from `../scene/actions.js` so action strings can never drift.
4. **Build `src/logic/index.js`** exporting `startRound`, `doAction`, `tick`, and optionally `requestHint`, returning the `view` object defined in `AGENTS.md`.
   - **Important for `open_lock` trap:** When `lockFitted === true` and `trap === 'open_lock'`, `lockClosed` starts `false` until `CHECK_LOCK` explicitly catches/latches it (or a coworker event re-opens/reconnects before testing—reflect that via `batteryUnplugged: false` and `lockClosed: false` in `view` so the 3D scene immediately shows the plug pushed back in!).
   - **Important for `faulty_meter` trap:** `CHECK_KNOWN_SOURCE` returns `0.0 V` (or wrong voltage) so a careful trainee notices the meter is dead before trusting `TEST_WORK_POINT`.
   - **Important for VRTSS Competency Report:** Always populate `report.log` with `{ time, action, ok, expectedAction, message }`. Person B's `src/ui/assessment.js` automatically calculates the Li et al. (2025) VRTSS score and 4 competency bars from `report.log`.
5. **Swap the 1 import line in `src/main.js`:**
   ```js
   // Change from:
   import { startRound, doAction, tick, requestHint } from './scene/fakeLogic.js';
   // To:
   import { startRound, doAction, tick, requestHint } from './logic/index.js';
   ```
   And add `<option value="faulty_meter">Trap: Faulty Meter</option>`, `<option value="open_lock">Trap: Open Lock</option>`, and `<option value="random">Random Trap</option>` in `src/ui/hud.js`.
6. **Verify:** Run `npx vitest run` and `npm run build`, then merge `logic` into `main` together with Person B.
