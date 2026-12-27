import { test, expect } from 'vitest';
import { startRound, doAction, ACTIONS as A } from '../src/logic/index.js';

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
