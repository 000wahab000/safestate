import { test, expect } from 'vitest';
import { startRound, doAction, tick, requestHint, ACTIONS as A } from '../src/logic/index.js';
import { getExpectedSequence } from '../src/scene/actions.js';
import { computeVRTSS } from '../src/ui/assessment.js';

test('an old live reading must not count as a dead test', () => {
  startRound('practice', 'charger');
  [A.SWITCH_OFF, A.UNPLUG_CHARGER, A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT,
   A.CHECK_KNOWN_SOURCE, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('NOT_SAFE');
});

test('the correct order is SAFE', () => {
  startRound('test', 'charger');
  [A.SWITCH_OFF, A.UNPLUG_CHARGER, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK,
   A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT, A.CHECK_KNOWN_SOURCE].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('SAFE');
});

test('random trap selects one of the three traps and keeps it unchanged', () => {
  const validTraps = new Set(['charger', 'faulty_meter', 'open_lock']);
  const first = startRound('practice', 'random');
  expect(validTraps.has(first.trap)).toBe(true);
  expect(first.trap).not.toBe('none');

  const afterAction = doAction(A.SWITCH_OFF);
  expect(afterAction.trap).toBe(first.trap);
});

test('practice hints trigger at 8s, 14s, 20s and requestHint escalates', () => {
  startRound('practice', 'none');
  expect(tick(7).hintLevel).toBe(0);
  expect(tick(1).hintLevel).toBe(1);
  expect(tick(6).hintLevel).toBe(2);
  expect(tick(6).hintLevel).toBe(3);

  startRound('practice', 'none');
  expect(requestHint().hintLevel).toBe(1);
  expect(requestHint().hintLevel).toBe(2);
  expect(requestHint().hintLevel).toBe(3);
  expect(requestHint().hintLevel).toBe(3);
});

test('test mode suppresses automatic and pull hints', () => {
  startRound('test', 'charger');
  expect(tick(25).hintLevel).toBe(0);
  expect(requestHint().hintLevel).toBe(0);
});

test('report logs actions in order and freezes when round ends', () => {
  startRound('test', 'none');
  doAction(A.SWITCH_OFF);
  doAction(A.UNPLUG_BATTERY);
  const doneView = doAction(A.DECLARE_SAFE);
  expect(doneView.done).toBe(true);
  expect(doneView.report.log).toHaveLength(3);
  expect(doneView.report.log[0]).toMatchObject({
    time: 0,
    action: A.SWITCH_OFF,
    ok: true,
    expectedAction: A.SWITCH_OFF,
  });

  const afterDone = doAction(A.FIT_LOCK);
  expect(afterDone.report.log).toHaveLength(3);
});

test('five consecutive round/reset cycles stay clean without state leakage', () => {
  for (let i = 0; i < 5; i += 1) {
    const start = startRound('practice', 'none');
    expect(start.done).toBe(false);
    expect(start.wrongActions).toBe(0);
    expect(start.elapsedSeconds).toBe(0);
    expect(start.hintLevel).toBe(0);
    expect(start.report).toBeNull();

    tick(10);
    const done = [
      A.SWITCH_OFF,
      A.UNPLUG_BATTERY,
      A.FIT_LOCK,
      A.CHECK_LOCK,
      A.CHECK_KNOWN_SOURCE,
      A.TEST_WORK_POINT,
      A.CHECK_KNOWN_SOURCE,
      A.DECLARE_SAFE,
    ].reduce((_, action) => doAction(action), null);

    expect(done.done).toBe(true);
    expect(done.verdict).toBe('SAFE');
    expect(done.report).not.toBeNull();
    expect(done.report.log).toHaveLength(8);
  }
});

for (const mode of ['practice', 'test']) {
  for (const trap of ['none', 'charger', 'faulty_meter', 'open_lock']) {
    test(`${mode} mode can complete ${trap} safely without mistakes`, () => {
      startRound(mode, trap);
      const sequence = getExpectedSequence(trap);
      const done = sequence.reduce((_, action) => doAction(action), null);
      expect(done.verdict).toBe('SAFE');
      expect(done.wrongActions).toBe(0);
      expect(done.report.log.every((entry) => entry.ok)).toBe(true);
      const score = computeVRTSS(done.report);
      expect(score.vrtss).toBeCloseTo(1);
      expect(score.skills.loto).toBe(100);
      expect(score.skills.verification).toBe(100);
    });
  }
}

test('open lock: one check is not enough', () => {
  startRound('test', 'open_lock');
  [A.SWITCH_OFF, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK,
   A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT, A.CHECK_KNOWN_SOURCE].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('NOT_SAFE');
});

test('open lock: checking again makes it safe', () => {
  startRound('test', 'open_lock');
  [A.SWITCH_OFF, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK, A.CHECK_LOCK,
   A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT, A.CHECK_KNOWN_SOURCE].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('SAFE');
});

test('faulty meter: a 0 V reading on a live source proves nothing', () => {
  startRound('test', 'faulty_meter');
  [A.SWITCH_OFF, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK,
   A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('NOT_SAFE');
});

test('faulty meter: proving again makes it safe', () => {
  startRound('test', 'faulty_meter');
  [A.SWITCH_OFF, A.UNPLUG_BATTERY, A.FIT_LOCK, A.CHECK_LOCK, A.CHECK_KNOWN_SOURCE,
   A.CHECK_KNOWN_SOURCE, A.TEST_WORK_POINT, A.CHECK_KNOWN_SOURCE].forEach(doAction);
  expect(doAction(A.DECLARE_SAFE).verdict).toBe('SAFE');
});

test('random picks a real trap', () => {
  expect(['charger', 'faulty_meter', 'open_lock']).toContain(startRound('test', 'random').trap);
});
