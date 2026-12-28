import { describe, it, expect } from 'vitest';
import { ACTIONS } from '../src/scene/actions.js';
import { fadePushedHints, hazardReminder, pullGuidance, roundCheckLabel, subtaskFor } from '../src/ui/guidance.js';

describe('paper-backed Practice guidance', () => {
  it('maps each isolation action to one macro subtask', () => {
    expect(subtaskFor(ACTIONS.SWITCH_OFF)).toBe('Isolate power');
    expect(subtaskFor(ACTIONS.UNPLUG_CHARGER)).toBe('Isolate power');
    expect(subtaskFor(ACTIONS.UNPLUG_BATTERY)).toBe('Isolate power');
    expect(subtaskFor(ACTIONS.FIT_LOCK)).toBe('Apply lockout');
    expect(subtaskFor(ACTIONS.CHECK_LOCK)).toBe('Apply lockout');
    expect(subtaskFor(ACTIONS.CHECK_KNOWN_SOURCE)).toBe('Prove the meter');
    expect(subtaskFor(ACTIONS.TEST_WORK_POINT)).toBe('Prove the meter');
    expect(subtaskFor(ACTIONS.DECLARE_SAFE)).toBe('Declare the bay safe');
  });

  it('hides every pushed scaffold on a mastered Practice step until Need Hint', () => {
    const view = {
      mode: 'practice',
      done: false,
      expectedAction: ACTIONS.SWITCH_OFF,
      hintLevel: 3,
      hintTarget: 'switch',
      hintText: 'Turn the key switch off.',
    };
    const faded = fadePushedHints(view, { [ACTIONS.SWITCH_OFF]: true }, false);
    expect(faded.hintLevel).toBe(0);
    expect(faded.hintTarget).toBeNull();
    expect(faded.hintText).toBe('');
    expect(fadePushedHints(view, { [ACTIONS.SWITCH_OFF]: true }, true).hintLevel).toBe(3);
    expect(fadePushedHints({ ...view, mode: 'test' }, { [ACTIONS.SWITCH_OFF]: true }, false).hintLevel).toBe(3);
  });

  it('matches pull guidance to the failure type and keeps Test unaided', () => {
    expect(pullGuidance({ failureType: 'Object Failure', hintTarget: 'switch' })).toContain('Wrong part');
    expect(pullGuidance({ failureType: 'Target Failure', hintTarget: 'lock' })).toContain('wrong place');
    expect(pullGuidance({ failureType: 'Action Failure' })).toContain('out of order');
    expect(pullGuidance({ hintTarget: 'switch' })).toContain('highlighted switch');

    const practice = { mode: 'practice', done: false, expectedAction: ACTIONS.DECLARE_SAFE };
    expect(hazardReminder(practice)).toContain('hidden hazard');
    expect(hazardReminder({ ...practice, mode: 'test' })).toBe('');
    expect(roundCheckLabel('test')).toBe('Unaided Test check');
    expect(roundCheckLabel('practice')).toBe('Coached Practice');
  });
});
