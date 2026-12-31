# SafeState

**Practice 54V EV battery isolation before touching a live scooter.**

SafeState is a browser and WebXR trainer for Ola S1 54V battery isolation. Trainees walk an EV service hangar, follow lockout/tagout and Live-Dead-Live meter checks, catch hidden workshop hazards, and leave with a competency report. It runs with no backend, no login, and no headset required.

**Live demo:** [https://000wahab000.github.io/safestate/](https://000wahab000.github.io/safestate/)

![Technician practicing EV scooter battery isolation with a headset](docs/images/landing-hero.jpg)

![SafeState landing page](docs/images/landing-page.jpg)

## Why it exists

Learning high-voltage isolation on a live scooter exposes new technicians to shock, short-circuit, and arc risk. Slide decks cannot catch mistakes such as leaving the charger connected. Dedicated VR labs are expensive to keep running in a workshop.

SafeState puts the same isolation drill in any laptop browser, with optional Meta Quest support.

## What you train

The drill follows a strict 54V isolation order:

1. Turn the key switch **OFF**
2. Unplug the hidden or live **charger** if it is connected
3. Unplug the main **54V battery** connector
4. Fit the **lockout** cover and verify the latch is closed
5. Prove the meter on a known **54V** source
6. Test the controller **work point** for 0.0 V
7. Re-prove the meter on the known source
8. Declare the bay **safe to work**

![EV service hangar with the Ola S1 on the isolation bay](docs/images/simulator-hangar.jpg)

## Practice and Test

| Mode | What you get |
|---|---|
| **Practice** | Guided isolation with progressive hints, scooter inspection, and a hidden-hazard reminder before you declare safe |
| **Test** | The same procedure with no hints. This is the unaided competency check |

Practice hints appear after 8s, 14s, and 20s of idle time on a step: outline, then a 3D arrow, then a text cue. **Need Hint** asks for the next scaffold. Hints never recolor the hardware itself.

The voice coach starts **off**. Turn **Voice: ON** in the HUD to hear English, Hindi, or Marathi cues.

![Practice hint pointing at the key switch](docs/images/simulator-practice-hint.jpg)

## Hidden traps

A round can include a workshop hazard that still leaves the work point live or the lockout incomplete:

- **Charger connected** — the pack feed stays live until the charger is unplugged
- **Faulty meter** — a bad reading must be caught, the meter replaced, and Live-Dead-Live repeated
- **Open lock** — the lockout latch is not actually closed
- **Random trap** — one of the hazards above, chosen for that round
- **No trap** — the happy-path isolation sequence

## See inside the scooter

Practice mode includes a Blueprint X-ray cutaway and a scooter inspection view. Teardown and the Gen 3 exploded view show the pack, harness, and related service parts before you start the isolation steps.

![Blueprint X-ray of the Ola S1 pack and harness](docs/images/simulator-blueprint.jpg)

![Landing illustration of the Ola S1 battery pack and HV harness](docs/images/landing-xray.jpg)

![Practice teardown inspection of the assembled scooter](docs/images/simulator-inspection.jpg)

![Gen 3 exploded view of the Ola S1](docs/images/simulator-exploded.jpg)

## Competency report

After **Safe to work**, SafeState scores the attempt with the Li et al. (2025) VRTSS formula and four skill bars: Isolation, LOTO, Live-Dead-Live, and Hazard Catch. Grades are:

- **Ready for supervised hands-on** — Test mode, no hints, trap caught, declared safe
- **Supervised** — isolation completed safely
- **Needs practice** — declared safe with a remaining hazard or incomplete verification

Reports stay in the browser and can be downloaded as JSON. Instructors can also open report history from the bay menu.

## Controls

| Input | Action |
|---|---|
| Click the bay | Look around / select a part |
| `W` `A` `S` `D` | Walk the hangar |
| `E` | Pick up or put down the held tool |
| `Esc` | Free the cursor |
| On-screen **Actions** | Practice-only step buttons |
| **Need Hint** | Pull the next Practice scaffold |
| **Safe to work** | Submit the verdict |

A Meta Quest headset can enter WebXR when the browser supports `immersive-ar`.

## Quick start

```bash
npm install
npm run dev
```

Open the local URL Vite prints, then go to `/safestate/`. The landing page is `/safestate/` and the trainer is `/safestate/simulator.html`.

```bash
npx vitest run
npm run build
npm run preview
```

Optional: set `SARVAM_API_KEY` in the local environment to enable the Vite TTS proxy during development. Production uses the baked clips in `public/voice/` and falls back to the browser speech engine.

## Project layout

| Path | Role |
|---|---|
| `index.html` | Landing page |
| `simulator.html` | Trainer shell |
| `src/logic/` | Safety rules, traps, hints, and round state |
| `src/scene/` | Hangar, scooter, physics, hands, voice, and WebXR |
| `src/ui/` | HUD, guidance, and competency report |
| `tests/` | Vitest coverage for logic, scene helpers, and UI guidance |
| `public/models/` | Ola S1 GLB and license notes |
| `public/voice/` | English, Hindi, and Marathi coach clips |
| `docs/` | Phase notes, research, and README photos |

Pushes to `main` deploy to GitHub Pages through `.github/workflows/deploy.yml`.

## Attribution

The hangar hero scooter uses **OLA Electric Scooter (Blue Color)** by neshallads, packed for the web by gourav221b/bike-kolkata, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Full notes are in [`public/models/LICENSE.txt`](public/models/LICENSE.txt).

SafeState is a Realms 2.0 IND-03 training prototype. It is not affiliated with Ola Electric.
