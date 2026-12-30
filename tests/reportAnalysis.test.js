import { describe, it, expect } from 'vitest';
import { startRound, doAction, tick, requestHint, ACTIONS } from '../src/logic/index.js';
import { analyzeRound, formatShareSummary, buildShareLinks } from '../src/logic/reportAnalysis.js';
import { computeVRTSS, loadHistory, saveAttempt, loadTraineeName, saveTraineeName } from '../src/ui/assessment.js';

function createMemoryStore() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe('reportAnalysis pure module', () => {
  it('analyzes a clean SAFE run with the charger trap', () => {
    startRound('test', 'charger');
    tick(3);
    doAction(ACTIONS.SWITCH_OFF);
    tick(3);
    doAction(ACTIONS.UNPLUG_CHARGER);
    tick(3);
    doAction(ACTIONS.UNPLUG_BATTERY);
    tick(3);
    doAction(ACTIONS.FIT_LOCK);
    tick(3);
    doAction(ACTIONS.CHECK_LOCK);
    tick(3);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    tick(3);
    doAction(ACTIONS.TEST_WORK_POINT);
    tick(3);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    tick(2);
    const done = doAction(ACTIONS.DECLARE_SAFE);
    const score = computeVRTSS(done.report);

    const analysis = analyzeRound({
      report: done.report,
      score,
      mode: done.mode,
      trap: done.trap,
      selectedTrap: done.selectedTrap,
      history: [{ vrtss: 88 }],
      traineeName: 'Aarav Patel',
      completedAt: '2026-12-28T10:30:00.000Z',
    });

    expect(analysis.verdict).toBe('SAFE');
    expect(analysis.verdictLabel).toBe('SAFE TO WORK');
    expect(analysis.modeLabel).toBe('Test');
    expect(analysis.trapLabel).toBe('Charger Connected');
    expect(analysis.traineeName).toBe('Aarav Patel');
    expect(analysis.score.vrtssPct).toBe(100);
    expect(analysis.mistakes).toHaveLength(0);
    expect(analysis.strengths.some((s) => s.toLowerCase().includes('charger'))).toBe(true);
    expect(analysis.strengths.some((s) => s.toLowerCase().includes('exact order'))).toBe(true);
    expect(analysis.strengths.some((s) => s.toLowerCase().includes('live-dead-live'))).toBe(true);
    expect(analysis.progressDelta.label).toBe('First recorded attempt');
    expect(analysis.timeline).toHaveLength(9);
    expect(analysis.timeline.every((t) => t.status === 'GOOD')).toBe(true);
    expect(analysis.recommendedNextStep.toLowerCase()).toContain('random');
  });

  it('flags out-of-order Live-Dead-Live before unplugging the battery as NOT_SAFE', () => {
    startRound('practice', 'charger');
    tick(2);
    doAction(ACTIONS.SWITCH_OFF);
    tick(2);
    doAction(ACTIONS.UNPLUG_CHARGER);
    tick(4);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    tick(3);
    doAction(ACTIONS.TEST_WORK_POINT);
    tick(3);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    tick(3);
    doAction(ACTIONS.UNPLUG_BATTERY);
    tick(3);
    doAction(ACTIONS.FIT_LOCK);
    tick(2);
    doAction(ACTIONS.CHECK_LOCK);
    tick(2);
    const done = doAction(ACTIONS.DECLARE_SAFE);
    const score = computeVRTSS(done.report);

    const analysis = analyzeRound({
      report: done.report,
      score,
      mode: done.mode,
      trap: done.trap,
      history: [],
    });

    expect(analysis.verdict).toBe('NOT_SAFE');
    expect(analysis.verdictLabel).toBe('NOT SAFE');
    expect(analysis.mistakes.some((m) => m.includes('Live-Dead-Live') && m.includes('before completing battery isolation'))).toBe(true);
    expect(analysis.mistakes.some((m) => m.includes('Unsafe "Declare Safe"') && m.includes('24s'))).toBe(true);
    expect(analysis.timeline.some((t) => t.status === 'WARNING')).toBe(true);
    expect(analysis.timeline.some((t) => t.status === 'ERROR' && t.action === ACTIONS.DECLARE_SAFE)).toBe(true);
    expect(analysis.keyPoints.some((k) => k.toLowerCase().includes('live-dead-live'))).toBe(true);
  });

  it('distinguishes faulty meter trap missed vs caught', () => {
    // Missed faulty meter
    startRound('test', 'faulty_meter');
    tick(2);
    doAction(ACTIONS.SWITCH_OFF);
    tick(2);
    doAction(ACTIONS.UNPLUG_BATTERY);
    tick(2);
    doAction(ACTIONS.FIT_LOCK);
    tick(2);
    doAction(ACTIONS.CHECK_LOCK);
    tick(4);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE); // reads 0.0 V
    tick(3);
    doAction(ACTIONS.TEST_WORK_POINT); // rejected: meter not proven live
    tick(2);
    const missedDone = doAction(ACTIONS.DECLARE_SAFE);
    const missedScore = computeVRTSS(missedDone.report);

    const missed = analyzeRound({
      report: missedDone.report,
      score: missedScore,
      mode: 'test',
      trap: 'faulty_meter',
    });

    expect(missed.verdict).toBe('NOT_SAFE');
    expect(missed.mistakes.some((m) => m.toLowerCase().includes('0.0 v') && m.toLowerCase().includes('faulty meter'))).toBe(true);
    expect(missed.timeline.some((t) => t.action === ACTIONS.CHECK_KNOWN_SOURCE && t.status === 'WARNING')).toBe(true);
    expect(missed.timeline.some((t) => t.action === ACTIONS.TEST_WORK_POINT && t.status === 'ERROR')).toBe(true);
    expect(missed.keyPoints.some((k) => k.toLowerCase().includes('0.0 v'))).toBe(true);

    // Caught faulty meter
    startRound('test', 'faulty_meter');
    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE); // 0.0 V anomaly
    doAction(ACTIONS.CHECK_KNOWN_SOURCE); // re-proves 54.0 V
    doAction(ACTIONS.TEST_WORK_POINT);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    const caughtDone = doAction(ACTIONS.DECLARE_SAFE);
    const caughtScore = computeVRTSS(caughtDone.report);

    const caught = analyzeRound({
      report: caughtDone.report,
      score: caughtScore,
      mode: 'test',
      trap: 'faulty_meter',
    });

    expect(caught.verdict).toBe('SAFE');
    expect(caught.mistakes).toHaveLength(0);
    expect(caught.strengths.some((s) => s.toLowerCase().includes('faulty meter'))).toBe(true);
    expect(caught.timeline.some((t) => t.action === ACTIONS.CHECK_KNOWN_SOURCE && t.status === 'WARNING')).toBe(true);
  });

  it('tracks hint usage in Practice mode and recommends Test mode next', () => {
    startRound('practice', 'open_lock');
    requestHint();
    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    doAction(ACTIONS.TEST_WORK_POINT);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    const done = doAction(ACTIONS.DECLARE_SAFE);
    const score = computeVRTSS(done.report);

    const analysis = analyzeRound({
      report: done.report,
      score,
      mode: 'practice',
      trap: 'open_lock',
      selectedTrap: 'random',
      history: [{ vrtss: 88 }, { vrtss: 100 }],
    });

    expect(analysis.trapLabel).toBe('Random (Open Lock)');
    expect(analysis.progressDelta.delta).toBe(12);
    expect(analysis.progressDelta.label).toContain('+12% score improvement');
    expect(analysis.strengths.some((s) => s.toLowerCase().includes('open-lock'))).toBe(true);
    expect(analysis.mistakes.some((m) => m.toLowerCase().includes('hints'))).toBe(true);
    expect(analysis.recommendedNextStep).toContain('Test mode');
  });

  it('generates clean plain-text share summary and encoded WhatsApp/Email links', () => {
    startRound('test', 'charger');
    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_CHARGER);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    doAction(ACTIONS.TEST_WORK_POINT);
    doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    const done = doAction(ACTIONS.DECLARE_SAFE);
    const score = computeVRTSS(done.report);

    const analysis = analyzeRound({
      report: done.report,
      score,
      mode: 'test',
      trap: 'charger',
      history: [{ vrtss: 85 }, { vrtss: 100 }],
      traineeName: 'Priya Nair',
      completedAt: '2026-12-28T11:00:00.000Z',
    });

    const summary = formatShareSummary(analysis);
    expect(summary).toContain('Trainee: Priya Nair');
    expect(summary).toContain('Verdict: SAFE TO WORK | VRTSS Score: 100%');
    expect(summary).toContain('What Went Well:');
    expect(summary).toContain('Key Points to Remember:');
    expect(summary).toContain('+15% score improvement');

    const links = buildShareLinks(analysis);
    expect(links.whatsappUrl).toBe(`https://wa.me/?text=${encodeURIComponent(summary)}`);
    expect(links.emailUrl.startsWith('mailto:?subject=')).toBe(true);
    expect(links.emailUrl).toContain(encodeURIComponent(summary));
    expect(links.emailSubject).toContain('Priya Nair');
  });

  it('persists trainee name and full report history entries cleanly', () => {
    const store = createMemoryStore();
    saveTraineeName('  Rohan K-42  ', store);
    expect(loadTraineeName(store)).toBe('Rohan K-42');

    const report = {
      mode: 'test',
      trap: 'none',
      verdict: 'SAFE',
      grade: 'Supervised',
      reasons: [],
      elapsedSeconds: 20,
      wrongActions: 0,
      usedHints: false,
      log: [{ time: 2, action: ACTIONS.SWITCH_OFF, ok: true, message: 'Key switch turned OFF.' }],
    };
    const score = computeVRTSS(report);
    saveAttempt(report, score, store);
    const history = loadHistory(store);
    expect(history).toHaveLength(1);
    expect(history[0].traineeName).toBe('Rohan K-42');
    expect(history[0].log).toHaveLength(1);
    expect(history[0].skills).toBeTruthy();
  });
});
