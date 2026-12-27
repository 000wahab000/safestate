---
title: SafeState Person B 3D Workbench and Interface - Plan
type: feat
date: 2026-12-27
topic: safestate-person-b-scene-ui
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# SafeState Person B 3D Workbench and Interface - Plan

## Goal Capsule

- **Objective:** Deliver a browser-runnable desktop 3D scooter battery isolation workbench and training UI for Person B (sessions B-S1 through B-S4), ready for GitHub Pages deployment and a 1-line swap to Person A's `src/logic` at Session 3.
- **Means:** Vanilla JavaScript, Vite (`base: '/safestate/'`), Three.js primitive geometry with canvas labels, raycaster picking, HTML/CSS HUD panels, and a minimal playable `src/scene/fakeLogic.js` stub (KTD1, KTD2).
- **Authority:** `Product Contract` owns scope and behavior; `Planning Contract` owns module boundaries and interface shape; `Implementation Units` are atomic execution packets for `ce-work`.
- **Execution profile:** Build with `ponytail` discipline (minimal code, zero speculative abstractions, no external 3D asset files).
- **Stop conditions:** All B-S1 through B-S4 files built, `npm run build` succeeds with `/safestate/` base, and `fakeLogic.js` contract tests pass in Vitest.
- **Tail ownership:** Local verification only (no remote GitHub push without user action).

---

## Product Contract

### Summary

SafeState's Person B slice renders a 3D scooter battery workbench in Three.js, captures mouse clicks on named interactive objects and action buttons, displays meter readings, timed hints, and pass/fail results from a read-only `view` state, and ships a GitHub Actions workflow for GitHub Pages.

### Problem Frame

Person A (`src/logic`) and Person B (`src/scene`, `src/ui`) build in parallel across a 3-day schedule (`SafeState_Session_Workbook.pdf`). Person B must never compute safety verdicts, yet needs a runnable workbench, clickable animations, UI panels, and a live deployable link for screenshots and the 90-second charger-trap demo before Session 3 integration.

### Key Decisions

- **Sensible contract defaults over waiting for a separate Demo Handbook** — Define clean action names and view fields aligned with `SafeState_Build_Plan.pdf` so development starts immediately and Person A has an explicit target contract. Governs R1, R3, R4. (session-settled: user-directed — chosen over waiting for handbook or cloning existing repo: keeps Session 0 unblocked in an empty workspace)
- **Desktop B-S1 through B-S4 before WebXR B-S5** — Ship and stabilize desktop scene, clicking, UI, and GitHub Pages first, matching the Build Plan's cut order. Governs R1, R2, R5, R6. (session-settled: user-directed — chosen over adding WebXR now or stopping at B-S2: delivers complete demoable desktop slice)
- **Minimal playable `fakeLogic.js` over static toggles or full 3-trap mock** — Support a happy path, charger-trap failure and retry, and 8s/14s/20s hint progression without duplicating Person A's full `rules.js` engine. Governs R3, R4. (session-settled: user-directed — chosen over ultra-minimal stub or full 3-trap simulation: enables screenshots and 90s demo while respecting ponytail)

### Requirements

**3D Workbench and Visual Feedback (B-S1, B-S2)**
- R1. The Three.js scene renders a lit workbench floor and table (`bench`) with clearly distinct, labeled primitive shapes for `battery`, `switch`, `battery_connector`, `charger_connector`, `lock`, `meter`, `known_source`, and `work_point`.
- R2. Mouse raycasting detects clicks on interactive 3D objects, forwards the mapped action to `doAction`, and animates/updates visible 3D state from `view` (switch turns off, battery/charger connectors unplug away from sockets, lock appears and closes, hint highlight and 3D arrow target `view.hintTarget`).

**Logic Boundary and Training Interface (B-S2, B-S3)**
- R3. Person B code never computes safety rules; all UI and 3D updates read strictly from the `view` object returned by `startRound(mode, trap)`, `doAction(name)`, and `tick(seconds)` in `src/scene/fakeLogic.js`.
- R4. HTML/CSS panels provide Practice/Test mode selection (plus optional trap selector for demoing Charger Connected), action shortcut buttons matching the 3D objects, live meter reading, status message area, `Safe to work` (`DECLARE_SAFE`) button, hint text banner, and an end-of-round result overlay with verdict, reasons, JSON download, and `Retry`.

**Hosting and Verification (B-S4)**
- R5. Vite is configured with `base: '/safestate/'` and a GitHub Actions workflow builds and deploys `dist/` to GitHub Pages.
- R6. Automated Vitest checks verify `fakeLogic.js` handles the happy path (`SAFE`), charger-trap failure (`NOT_SAFE`), retry reset, and Test-mode hint suppression (`hintLevel === 0`).

### Scope Boundaries

- **Deferred for later:** B-S5 WebXR `immersive-ar` and controller ray picking on a separate branch; optional CC0 3D models.
- **Outside Person B's ownership:** Person A's `src/logic/` (`state.js`, `rules.js`, `hints.js`, `report.js`) and `tests/` rules suite.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Single logic adapter import in `src/main.js`** — `src/main.js` imports `{ startRound, doAction, tick }` from `./scene/fakeLogic.js` and passes the returned `view` into both `scene.js` and `hud.js`. Swapping to Person A's `src/logic` at Session 3 requires changing one import line.
- KTD2. **Canvas-textured 3D labels over DOM-projected markers** — Render crisp text labels on `THREE.Sprite` canvas textures positioned above each workbench object so labels stay inside the WebGL canvas with zero DOM layout drift on resize.
- KTD3. **One shared action map for 3D objects and HUD buttons** — Map clickable meshes (`userData.action`) and UI buttons through the same action constants (`SWITCH_OFF`, `UNPLUG_BATTERY`, `UNPLUG_CHARGER`, `FIT_LOCK`, `CHECK_LOCK`, `CHECK_KNOWN_SOURCE`, `TEST_WORK_POINT`, `DECLARE_SAFE`) so mouse clicks and button clicks behave identically.

### High-Level Technical Design

```mermaid
flowchart LR
  User["Mouse / HUD Click"] --> Input["raycaster + HUD buttons"]
  Timer["1s interval"] --> Logic["fakeLogic.js (swap to src/logic at S3)"]
  Input -->|"doAction(name)"| Logic
  Logic -->|"view snapshot"| Scene["src/scene/workbench.js"]
  Logic -->|"view snapshot"| HUD["src/ui/hud.js"]
```

### Output Structure

```text
package.json
vite.config.js
index.html
.github/workflows/deploy.yml
src/
  main.js
  style.css
  scene/
    fakeLogic.js
    workbench.js
  ui/
    hud.js
tests/
  fakeLogic.test.js
```

---

## Implementation Units

### U1. Project scaffold and Vite GitHub Pages config

- **Goal:** Initialize the Vite Vanilla JS project with `three`, `vitest`, `/safestate/` base path, and GitHub Pages Actions workflow.
- **Requirements:** R5
- **Dependencies:** None
- **Files:** `package.json`, `vite.config.js`, `index.html`, `.github/workflows/deploy.yml`
- **Approach:** Configure `vite.config.js` with `base: '/safestate/'`, add `dev`, `build`, `preview`, and `test` scripts, and add a standard `actions/upload-pages-artifact` + `actions/deploy-pages` workflow on push to `main`.
- **Test expectation:** `none -- pure packaging and deployment configuration; verified via npm run build`.
- **Verification:** `npm install` completes cleanly and `npm run build` outputs `dist/` referencing `/safestate/` assets.

### U2. Minimal playable `fakeLogic.js` and contract verification

- **Goal:** Provide Person B's temporary logic stub implementing `startRound(mode, trap)`, `doAction(name)`, and `tick(seconds)` with happy path, charger-connected trap, timed hints in Practice mode, and JSON report export.
- **Requirements:** R3, R6
- **Dependencies:** U1
- **Files:** `src/scene/fakeLogic.js`, `tests/fakeLogic.test.js`
- **Approach:** Track minimal round state (`mode`, `trap`, `switchOff`, `batteryUnplugged`, `chargerConnected`, `lockFitted`, `lockClosed`, `provenBefore`, `testedWork`, `provenAfter`, `wrongActions`, `elapsedSeconds`, `hintLevel`, `done`). In `practice` mode, advance `hintLevel` at 8s, 14s, 20s and on wrong-order actions; in `test` mode, keep `hintLevel = 0`.
- **Test scenarios:**
  - Happy path (`SWITCH_OFF` -> `UNPLUG_BATTERY` -> `FIT_LOCK` -> `CHECK_LOCK` -> `CHECK_KNOWN_SOURCE` -> `TEST_WORK_POINT` -> `CHECK_KNOWN_SOURCE` -> `DECLARE_SAFE`) yields `verdict: 'SAFE'` and `done: true`.
  - Charger trap (`trap: 'charger'`) declared safe without `UNPLUG_CHARGER` yields `verdict: 'NOT_SAFE'` with plain-English reason; unplugging charger then verifying yields `SAFE`.
  - Wrong-order action increments `wrongActions` and bumps hint level in Practice mode, but leaves `hintLevel === 0` in Test mode.
  - `startRound` resets all state cleanly for retry.
- **Verification:** `npx vitest run` passes all scenarios.

### U3. Three.js workbench scene, labels, animations, and raycasting

- **Goal:** Build `src/scene/workbench.js` with the 8 named objects, sprite labels, OrbitControls/camera framing, raycaster click picking, and state-driven visual updates from `view`.
- **Requirements:** R1, R2
- **Dependencies:** U1, U2
- **Files:** `src/scene/workbench.js`
- **Approach:** Build primitive meshes (`BoxGeometry`, `CylinderGeometry`) on a workbench surface with `THREE.Sprite` labels, `OrbitControls` for inspecting the bench without blocking clicks (distinguish click vs drag), raycasting against tagged interactive meshes, animated/interpolated transitions for switch rotation, battery/charger unplug displacement, lock visibility/latch color, plus a pulsing highlight + floating 3D arrow over `view.hintTarget` when `view.hintLevel >= 1` / `>= 2`.
- **Test expectation:** `none -- WebGL rendering and pointer raycasting verified via Vite build and live headless/browser check`.
- **Verification:** All 8 labeled objects are visible, non-overlapping, clickable, and visibly update when `view` changes.

### U4. HTML/CSS training interface and `main.js` wiring

- **Goal:** Build `src/ui/hud.js`, `src/style.css`, and `src/main.js` connecting mode/trap selection, meter readout, message area, action buttons, hint banner, result modal with JSON download and Retry, and the 1-second `tick` loop.
- **Requirements:** R3, R4
- **Dependencies:** U2, U3
- **Files:** `src/ui/hud.js`, `src/style.css`, `src/main.js`, `index.html`
- **Approach:** Render compact, readable overlay panels that never block the center workbench canvas; wire buttons and 3D clicks to the same `handleAction(name)` in `src/main.js`; run a 1-second interval calling `tick(1)` while `!view.done`; render result overlay with `verdict`, `grade`, `reasons`, `Download JSON`, and `Retry`.
- **Test expectation:** `none -- DOM overlay wiring verified via Vite build and browser/DOM smoke check`.
- **Verification:** Full round (Practice + Charger trap fail + Retry + Pass) plays end-to-end with no console errors and readable non-overlapping text.

---

## Verification Contract

| Check | Command | Expected outcome |
|---|---|---|
| Logic contract tests | `npx vitest run` | All tests in `tests/fakeLogic.test.js` pass |
| Production build | `npm run build` | Clean Vite build into `dist/` with `/safestate/` base |
| Static/runtime smoke check | `npm run preview` + headless/DOM check | Page loads with zero runtime errors |

---

## Definition of Done

- All 4 Implementation Units (`U1`–`U4`) created and clean of dead or placeholder code.
- `npx vitest run` and `npm run build` pass after the final edit.
- Code respects `src/scene` and `src/ui` ownership for Person B, leaving `src/logic` untouched for Person A.
