/**
 * Appends an action entry to the round's log.
 */
export function appendLog(s, { action, ok, expectedAction }) {
  s.log.push({
    time: s.elapsedSeconds,
    action,
    ok,
    expectedAction,
    message: s.message,
  });
}

/**
 * Builds the final competency report snapshot when a round completes.
 */
export function buildReport(s) {
  return {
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
