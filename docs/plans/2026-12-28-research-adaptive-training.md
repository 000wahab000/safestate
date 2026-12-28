# Adaptive Training from the XR Papers

Date: 2026-12-28
Origin: `docs/research/2026-12-28-xr-training-papers.md`

## Goal

Apply the implementable findings from the five papers in the browser trainer. Keep safety verdicts, trap generation, and hint timing in the logic module. Do not claim the papers' study results as SafeState results.

## Decisions

- Practice shows one macro subtask for the current step: isolate power, apply lockout, prove the meter, or declare the bay safe. The existing step text stays beside it.
- On a mastered Practice step, hide every pushed scaffold until the trainee presses Need Hint. Need Hint still raises the logic hint level.
- Need Hint shows one short Practice line matched to Object, Target, or Action failure, using only the current Practice target. With no mistake yet, the line stays neutral.
- Practice reminds the trainee to look for a hidden hazard only when the expected action is declare safe. Test shows no hazard reminder.
- A first-visit overlay explains look, select, Practice, and Test. Continue stores `safestate_familiar_v1`. Menu can reopen it.
- The result report labels Practice as coached and Test as the unaided check. Order accuracy and action accuracy stay visible.

## Subtask map

- Isolate power: `SWITCH_OFF`, `UNPLUG_CHARGER`, `UNPLUG_BATTERY`
- Apply lockout: `FIT_LOCK`, `CHECK_LOCK`
- Prove the meter: `CHECK_KNOWN_SOURCE`, `TEST_WORK_POINT`
- Declare the bay safe: `DECLARE_SAFE`

## Files

- Add `src/ui/guidance.js` and `tests/guidance.test.js`
- Update `src/main.js`, `src/ui/hud.js`, `src/style.css`, and `AGENTS.md`

## Out of scope

Safety verdicts, new traps, eye tracking, a backend, theory quizzes, and any claim that SafeState reproduced the papers.

## Verification

- `npx vitest run`
- `npm run build`
- Browser: first-visit overlay, Practice subtask and hazard reminder, Need Hint guidance, Test with no reminder, result labels.
