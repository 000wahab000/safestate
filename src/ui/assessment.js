import { ACTIONS, getExpectedSequence } from '../scene/actions.js';

const MASTERY_KEY = 'safestate_mastery_v1';
const HISTORY_KEY = 'safestate_history_v1';

function defaultStorage() {
  return typeof localStorage !== 'undefined' ? localStorage : null;
}

/**
 * Computes Li et al. (2025) VRTSS = 0.3*X + 0.2*Y + sqrt(0.25*X*Y)
 * plus four domain competency percentages from Person A's report.log.
 */
export function computeVRTSS(report) {
  const log = Array.isArray(report?.log) ? report.log : [];
  const expected = getExpectedSequence(report?.trap || 'none');

  let cursor = 0;
  let okCount = 0;
  const unusedOk = [];
  const catchUp = () => {
    while (cursor < expected.length) {
      const idx = unusedOk.indexOf(expected[cursor]);
      if (idx === -1) break;
      unusedOk.splice(idx, 1);
      cursor += 1;
    }
  };
  for (const entry of log) {
    if (!entry.ok) continue;
    okCount += 1;
    unusedOk.push(entry.action);
    catchUp();
  }

  const X = expected.length ? Math.min(1, cursor / expected.length) : 0;
  const Y = log.length ? Math.min(1, okCount / log.length) : 0;
  const vrtss = Math.min(1, 0.3 * X + 0.2 * Y + Math.sqrt(0.25 * X * Y));

  const hasOk = (action) => log.some((e) => e.ok && e.action === action);
  const wrongFor = (actions) => log.filter((e) => !e.ok && actions.includes(e.action)).length;
  const checksAfterRecovery = (trap, recovery, check) => {
    let entries = log;
    if (report?.trap === trap) {
      const index = log.findIndex((e) => e.ok && e.action === recovery);
      entries = index === -1 ? [] : log.slice(index + 1);
    }
    return entries.filter((e) => e.ok && e.action === check).length;
  };
  const verifiedLock = checksAfterRecovery('open_lock', ACTIONS.CLOSE_LOCK, ACTIONS.CHECK_LOCK) > 0;

  const isolation = Math.max(
    0,
    (hasOk(ACTIONS.SWITCH_OFF) ? 50 : 0) +
      (hasOk(ACTIONS.UNPLUG_BATTERY) ? 50 : 0) -
      wrongFor([ACTIONS.SWITCH_OFF, ACTIONS.UNPLUG_BATTERY]) * 20
  );
  const loto = Math.max(
    0,
    (hasOk(ACTIONS.FIT_LOCK) ? 50 : 0) +
      (verifiedLock ? 50 : 0) -
      wrongFor([ACTIONS.FIT_LOCK, ACTIONS.CHECK_LOCK, ACTIONS.CLOSE_LOCK]) * 20
  );
  const knownChecks = checksAfterRecovery('faulty_meter', ACTIONS.REPLACE_METER, ACTIONS.CHECK_KNOWN_SOURCE);
  const verification = Math.max(
    0,
    (knownChecks >= 1 ? 35 : 0) +
      (hasOk(ACTIONS.TEST_WORK_POINT) ? 35 : 0) +
      (knownChecks >= 2 ? 30 : 0) -
      wrongFor([ACTIONS.TEST_WORK_POINT]) * 20
  );
  const hazardCatch =
    report?.verdict === 'SAFE'
      ? Math.max(60, 100 - (report?.wrongActions || 0) * 10)
      : Math.max(10, 40 - (report?.wrongActions || 0) * 10);

  return {
    vrtss,
    orderAccuracy: X,
    actionAccuracy: Y,
    skills: { isolation, loto, verification, hazardCatch },
  };
}

/**
 * Classifies learner struggle per Verstraete et al. (2025):
 * Object Failure (wrong part), Target Failure (hesitating on target), Action Failure (repeated wrong order).
 */
export function classifyFailure({ wrongActions = 0, clickedKey = null, dwellKey = null, hintTarget = null }) {
  if (wrongActions >= 2) return 'Action Failure';
  if (clickedKey && hintTarget && clickedKey !== hintTarget) return 'Object Failure';
  if (dwellKey && hintTarget && dwellKey === hintTarget) return 'Target Failure';
  return wrongActions > 0 ? 'Object Failure' : 'Action Failure';
}

export function getMasteredSteps(store = defaultStorage()) {
  if (!store) return {};
  try {
    return JSON.parse(store.getItem(MASTERY_KEY) || '{}');
  } catch {
    return {};
  }
}

export function updateMastery(report, store = defaultStorage()) {
  if (!store || !report || report.verdict !== 'SAFE') return getMasteredSteps(store);
  const mastered = getMasteredSteps(store);
  const failedActions = new Set((report.log || []).filter((e) => !e.ok).map((e) => e.action));
  for (const entry of report.log || []) {
    if (entry.ok && !failedActions.has(entry.action)) {
      mastered[entry.action] = true;
    }
  }
  try {
    store.setItem(MASTERY_KEY, JSON.stringify(mastered));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
  return mastered;
}

export function loadHistory(store = defaultStorage()) {
  if (!store) return [];
  try {
    return JSON.parse(store.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveAttempt(report, score, store = defaultStorage()) {
  if (!store || !report) return [];
  const history = loadHistory(store);
  history.push({
    at: new Date().toISOString(),
    mode: report.mode,
    trap: report.trap,
    verdict: report.verdict,
    vrtss: Math.round(score.vrtss * 100),
    elapsedSeconds: report.elapsedSeconds,
    wrongActions: report.wrongActions,
    usedHints: Boolean(report.usedHints),
  });
  const trimmed = history.slice(-12);
  try {
    store.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}
