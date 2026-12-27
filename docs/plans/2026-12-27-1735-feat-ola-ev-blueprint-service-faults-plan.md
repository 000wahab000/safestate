---
title: "Ola EV True-Scale Blueprint, Model Lineup & Service Fault Bay"
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
date: 2026-12-27
branch: scene
owner: Person B (Scene & UI)
---

# Ola EV True-Scale Blueprint, Model Lineup & Service Fault Bay

## Goal Capsule

- **Objective:** Upgrade SafeState's procedural 3D Ola EV scooter to true 1:1 Ola S1 blueprint geometry (`1899 x 850 x 1288 mm`, `1359 mm` wheelbase, `160 mm` clearance, `791 mm` seat height, contoured banana battery cradle, integrated MCU/DC-DC/harness cutaway), expose an interactive **Model & Blueprint Inspector** covering every Ola EV model (on-sale vs discontinued), and surface verified non-overheating manufacturing and servicing faults from field reports so trainees see why LOTO + Live-Dead-Live isolation prevents shock and MOSFET arc-flash during repair.
- **Means:** Add a zero-dependency data catalog `src/scene/olaModels.js`, upgrade `src/scene/olaScooter.js` with true-scale variant assemblies (`S1 Pro Gen 3`, `S1 Pro Gen 2`, `S1 Air / X Hub`) and a toggleable **Blueprint X-Ray Cutaway** mode, wire camera/highlight hooks in `src/scene/workbench.js` and `src/main.js`, and expose a compact collapsible drawer in `src/ui/hud.js`.
- **Authority:** `AGENTS.md` shared contract (`startRound`, `doAction`, `tick`, `requestHint`, `ACTIONS`) remains untouched so Person A's `src/logic/index.js` drop-in works cleanly.
- **Stop Conditions:** All unit tests (`npx vitest run`) and production bundle (`npm run build`) pass with zero changes to `vite.config.js` `base: '/safestate/'`.

## Product Contract

### Requirements
- **R1 (True Blueprint Proportions):** `olaScooter.js` must model the Ola S1 platform using real CAD/spec dimensions (`1.899 m` length, `1.359 m` wheelbase = axles at `-0.68 m` and `+0.68 m`, `0.16 m` clearance over the lift deck, `0.791 m` seat height, `34 L` rear bay, curved floorboard "banana" battery pack, DC-DC step-down converter, CAN/LIN & phase wiring harness, and variant powertrain).
- **R2 (Active & Discontinued Ola Lineup):** `olaModels.js` must classify all Ola Electric EV models (`S1 Gen 1`, `S1 Pro Gen 1/2`, `Gig / Gig+` discontinued/shelved vs `S1 Z / Z+`, `S1 Air`, `S1 X / X+ Gen 3`, `S1 Pro / Pro+ Gen 3`, `S1 Pro Sport Gen 3`, `Roadster X / X+ / Roadster / Pro` currently sold) with verified chassis, battery, and motor specs.
- **R3 (Blueprint X-Ray Cutaway):** Users can toggle a live Blueprint X-Ray view (translucent body shell + cyan technical CAD wireframe/dimension lines) to inspect internal HV harness routing, curved banana battery pack, DC-DC converter, and MCU/transmission components inside the scooter.
- **R4 (Real-World Non-Overheating Service Faults):** Users can inspect verified field/manufacturing faults (MCU overcurrent/Park-mode lockout, DC-DC & wiring harness pinch/moisture short, charger gun/port thermal & backfeed fault, BMS contactor lockout, Gen 1 single-fork shear & Gen 1/2 belt snap) mapped directly to 3D parts and isolation steps.
- **R5 (Zero Contract Breakage):** Preserve all 8 `ACTIONS` keys, `view` snapshot reading, and WebXR compatibility.

### Scope Boundaries
- **In scope:** `src/scene/olaModels.js`, `src/scene/olaScooter.js`, `src/scene/workbench.js`, `src/ui/hud.js`, `src/style.css`, `src/main.js`, `tests/olaModels.test.js`.
- **Out of scope:** Modifying `src/logic/`, adding paid assets or external `.glb` downloads, introducing physics simulation dependencies, or altering safety verdict computation.

## Planning Contract

- **KTD-1 (Data Separation):** Store verified specs and faults in `src/scene/olaModels.js` as frozen constants so UI, 3D variant builder, and Vitest assertions consume one source of truth.
- **KTD-2 (Cutaway Implementation):** Reuse Three.js `EdgesGeometry` + translucent `MeshPhysicalMaterial`/`MeshStandardMaterial` opacity swaps in `olaScooter.js` instead of duplicating meshes, toggled cleanly via `setBlueprintMode(bool)`.
- **KTD-3 (Non-Intrusive HUD):** Keep the default SafeState training HUD clean; house the model switcher, blueprint table, and fault cards in a collapsible `"Specs & Faults"` panel (`hidden` by default) plus one `"Blueprint"` toggle button in the top bar.

## Implementation Units

- **U1 (`src/scene/olaModels.js`, `tests/olaModels.test.js`):** Define `OLA_MODELS`, `OLA_S1_BLUEPRINT`, and `OLA_SERVICE_FAULTS` with schema validation tests.
- **U2 (`src/scene/olaScooter.js`):** Refactor proportions to `1.899 m` length / `1.359 m` wheelbase / `0.16 m` clearance / `0.791 m` seat height; add curved banana pack cradle, DC-DC converter block, dual vs single front fork + mid-drive belt/chain vs hub motor toggle (`setVariant`), and `setBlueprintMode(enabled)` cutaway wireframe.
- **U3 (`src/scene/workbench.js`, `src/main.js`, `src/ui/hud.js`, `src/style.css`):** Expose `setBlueprintMode`, `setScooterVariant`, and `highlightComponent(key)` in `workbench.js`; add `Blueprint` toggle + `Specs & Faults` slide-over drawer in `hud.js` and `style.css`.

## Verification Contract

- `npx vitest run` — verifies `tests/olaModels.test.js` alongside existing `tests/fakeLogic.test.js`, `tests/voice.test.js`, and `tests/assessment.test.js`.
- `npm run build` — verifies zero Vite bundling errors with `base: '/safestate/'`.

## Definition of Done

- All unit tests and production build succeed after final edits.
- Blueprint dimensions, full Ola EV lineup table, and non-overheating service faults are visible in the interactive drawer and drive live 3D cutaway/variant/highlight state.
