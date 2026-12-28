import { ACTIONS } from '../scene/actions.js';

// ponytail: stub for Person B until Person A delivers src/logic (adds faulty_meter and open_lock traps).
export { ACTIONS };

const PACK_VOLTAGE = 54.0;

let state = null;

function nextHintSpec(s) {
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
    return { target: 'lock', expectedAction: ACTIONS.CHECK_LOCK, text: 'Check the lock to verify it is closed.' };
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

function getFailureReasons(s) {
  const reasons = [];
  if (!s.switchOff) reasons.push('Main power switch is still ON.');
  if (!s.batteryUnplugged) reasons.push('Battery connector is still plugged in.');
  if (s.chargerConnected) reasons.push('Charger is still connected and feeding power to the work point.');
  if (!s.lockFitted || !s.lockClosed) reasons.push('Lockout device is not fitted and verified closed.');
  if (!s.provenBefore || !s.testedWork || !s.provenAfter) {
    reasons.push('Live-Dead-Live meter verification is incomplete (known source -> work point -> known source).');
  }
  return reasons;
}

function toView(s) {
  const next = nextHintSpec(s);
  const showHint = s.mode === 'practice' && !s.done && s.hintLevel > 0;
  return {
    mode: s.mode,
    trap: s.trap,
    switchOff: s.switchOff,
    batteryUnplugged: s.batteryUnplugged,
    chargerConnected: s.chargerConnected,
    lockFitted: s.lockFitted,
    lockClosed: s.lockClosed,
    provenBefore: s.provenBefore,
    testedWork: s.testedWork,
    provenAfter: s.provenAfter,
    voltage: s.voltage,
    meterReading: s.voltage === null ? '---' : `${s.voltage.toFixed(1)} V`,
    hintLevel: s.mode === 'practice' ? s.hintLevel : 0,
    hintTarget: showHint ? next.target : null,
    hintText: showHint && s.hintLevel >= 3 ? next.text : '',
    expectedAction: s.done ? null : next.expectedAction,
    message: s.message,
    wrongActions: s.wrongActions,
    elapsedSeconds: s.elapsedSeconds,
    done: s.done,
    verdict: s.verdict,
    grade: s.grade,
    reasons: [...s.reasons],
    report: s.report,
  };
}

function recordWrong(s, message) {
  s.wrongActions += 1;
  s.message = message;
  if (s.mode === 'practice' && s.hintLevel < 3) {
    s.hintLevel += 1;
    s.usedHints = true;
  }
}

function advanceStep(s, message) {
  s.message = message;
  s.stepIdleSeconds = 0;
  s.hintLevel = 0;
}

export function startRound(mode = 'practice', trap = 'charger') {
  const resolvedMode = mode === 'test' ? 'test' : 'practice';
  const resolvedTrap = trap === 'none' ? 'none' : 'charger';
  state = {
    mode: resolvedMode,
    trap: resolvedTrap,
    switchOff: false,
    batteryUnplugged: false,
    chargerConnected: resolvedTrap === 'charger',
    lockFitted: false,
    lockClosed: false,
    provenBefore: false,
    testedWork: false,
    provenAfter: false,
    voltage: null,
    hintLevel: 0,
    usedHints: false,
    stepIdleSeconds: 0,
    elapsedSeconds: 0,
    wrongActions: 0,
    message:
      resolvedMode === 'test'
        ? 'Test mode active (no hints). Isolate the scooter and verify zero energy.'
        : 'Practice mode active. Follow the isolation steps safely.',
    done: false,
    verdict: null,
    grade: null,
    reasons: [],
    log: [],
    report: null,
  };
  return toView(state);
}

export function requestHint() {
  if (!state) startRound();
  const s = state;
  if (s.done || s.mode !== 'practice') return toView(s);
  if (s.hintLevel < 3) {
    s.hintLevel += 1;
    s.usedHints = true;
  }
  return toView(s);
}

export function doAction(name) {
  if (!state) startRound();
  const s = state;
  if (s.done) return toView(s);

  const expectedAction = nextHintSpec(s).expectedAction;
  let ok = true;

  switch (name) {
    case ACTIONS.SWITCH_OFF:
      if (s.switchOff) {
        ok = false;
        recordWrong(s, 'Switch is already OFF.');
      } else {
        s.switchOff = true; clearTests(s);
        advanceStep(s, 'Key switch turned OFF.');
      }
      break;

    case ACTIONS.UNPLUG_CHARGER:
      if (!s.switchOff) {
        ok = false;
        recordWrong(s, 'Turn off the main switch before unplugging cables.');
      } else if (!s.chargerConnected) {
        ok = false;
        recordWrong(s, 'Charger is already disconnected.');
      } else {
        s.chargerConnected = false; clearTests(s);
        s.testedWork = false;
        s.provenAfter = false;
        advanceStep(s, 'Charger connector unplugged. Re-verify zero voltage before declaring safe.');
      }
      break;

    case ACTIONS.UNPLUG_BATTERY:
      if (!s.switchOff) {
        ok = false;
        recordWrong(s, 'Turn the key switch OFF before unplugging the battery.');
      } else if (s.batteryUnplugged) {
        ok = false;
        recordWrong(s, 'Battery connector is already unplugged.');
      } else {
        s.batteryUnplugged = true; clearTests(s);
        advanceStep(s, 'Main battery connector unplugged.');
      }
      break;

    case ACTIONS.FIT_LOCK:
      if (!s.batteryUnplugged) {
        ok = false;
        recordWrong(s, 'Unplug the battery connector before fitting the lockout.');
      } else if (s.lockFitted) {
        ok = false;
        recordWrong(s, 'Lockout device is already fitted.');
      } else {
        s.lockFitted = true; clearTests(s);
        advanceStep(s, 'Lockout cover fitted. Check the lock to confirm it is closed.');
      }
      break;

    case ACTIONS.CHECK_LOCK:
      if (!s.lockFitted) {
        ok = false;
        recordWrong(s, 'Fit the lockout cover before checking it.');
      } else {
        if (!s.lockClosed) clearTests(s); s.lockClosed = true;
        advanceStep(s, 'Lock verified closed.');
      }
      break;

    case ACTIONS.CHECK_KNOWN_SOURCE:
      s.voltage = PACK_VOLTAGE;
      if (!s.provenBefore) {
        s.provenBefore = true;
        advanceStep(s, `Known source reads ${PACK_VOLTAGE.toFixed(1)} V. Meter proven live.`);
      } else if (s.testedWork && !s.provenAfter) {
        s.provenAfter = true;
        advanceStep(s, `Known source still reads ${PACK_VOLTAGE.toFixed(1)} V. Meter re-verified.`);
      } else {
        s.message = `Known source reads ${PACK_VOLTAGE.toFixed(1)} V.`;
      }
      break;

    case ACTIONS.TEST_WORK_POINT:
      if (!s.provenBefore) {
        ok = false;
        recordWrong(s, 'Prove the meter on the Known Source before testing the Work Point.');
      } else {
        const isLive = !s.switchOff || !s.batteryUnplugged || s.chargerConnected;
        s.voltage = isLive ? PACK_VOLTAGE : 0.0;
        s.testedWork = true;
        s.provenAfter = false;
        advanceStep(
          s,
          isLive
            ? `Work Point reads ${PACK_VOLTAGE.toFixed(1)} V! Power is still present.`
            : 'Work Point reads 0.0 V. Re-check the meter on the Known Source.'
        );
      }
      break;

    case ACTIONS.DECLARE_SAFE: {
      const reasons = getFailureReasons(s);
      s.done = true;
      s.reasons = reasons;
      s.verdict = reasons.length === 0 ? 'SAFE' : 'NOT_SAFE';
      ok = reasons.length === 0;
      if (s.verdict === 'NOT_SAFE') {
        s.grade = 'Needs practice';
        s.message = 'Declared safe prematurely — hazard or unverified step found.';
      } else if (s.mode === 'test' && !s.usedHints && s.trap !== 'none') {
        s.grade = 'Ready for supervised hands-on';
        s.message = 'Safe! Caught the hidden danger unaided.';
      } else {
        s.grade = 'Supervised';
        s.message = 'Safe! All isolation and verification steps completed.';
      }
      break;
    }

    default:
      ok = false;
      recordWrong(s, `Unknown action: ${name}`);
      break;
  }

  s.log.push({
    time: s.elapsedSeconds,
    action: name,
    ok,
    expectedAction,
    message: s.message,
  });

  if (s.done) {
    s.report = {
      mode: s.mode,
      trap: s.trap,
      verdict: s.verdict,
      grade: s.grade,
      reasons: [...s.reasons],
      elapsedSeconds: s.elapsedSeconds,
      wrongActions: s.wrongActions,
      usedHints: s.usedHints,
      log: [...s.log],
    };
  }

  return toView(s);
}

export function tick(seconds = 1) {
  if (!state) startRound();
  const s = state;
  if (s.done || seconds <= 0) return toView(s);

  s.elapsedSeconds += seconds;
  s.stepIdleSeconds += seconds;

  if (s.mode === 'practice') {
    let nextLevel = 0;
    if (s.stepIdleSeconds >= 20) nextLevel = 3;
    else if (s.stepIdleSeconds >= 14) nextLevel = 2;
    else if (s.stepIdleSeconds >= 8) nextLevel = 1;

    if (nextLevel > s.hintLevel) {
      s.hintLevel = nextLevel;
      s.usedHints = true;
    }
  }

  return toView(s);
}

function clearTests(s) {
  s.provenBefore = false;
  s.testedWork = false;
  s.provenAfter = false;
  s.voltage = null;
}
