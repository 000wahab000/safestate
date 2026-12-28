import { ACTIONS } from '../scene/actions.js';

/**
 * Returns the next expected step, target, and hint text for the current state.
 */
export function nextHintSpec(s) {
  if (!s.switchOff) {
    return { target: 'switch', expectedAction: ACTIONS.SWITCH_OFF, text: 'Turn the key switch OFF first.' };
  }
  if (s.chargerConnected) {
    return {
      target: 'charger_connector',
      expectedAction: ACTIONS.UNPLUG_CHARGER,
      text: 'Unplug the charger cable so it cannot feed power.',
    };
  }
  if (!s.batteryUnplugged) {
    return {
      target: 'battery_connector',
      expectedAction: ACTIONS.UNPLUG_BATTERY,
      text: 'Unplug the main battery connector.',
    };
  }
  if (!s.lockFitted) {
    return { target: 'lock', expectedAction: ACTIONS.FIT_LOCK, text: 'Fit the lockout cover over the battery connector.' };
  }
  if (!s.lockClosed) {
    if (s.trap === 'open_lock' && s.lockOpenDetected && !s.lockRepaired) {
      return { target: 'lock', expectedAction: ACTIONS.CLOSE_LOCK, text: 'Close the open lockout latch, then check the lock again.' };
    }
    return { target: 'lock', expectedAction: ACTIONS.CHECK_LOCK, text: 'Check the lock to verify it is closed.' };
  }
  if (s.trap === 'faulty_meter' && s.meterFaultDetected && !s.meterReplaced) {
    return { target: 'meter', expectedAction: ACTIONS.REPLACE_METER, text: 'Select the multimeter to replace it with a working meter.' };
  }
  if (!s.provenBefore) {
    return {
      target: 'known_source',
      expectedAction: ACTIONS.CHECK_KNOWN_SOURCE,
      text: 'Test the meter on the Known Source first (Live).',
    };
  }
  if (!s.testedWork) {
    return {
      target: 'work_point',
      expectedAction: ACTIONS.TEST_WORK_POINT,
      text: 'Test the Work Point with the meter (Dead).',
    };
  }
  if (!s.provenAfter) {
    return {
      target: 'known_source',
      expectedAction: ACTIONS.CHECK_KNOWN_SOURCE,
      text: 'Re-test the meter on the Known Source (Live).',
    };
  }
  return {
    target: 'DECLARE_SAFE',
    expectedAction: ACTIONS.DECLARE_SAFE,
    text: 'Verification complete. Press "Safe to work".',
  };
}

/**
 * Advances timed Practice-mode idle hints at 8s / 14s / 20s.
 */
export function applyTickHints(s) {
  if (s.mode !== 'practice') return;

  let nextLevel = 0;
  if (s.stepIdleSeconds >= 20) nextLevel = 3;
  else if (s.stepIdleSeconds >= 14) nextLevel = 2;
  else if (s.stepIdleSeconds >= 8) nextLevel = 1;

  if (nextLevel > s.hintLevel) {
    s.hintLevel = nextLevel;
    s.usedHints = true;
  }
}

/**
 * Escalates hint level on explicit pull request in Practice mode.
 */
export function applyRequestHint(s) {
  if (s.done || s.mode !== 'practice') return;
  if (s.hintLevel < 3) {
    s.hintLevel += 1;
    s.usedHints = true;
  }
}
