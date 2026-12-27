import { describe, it, expect } from 'vitest';
import { ACTIONS } from '../src/scene/actions.js';
import { computeVRTSS, classifyFailure, getMasteredSteps, updateMastery } from '../src/ui/assessment.js';

describe('VRTSS competency and adaptive mastery', () => {
  it('scores 100% VRTSS on a clean ordered charger-trap run', () => {
    const report = {
      trap: 'charger',
      verdict: 'SAFE',
      elapsedSeconds: 24,
      wrongActions: 0,
      log: [
        { time: 2, action: ACTIONS.SWITCH_OFF, ok: true },
        { time: 5, action: ACTIONS.UNPLUG_CHARGER, ok: true },
        { time: 8, action: ACTIONS.UNPLUG_BATTERY, ok: true },
        { time: 11, action: ACTIONS.FIT_LOCK, ok: true },
        { time: 13, action: ACTIONS.CHECK_LOCK, ok: true },
        { time: 16, action: ACTIONS.CHECK_KNOWN_SOURCE, ok: true },
        { time: 19, action: ACTIONS.TEST_WORK_POINT, ok: true },
        { time: 22, action: ACTIONS.CHECK_KNOWN_SOURCE, ok: true },
        { time: 24, action: ACTIONS.DECLARE_SAFE, ok: true },
      ],
    };

    const result = computeVRTSS(report);
    expect(result.vrtss).toBeCloseTo(1, 5);
    expect(result.orderAccuracy).toBeCloseTo(1, 5);
    expect(result.actionAccuracy).toBeCloseTo(1, 5);
    expect(result.skills.isolation).toBe(100);
    expect(result.skills.loto).toBe(100);
    expect(result.skills.verification).toBe(100);
    expect(result.skills.hazardCatch).toBe(100);
  });

  it('keeps order high when the charger is caught after a live work-point reading', () => {
    const report = {
      trap: 'charger',
      verdict: 'SAFE',
      elapsedSeconds: 36,
      wrongActions: 0,
      log: [
        { time: 2, action: ACTIONS.SWITCH_OFF, ok: true },
        { time: 5, action: ACTIONS.UNPLUG_BATTERY, ok: true },
        { time: 8, action: ACTIONS.FIT_LOCK, ok: true },
        { time: 10, action: ACTIONS.CHECK_LOCK, ok: true },
        { time: 13, action: ACTIONS.CHECK_KNOWN_SOURCE, ok: true },
        { time: 16, action: ACTIONS.TEST_WORK_POINT, ok: true },
        { time: 19, action: ACTIONS.UNPLUG_CHARGER, ok: true },
        { time: 22, action: ACTIONS.CHECK_KNOWN_SOURCE, ok: true },
        { time: 25, action: ACTIONS.TEST_WORK_POINT, ok: true },
        { time: 28, action: ACTIONS.CHECK_KNOWN_SOURCE, ok: true },
        { time: 31, action: ACTIONS.DECLARE_SAFE, ok: true },
      ],
    };

    const result = computeVRTSS(report);
    expect(result.orderAccuracy).toBeGreaterThan(0.8);
    expect(result.vrtss).toBeGreaterThan(0.8);
  });

  it('penalizes premature declare and wrong actions within [0, 1]', () => {
    const report = {
      trap: 'charger',
      verdict: 'NOT_SAFE',
      elapsedSeconds: 12,
      wrongActions: 2,
      log: [
        { time: 2, action: ACTIONS.UNPLUG_BATTERY, ok: false },
        { time: 4, action: ACTIONS.SWITCH_OFF, ok: true },
        { time: 7, action: ACTIONS.FIT_LOCK, ok: false },
        { time: 12, action: ACTIONS.DECLARE_SAFE, ok: false },
      ],
    };

    const result = computeVRTSS(report);
    expect(result.vrtss).toBeGreaterThanOrEqual(0);
    expect(result.vrtss).toBeLessThan(0.5);
    expect(result.skills.hazardCatch).toBeLessThan(50);
  });

  it('classifies Object, Target, and Action failures and updates mastered steps', () => {
    expect(classifyFailure({ wrongActions: 1, clickedKey: 'work_point', hintTarget: 'switch' })).toBe('Object Failure');
    expect(classifyFailure({ wrongActions: 2, clickedKey: 'switch', hintTarget: 'switch' })).toBe('Action Failure');
    expect(classifyFailure({ wrongActions: 0, dwellKey: 'lock', hintTarget: 'lock' })).toBe('Target Failure');

    const storage = new Map();
    const mockStore = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
    };
    updateMastery(
      {
        verdict: 'SAFE',
        log: [
          { action: ACTIONS.SWITCH_OFF, ok: true },
          { action: ACTIONS.UNPLUG_BATTERY, ok: true },
        ],
      },
      mockStore
    );
    const mastered = getMasteredSteps(mockStore);
    expect(mastered[ACTIONS.SWITCH_OFF]).toBe(true);
  });
});
