import { describe, it, expect } from 'vitest';
import { ACTIONS } from '../src/scene/actions.js';
import { startRound, doAction, tick, requestHint } from '../src/scene/fakeLogic.js';

describe('fakeLogic Person B contract', () => {
  it('completes the happy path and returns SAFE', () => {
    let view = startRound('practice', 'none');
    expect(view.done).toBe(false);
    expect(view.chargerConnected).toBe(false);

    view = doAction(ACTIONS.SWITCH_OFF);
    expect(view.switchOff).toBe(true);

    view = doAction(ACTIONS.UNPLUG_BATTERY);
    expect(view.batteryUnplugged).toBe(true);

    view = doAction(ACTIONS.FIT_LOCK);
    expect(view.lockFitted).toBe(true);

    view = doAction(ACTIONS.CHECK_LOCK);
    expect(view.lockClosed).toBe(true);

    view = doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    expect(view.meterReading).toBe('54.0 V');

    view = doAction(ACTIONS.TEST_WORK_POINT);
    expect(view.voltage).toBe(0);
    expect(view.meterReading).toBe('0.0 V');

    view = doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    expect(view.meterReading).toBe('54.0 V');

    view = doAction(ACTIONS.DECLARE_SAFE);
    expect(view.done).toBe(true);
    expect(view.verdict).toBe('SAFE');
    expect(view.grade).toBe('Supervised');
    expect(view.reasons).toEqual([]);
    expect(view.report.log.length).toBe(8);
  });

  it('catches the charger-connected trap when declared safe without unplugging charger, then passes on retry', () => {
    let view = startRound('test', 'charger');
    expect(view.chargerConnected).toBe(true);

    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    view = doAction(ACTIONS.TEST_WORK_POINT);
    expect(view.voltage).toBe(54);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);

    view = doAction(ACTIONS.DECLARE_SAFE);
    expect(view.done).toBe(true);
    expect(view.verdict).toBe('NOT_SAFE');
    expect(view.grade).toBe('Needs practice');
    expect(view.reasons.some((r) => /charger/i.test(r))).toBe(true);

    // Retry and beat the charger trap
    view = startRound('test', 'charger');
    expect(view.done).toBe(false);
    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_CHARGER);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    view = doAction(ACTIONS.TEST_WORK_POINT);
    expect(view.voltage).toBe(0);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    view = doAction(ACTIONS.DECLARE_SAFE);

    expect(view.verdict).toBe('SAFE');
    expect(view.grade).toBe('Ready for supervised hands-on');
  });

  it('escalates hints in practice mode on idle ticks and wrong actions, but never in test mode', () => {
    let view = startRound('practice', 'none');
    expect(view.hintLevel).toBe(0);

    view = tick(8);
    expect(view.hintLevel).toBe(1);
    expect(view.hintTarget).toBe('switch');

    view = tick(6);
    expect(view.hintLevel).toBe(2);

    view = tick(6);
    expect(view.hintLevel).toBe(3);
    expect(view.hintText.length).toBeGreaterThan(0);

    // Wrong-order action resets nothing and bumps hint level if below 3
    view = startRound('practice', 'none');
    view = doAction(ACTIONS.UNPLUG_BATTERY);
    expect(view.wrongActions).toBe(1);
    expect(view.batteryUnplugged).toBe(false);
    expect(view.hintLevel).toBe(1);

    // Practice pull hint advances level without forcing timer
    view = startRound('practice', 'none');
    view = requestHint();
    expect(view.hintLevel).toBe(1);
    view = requestHint();
    expect(view.hintLevel).toBe(2);

    // Test mode suppresses hints even after 25s and wrong actions
    view = startRound('test', 'charger');
    tick(25);
    requestHint();
    view = doAction(ACTIONS.UNPLUG_BATTERY);
    expect(view.wrongActions).toBe(1);
    expect(view.hintLevel).toBe(0);
    expect(view.hintTarget).toBeNull();
    expect(view.hintText).toBe('');
  });
});
