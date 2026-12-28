---
title: Ola Scooter Teardown and Exploded View - Plan
type: feat
date: 2026-12-28
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Ola Scooter Teardown and Exploded View - Plan

## Goal Capsule

- **Objective:** Trainees can see how an Ola S1 comes apart and where its battery, motor, wiring, and electronics are located.
- **Means:** Add a Practice-only inspection mode that separates the existing downloaded scooter mesh and reveals illustrative internal components (KTD1, KTD2).
- **Authority:** Product requirements govern behavior; technical decisions govern implementation within those requirements; `AGENTS.md` governs the shared logic contract and repository constraints.
- **Execution profile:** One pull request from the `scene` branch, preserving the user's existing local work.
- **Stop conditions:** Stop and report if splitting the downloaded mesh visibly damages the assembled scooter or if preserving existing local changes becomes impossible.

---

## Product Contract

### Summary

Keep the downloaded Ola S1 exterior and add an inspection mode with a step-by-step teardown and a Gen 3 exploded view. The inspection mode is available in Practice and does not change battery isolation rules or scoring.

### Problem Frame

Trainees currently see the outside of the Ola scooter. The Blueprint toggle turns the whole downloaded model into a transparent wireframe and does not show internal components, so trainees cannot clearly see how the scooter opens or where its electrical parts sit.

### Key Decisions

- **Provide both inspection views on the existing real scooter.** The user wants both the service sequence and the Gen 3 architecture (session-settled: user-directed — chosen over teardown only, exploded view only, and an exterior redesign: both videos contribute different information). Governs R1, R2, R3.
- **Show the two generations as distinct layouts.** The disassembly video shows an earlier scooter with separate components, while Ola's Gen 3 video shows an integrated platform. Governs R2, R3.
- **Limit inspection to Practice.** This prevents the views from revealing hidden faults during Test. Governs R6.

### Requirements

**Inspection views**

- R1. The assembled scooter remains the downloaded CC BY 4.0 Ola S1, with its original appearance, scale, and placement.
- R2. A step-by-step teardown lifts the seat, removes the under-seat storage and floorboard, removes the front and rear side panels, separates the connectors, and reveals the battery, separate motor and controller, wiring, and frame. Each step has a short explanation, and the user can go forward, go backward, or reassemble.
- R3. A Gen 3 exploded view separates the body panels and reveals the structural battery pack, cylindrical cells and busbars, front and rear aluminum frames, integrated motor, and central compute board. A slider controls separation from assembled to fully exploded.
- R4. Both views label their main components and state that the internal components are illustrative. Each view names the generation it represents.
- R5. Selecting a visible inspection component shows its name and a short description without triggering a training action.

**Integration**

- R6. Inspection is available only in Practice. Starting a Test round or any new round closes inspection and restores the assembled scooter.
- R7. Inspection does not change the logic state, mistakes, hints usage, score, or the existing service-panel progress. Exiting inspection restores the training scene as it was before entry.
- R8. Existing Blueprint, service panels, desktop training actions, and XR training actions continue to work. Blueprint and inspection are mutually exclusive.
- R9. The HUD controls fit desktop and narrow screens. Quest XR users can open, step through, switch, and exit both views from the spatial board.

### Acceptance Examples

- AE1. **Covers R2.** Given an assembled scooter, when the trainee advances the teardown once, the seat lifts and reveals the under-seat storage. Going backward lowers the seat.
- AE2. **Covers R7.** Given a Practice round with one service bolt removed, when the trainee opens the exploded view and exits, the same bolt remains removed and the training state is unchanged.
- AE3. **Covers R6.** Given an active inspection, when the trainee switches to Test, the scooter is restored and inspection controls are hidden.

### Scope Boundaries

- No changes to `src/logic/`, canonical training actions, or the shared `view` contract.
- No replacement of the downloaded exterior with a procedural scooter.
- No factory-accurate CAD or official service manual claim. The teardown is a shortened educational sequence.
- No bundling of video frames or other copyrighted video content.

#### Deferred to Follow-Up Work

- Separate exterior models for each catalog variant.
- A graded disassembly assessment.

### Sources

- Disassembly reference: https://youtu.be/AYtHBYl7e5Y — seat and storage around 2–4 minutes, floorboard and body panels around 4–9 minutes, connectors and motor around 11–17 minutes, battery and frame around 18–23 minutes.
- Ola Electric, The All-New Gen 3 Platform: https://youtu.be/MqUiMGNBfjk — exploded scooter at the start, structural battery and frames at 0:30–1:50, cells at 1:20–1:55, integrated motor around 2:00, central compute around 2:40–3:20.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Split the existing mesh at runtime on first inspection.** `public/models/ola-s1.glb` is one mesh with 62,000 triangles and 99 connected components after welding coincident positions. Several components already correspond to the seat, storage, floorboard, wheels, and handlebars. The largest component spans much of the body, so assign small connected components as wholes and split only large components by triangle centroid in scooter coordinates. Preserve positions, normals, UVs, and materials. Keep the original mesh for normal training and swap to the split meshes only during inspection. This preserves the original file and avoids extra startup cost.
- KTD2. **Build internal components as separate illustrative geometry.** The downloaded asset contains no usable interior. Use existing Three.js geometry and instancing for battery cells, with no new dependency.
- KTD3. **Keep inspection state local to the scene.** A dedicated controller owns the active view, teardown step, explosion amount, and selected component. It reads only `view.mode` and `view.done` from logic. This preserves the shared contract. While inspection is active, the one-second interval in `src/main.js` skips `tick(1)`, pausing elapsed time and idle hints; ticking resumes on exit.
- KTD4. **Temporarily hide overlapping training hardware during inspection.** Save visibility of the battery, connectors, lock, work point, charger, and service panels, hide them while inspecting, and restore each saved value on exit. HUD and XR training actions, hint requests, HUD pickup and drop-tool controls, and fault-focus controls exit inspection before executing. Starting a new round from either the HUD or XR board closes inspection. XR rays check visible spatial-board controls first; remaining canvas and XR selections during inspection only select inspection components. Keyboard pickup is disabled until exit.
- KTD5. **Make Blueprint and inspection mutually exclusive.** Entering inspection saves the current Blueprint state, turns Blueprint off, and synchronizes the HUD toggle. A normal exit restores the saved Blueprint state. Turning Blueprint on exits inspection and leaves Blueprint enabled. Starting a new round closes inspection without restoring the saved Blueprint state. This avoids conflicting material and visibility changes.
- KTD6. **Reset inspection explicitly from the round-start handler.** The current `applyView` reset heuristic misses a reset within the same second when mode and trap are unchanged. `handleStartRound` in `src/main.js` will explicitly close inspection, and `applyView` will also close it on Test mode.
- KTD7. **Build on the user's uncommitted service-panel work.** Preserve all current local changes in `src/main.js`, `src/scene/workbench.js`, `src/style.css`, `src/ui/hud.js`, `src/scene/servicePanels.js`, and `tests/servicePanels.test.js`. The user confirmed building on these overlapping files when approving the scope.

### High-Level Technical Design

```mermaid
stateDiagram-v2
  [*] --> Training
  Training --> Teardown: Open teardown in Practice
  Training --> Exploded: Open Gen 3 view in Practice
  Teardown --> Exploded: Switch view
  Exploded --> Teardown: Switch view
  Teardown --> Training: Exit or new round
  Exploded --> Training: Exit or new round
  Teardown --> Blueprint: Enable or restore Blueprint
  Exploded --> Blueprint: Enable or restore Blueprint
  Training --> Blueprint: Enable Blueprint
  Blueprint --> Training: Disable Blueprint
  Blueprint --> Teardown: Open teardown
  Blueprint --> Exploded: Open Gen 3 view
```

```mermaid
flowchart LR
  HUD[HUD inspection panel] --> Main[main.js]
  XR[XR spatial board] --> Controller[Inspection controller]
  Main --> Controller
  Controller --> Parts[Split original scooter mesh]
  Controller --> Internals[Illustrative internal components]
  Controller --> HUD
```

### Assumptions

- The inspection camera on desktop moves to a wider side view and restores the previous camera position on exit. XR never moves the user's headset camera.
- Reduced-motion preferences make transitions immediate.

---

## Implementation Units

### U1. Separate the downloaded scooter into movable sections

- **Goal:** Produce removable exterior sections from the existing scooter geometry.
- **Requirements:** R1, R2, R3
- **Dependencies:** None
- **Files:** `src/scene/scooterParts.js` (new), `src/scene/olaScooter.js`, `tests/scooterInspection.test.js` (new)
- **Approach:** Create a lazy splitter that classifies connected components and large-component triangles into seat, under-seat storage, floorboard, front apron, rear side panels, handlebars, wheels, and remaining body. Keep each section in a pivot group centered on its bounds so rotation and translation look natural. Reuse original materials so Blueprint continues to affect all scooter materials. Expose a common inspection interface from both `loadHeroScooter` and `buildOlaScooter`; for the procedural fallback, group existing named parts where practical and otherwise hide the fallback body during inspection while showing internal components.
- **Execution note:** Check the split visually in the browser before building detailed internals.
- **Patterns to follow:** `loadHeroScooter` in `src/scene/olaScooter.js`; the model is rotated -90 degrees around Y and placed at (-0.12, 0.52, -0.22).
- **Test scenarios:**
  - Splitting a synthetic indexed mesh preserves every triangle, UV, and normal exactly once.
  - Coincident vertices split across UV seams are treated as one connected component.
  - The actual `ola-s1.glb` geometry, parsed without textures, yields non-empty seat, floorboard, front, rear, and wheel groups.
  - With all sections at their base transforms, their combined bounds match the original mesh.
  - A non-indexed geometry or unsupported input leaves the original mesh usable.
- **Verification:** The assembled split model is visually indistinguishable from the original, and each removed section looks like a coherent part.

### U2. Build teardown and Gen 3 inspection scenes

- **Goal:** Animate both inspection views and their internal components.
- **Requirements:** R2, R3, R4, R5
- **Dependencies:** U1
- **Files:** `src/scene/scooterInspection.js` (new), `src/scene/scooterInternals.js` (new), `tests/scooterInspection.test.js`
- **Approach:**
  1. Teardown steps: assembled; lift seat; remove storage; remove floorboard; remove front and rear panels; disconnect illustrative connectors; separate battery and motor to expose the frame.
  2. Gen 3 view: separate body panels outward and upward, then separate the battery enclosure layers, cells, busbars, front and rear frames, motor, and compute board.
  3. Animate from current transforms toward targets so interruptions do not jump. Clamp teardown steps and slider values.
  4. Create labels lazily and allow headless construction without a DOM canvas by skipping sprite textures when `document` is undefined. Limit visible labels to the current step's components.
  5. Keep separated parts above the lift and clear of the nearby diagnostic cart as far as practical.
- **Patterns to follow:** Animation and reset behavior in `src/scene/servicePanels.js`; labels in `src/scene/olaScooter.js`.
- **Test scenarios:**
  - Advancing through every teardown step reveals the expected components and ends at the final step without overflowing.
  - Going backward from the first step stays assembled.
  - Setting the explosion slider to 0, 0.5, and 1 produces assembled, intermediate, and fully separated positions; values outside the range are clamped.
  - Switching from a partial teardown to Gen 3 hides earlier-generation internals and shows Gen 3 internals.
  - Exiting mid-animation restores original mesh visibility and resets all section transforms.
  - Repeated entry and exit do not create duplicate meshes.
  - The controller constructs and updates without a DOM.
- **Verification:** Both views are readable from the inspection camera, and components do not float through unrelated parts.

### U3. Integrate inspection with the workbench and XR

- **Goal:** Enter and leave inspection without disrupting training.
- **Requirements:** R5, R6, R7, R8, R9
- **Dependencies:** U2
- **Files:** `src/scene/workbench.js`, `src/scene/servicePanels.js`, `src/main.js`, `tests/scooterInspection.test.js`
- **Approach:** Register inspection meshes once, immediately after the lazy split on first inspection, and route desktop and XR scene picking to inspection only while active. Use a separate inspection raycast list so hidden inspection objects cannot block training picks. Implement KTD4–KTD6. Hide all training hint visuals, including the spotlight, arrow, rings, and HUD hint banner, during inspection and restore them on exit. Add an inspection camera preset and restore the prior desktop locomotion state on exit. Keep the desktop cursor free during inspection: clicking selects the component under the pointer, and dragging looks around without requesting pointer lock. Add XR board controls in the free area of the spatial board, with hit targets disabled when hidden. Opening Gen 3 animates to the fully exploded state; XR previous/next controls adjust Gen 3 separation in fixed increments. During XR inspection, the spatial board shows the view and generation, the illustrative-internals notice, and the selected component's description or current step explanation, restoring the training layout on exit.
- **Patterns to follow:** `resolveAction`, `firstVisibleKey`, `applyView`, and `drawSpatialBoard` in `src/scene/workbench.js`.
- **Test scenarios:**
  - Controller entry is rejected for Test mode and for a completed round.
  - A visibility snapshot restores mixed visible and hidden training objects exactly.
  - Hidden inspection meshes are excluded from picking.
  - Browser: remove one service bolt, enter and exit inspection, and verify the bolt state and training message remain unchanged.
  - Browser: reset a Practice round immediately after entering inspection and verify the scooter is assembled.
- **Verification:** A full Practice isolation round works before and after inspection, including service bolts. XR handlers share the same controller commands.

### U4. Add inspection controls to the HUD

- **Goal:** Give trainees clear controls for both views.
- **Requirements:** R2, R3, R4, R5, R6, R8, R9
- **Dependencies:** U3
- **Files:** `src/ui/hud.js`, `src/style.css`, `src/main.js`, `AGENTS.md`, `public/models/LICENSE.txt`
- **Approach:** Add an Inspect button near the camera controls and a compact panel with Teardown and Gen 3 tabs, previous/next buttons, a Reassemble button for teardown, an explosion slider, a description, and an exit button. Release pointer lock when opening the panel. Synchronize the panel and Blueprint toggle from controller state. Hide the controls in Test mode. Update `AGENTS.md` with the new modules and note the runtime separation and illustrative internals in `public/models/LICENSE.txt`.
- **Patterns to follow:** Existing glass HUD panels and `.hidden` rules in `src/ui/hud.js` and `src/style.css`.
- **Test scenarios:**
  - Browser: open Teardown, advance and reverse, switch to Gen 3, move the slider, select a component, and exit.
  - Browser: enable Blueprint, open inspection, and verify the Blueprint button turns off.
  - Browser: switch to Test during inspection and verify AE3; return to Practice and verify inspection is available again.
  - Browser: use the panel at desktop and mobile widths without covering the exit control.
- **Verification:** The panel always reflects the scene, including changes made through XR controls.

---

## Verification Contract

| Check | Applies to | Requirement |
|---|---|---|
| `npx vitest run` | U1–U4 | All existing and new tests pass, including `tests/servicePanels.test.js`. Unit tests cover geometry and state; they do not establish visual quality. |
| `npm run build` | U1–U4 | Production build succeeds with Vite base `/safestate/`. |
| Browser walkthrough | U1–U4 | Exercise both views, component selection, Blueprint, reset, Test mode, and a normal training round on desktop and a narrow viewport. |
| Visual comparison | U1–U2 | Compare assembled, partially disassembled, and fully exploded screenshots against the two reference videos. |
| XR | U3 | Check spatial board rendering and shared handlers in the browser; report physical headset testing as unverified if no headset is available. |

---

## Risks & Dependencies

- **Jagged cuts in the largest body component:** Prefer whole connected components and adjust cut boundaries after viewing the result. Use double-sided materials only on separated sections if inner faces disappear.
- **Internal parts looking crude:** The user previously rejected homemade scooter exteriors. Keep the downloaded exterior and give internal parts consistent materials, proportions, and labels.
- **Performance:** Create split geometry and internals lazily, use instancing for cells, and avoid adding per-frame allocations.
- **Local branch age:** The local `scene` branch predates the merged PR #4. Preserve local changes and avoid reverting newer logic if the branch is later synchronized.

---

## Definition of Done

- U1–U4 meet their verification conditions.
- The original `public/models/ola-s1.glb` and its attribution remain intact.
- Existing user changes remain present.
- Temporary debug hooks and abandoned implementation code are removed.
- Tests, production build, and browser verification are complete, with any unverified XR behavior reported.
