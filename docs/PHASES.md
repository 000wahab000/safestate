# SafeState — 4-Person Work Division, Phases, & Research Gaps

Aligned with `SafeState_Session_Workbook.pdf`, `SafeState_Build_Plan.pdf`, and **Realms 2.0 IND-03** (*Adaptive XR-Based Workforce Training and Competency Assessment System*).

---

## 1. Why SafeState Beats Existing Solutions (Zero-Cost & Clear Gaps)

| Dimension | Existing Enterprise XR (`AutoVRse`, `Pixaera`, `Immersive Factory`) | **SafeState (Our Solution)** |
|---|---|---|
| **Cost & Hardware** | ₹50k–₹70k/headset + ₹3L–₹3.8L/yr license or ₹6L–₹45L/custom module; heavy hygiene/sweat & connectivity friction in Indian workshops | **₹0 software/hardware cost:** runs smoothly in any laptop browser via Three.js + WebXR (`immersive-ar` ready for Quest 3 when available), hosted free on GitHub Pages |
| **Domain Focus** | Generic factory/fire/oil-gas safety SOPs | **India's EV two-wheeler repair gap:** isolates 54V scooter battery + catches real hidden workshop hazards (`Charger back-feed`, `Faulty meter`, `Open lock`) |
| **Adaptivity** | Static linear checklists or whole-part green/red highlights (hurts real part recognition per Verstraete et al. 2025) | **Non-tinting Push + Pull scaffolding** (outline ring + spotlight + directional arrow + Web Speech voice coach), `Object/Target/Action Failure` diagnosis, and cross-round hint fading |
| **Assessment** | Basic pass/fail or enterprise-locked LMS dashboards | **Transparent VRTSS score** (Li et al. 2025), 4 competency bars (`Isolation`, `LOTO`, `Live-Dead-Live`, `Hazard Catch`), pre/post session delta, and open JSON export |

---

## 2. Work Division Across All 4 People

### Person A — Simulation Logic & Safety Rules (`src/logic/`, `tests/`, branch `logic`)
**Owns:** Pure JavaScript state machine, safety rules, traps, timed hints, and tests (no 3D/DOM code).
- **S1:** `src/logic/state.js` — `startRound(mode, trap)` & `doAction(name)` tracking switch, battery plug, charger, lock, and meter state.
- **S2:** `src/logic/rules.js` + Vitest tests — work-point voltage calculation, `SAFE` / `NOT_SAFE` verdict, plain-English `DECLARE_SAFE` reasons.
- **S3:** `src/logic/hints.js` + traps — implement all 3 traps (`charger`, `faulty_meter`, `open_lock`, plus `random`), `tick(seconds)` 8s/14s/20s Practice hints, `requestHint()` pull support, zero hints in Test mode; swap 1 import line in `src/main.js`.
- **S4–S6:** `src/logic/report.js` (`report.log` with `{ time, action, ok, expectedAction, message }`), 5 clean retry/reset passes, freeze logic, pass exact rules/traps to C & D.

### Person B — 3D Workbench, Audio/Voice, HUD, & Hosting (`src/scene/`, `src/ui/`, branch `scene`)
**Owns:** Everything visual, interactive, and deployable (never decides safety verdicts).
- **S0–S2:** Vite + Three.js + Vitest scaffold, butcher-block EV service bench + scooter frame + routed cables + `RoundedBoxGeometry` hardware + `RoomEnvironment` PBR + `N8AO` + `fakeLogic.js` + raycaster picking + animated probes + spark consequences.
- **S3:** Low-clutter diegetic HUD, Push+Pull hint UI, Web Speech **Voice Coach**, multi-POV camera presets, **Instructor Competency Report (VRTSS)**, `AGENTS.md` + `docs/PHASES.md`.
- **S4:** `base: '/safestate/'` + GitHub Actions Pages workflow (`.github/workflows/deploy.yml`).
- **S5–S6:** Record **90s charger-trap backup video** first, test WebXR `immersive-ar` in Immersive Web Emulator / Quest if available, deliver final screenshots + live link to C & D.

### Person C — Problem Research, Domain Validation, & Content (`PPT Slides 1–4`)
**Owns:** Why this matters & who benefits (`trainees`, `technicians`, `instructors`).
- **S1–S2:** Gather India EV two-wheeler service-gap sources (AIAWA, ITI EV mechanic curriculum, ASDC/SIDH), OSHA/EV electrical injury stats, and competitor gap table (`AutoVRse`, `Pixaera`, `Immersive Factory`, `NextWorld XR`).
- **S3–S4:** Validate our 6-step LOTO + Live-Dead-Live procedure with at least 1 EV mechanic or ITI instructor (quote/feedback for slides!), run 3–5 informal volunteer trials using the live GitHub Pages link, and collect `Download JSON` reports.
- **S5–S6:** Draft **Slides 1–4** (Title/Pitch, Problem, Target Users, Competitor Gaps & USP) and verify all claims against the actual demo.

### Person D — Solution Slides, Architecture Diagrams, & Submission (`PPT Slides 5–8`, `Video`)
**Owns:** Visual storytelling, diagrams, demo packaging, and timely portal submission.
- **S1–S2:** Create clean architecture & adaptive flow diagrams (`draw.io` / slides) showing `Click/XR -> Logic -> View -> VRTSS Report` and Verstraete non-tinting Push+Pull adaptation.
- **S3–S4:** Collect screenshots from Person B (`Workbench`, `Charger Trap 54V Spark`, `NOT SAFE Verdict`, `VRTSS Instructor Report`) and draft **Slides 5–8** (How It Works, Demo Screenshots, Architecture/Stack/Data, Feasibility/Limits/Next Steps).
- **S5–S6:** Embed Person B's 90s demo video + live GitHub Pages URL, test the public link on another laptop, proofread (mark unbuilt items as "planned"), and submit early before the Realms 2.0 deadline.

---

## 3. Exact Connection Steps for Person A (Session 3)

1. Pull `main` and create your branch: `git checkout -b logic`.
2. Import `ACTIONS` from `../scene/actions.js` so action strings stay identical.
3. Export `{ startRound, doAction, tick, requestHint }` from `src/logic/index.js` returning the `view` shape in `AGENTS.md` (with `report.log` entries `{ time, action, ok, expectedAction, message }`).
4. In `src/main.js`, swap **one line**:
   ```js
   import { startRound, doAction, tick, requestHint } from './logic/index.js';
   ```
5. In `src/ui/hud.js`, add `<option>` items for `faulty_meter`, `open_lock`, and `random` inside `#trap-select`.
6. Run `npx vitest run` and `npm run build` before merging `logic` into `main`.
