---
title: SafeState Hangar WASD, Headset XR, and Sarvam Voice - Plan
type: feat
date: 2026-12-27
topic: hangar-wasd-xr-voice
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# SafeState Hangar WASD, Headset XR, and Sarvam Voice - Plan

## Goal Capsule

- **Objective:** A trainee can practice EV battery isolation inside the hangar bay on a laptop or XR headset, hear clear spoken guidance, and leave with a fair competency report. Realms 2.0 IND-03 judges a working adaptive XR trainer with a competency report.
- **Means:** First-person WASD hangar, thin dock, headset hangar retained, Person B review fixes, and Sarvam Bulbul v4 Flash coach audio (KTD1–KTD6).
- **Authority:** User session decisions, `AGENTS.md` Person B contract, Realms 2.0 IND-03.
- **Execution profile:** One PR on branch `scene`. No commit unless the user asks.
- **Stop conditions:** Laptop hangar walk works, Test mode stays blind, 3D meter is readable, VRTSS order scoring is fair, WebXR keeps the hangar, voice uses Sarvam clips or a local proxy, `npx vitest run` and `npm run build` pass, `vite.config.js` `base: '/safestate/'` stays intact.

---

## Product Contract

### Summary

Turn SafeState from an orbit-camera dashboard into a first-person hangar trainer. Keep the same bay on a headset. Speak coach lines with Sarvam. Fix the Person B review bugs. Leave Person A logic untouched.

### Problem Frame

The current app wraps the isolation loop in a crowded HUD, orbits the camera, hides the hangar in WebXR, leaks Test-mode answers, scores a valid charger catch as poor order, and speaks with generic browser TTS. IND-03 needs adaptive XR training that runs on a real headset and produces a competency report. The idea PPT is due 30 Dec 2026.

### Requirements

**Hangar presence**
- R1. Laptop default view is first-person inside the hangar. WASD walks. Mouse look turns the view. Clicking a scooter part still performs the matching action.
- R2. The on-screen chrome is a thin dock with meter, message or hint, Need Hint in Practice only, and Safe to work. Practice/Test, Reset, Voice, XR, POV, timer, mistakes, and the extra bay tools live in a compact menu.
- R3. WebXR `immersive-ar` keeps the hangar visible and uses controller rays on the same parts. Headset users stay in the bay, can request a Practice hint, declare Safe to work, and see the verdict and VRTSS result without leaving the session.

**Blind Test and readable instruments**
- R4. Test mode hides trap names, numbered action lists, and other procedure leaks.
- R5. The 3D multimeter screen shows the live `view.meterReading`. Labels and tooltips do not cover the part being used.
- R6. The result modal does not block Practice/Test or Reset.

**Competency and consequence**
- R7. VRTSS order scoring treats a charger catch after a live work-point reading as valid completed isolation order.
- R8. A live 54 V work-point probe still produces a clear spark, vignette, and spoken warning on laptop and headset.
- R9. The instructor report keeps VRTSS, four skill bars, and a readable action log.

**Spoken guidance**
- R10. Coach lines use Sarvam Bulbul v4 Flash. The API key never ships in the static GitHub Pages bundle. If Sarvam audio is unavailable, the existing browser voice remains the fallback.

**Contract**
- R11. Person B still reads only the `view` snapshot. Safety verdicts stay in logic. `src/logic/` is out of this pass.

### Key Decisions

- **VRChat hangar, layout C.** First-person bay plus a thin dock. (session-settled: user-directed — chosen over overlay-heavy HUD and orbit-only camera: stay in the room and interact in 3D.) Governs R1, R2.
- **Laptop WASD plus headset XR.** (session-settled: user-directed — chosen over laptop-only: Realms requires a real VR/AR demo.) Governs R1, R3.
- **AutoVRse training feel only.** Keep skip-verify consequences and a step-level report. (session-settled: user-approved — chosen over headset-only stack, multiplayer, AI avatar, LMS.) Governs R8, R9.
- **Person A skipped.** (session-settled: user-directed — chosen over editing `src/logic/`: Person B owns scene and UI.) Governs R11.
- **Sarvam for voice guidelines.** (session-settled: user-directed — chosen over browser `speechSynthesis` as the primary coach: user selected the Sarvam TTS playground.) Governs R10.

### Success Criteria

- A trainee can walk the hangar, click parts, and finish Practice and Test without the fat wrapping HUD.
- Test mode does not name the trap or list numbered steps.
- After a charger trap is caught and the loop is completed, Order is not stuck near 22%.
- Headset session start leaves the hangar visible.
- Coach speech plays Sarvam audio when clips or a local key are present.

### Scope Boundaries

In scope: Person B scene, HUD, assessment scoring, voice playback, Vite local TTS proxy, baked Sarvam clips when a local key exists.

#### Deferred to Follow-Up Work

- Person A `src/logic/` traps `faulty_meter`, `open_lock`, and `random`.
- Full Hindi coach script.
- Production hosted TTS backend.

#### Outside this product's identity

- Multiplayer, AI avatar instructor, LMS, AutoVRse headset-only stack.
- Putting a Sarvam key in client JavaScript.

---

## Planning Contract

### Assumptions

- Coach language stays English (`en-IN`) because the current UI and voice lines are English.
- Default Sarvam speaker is `aparna_en_edtech`, the featured Bulbul v4 Flash e-learning voice. The user did not pick a speaker in the playground screenshot.
- Playground settings carry over: Bulbul v4 Flash, pace 1.0, loudness 1.0, pitch 0.0, 24 kHz. REST Stream is used for generation because the coach lines are known in full before playback.
- First-person spawn sits near the current overview look, at standing eye height, facing the scooter.
- Pointer lock starts on canvas click so mouse look does not steal HUD clicks.
- No `SARVAM_API_KEY` is present in this environment yet. Implementation must still ship the playback path and fallback.

### Key Technical Decisions

- KTD1. **First-person rig replaces orbit as the only laptop camera.** WASD is camera-relative on the floor plane. Collision is a simple hangar clamp plus keep-out around the lift and cart. Pointer-lock mouse look uses a center crosshair; hover and click raycast from screen center while locked. Esc or a HUD click exits lock. POV presets teleport the first-person rig to the existing camera positions and look targets. (session-settled: user-directed — chosen over orbit presets as the default: WASD walk plus mouse look.)
- KTD2. **Thin dock, compact menu.** Move POV, Blueprint, Drop Tools, specs, trap select, timer, and mistakes out of the persistent top bar. Trap select stays available in Practice and is hidden or unlabeled in Test. (session-settled: user-approved — chosen over keeping the wrapping HUD.)
- KTD3. **Keep the hangar in WebXR.** Stop setting `roomGroup.visible = false` on session start. Use `local-floor`. Keep `roomGroup` and `worldGroup` co-located at the origin. Place the headset at the laptop first-person spawn facing the scooter. Keep controller rays. Show a world-space status surface with meter, message, Practice Need Hint, Safe to work, and the end-of-round verdict plus VRTSS. Flash a camera-attached red vignette in XR on a live work-point probe. (session-settled: user-directed — chosen over the current hide-hangar XR path.)
- KTD4. **VRTSS catch-up scoring.** After each ok action, advance through every expected step that already appears as an ok action later or earlier, while still allowing `UNPLUG_CHARGER` out of the strict slot. Person B `src/ui/assessment.js` only.
- KTD5. **Sarvam voice without a public key.** Bake static coach clips into `public/voice/` when a local key exists. Dynamic hint and error lines may call a Vite dev-only proxy at `/safestate/api/tts` that reads `SARVAM_API_KEY` from the environment. GitHub Pages never receives the key. Missing clips or proxy fall back to `speechSynthesis`. (session-settled: user-directed — chosen over browser TTS as the primary coach.)
- KTD6. **Person B only.** Do not add `src/logic/`. Do not change `src/main.js` import of `fakeLogic.js`.

### High-Level Technical Design

```mermaid
flowchart TB
  trainee[Trainee laptop or headset]
  hud[Thin dock and compact menu]
  loco[First-person WASD and mouse look]
  xr[WebXR hangar and controller rays]
  workbench[Three.js hangar and scooter]
  voice[Sarvam clips or local proxy]
  assess[VRTSS report]
  view[view snapshot from fakeLogic]

  trainee --> hud
  trainee --> loco
  trainee --> xr
  loco --> workbench
  xr --> workbench
  hud --> view
  workbench --> view
  view --> hud
  view --> workbench
  view --> voice
  view --> assess
```

Laptop path: WASD moves the camera, click raycasts a part, `doAction` returns a new `view`, HUD, meter, voice, and report update.

Headset path: session start keeps `roomGroup` visible, controller select raycasts the same parts, the same `view` drives the bay.

Voice path: spoken line -> matching Sarvam clip if present -> else local proxy if running -> else browser TTS.

### Risks & Dependencies

- Pointer lock can make first click feel like a capture instead of an action. Mitigation: first canvas click locks look; while locked, a center-crosshair hit on a part dispatches that action.
- Baked clips need a local Sarvam key. Without it, fallback TTS still works.
- WebXR cannot be fully proven on this laptop if no headset or emulator is present. Verify session wiring and hangar visibility in code and desktop, and note the headset gap.
- `AGENTS.md` currently says no external paid APIs. This pass uses Sarvam because the user directed it, with the key kept off the static host.

---

## Implementation Units

### U1. First-person hangar locomotion

- **Goal:** Laptop users stand in the hangar, walk with WASD, look with the mouse, and still click parts.
- **Requirements:** R1. Follows KTD1.
- **Dependencies:** none
- **Files:** `src/scene/locomotion.js`, `src/scene/workbench.js`, `src/main.js`
- **Approach:**
  1. Add a first-person controller that owns yaw, pitch, and floor movement.
  2. Spawn near the current overview camera, eye height about 1.6 m, facing the scooter.
  3. Disable orbit as the laptop control. Keep click raycast and hover. While pointer lock is active, pick from screen center.
  4. Clamp inside the hangar and keep the camera out of the lift and cart.
  5. POV presets teleport the first-person camera; they do not restore orbit.
- **Test scenarios:**
  - WASD intent moves the camera on the floor plane and does not change `view` state.
  - Collision clamp keeps the camera inside the hangar bounds.
  - Clicking a registered part still resolves the same action as today.
- **Verification:** Browser walk around the bay, look at the meter, click the key switch.

### U2. Thin dock and blind Test HUD

- **Goal:** The bay stays visible. Test mode does not leak the procedure.
- **Requirements:** R2, R4, R6. Follows KTD2.
- **Dependencies:** U1
- **Files:** `src/ui/hud.js`, `src/style.css`, `index.html`
- **Approach:**
  1. Keep meter, message or hint, Need Hint in Practice only, and Safe to work on the thin dock.
  2. Put Practice/Test, Reset, Voice, XR, POV, timer, mistakes, Blueprint, specs, Drop Tools, and trap select in a compact menu.
  3. In Test, hide trap name, numbered action labels, and the Actions drawer.
  4. Let Practice/Test and Reset work while the result modal is open.
  5. Hide the hover tooltip when the pointer leaves the canvas or a drawer covers the bay.
- **Test scenarios:**
  - Test render does not show `Trap: Charger Connected` or `1. Switch Off`.
  - Practice still offers Need Hint.
  - Result modal open does not prevent starting a new round.
- **Verification:** Browser Practice and Test walkthrough.

### U3. Readable meter, labels, and WebXR hangar

- **Goal:** Live-Dead-Live is readable on the 3D meter. Headset users stay in the hangar.
- **Requirements:** R3, R5, R8. Follows KTD3.
- **Dependencies:** U1
- **Files:** `src/scene/workbench.js`
- **Approach:**
  1. Enlarge and reorient the meter screen so the reading faces the trainee.
  2. Move the meter label off the screen face.
  3. On XR session start, leave `roomGroup` visible, switch to `local-floor`, keep both groups at the origin, and spawn the headset at the laptop first-person pose facing the scooter.
  4. Keep a world-space XR status surface with meter, message, Practice Need Hint, and Safe to work. Controller select on those controls dispatches the matching action. After done, show verdict and VRTSS on that surface.
  5. Keep spark and live-work feedback in XR. Flash a camera-attached red vignette mesh during XR because the HTML overlay is not in the immersive view.
- **Test scenarios:**
  - `drawMeterScreen` still writes `54.0 V` and `0.0 V` onto the screen texture.
  - XR session start does not hide the hangar group.
- **Verification:** Probe known source and work point in the browser. Confirm hangar visibility flags in the XR handlers.

### U4. Fair VRTSS order scoring

- **Goal:** Catching the charger after a live reading no longer tanks Order.
- **Requirements:** R7, R9. Follows KTD4.
- **Dependencies:** none
- **Files:** `src/ui/assessment.js`, `tests/assessment.test.js`, `src/ui/hud.js`
- **Approach:** Advance expected order by completed ok actions, not only by the next unused slot. Keep charger unplug valid after battery disconnect. Keep the instructor log readable.
- **Test scenarios:**
  - Clean charger-trap sequence still scores Order 100% and VRTSS 100%.
  - Switch off, unplug battery, prove meter, see 54 V, unplug charger, then finish the remaining steps. Order is not 22%.
  - Premature declare still scores low.
- **Verification:** `npx vitest run` plus one browser charger-trap report.

### U5. Sarvam coach voice

- **Goal:** Spoken guidelines use Sarvam Bulbul v4 Flash without leaking a key.
- **Requirements:** R10. Follows KTD5.
- **Dependencies:** none
- **Files:** `src/scene/voice.js`, `src/scene/sarvamVoice.js`, `scripts/bake-voice.mjs`, `vite.config.js`, `.gitignore`, `tests/voice.test.js`, `public/voice/`
- **Approach:**
  1. Keep `buildVoiceLine` as the text source.
  2. Play a matching baked clip when `public/voice/` has one.
  3. In local Vite, if no clip exists, POST the line to a dev-only `/safestate/api/tts` proxy that calls Sarvam REST Stream with `bulbul:v4-flash`, `aparna_en_edtech`, `en-IN`, 24 kHz.
  4. Fall back to the current browser voice if Sarvam audio cannot play.
  5. Add `.env.local` to `.gitignore`. Never commit a key.
  6. Bake clips only when `SARVAM_API_KEY` is set.
- **Test scenarios:**
  - Existing round-start, 54 V warning, and Danger lines still generate.
  - Voice toggle still disables speech.
  - Clip lookup maps a known coach line to a stable filename.
  - Missing clip and missing proxy do not throw.
- **Verification:** Unit tests for line and clip mapping. Browser Voice ON uses fallback until a key is supplied.

---

## Verification Contract

- `npx vitest run`
- `npm run build`
- Browser: `http://localhost:5173/safestate/` Practice walk, Test leak check, meter probe, charger-trap report, Voice toggle.
- Headset XR: hangar remains visible on session start. If no headset is available, record that gap.

## Definition of Done

- U1–U5 complete.
- Person A files untouched. `base: '/safestate/'` intact.
- No Sarvam key in the repo or the production bundle.
- Tests and build pass.
- Abandoned experiment code removed.

---

## Sources & Research

- `src/main.js` still imports `./scene/fakeLogic.js`.
- `src/ui/hud.js` exposes trap name and numbered Actions.
- `src/scene/workbench.js` hides `roomGroup` on XR session start. Meter screen mesh exists and `drawMeterScreen` is called.
- `src/ui/assessment.js` only special-cases late `UNPLUG_CHARGER`, which can leave Order near 22% after a valid catch.
- `src/scene/voice.js` uses `speechSynthesis`.
- Sarvam REST Stream: `POST https://api.sarvam.ai/text-to-speech/stream`, header `api-subscription-key`, model `bulbul:v4-flash`. Featured training voice `aparna_en_edtech`. Docs advise keeping the key off the client.
