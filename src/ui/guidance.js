import { ACTIONS } from '../scene/actions.js';

export const FAMILIAR_KEY = 'safestate_familiar_v1';

export const SUBTASKS = Object.freeze({
  ISOLATE: 'Isolate power',
  LOCKOUT: 'Apply lockout',
  PROVE: 'Prove the meter',
  DECLARE: 'Declare the bay safe',
});

const SUBTASK_BY_ACTION = Object.freeze({
  [ACTIONS.SWITCH_OFF]: SUBTASKS.ISOLATE,
  [ACTIONS.UNPLUG_CHARGER]: SUBTASKS.ISOLATE,
  [ACTIONS.UNPLUG_BATTERY]: SUBTASKS.ISOLATE,
  [ACTIONS.FIT_LOCK]: SUBTASKS.LOCKOUT,
  [ACTIONS.CHECK_LOCK]: SUBTASKS.LOCKOUT,
  [ACTIONS.CHECK_KNOWN_SOURCE]: SUBTASKS.PROVE,
  [ACTIONS.TEST_WORK_POINT]: SUBTASKS.PROVE,
  [ACTIONS.DECLARE_SAFE]: SUBTASKS.DECLARE,
});

export function subtaskFor(action) {
  return SUBTASK_BY_ACTION[action] || null;
}

export function fadePushedHints(view, mastered = {}, hintPulled = false) {
  if (!view || view.mode !== 'practice' || view.done || hintPulled) return view;
  if (!view.expectedAction || !mastered[view.expectedAction] || view.hintLevel < 1) return view;
  return { ...view, hintLevel: 0, hintTarget: null, hintText: '' };
}

export function pullGuidance({ failureType = null, hintTarget = null } = {}) {
  const target = hintTarget && hintTarget !== 'DECLARE_SAFE' ? hintTarget.replaceAll('_', ' ') : null;
  if (failureType === 'Object Failure') {
    return target
      ? `Wrong part. Use the highlighted ${target} for this step.`
      : 'Wrong part. Use the highlighted object for this step.';
  }
  if (failureType === 'Target Failure') {
    return target
      ? `Right part, wrong place. Check the highlighted ${target}.`
      : 'Right part, wrong place. Check the highlighted target.';
  }
  if (failureType === 'Action Failure') {
    return 'The action is out of order. Finish the current highlighted step before the next one.';
  }
  return target
    ? `Look at the highlighted ${target} and complete this step.`
    : 'Complete the current highlighted step.';
}

export function hazardReminder(view) {
  if (!view || view.mode !== 'practice' || view.done) return '';
  if (view.expectedAction !== ACTIONS.DECLARE_SAFE) return '';
  return 'Before declaring the bay safe, look for a hidden hazard.';
}

export function roundCheckLabel(mode) {
  return mode === 'test' ? 'Unaided Test check' : 'Coached Practice';
}
