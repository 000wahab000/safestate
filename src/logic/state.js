import { ACTIONS } from '../scene/actions.js';
import { PACK_VOLTAGE, getWorkPointVoltage, getFailureReasons } from './rules.js';
import { nextHintSpec, applyTickHints, applyRequestHint } from './hints.js';
import { appendLog, buildReport } from './report.js';

let state = null;

function toView(s) {
  const next = nextHintSpec(s);
  const showHint = s.mode === 'practice' && !s.done && s.hintLevel > 0;
  return {
    mode: s.mode,
    trap: s.trap,
    selectedTrap: s.selectedTrap,
    switchOff: s.switchOff,
    batteryUnplugged: s.batteryUnplugged,
    chargerConnected: s.chargerConnected,
    lockFitted: s.lockFitted,
    lockClosed: s.lockClosed,
    needsLockClose: s.trap === 'open_lock' && s.lockOpenDetected && !s.lockRepaired,
    needsMeterReplacement: s.trap === 'faulty_meter' && s.meterFaultDetected && !s.meterReplaced,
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

function clearTests(s) {
  s.provenBefore = false;
  s.testedWork = false;
  s.provenAfter = false;
  s.voltage = null;
}

const TRAPS = ['charger', 'faulty_meter', 'open_lock'];

export function startRound(mode = 'practice', trap = 'charger') {
  const resolvedMode = mode === 'test' ? 'test' : 'practice';
  const resolvedTrap =
    trap === 'random'
      ? TRAPS[Math.floor(Math.random() * TRAPS.length)]
      : trap === 'none' || TRAPS.includes(trap)
        ? trap
        : 'charger';
  state = {
    mode: resolvedMode,
    trap: resolvedTrap,
    selectedTrap: trap === 'random' ? 'random' : resolvedTrap,
    lockOpenDetected: false,
    lockRepaired: false,
    meterFaultDetected: false,
    meterReplaced: false,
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
  applyRequestHint(s);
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
        s.switchOff = true;
        clearTests(s);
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
        s.chargerConnected = false;
        clearTests(s);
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
        s.batteryUnplugged = true;
        clearTests(s);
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
        s.lockFitted = true;
        clearTests(s);
        advanceStep(s, 'Lockout cover fitted. Check the lock to confirm it is closed.');
      }
      break;

    case ACTIONS.CHECK_LOCK:
      if (!s.lockFitted) {
        ok = false;
        recordWrong(s, 'Fit the lockout cover before checking it.');
      } else if (s.trap === 'open_lock' && !s.lockRepaired) {
        s.lockClosed = false;
        const message = 'Lockout cover is NOT closed. Select the lock to close it.';
        if (!s.lockOpenDetected) {
          s.lockOpenDetected = true;
          advanceStep(s, message);
        } else {
          s.message = message;
        }
      } else {
        if (!s.lockClosed) clearTests(s);
        s.lockClosed = true;
        advanceStep(s, 'Lock verified closed.');
      }
      break;

    case ACTIONS.CLOSE_LOCK:
      if (s.trap === 'open_lock' && s.lockOpenDetected && !s.lockRepaired) {
        s.lockRepaired = true;
        clearTests(s);
        advanceStep(s, 'Lockout latch closed. Check the lock to verify it.');
      } else {
        ok = false;
        recordWrong(s, 'There is no detected open lock to close.');
      }
      break;

    case ACTIONS.REPLACE_METER:
      if (s.trap === 'faulty_meter' && s.meterFaultDetected && !s.meterReplaced) {
        s.meterReplaced = true;
        clearTests(s);
        advanceStep(s, 'Faulty meter replaced. Prove the new meter on the Known Source.');
      } else {
        ok = false;
        recordWrong(s, 'There is no detected faulty meter to replace.');
      }
      break;

    case ACTIONS.CHECK_KNOWN_SOURCE:
      if (s.trap === 'faulty_meter' && !s.meterReplaced) {
        s.voltage = 0.0;
        const message = 'Known source reads 0.0 V — meter is faulty. Select the multimeter to replace it.';
        if (!s.meterFaultDetected) {
          s.meterFaultDetected = true;
          advanceStep(s, message);
        } else {
          s.message = message;
        }
      } else {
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
      }
      break;

    case ACTIONS.TEST_WORK_POINT:
      if (!s.provenBefore) {
        ok = false;
        recordWrong(s, 'Prove the meter on the Known Source before testing the Work Point.');
      } else {
        const voltage = getWorkPointVoltage(s);
        const isLive = voltage > 0;
        s.voltage = voltage;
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

  appendLog(s, { action: name, ok, expectedAction });

  if (s.done) {
    s.report = buildReport(s);
  }

  return toView(s);
}

export function tick(seconds = 1) {
  if (!state) startRound();
  const s = state;
  if (s.done || seconds <= 0) return toView(s);

  s.elapsedSeconds += seconds;
  s.stepIdleSeconds += seconds;
  applyTickHints(s);

  return toView(s);
}
