---
title: SafeState Person B Research-Backed Upgrade - Plan
type: feat
date: 2026-12-27
topic: safestate-person-b-research-upgrade
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# SafeState Person B Research-Backed Upgrade - Plan

## Goal Capsule

- **Objective:** Upgrade SafeState's Person B slice (`src/scene/`, `src/ui/`) from basic boxes and a static sidebar into a Realms 2.0 IND-03 Adaptive XR training and competency assessment simulator with realistic EV scooter context, physical consequences, Verstraete-compliant adaptive scaffolding, VRTSS competency reporting, and optional WebXR `immersive-ar`.
- **Means:** Three.js procedural scooter chassis + routed `TubeGeometry` cables + animated probes + spark particle bursts + Web Audio synth + non-tinting outline/spotlight/arrow scaffolds + push/pull adaptation + `localStorage` mastery fading + VRTSS competency report + non-breaking WebXR `ARButton` + `AGENTS.md` / `docs/PHASES.md` (`KTD1`–`KTD5`).
- **Authority:** `SafeState_Session_Workbook.pdf`, `SafeState_Build_Plan.pdf`, and `AGENTS.md` contract.
- **Stop conditions:** `npx vitest run` (including VRTSS/mastery tests) and `npm run build` pass, desktop mode works cleanly, and `AGENTS.md` + `docs/PHASES.md` document Person A's exact integration steps.

---

## Product Contract

### Summary

Transform the SafeState 3D workbench and UI into a credible adaptive XR safety trainer modeled on AutoVRse consequence-based learning and peer-reviewed adaptive XR literature (Verstraete et al. 2025, Huang et al. 2021, Daling et al. 2023, Li et al. 2025, PMC12331925), while preserving 100% of Person A's `src/logic` contract.

### Problem Frame

The initial primitive-box MVP lacked visual workshop realism, electrical failure consequences, true adaptive scaffolding (push + pull + cross-round fading), low-clutter diegetic UI, instructor competency metrics (VRTSS), and WebXR passthrough readiness required for Realms 2.0 IND-03.

### Requirements

**Workshop Realism & Consequence Feedback**
- R1. Render an EV scooter rear/floorboard chassis on an insulated workbench mat with routed orange HV cables and blue charger cable (`TubeGeometry`), detailed key switch, Anderson battery plug, lockout hasp/padlock, and multimeter with animated red/black test probes that move onto terminals when probing.
- R2. Trigger an electrical arc-flash spark particle burst, red screen vignette, camera jolt, and synthesized Web Audio sound effects on unsafe `DECLARE_SAFE` failure or unexpected live terminal voltage, while keeping zero external asset dependencies.

**Research-Backed Adaptive Scaffolding & Low-Clutter UI**
- R3. Replace whole-object green/red recoloring with non-tinting ring outlines, an overhead spotlight cone, and directional 3D arrows (Verstraete et al. 2025; Huang et al. 2021) so trainees retain real component color recognition.
- R4. Support both Push (timed 8s/14s/20s) and Pull ("Need Hint" button) scaffolding, diagnose Object/Target/Action failures from hover-dwell and wrong clicks, display an Active Support Pill, and fade mastered-step hints across rounds in `localStorage`.
- R5. Replace the cluttered 8-button sidebar with a slim top bar (with 3 POV camera presets per Li et al. 2025), hover tooltip, and compact bottom dock (Daling et al. 2023), keeping an optional quick-actions drawer for accessibility.

**IND-03 Competency Report, WebXR, & Team Docs**
- R6. Compute the Li et al. (2025) VRTSS score (`0.3X + 0.2Y + sqrt(0.25XY)`), 4 sub-competency bars, and attempt-over-attempt delta in an Instructor Competency Report tab alongside the Trainee Verdict, `Download JSON`, and `Retry`.
- R7. Add non-breaking WebXR `immersive-ar` (`ARButton` + controller ray lines + `setFromXRController` + 3D spatial status canvas) that never breaks desktop OrbitControls/mouse picking.
- R8. Provide `AGENTS.md` and `docs/PHASES.md` so Person A can plug in `src/logic/index.js` without guesswork.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Pure assessment helper (`src/ui/assessment.js`)** — Compute VRTSS, 4 competency domains, failure classification, and `localStorage` mastery fading strictly from `view` and `report.log` so Person B never duplicates Person A's safety rules.
- KTD2. **Procedural Web Audio (`src/scene/audio.js`)** — Synthesize switch click, lock clack, multimeter beep, and arc-flash zap with `AudioContext` oscillators/noise so zero `.mp3` files can 404 on GitHub Pages `/safestate/`.
- KTD3. **Non-tinting 3D scaffolds** — Keep true material colors on all 8 parts; indicate `hintTarget` using a pulsing ground/halo torus ring, overhead spotlight, and directional arrow mesh.
- KTD4. **Non-breaking WebXR layer** — Enable `renderer.xr.enabled = true`, mount `ARButton` cleanly, and gate `OrbitControls` + mouse picking when `renderer.xr.isPresenting` is false, switching to controller `selectstart` + `raycaster.setFromXRController` inside XR.
- KTD5. **Team alignment docs (`AGENTS.md`, `docs/PHASES.md`)** — Pin the shared `ACTIONS` and `view` schema in one place for Person A.

---

## Implementation Units

### U1. Team alignment docs & contract polish
- **Goal:** Write `AGENTS.md` and `docs/PHASES.md`, and add `expectedAction` + `requestHint()` to `src/scene/fakeLogic.js`.
- **Files:** `AGENTS.md`, `docs/PHASES.md`, `src/scene/actions.js`, `src/scene/fakeLogic.js`, `tests/fakeLogic.test.js`
- **Verification:** `npx vitest run` passes updated `fakeLogic` tests.

### U2. VRTSS competency & adaptive mastery module
- **Goal:** Implement `src/ui/assessment.js` with VRTSS formula, 4 competency scores, failure-type diagnosis, and `localStorage` mastery/history persistence.
- **Files:** `src/ui/assessment.js`, `tests/assessment.test.js`
- **Test scenarios:**
  - Perfect ordered sequence yields `vrtss === 1` (`100%`) and 100% on all 4 competencies.
  - Out-of-order / wrong actions drop `X` and `Y` accurately and stay bounded `[0, 1]`.
  - Round mastery storage fades starting hint threshold/level on mastered steps in subsequent rounds.
- **Verification:** `npx vitest run` passes all assessment tests.

### U3. Upgraded 3D EV scooter workbench, probes, sparks, audio, & WebXR
- **Goal:** Upgrade `src/scene/workbench.js` and add `src/scene/audio.js` with scooter frame, routed cables, animated probes, arc-flash spark particles, non-tinting Verstraete scaffolds, 3 POV camera presets, spatial 3D status board, and `immersive-ar` WebXR controller rays.
- **Files:** `src/scene/audio.js`, `src/scene/workbench.js`
- **Verification:** `npm run build` succeeds and desktop + XR paths remain isolated and error-free.

### U4. Diegetic low-clutter HUD, Instructor Competency Report, & `main.js` wiring
- **Goal:** Redesign `src/ui/hud.js`, `src/style.css`, and `src/main.js` for minimal HUD clutter, hover tooltip, Push+Pull hint controls, Active Support Pill, hazard vignette, and Trainee Verdict + Instructor Competency Report modal.
- **Files:** `src/ui/hud.js`, `src/style.css`, `src/main.js`
- **Verification:** `npx vitest run` and `npm run build` succeed cleanly.

---

## Verification Contract

| Check | Command | Expected outcome |
|---|---|---|
| Unit & contract tests | `npx vitest run` | All `fakeLogic` and `assessment` tests pass |
| Production bundle | `npm run build` | Clean Vite build into `dist/` with `/safestate/` base |
