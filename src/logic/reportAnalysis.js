import { ACTIONS, getExpectedSequence } from '../scene/actions.js';

export const ACTION_LABELS = Object.freeze({
  [ACTIONS.SWITCH_OFF]: 'Turn Key Switch OFF',
  [ACTIONS.UNPLUG_CHARGER]: 'Unplug Charger Connector',
  [ACTIONS.UNPLUG_BATTERY]: 'Unplug 54V Battery Connector',
  [ACTIONS.FIT_LOCK]: 'Fit LOTO Lockout Cover',
  [ACTIONS.CHECK_LOCK]: 'Check Lockout Latch',
  [ACTIONS.CLOSE_LOCK]: 'Close Lockout Latch',
  [ACTIONS.CHECK_KNOWN_SOURCE]: 'Probe Known 54V Source',
  [ACTIONS.REPLACE_METER]: 'Replace Faulty Meter',
  [ACTIONS.TEST_WORK_POINT]: 'Test Work Point (MCU)',
  [ACTIONS.DECLARE_SAFE]: 'Declare Safe to Work',
});

export const TRAP_LABELS = Object.freeze({
  none: 'No Trap',
  charger: 'Charger Connected',
  faulty_meter: 'Faulty Meter',
  open_lock: 'Open Lock',
  random: 'Random',
});

export const MODE_LABELS = Object.freeze({
  practice: 'Practice',
  test: 'Test',
});

const LOTO_CORE_SEQUENCE = Object.freeze([
  ACTIONS.SWITCH_OFF,
  ACTIONS.UNPLUG_BATTERY,
  ACTIONS.FIT_LOCK,
  ACTIONS.CHECK_LOCK,
  ACTIONS.CHECK_KNOWN_SOURCE,
  ACTIONS.TEST_WORK_POINT,
  ACTIONS.CHECK_KNOWN_SOURCE,
]);

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return 'Unknown date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  try {
    return date.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return date.toISOString().replace('T', ' ').slice(0, 16);
  }
}

export function getTrapLabel(trap, selectedTrap) {
  const resolved = TRAP_LABELS[trap] || trap || 'Unknown';
  if (selectedTrap === 'random' && trap && trap !== 'random') {
    return `Random (${resolved})`;
  }
  if (selectedTrap && TRAP_LABELS[selectedTrap]) {
    return TRAP_LABELS[selectedTrap];
  }
  return resolved;
}

export function getActionLabel(action) {
  return ACTION_LABELS[action] || String(action || 'Unknown Action');
}

function isFaultyMeterReading(entry) {
  return (
    entry.action === ACTIONS.CHECK_KNOWN_SOURCE &&
    entry.ok &&
    typeof entry.message === 'string' &&
    /0\.0\s*v/i.test(entry.message)
  );
}

function isOpenLockDiscovery(entry) {
  return (
    entry.action === ACTIONS.CHECK_LOCK &&
    entry.ok &&
    typeof entry.message === 'string' &&
    /latch was open/i.test(entry.message)
  );
}

function isLiveWorkPointReading(entry) {
  return (
    entry.action === ACTIONS.TEST_WORK_POINT &&
    entry.ok &&
    typeof entry.message === 'string' &&
    (/54\.0\s*v/i.test(entry.message) || /power is still present/i.test(entry.message))
  );
}

function computeProgressDelta(currentVrtssPct, history, attemptIndex = null) {
  const list = Array.isArray(history) ? history : [];
  if (list.length === 0) {
    return {
      hasPrevious: false,
      previousVrtss: null,
      currentVrtss: currentVrtssPct,
      delta: null,
      label: 'First recorded attempt',
    };
  }

  let prevEntry = null;
  if (attemptIndex !== null && attemptIndex > 0 && attemptIndex < list.length) {
    prevEntry = list[attemptIndex - 1];
  } else if (attemptIndex === 0) {
    prevEntry = null;
  } else if (list.length >= 2) {
    prevEntry = list[list.length - 2];
  }

  if (!prevEntry || typeof prevEntry.vrtss !== 'number') {
    return {
      hasPrevious: false,
      previousVrtss: null,
      currentVrtss: currentVrtssPct,
      delta: null,
      label: 'First recorded attempt',
    };
  }

  const delta = currentVrtssPct - prevEntry.vrtss;
  let label;
  if (delta > 0) {
    label = `+${delta}% score improvement vs previous attempt (${prevEntry.vrtss}% -> ${currentVrtssPct}%)`;
  } else if (delta < 0) {
    label = `${delta}% vs previous attempt (${prevEntry.vrtss}% -> ${currentVrtssPct}%)`;
  } else {
    label = `Same score as previous attempt (${currentVrtssPct}%)`;
  }

  return {
    hasPrevious: true,
    previousVrtss: prevEntry.vrtss,
    currentVrtss: currentVrtssPct,
    delta,
    label,
  };
}

function normalizeScore(score) {
  const rawVrtss = typeof score?.vrtss === 'number' ? score.vrtss : 0;
  const vrtss = rawVrtss > 1 ? Math.min(1, rawVrtss / 100) : Math.max(0, rawVrtss);
  const orderAccuracy = typeof score?.orderAccuracy === 'number' ? score.orderAccuracy : 0;
  const actionAccuracy = typeof score?.actionAccuracy === 'number' ? score.actionAccuracy : 0;
  const skills = {
    isolation: Math.round(score?.skills?.isolation ?? 0),
    loto: Math.round(score?.skills?.loto ?? 0),
    verification: Math.round(score?.skills?.verification ?? 0),
    hazardCatch: Math.round(score?.skills?.hazardCatch ?? 0),
  };

  return {
    vrtss,
    vrtssPct: Math.round(vrtss * 100),
    orderAccuracy,
    orderAccuracyPct: Math.round(orderAccuracy * 100),
    actionAccuracy,
    actionAccuracyPct: Math.round(actionAccuracy * 100),
    skills,
  };
}

function checkLiveDeadLiveOrder(log, trap) {
  const okEntries = log.filter((e) => e.ok);
  const lastUnplugBatteryIdx = okEntries.reduce(
    (acc, e, i) => (e.action === ACTIONS.UNPLUG_BATTERY ? i : acc),
    -1
  );
  const lastUnplugChargerIdx = okEntries.reduce(
    (acc, e, i) => (e.action === ACTIONS.UNPLUG_CHARGER ? i : acc),
    -1
  );
  const lastLockCheckIdx = okEntries.reduce(
    (acc, e, i) => (e.action === ACTIONS.CHECK_LOCK ? i : acc),
    -1
  );
  const earlyLdlBeforeIsolation = okEntries.find(
    (e, i) =>
      (e.action === ACTIONS.CHECK_KNOWN_SOURCE || e.action === ACTIONS.TEST_WORK_POINT) &&
      ((lastUnplugBatteryIdx !== -1 && i < lastUnplugBatteryIdx) ||
        (lastLockCheckIdx !== -1 && i < lastLockCheckIdx))
  );

  // Check if valid post-isolation LDL sequence exists
  const isolationDoneIdx = Math.max(
    lastUnplugBatteryIdx,
    trap === 'charger' ? lastUnplugChargerIdx : -1,
    lastLockCheckIdx
  );
  const afterIso = isolationDoneIdx === -1 ? [] : okEntries.slice(isolationDoneIdx + 1);
  const validKnown = afterIso.filter(
    (e) => e.action === ACTIONS.CHECK_KNOWN_SOURCE && !isFaultyMeterReading(e)
  );
  const liveFirstIdx = afterIso.findIndex(
    (e) => e.action === ACTIONS.CHECK_KNOWN_SOURCE && !isFaultyMeterReading(e)
  );
  const deadIdx =
    liveFirstIdx === -1
      ? -1
      : afterIso.findIndex((e, i) => i > liveFirstIdx && e.action === ACTIONS.TEST_WORK_POINT);
  const liveSecondIdx =
    deadIdx === -1
      ? -1
      : afterIso.findIndex(
          (e, i) =>
            i > deadIdx && e.action === ACTIONS.CHECK_KNOWN_SOURCE && !isFaultyMeterReading(e)
        );

  const hasValidPostIsolationLdl = liveFirstIdx !== -1 && deadIdx !== -1 && liveSecondIdx !== -1;
  const earlyLdlBeforeCharger =
    trap === 'charger' &&
    lastUnplugChargerIdx !== -1 &&
    okEntries.some((e, i) => e.action === ACTIONS.TEST_WORK_POINT && i < lastUnplugChargerIdx);

  return {
    earlyLdlBeforeIsolation: earlyLdlBeforeIsolation || null,
    earlyLdlBeforeCharger,
    hasValidPostIsolationLdl,
    postIsolationKnownCount: validKnown.length,
    isolationDoneIdx,
  };
}

function buildTimeline(log, trap, expectedSeq) {
  let cursor = 0;
  let seenOpenLockDiscovery = false;
  let seenFaultyMeterReading = false;

  return log.map((entry, index) => {
    const time = Number(entry.time) || 0;
    const stepLabel = getActionLabel(entry.action);
    let status = 'INFO';
    let note = entry.message || '';

    if (!entry.ok) {
      status = 'ERROR';
      if (entry.action === ACTIONS.DECLARE_SAFE) {
        note = entry.message || 'Unsafe declaration before isolation and verification were complete.';
      } else if (entry.expectedAction && entry.expectedAction !== entry.action) {
        note = `${entry.message || 'Action rejected.'} Expected: ${getActionLabel(entry.expectedAction)}.`.trim();
      } else if (!note) {
        note = 'Action was rejected as unsafe or out of sequence.';
      }
    } else if (trap === 'open_lock' && isOpenLockDiscovery(entry)) {
      seenOpenLockDiscovery = true;
      status = 'WARNING';
      note = entry.message || 'Open latch detected — required a second lock check.';
    } else if (trap === 'faulty_meter' && isFaultyMeterReading(entry)) {
      seenFaultyMeterReading = true;
      status = 'WARNING';
      note = entry.message || 'Meter read 0.0 V on the known 54.0 V source (faulty reading).';
    } else if (isLiveWorkPointReading(entry)) {
      status = 'WARNING';
      note = entry.message || 'Work Point still live at 54.0 V — hidden energy source present.';
    } else if (entry.action === ACTIONS.DECLARE_SAFE) {
      status = 'GOOD';
      note = entry.message || 'All isolation, LOTO, and Live-Dead-Live checks verified safe.';
    } else if (expectedSeq[cursor] === entry.action) {
      status = 'GOOD';
      cursor += 1;
      if (trap === 'open_lock' && seenOpenLockDiscovery && entry.action === ACTIONS.CHECK_LOCK) {
        note = entry.message || 'Latch closed and verified.';
      } else if (
        trap === 'faulty_meter' &&
        seenFaultyMeterReading &&
        entry.action === ACTIONS.CHECK_KNOWN_SOURCE
      ) {
        note = entry.message || 'Meter re-proven live at 54.0 V.';
      }
    } else {
      // Detect early Live-Dead-Live or out-of-order valid action
      const isLdlAction =
        entry.action === ACTIONS.CHECK_KNOWN_SOURCE || entry.action === ACTIONS.TEST_WORK_POINT;
      const beforeBatteryOrLock =
        isLdlAction &&
        !log
          .slice(0, index)
          .some((prev) => prev.ok && prev.action === ACTIONS.UNPLUG_BATTERY);

      if (beforeBatteryOrLock) {
        status = 'WARNING';
        note = `${note ? `${note} ` : ''}Tested before battery was unplugged — reading will be invalidated.`.trim();
      } else if (entry.expectedAction && entry.expectedAction !== entry.action) {
        status = 'INFO';
        note = note || `Performed before ${getActionLabel(entry.expectedAction)}.`;
      } else {
        status = 'GOOD';
      }
    }

    return {
      index: index + 1,
      time,
      timeLabel: formatDuration(time),
      action: entry.action,
      stepLabel,
      status,
      note,
    };
  });
}

function buildStrengths({ report, log, mode, trap, scoreInfo, ldlInfo, isExactOrder }) {
  const strengths = [];
  const isSafe = report?.verdict === 'SAFE';
  const okEntries = log.filter((e) => e.ok);
  const wrongCount = Number(report?.wrongActions) || log.filter((e) => !e.ok).length;

  const hasAction = (action) => okEntries.some((e) => e.action === action);
  const lockChecks = okEntries.filter((e) => e.action === ACTIONS.CHECK_LOCK);
  const knownChecks = okEntries.filter((e) => e.action === ACTIONS.CHECK_KNOWN_SOURCE);
  const faultyReadings = okEntries.filter(isFaultyMeterReading);
  const openLockHits = okEntries.filter(isOpenLockDiscovery);

  if (isSafe && isExactOrder && wrongCount === 0) {
    strengths.push('Completed the full isolation and LOTO sequence in exact order with zero mistakes.');
  } else if (
    hasAction(ACTIONS.SWITCH_OFF) &&
    hasAction(ACTIONS.UNPLUG_BATTERY) &&
    hasAction(ACTIONS.FIT_LOCK) &&
    hasAction(ACTIONS.CHECK_LOCK) &&
    wrongCount === 0
  ) {
    strengths.push('Executed all core power-isolation and lockout steps cleanly without errors.');
  }

  if (trap === 'charger' && hasAction(ACTIONS.UNPLUG_CHARGER)) {
    if (ldlInfo.earlyLdlBeforeCharger) {
      strengths.push(
        'Caught the charger back-feed trap after reading live voltage at the work point, unplugged the charger, and re-verified.'
      );
    } else {
      strengths.push('Proactively caught and unplugged the connected charger to prevent back-feed energy.');
    }
  }

  if (trap === 'faulty_meter') {
    const validAfterFault = knownChecks.filter((e) => !isFaultyMeterReading(e)).length;
    if (validAfterFault >= 2 && isSafe) {
      strengths.push(
        'Caught the faulty meter trap (0.0 V on the known 54V source) and re-proved the meter live before and after testing.'
      );
    } else if (faultyReadings.length > 0 && validAfterFault >= 1) {
      strengths.push('Detected the anomalous 0.0 V reading on the known live source and re-tested the meter.');
    }
  }

  if (trap === 'open_lock') {
    if (openLockHits.length > 0 && lockChecks.length >= 2) {
      strengths.push('Caught the open-lock trap and verified the lockout latch a second time until fully closed.');
    }
  }

  if (ldlInfo.hasValidPostIsolationLdl) {
    const elapsed = Number(report?.elapsedSeconds) || 0;
    if (elapsed > 0 && elapsed <= 45 && wrongCount === 0) {
      strengths.push('Performed a fast, accurate Live-Dead-Live verification sequence after full isolation.');
    } else {
      strengths.push('Completed the Live-Dead-Live sequence (Known 54V -> Work Point 0V -> Known 54V) in proper order.');
    }
  }

  if (mode === 'practice' && !report?.usedHints && isSafe) {
    strengths.push('Zero hints requested in Practice mode — demonstrated independent recall.');
  }

  if (mode === 'test' && isSafe && !report?.usedHints) {
    if (trap !== 'none') {
      strengths.push(`Passed blind Test mode unaided while handling the ${TRAP_LABELS[trap] || trap} scenario.`);
    } else {
      strengths.push('Passed blind Test mode unaided with all safety checks verified.');
    }
  }

  if (isSafe && scoreInfo.vrtssPct >= 90 && strengths.length === 0) {
    strengths.push(`Strong overall execution with a ${scoreInfo.vrtssPct}% VRTSS score.`);
  }

  if (strengths.length === 0 && okEntries.length > 0) {
    const first = okEntries[0];
    strengths.push(`Successfully completed ${okEntries.length} valid action${okEntries.length === 1 ? '' : 's'} (starting with ${getActionLabel(first.action)}).`);
  }

  if (strengths.length === 0) {
    strengths.push('Completed a round attempt to establish a baseline safety profile.');
  }

  return strengths;
}

function buildMistakes({ report, log, mode, trap, ldlInfo }) {
  const mistakes = [];
  const isSafe = report?.verdict === 'SAFE';
  const okEntries = log.filter((e) => e.ok);

  // 1. Wrong/rejected actions with exact timestamps
  for (const entry of log) {
    if (entry.ok) continue;
    const at = formatDuration(entry.time);
    const actionLabel = getActionLabel(entry.action);
    if (entry.action === ACTIONS.DECLARE_SAFE) {
      const reasonSummary = (report?.reasons || []).join(' ');
      mistakes.push(
        `At ${at}: Unsafe "Declare Safe" (${actionLabel})${reasonSummary ? ` — ${reasonSummary}` : ''}`
      );
    } else if (entry.expectedAction && entry.expectedAction !== entry.action) {
      mistakes.push(
        `At ${at}: Out-of-order ${actionLabel} (expected ${getActionLabel(entry.expectedAction)}). ${entry.message || ''}`.trim()
      );
    } else {
      mistakes.push(`At ${at}: ${actionLabel} failed. ${entry.message || ''}`.trim());
    }
  }

  // 2. Out-of-order Live-Dead-Live performed before battery unplug / lockout
  if (ldlInfo.earlyLdlBeforeIsolation) {
    const entry = ldlInfo.earlyLdlBeforeIsolation;
    const at = formatDuration(entry.time);
    mistakes.push(
      `At ${at}: Started Live-Dead-Live (${getActionLabel(entry.action)}) before completing battery isolation and lockout, invalidating the earlier reading.`
    );
  }

  // 3. Trap-specific missed checks
  const hasOk = (action) => okEntries.some((e) => e.action === action);
  const lockChecks = okEntries.filter((e) => e.action === ACTIONS.CHECK_LOCK);
  const knownChecks = okEntries.filter((e) => e.action === ACTIONS.CHECK_KNOWN_SOURCE);
  const validKnownChecks = knownChecks.filter((e) => !isFaultyMeterReading(e));
  const faultyHits = knownChecks.filter(isFaultyMeterReading);

  const skippedSteps = [];
  if (!hasOk(ACTIONS.SWITCH_OFF)) skippedSteps.push(ACTIONS.SWITCH_OFF);
  if (trap === 'charger' && !hasOk(ACTIONS.UNPLUG_CHARGER)) skippedSteps.push(ACTIONS.UNPLUG_CHARGER);
  if (!hasOk(ACTIONS.UNPLUG_BATTERY)) skippedSteps.push(ACTIONS.UNPLUG_BATTERY);
  if (!hasOk(ACTIONS.FIT_LOCK)) skippedSteps.push(ACTIONS.FIT_LOCK);
  if (!hasOk(ACTIONS.CHECK_LOCK)) skippedSteps.push(ACTIONS.CHECK_LOCK);
  if (!hasOk(ACTIONS.TEST_WORK_POINT)) skippedSteps.push(ACTIONS.TEST_WORK_POINT);

  for (const action of skippedSteps) {
    const hint =
      action === ACTIONS.UNPLUG_CHARGER
        ? 'leaving the charger connected to back-feed 54V.'
        : action === ACTIONS.CHECK_LOCK
          ? 'leaving the lockout latch unverified.'
          : 'required before declaring safe.';
    mistakes.push(`Skipped step: ${getActionLabel(action)} (${action}) — ${hint}`);
  }

  if (trap === 'open_lock' && hasOk(ACTIONS.CHECK_LOCK) && lockChecks.length < 2) {
    const firstLock = lockChecks[0];
    mistakes.push(
      `At ${formatDuration(firstLock.time)}: Checked the lockout latch only once — the open-lock trap was not pushed shut and re-verified.`
    );
  }

  if (trap === 'faulty_meter') {
    if (knownChecks.length === 0) {
      mistakes.push('Skipped Live-Dead-Live: Never proved the meter on the known 54V source.');
    } else if (faultyHits.length > 0 && validKnownChecks.length < 2 && !isSafe) {
      const hit = faultyHits[0];
      mistakes.push(
        `At ${formatDuration(hit.time)}: Accepted a 0.0 V reading on the known live 54V source without re-proving the meter (faulty meter trap missed).`
      );
    } else if (validKnownChecks.length < 2 && !isSafe) {
      mistakes.push('Incomplete Live-Dead-Live: Meter was not re-verified on the known 54V source after testing the work point.');
    }
  } else if (hasOk(ACTIONS.TEST_WORK_POINT) && !ldlInfo.hasValidPostIsolationLdl && !isSafe) {
    const alreadyCovered = mistakes.some((m) => m.includes('Live-Dead-Live'));
    if (!alreadyCovered) {
      mistakes.push(
        'Incomplete Live-Dead-Live: Must prove the meter on the known 54V source both before and after testing the work point.'
      );
    }
  }

  // 4. Hint reliance in Practice mode
  if (mode === 'practice' && report?.usedHints) {
    mistakes.push(
      'Used Practice-mode hints during this round — aim to repeat the sequence without prompts before attempting Test mode.'
    );
  }

  return mistakes;
}

function buildKeyPoints({ report, trap, mistakes, ldlInfo }) {
  const points = [];
  const add = (text) => {
    if (!points.includes(text)) points.push(text);
  };

  if (trap === 'charger') {
    add('Always unplug the external charger connector after turning the key switch OFF — a connected charger can back-feed 54V even when the battery pack is unplugged.');
  } else if (trap === 'faulty_meter') {
    add('Never trust a 0.0 V reading on a dead circuit until the multimeter proves 54.0 V on a known live source before and after testing.');
  } else if (trap === 'open_lock') {
    add('Physically tug and verify every lockout latch closed — a fitted cover with an open latch does not guarantee zero re-energization risk.');
  }

  const mistakeText = mistakes.join(' ').toLowerCase();
  if (mistakeText.includes('live-dead-live') || !ldlInfo.hasValidPostIsolationLdl) {
    add('Follow strict Live-Dead-Live order AFTER full isolation: Known 54V source -> Work Point (0.0 V) -> Known 54V source again.');
  }
  if (mistakeText.includes('out-of-order') || mistakeText.includes('unplug battery') || mistakeText.includes('switch off')) {
    add('Isolate in strict order: Key Switch OFF -> Unplug Charger (if present) -> Unplug 54V Battery -> Fit Lockout -> Verify Lock Closed -> Live-Dead-Live.');
  }
  if (report?.verdict === 'NOT_SAFE') {
    add('Never declare a 54V EV system safe to work until every energy source is isolated, locked out, and proven dead with a verified meter.');
  }

  // Fill with core baseline EV safety takeaways up to 4 points
  add('Any change to energy state (unplugging a battery or charger, closing a lock) invalidates previous meter readings — always re-verify zero energy.');
  add('Treat 54V EV traction packs and controller DC-bus terminals as live hazards until proven 0.0 V with a working meter.');

  return points.slice(0, 4);
}

function buildRecommendedNextStep({ report, mode, trap, scoreInfo, mistakes }) {
  const isSafe = report?.verdict === 'SAFE';
  const trapName = TRAP_LABELS[trap] || trap;
  const log = Array.isArray(report?.log) ? report.log : [];
  const okEntries = log.filter((e) => e.ok);

  if (!isSafe) {
    if (trap === 'charger' && !okEntries.some((e) => e.action === ACTIONS.UNPLUG_CHARGER)) {
      return `Retry Practice mode with "${trapName}" and focus on unplugging the charger connector immediately after turning the key switch OFF.`;
    }
    if (trap === 'faulty_meter') {
      return `Retry Practice mode with "${trapName}" and focus on re-testing the Known 54V Source whenever the meter shows 0.0 V.`;
    }
    if (trap === 'open_lock') {
      return `Retry Practice mode with "${trapName}" and focus on checking the lockout latch a second time until it is confirmed closed.`;
    }
    const firstFailed = log.find((e) => !e.ok && e.action !== ACTIONS.DECLARE_SAFE);
    if (firstFailed?.expectedAction) {
      return `Retry Practice mode and focus on "${getActionLabel(firstFailed.expectedAction)}" in exact sequence before advancing to the next step.`;
    }
    if (mistakes.some((m) => m.includes('Live-Dead-Live'))) {
      return 'Retry Practice mode and focus on completing the full Live-Dead-Live check (Known Source -> Work Point -> Known Source) after fitting and verifying the lock.';
    }
    return `Retry Practice mode with "${trapName}" and review the missed steps listed above before attempting Test mode.`;
  }

  if (mode === 'practice' && report?.usedHints) {
    return `Try Test mode with "${trapName}" (no hints) to confirm you can recall every step independently.`;
  }

  if (mode === 'practice') {
    return `You passed Practice without hints — switch to Test mode with "${trapName}" or try "Random" trap for an unaided check.`;
  }

  if (mode === 'test' && trap !== 'none' && scoreInfo.vrtssPct >= 90) {
    return 'Run a blind Test with "Random" trap to confirm consistent recall across all three fault scenarios, then proceed to supervised hands-on bay training.';
  }

  return `Repeat Test mode with "${trapName}" to push your VRTSS score above 90%, or test yourself against "Random" trap.`;
}

function checkExactOrder(log, expectedSeq) {
  let cursor = 0;
  for (const entry of log) {
    if (!entry.ok) return false;
    if (cursor < expectedSeq.length && entry.action === expectedSeq[cursor]) {
      cursor += 1;
    }
  }
  return cursor === expectedSeq.length;
}

/**
 * Pure deterministic analysis of a completed SafeState round.
 * Zero DOM or Three.js dependencies.
 */
export function analyzeRound({
  report,
  score,
  mode,
  trap,
  selectedTrap,
  history = [],
  traineeName = '',
  completedAt = null,
  attemptIndex = null,
} = {}) {
  const safeReport = report || {};
  const resolvedMode = mode || safeReport.mode || 'practice';
  const resolvedTrap = trap || safeReport.trap || 'none';
  const resolvedSelectedTrap = selectedTrap || safeReport.selectedTrap || resolvedTrap;
  const log = Array.isArray(safeReport.log) ? safeReport.log : [];
  const expectedSeq = getExpectedSequence(resolvedTrap);

  const scoreInfo = normalizeScore(score);
  const progressDelta = computeProgressDelta(scoreInfo.vrtssPct, history, attemptIndex);
  const ldlInfo = checkLiveDeadLiveOrder(log, resolvedTrap);
  const isExactOrder = checkExactOrder(log, expectedSeq);
  const timeline = buildTimeline(log, resolvedTrap, expectedSeq);

  const strengths = buildStrengths({
    report: { ...safeReport, mode: resolvedMode, trap: resolvedTrap },
    log,
    mode: resolvedMode,
    trap: resolvedTrap,
    scoreInfo,
    ldlInfo,
    isExactOrder,
  });

  const mistakes = buildMistakes({
    report: { ...safeReport, mode: resolvedMode, trap: resolvedTrap },
    log,
    mode: resolvedMode,
    trap: resolvedTrap,
    ldlInfo,
  });

  const keyPoints = buildKeyPoints({
    report: { ...safeReport, mode: resolvedMode, trap: resolvedTrap },
    trap: resolvedTrap,
    mistakes,
    ldlInfo,
  });

  const recommendedNextStep = buildRecommendedNextStep({
    report: { ...safeReport, mode: resolvedMode, trap: resolvedTrap },
    mode: resolvedMode,
    trap: resolvedTrap,
    scoreInfo,
    mistakes,
  });

  const elapsedSeconds = Number(safeReport.elapsedSeconds) || 0;
  const wrongActions = Number(safeReport.wrongActions) || log.filter((e) => !e.ok).length;
  const verdict = safeReport.verdict === 'SAFE' ? 'SAFE' : 'NOT_SAFE';
  const cleanName = typeof traineeName === 'string' ? traineeName.trim() : '';

  return {
    traineeName: cleanName,
    completedAt: completedAt || new Date().toISOString(),
    completedAtLabel: formatTimestamp(completedAt || new Date().toISOString()),
    mode: resolvedMode,
    modeLabel: MODE_LABELS[resolvedMode] || resolvedMode,
    trap: resolvedTrap,
    selectedTrap: resolvedSelectedTrap,
    trapLabel: getTrapLabel(resolvedTrap, resolvedSelectedTrap),
    verdict,
    verdictLabel: verdict === 'SAFE' ? 'SAFE TO WORK' : 'NOT SAFE',
    grade: safeReport.grade || (verdict === 'SAFE' ? 'Supervised' : 'Needs practice'),
    reasons: Array.isArray(safeReport.reasons) ? [...safeReport.reasons] : [],
    elapsedSeconds,
    durationLabel: formatDuration(elapsedSeconds),
    wrongActions,
    usedHints: Boolean(safeReport.usedHints),
    score: scoreInfo,
    progressDelta,
    strengths,
    mistakes,
    keyPoints,
    recommendedNextStep,
    timeline,
    hasLog: log.length > 0,
    expectedStepCount: Math.max(expectedSeq.length, LOTO_CORE_SEQUENCE.length + 1),
  };
}

/**
 * Generates a clean, lightly formatted plain-text summary suitable for
 * WhatsApp, Email, Clipboard copy, and the Web Share API.
 */
export function formatShareSummary(analysis) {
  if (!analysis) return '';
  const trainee = analysis.traineeName || 'Not specified';
  const lines = [
    'SafeState - EV Battery Isolation Performance Report',
    `Trainee: ${trainee}`,
    `Date: ${analysis.completedAtLabel || formatTimestamp(analysis.completedAt)}`,
    `Mode: ${analysis.modeLabel} | Scenario: ${analysis.trapLabel}`,
    `Verdict: ${analysis.verdictLabel} | VRTSS Score: ${analysis.score.vrtssPct}%`,
    `Time: ${analysis.durationLabel} | Mistakes: ${analysis.wrongActions} | Hints Used: ${analysis.usedHints ? 'Yes' : 'No'}`,
    `Progress: ${analysis.progressDelta?.label || 'First recorded attempt'}`,
    '',
    'Competency Breakdown:',
    `- Power Isolation: ${analysis.score.skills.isolation}%`,
    `- LOTO Lockout: ${analysis.score.skills.loto}%`,
    `- Live-Dead-Live Proof: ${analysis.score.skills.verification}%`,
    `- Hazard & Trap Catch: ${analysis.score.skills.hazardCatch}%`,
  ];

  if (analysis.strengths?.length) {
    lines.push('', 'What Went Well:');
    for (const item of analysis.strengths.slice(0, 3)) {
      lines.push(`- ${item}`);
    }
  }

  if (analysis.mistakes?.length) {
    lines.push('', 'Areas to Improve:');
    for (const item of analysis.mistakes.slice(0, 4)) {
      lines.push(`- ${item}`);
    }
  } else {
    lines.push('', 'Areas to Improve:', '- None recorded. Clean safety execution.');
  }

  if (analysis.keyPoints?.length) {
    lines.push('', 'Key Points to Remember:');
    for (const item of analysis.keyPoints.slice(0, 2)) {
      lines.push(`- ${item}`);
    }
  }

  if (analysis.recommendedNextStep) {
    lines.push('', `Recommended Next Step: ${analysis.recommendedNextStep}`);
  }

  return lines.join('\n');
}

/**
 * Builds encoded WhatsApp and Email share URLs from an analyzed report.
 */
export function buildShareLinks(analysis) {
  const summaryText = formatShareSummary(analysis);
  const who = analysis?.traineeName ? ` - ${analysis.traineeName}` : '';
  const verdict = analysis?.verdictLabel || 'Report';
  const pct = analysis?.score?.vrtssPct ?? 0;
  const emailSubject = `SafeState Report${who} (${verdict}, ${pct}%)`;

  return {
    summaryText,
    emailSubject,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(summaryText)}`,
    emailUrl: `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(summaryText)}`,
  };
}
