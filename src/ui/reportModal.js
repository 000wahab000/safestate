import { analyzeRound, buildShareLinks, formatDuration, formatTimestamp, getTrapLabel } from '../logic/reportAnalysis.js';
import { computeVRTSS, loadHistory, loadTraineeName, saveTraineeName } from './assessment.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildScoreFromHistoryEntry(entry) {
  if (entry?.skills && typeof entry.vrtss === 'number') {
    return {
      vrtss: entry.vrtss > 1 ? entry.vrtss / 100 : entry.vrtss,
      orderAccuracy: typeof entry.orderAccuracy === 'number' ? entry.orderAccuracy : 0,
      actionAccuracy: typeof entry.actionAccuracy === 'number' ? entry.actionAccuracy : 0,
      skills: entry.skills,
    };
  }
  if (Array.isArray(entry?.log) && entry.log.length > 0) {
    return computeVRTSS({
      trap: entry.trap,
      verdict: entry.verdict,
      elapsedSeconds: entry.elapsedSeconds,
      wrongActions: entry.wrongActions,
      log: entry.log,
    });
  }
  const fallbackVrtss = typeof entry?.vrtss === 'number' ? entry.vrtss / 100 : 0;
  return {
    vrtss: fallbackVrtss,
    orderAccuracy: fallbackVrtss,
    actionAccuracy: fallbackVrtss,
    skills: {
      isolation: entry?.verdict === 'SAFE' ? 100 : 50,
      loto: entry?.verdict === 'SAFE' ? 100 : 50,
      verification: entry?.verdict === 'SAFE' ? 100 : 40,
      hazardCatch: entry?.verdict === 'SAFE' ? 100 : 30,
    },
  };
}

function copyTextFallback(text) {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function createReportModal(mountEl, { onRetry, onClose } = {}) {
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  let currentAnalysis = null;
  let currentRawReport = null;
  let currentRawScore = null;
  let latestRoundContext = null;
  let viewingHistoryIndex = null;
  let historyList = [];
  let traineeName = loadTraineeName();
  let copyResetTimer = null;

  const modal = document.createElement('div');
  modal.id = 'result-modal';
  modal.className = 'modal report-modal hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'report-title');

  modal.innerHTML = `
    <div class="modal-card report-card">
      <div class="report-topbar no-print">
        <div class="modal-tabs report-tabs" role="tablist">
          <button type="button" data-rtab="report" role="tab" aria-selected="true" class="active">Performance Report</button>
          <button type="button" data-rtab="history" role="tab" aria-selected="false">History (<span id="report-history-count">0</span>)</button>
        </div>
        <button type="button" id="report-close-btn" class="ghost report-close-btn" aria-label="Close report">Close</button>
      </div>

      <div id="report-pane-main" class="report-pane">
        <div id="report-history-banner" class="report-history-banner hidden no-print">
          <span>Viewing saved attempt from history.</span>
          <button type="button" id="report-back-latest" class="ghost">Back to latest round</button>
        </div>

        <article id="report-printable" class="report-printable">
          <header class="report-cert-header">
            <div class="report-brand-block">
              <div class="report-brand-line">
                <strong class="report-brand">SafeState</strong>
                <span class="report-cert-tag">EV 54V Isolation Assessment</span>
              </div>
              <h2 id="report-title" class="report-title">Trainee Performance Report</h2>
              <p class="report-subtitle">Ola S1 Two-Wheeler Battery Isolation &amp; Live-Dead-Live Verification</p>
            </div>
            <div class="report-score-cluster">
              <div id="verdict-badge" class="verdict"></div>
              <div class="report-vrtss-box">
                <span>VRTSS Score</span>
                <strong id="vrtss-pill">0%</strong>
              </div>
            </div>
          </header>

          <section class="report-context">
            <div class="report-trainee-field">
              <label for="report-trainee-input">Trainee Name / ID</label>
              <input
                id="report-trainee-input"
                type="text"
                maxlength="80"
                placeholder="Enter trainee name or ID (optional)"
                class="report-trainee-input no-print"
                autocomplete="name"
              />
              <strong id="report-trainee-print" class="report-trainee-print print-only">Not specified</strong>
            </div>

            <div id="report-meta-grid" class="report-meta-grid"></div>
            <div id="progress-delta" class="progress-delta report-delta"></div>
          </section>

          <section class="report-section">
            <div class="report-section-head">
              <h3>Competency Breakdown</h3>
              <span id="report-grade-label" class="report-grade-label"></span>
            </div>
            <div id="instructor-summary" class="instructor-summary report-summary-grid"></div>
            <div id="skill-bars" class="skill-bars report-skill-bars"></div>
          </section>

          <div class="report-two-col">
            <section class="report-section report-box report-box-good">
              <h3>What You Did Well</h3>
              <ul id="report-strengths" class="report-list"></ul>
            </section>
            <section class="report-section report-box report-box-warn">
              <h3>Steps Needing Improvement</h3>
              <ul id="report-mistakes" class="report-list"></ul>
            </section>
          </div>

          <section class="report-section report-box report-box-info">
            <h3>Key Points to Remember</h3>
            <ul id="report-keypoints" class="report-list"></ul>
          </section>

          <section class="report-section report-next-step">
            <span class="report-next-label">Recommended Next Step</span>
            <p id="report-next-text"></p>
          </section>

          <section class="report-section report-timeline-section">
            <div class="report-section-head">
              <h3>Step-by-Step Timeline</h3>
              <span id="report-timeline-count" class="report-timeline-count"></span>
            </div>
            <div id="timeline-box" class="timeline-box report-timeline"></div>
          </section>

          <footer class="report-print-footer print-only">
            <span>Generated locally by SafeState EV Isolation Trainer (client-side record)</span>
            <span id="report-print-date"></span>
          </footer>
        </article>
      </div>

      <div id="report-pane-history" class="report-pane hidden no-print">
        <p class="report-history-note">Select any recorded attempt below to inspect, print, or share its full analytical report. Up to 12 recent attempts are stored locally in this browser.</p>
        <div id="report-history-list" class="report-history-list"></div>
      </div>

      <footer class="report-footer no-print">
        <div class="report-share-bar" aria-label="Share or export report">
          <a id="share-whatsapp" class="share-btn share-wa" target="_blank" rel="noopener noreferrer">Share via WhatsApp</a>
          <a id="share-email" class="share-btn share-mail">Share via Email</a>
          <button type="button" id="share-copy" class="share-btn">Copy Summary</button>
          <button type="button" id="share-native" class="share-btn ${canNativeShare ? '' : 'hidden'}">Share...</button>
          <button type="button" id="share-pdf" class="share-btn share-pdf">Save as PDF / Print</button>
        </div>
        <div class="report-primary-actions">
          <button type="button" id="download-json" class="ghost">Download JSON</button>
          <button type="button" id="retry-btn" class="primary">Retry</button>
        </div>
      </footer>
    </div>
  `;

  mountEl.appendChild(modal);

  const tabBtns = modal.querySelectorAll('[data-rtab]');
  const paneMain = modal.querySelector('#report-pane-main');
  const paneHistory = modal.querySelector('#report-pane-history');
  const historyCountEl = modal.querySelector('#report-history-count');
  const historyBanner = modal.querySelector('#report-history-banner');
  const backLatestBtn = modal.querySelector('#report-back-latest');
  const closeBtn = modal.querySelector('#report-close-btn');
  const traineeInput = modal.querySelector('#report-trainee-input');
  const traineePrint = modal.querySelector('#report-trainee-print');
  const verdictBadge = modal.querySelector('#verdict-badge');
  const vrtssPill = modal.querySelector('#vrtss-pill');
  const metaGrid = modal.querySelector('#report-meta-grid');
  const progressDeltaEl = modal.querySelector('#progress-delta');
  const gradeLabelEl = modal.querySelector('#report-grade-label');
  const instructorSummary = modal.querySelector('#instructor-summary');
  const skillBars = modal.querySelector('#skill-bars');
  const strengthsEl = modal.querySelector('#report-strengths');
  const mistakesEl = modal.querySelector('#report-mistakes');
  const keyPointsEl = modal.querySelector('#report-keypoints');
  const nextTextEl = modal.querySelector('#report-next-text');
  const timelineCountEl = modal.querySelector('#report-timeline-count');
  const timelineBox = modal.querySelector('#timeline-box');
  const printDateEl = modal.querySelector('#report-print-date');
  const historyListEl = modal.querySelector('#report-history-list');
  const shareWa = modal.querySelector('#share-whatsapp');
  const shareEmail = modal.querySelector('#share-email');
  const shareCopy = modal.querySelector('#share-copy');
  const shareNative = modal.querySelector('#share-native');
  const sharePdf = modal.querySelector('#share-pdf');
  const downloadJsonBtn = modal.querySelector('#download-json');
  const retryBtn = modal.querySelector('#retry-btn');

  traineeInput.value = traineeName;

  function setTab(target) {
    tabBtns.forEach((btn) => {
      const active = btn.dataset.rtab === target;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    paneMain.classList.toggle('hidden', target !== 'report');
    paneHistory.classList.toggle('hidden', target !== 'history');
  }

  function updateShareControls() {
    if (!currentAnalysis) return;
    const links = buildShareLinks(currentAnalysis);
    shareWa.href = links.whatsappUrl;
    shareEmail.href = links.emailUrl;
    traineePrint.textContent = currentAnalysis.traineeName || 'Not specified';
  }

  function renderAnalysis(analysis) {
    currentAnalysis = analysis;
    const isSafe = analysis.verdict === 'SAFE';

    verdictBadge.textContent = analysis.verdictLabel;
    verdictBadge.className = `verdict ${isSafe ? 'safe' : 'unsafe'}`;
    vrtssPill.textContent = `${analysis.score.vrtssPct}%`;
    gradeLabelEl.textContent = analysis.grade || '';
    traineeInput.value = analysis.traineeName;
    traineePrint.textContent = analysis.traineeName || 'Not specified';
    printDateEl.textContent = `Report timestamp: ${analysis.completedAtLabel}`;

    const metaItems = [
      ['Date & Time', analysis.completedAtLabel],
      ['Mode', analysis.modeLabel],
      ['Scenario / Trap', analysis.trapLabel],
      ['Total Time', analysis.durationLabel],
      ['Mistakes', String(analysis.wrongActions)],
      ['Hints Used', analysis.usedHints ? 'Yes' : 'No'],
    ];
    metaGrid.innerHTML = metaItems
      .map(
        ([label, val]) =>
          `<div class="report-meta-cell"><span>${escapeHtml(label)}</span><strong>${escapeHtml(val)}</strong></div>`
      )
      .join('');

    const delta = analysis.progressDelta;
    progressDeltaEl.textContent = delta.label;
    progressDeltaEl.className = `progress-delta report-delta ${
      !delta.hasPrevious
        ? 'neutral'
        : delta.delta > 0
          ? 'up'
          : delta.delta < 0
            ? 'down'
            : 'neutral'
    }`;

    instructorSummary.innerHTML = `
      <div><span>VRTSS Score</span><strong>${analysis.score.vrtssPct}%</strong></div>
      <div><span>Order (X)</span><strong>${analysis.score.orderAccuracyPct}%</strong></div>
      <div><span>Precision (Y)</span><strong>${analysis.score.actionAccuracyPct}%</strong></div>
      <div><span>Duration</span><strong>${escapeHtml(analysis.durationLabel)}</strong></div>
    `;

    const bars = [
      ['Power Isolation', analysis.score.skills.isolation],
      ['LOTO Lockout', analysis.score.skills.loto],
      ['Live-Dead-Live Proof', analysis.score.skills.verification],
      ['Hazard & Trap Catch', analysis.score.skills.hazardCatch],
    ];
    skillBars.innerHTML = bars
      .map(
        ([name, val]) => `
        <div class="skill-row">
          <div class="skill-head"><span>${escapeHtml(name)}</span><span>${val}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${val}%"></div></div>
        </div>`
      )
      .join('');

    strengthsEl.innerHTML = analysis.strengths
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    if (analysis.mistakes.length > 0) {
      mistakesEl.innerHTML = analysis.mistakes
        .map((item) => `<li>${escapeHtml(item)}</li>`)
        .join('');
    } else {
      mistakesEl.innerHTML = '<li class="report-empty-good">None recorded — clean, safe procedure execution.</li>';
    }

    keyPointsEl.innerHTML = analysis.keyPoints
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    nextTextEl.textContent = analysis.recommendedNextStep;

    timelineCountEl.textContent = analysis.hasLog
      ? `${analysis.timeline.length} action${analysis.timeline.length === 1 ? '' : 's'} logged`
      : 'Summary entry only';

    if (analysis.timeline.length > 0) {
      timelineBox.innerHTML = analysis.timeline
        .map(
          (row) => `
          <div class="timeline-entry status-${row.status.toLowerCase()}">
            <span class="tl-time">${escapeHtml(row.timeLabel)}</span>
            <div class="tl-body">
              <strong>${escapeHtml(row.stepLabel)}</strong>
              ${row.note ? `<p>${escapeHtml(row.note)}</p>` : ''}
            </div>
            <span class="tl-badge tl-${row.status.toLowerCase()}">${row.status}</span>
          </div>`
        )
        .join('');
    } else {
      timelineBox.innerHTML =
        '<div class="timeline-empty">Detailed action log was not saved for this older history entry.</div>';
    }

    historyBanner.classList.toggle('hidden', viewingHistoryIndex === null);
    backLatestBtn.classList.toggle('hidden', !latestRoundContext);
    updateShareControls();
  }

  function renderHistoryList() {
    historyList = loadHistory();
    historyCountEl.textContent = String(historyList.length);
    if (historyList.length === 0) {
      historyListEl.innerHTML =
        '<div class="report-history-empty">No completed rounds recorded yet. Finish a Practice or Test round to see your report history here.</div>';
      return;
    }

    const rows = historyList
      .map((entry, idx) => ({ entry, idx }))
      .reverse()
      .map(({ entry, idx }) => {
        const isSafe = entry.verdict === 'SAFE';
        const modeLabel = entry.mode === 'test' ? 'Test' : 'Practice';
        const trapLabel = getTrapLabel(entry.trap, entry.selectedTrap || entry.trap);
        const selected = viewingHistoryIndex === idx ? 'selected' : '';
        const who = entry.traineeName ? `${escapeHtml(entry.traineeName)} · ` : '';
        return `
          <button type="button" class="history-item ${selected}" data-hidx="${idx}">
            <div class="history-item-top">
              <strong>${who}${escapeHtml(modeLabel)} · ${escapeHtml(trapLabel)}</strong>
              <span class="verdict ${isSafe ? 'safe' : 'unsafe'} history-badge">${isSafe ? 'SAFE' : 'NOT SAFE'}</span>
            </div>
            <div class="history-item-meta">
              <span>${escapeHtml(formatTimestamp(entry.at))}</span>
              <span>VRTSS ${typeof entry.vrtss === 'number' ? entry.vrtss : 0}% · ${escapeHtml(formatDuration(entry.elapsedSeconds))} · Mistakes: ${entry.wrongActions || 0}</span>
            </div>
          </button>`;
      })
      .join('');

    historyListEl.innerHTML = rows;
    historyListEl.querySelectorAll('[data-hidx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openHistoryEntry(Number(btn.dataset.hidx));
      });
    });
  }

  function openHistoryEntry(index) {
    historyList = loadHistory();
    const entry = historyList[index];
    if (!entry) return;
    viewingHistoryIndex = index;
    const score = buildScoreFromHistoryEntry(entry);
    const report = {
      mode: entry.mode,
      trap: entry.trap,
      selectedTrap: entry.selectedTrap || entry.trap,
      verdict: entry.verdict,
      grade: entry.grade || (entry.verdict === 'SAFE' ? 'Supervised' : 'Needs practice'),
      reasons: Array.isArray(entry.reasons) ? entry.reasons : [],
      elapsedSeconds: entry.elapsedSeconds || 0,
      wrongActions: entry.wrongActions || 0,
      usedHints: Boolean(entry.usedHints),
      log: Array.isArray(entry.log) ? entry.log : [],
    };
    currentRawReport = report;
    currentRawScore = score;
    const analysis = analyzeRound({
      report,
      score,
      mode: entry.mode,
      trap: entry.trap,
      selectedTrap: entry.selectedTrap || entry.trap,
      history: historyList,
      traineeName: entry.traineeName || traineeName,
      completedAt: entry.at,
      attemptIndex: index,
    });
    renderAnalysis(analysis);
    renderHistoryList();
    setTab('report');
    modal.classList.remove('hidden');
  }

  function showRoundReport({ report, score, mode, trap, selectedTrap, history, completedAt = null }) {
    historyList = Array.isArray(history) ? history : loadHistory();
    latestRoundContext = {
      report,
      score,
      mode,
      trap,
      selectedTrap: selectedTrap || trap,
      history: historyList,
      completedAt: completedAt || historyList[historyList.length - 1]?.at || new Date().toISOString(),
    };
    viewingHistoryIndex = null;
    currentRawReport = report;
    currentRawScore = score;
    traineeName = loadTraineeName();

    const analysis = analyzeRound({
      report,
      score,
      mode,
      trap,
      selectedTrap: selectedTrap || trap,
      history: historyList,
      traineeName,
      completedAt: latestRoundContext.completedAt,
      attemptIndex: historyList.length > 0 ? historyList.length - 1 : null,
    });

    renderAnalysis(analysis);
    renderHistoryList();
    setTab('report');
    retryBtn.textContent = 'Retry';
    modal.classList.remove('hidden');
  }

  function openHistory() {
    renderHistoryList();
    if (!currentAnalysis && historyList.length > 0) {
      openHistoryEntry(historyList.length - 1);
      setTab('history');
    } else if (!currentAnalysis) {
      setTab('history');
    } else {
      setTab('history');
    }
    retryBtn.textContent = latestRoundContext ? 'Retry' : 'New Round';
    modal.classList.remove('hidden');
  }

  function hide() {
    modal.classList.add('hidden');
  }

  function clearLatestRound() {
    latestRoundContext = null;
    viewingHistoryIndex = null;
    hide();
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.rtab));
  });

  traineeInput.addEventListener('input', () => {
    const clean = saveTraineeName(traineeInput.value);
    traineeName = traineeInput.value;
    if (currentAnalysis) {
      currentAnalysis = {
        ...currentAnalysis,
        traineeName: clean,
      };
      updateShareControls();
    }
  });

  backLatestBtn.addEventListener('click', () => {
    if (!latestRoundContext) return;
    showRoundReport(latestRoundContext);
  });

  closeBtn.addEventListener('click', () => {
    hide();
    onClose?.();
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      hide();
      onClose?.();
    }
  });

  shareCopy.addEventListener('click', async () => {
    if (!currentAnalysis) return;
    const { summaryText } = buildShareLinks(currentAnalysis);
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(summaryText);
        copied = true;
      } catch {
        copied = copyTextFallback(summaryText);
      }
    } else {
      copied = copyTextFallback(summaryText);
    }

    if (copyResetTimer) clearTimeout(copyResetTimer);
    shareCopy.textContent = copied ? 'Copied!' : 'Copy failed';
    shareCopy.classList.toggle('copied', copied);
    copyResetTimer = setTimeout(() => {
      shareCopy.textContent = 'Copy Summary';
      shareCopy.classList.remove('copied');
    }, 2000);
  });

  shareNative.addEventListener('click', async () => {
    if (!currentAnalysis || !canNativeShare) return;
    const { summaryText, emailSubject } = buildShareLinks(currentAnalysis);
    try {
      await navigator.share({ title: emailSubject, text: summaryText });
    } catch {
      // User dismissed share sheet; ignore
    }
  });

  sharePdf.addEventListener('click', () => {
    if (!currentAnalysis) return;
    window.print();
  });

  downloadJsonBtn.addEventListener('click', () => {
    if (!currentRawReport) return;
    const payload = {
      ...currentRawReport,
      traineeName: currentAnalysis?.traineeName || '',
      completedAt: currentAnalysis?.completedAt || new Date().toISOString(),
      competency: currentRawScore,
      analysis: currentAnalysis,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safestate-report-${currentRawReport.mode || 'round'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  retryBtn.addEventListener('click', () => {
    hide();
    onRetry?.();
  });

  return {
    showRoundReport,
    openHistory,
    openHistoryEntry,
    hide,
    clearLatestRound,
    getCurrentAnalysis: () => currentAnalysis,
    isOpen: () => !modal.classList.contains('hidden'),
  };
}
