import { ACTIONS } from '../scene/actions.js';
import { OLA_MODELS, OLA_S1_BLUEPRINT, OLA_SERVICE_FAULTS } from '../scene/olaModels.js';
import { classifyFailure, computeVRTSS, getMasteredSteps, saveAttempt, updateMastery } from './assessment.js';

const ACTION_BUTTONS = [
  { action: ACTIONS.SWITCH_OFF, label: '1. Switch Off', key: 'switch' },
  { action: ACTIONS.UNPLUG_CHARGER, label: 'Unplug Charger', key: 'charger_connector', chargerOnly: true },
  { action: ACTIONS.UNPLUG_BATTERY, label: '2. Unplug Battery', key: 'battery_connector' },
  { action: ACTIONS.FIT_LOCK, label: '3a. Fit Lock', key: 'lock' },
  { action: ACTIONS.CHECK_LOCK, label: '3b. Check Lock', key: 'lock' },
  { action: ACTIONS.CLOSE_LOCK, label: 'Close Lock', key: 'lock', visibleWhen: 'needsLockClose' },
  { action: ACTIONS.CHECK_KNOWN_SOURCE, label: '4. Test Known Source', key: 'known_source' },
  { action: ACTIONS.REPLACE_METER, label: 'Replace Meter', key: 'meter', visibleWhen: 'needsMeterReplacement' },
  { action: ACTIONS.TEST_WORK_POINT, label: '5. Test Work Point', key: 'work_point' },
];

export function createHud(
  root,
  {
    onAction,
    onStartRound,
    onRequestHint,
    onCameraPreset,
    onToggleVoice,
    onToggleBlueprint,
    onSelectVariant,
    onFocusPart,
    onDropTools,
    onPickUp,
    onGoHome,
    hasUnsavedProgress,
  }
) {
  let activeMode = 'practice';
  let activeTrap = 'charger';
  let blueprintActive = false;
  let activeModelId = OLA_MODELS[0].id;
  let lastView = null;
  let lastDwellKey = null;
  let lastClickedKey = null;
  let recordedRoundKey = null;
  let historyCache = [];
  let lastScore = null;
  let activeTheme = 'dark';
  try {
    const savedTheme = localStorage.getItem('safestate-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') activeTheme = savedTheme;
  } catch {
    // Ignore storage access errors in restricted browsers.
  }
  document.documentElement.setAttribute('data-theme', activeTheme);

  root.innerHTML = `
    <div id="hazard-vignette" class="hazard-vignette"></div>

    <div id="look-crosshair" class="look-crosshair" aria-hidden="true"></div>

    <header class="topbar">
      <div class="brand">
        <button type="button" id="home-btn" class="ghost home-link" aria-label="Back to Home" title="Back to Home">← <span class="home-label">Home</span></button>
        <strong>SafeState</strong>
        <span class="badge">IND-03 XR</span>
      </div>
      <div class="controls">
        <div class="segmented" role="group" aria-label="Mode">
          <button type="button" data-mode="practice" class="active">Practice</button>
          <button type="button" data-mode="test">Test</button>
        </div>
        <button type="button" id="voice-btn" class="ghost">Voice: ON</button>
        <button type="button" id="reset-btn" class="ghost">Reset</button>
        <div id="xr-mount"></div>
        <button type="button" id="menu-btn" class="ghost">Menu</button>
      </div>
    </header>

    <aside id="compact-menu" class="compact-menu hidden" aria-label="Bay menu">
      <select id="trap-select" aria-label="Scenario">
        <option value="charger">Trap: Charger Connected</option>
        <option value="open_lock">Trap: Open Lock</option>
        <option value="faulty_meter">Trap: Faulty Meter</option>
        <option value="random">Random Trap</option>
        <option value="none">No Trap (Happy Path)</option>
      </select>
      <div class="segmented pov-group" role="group" aria-label="Camera views">
        <button type="button" data-pov="overview" class="active">Overview</button>
        <button type="button" data-pov="isolation">Battery</button>
        <button type="button" data-pov="meter">Meter</button>
      </div>
      <span id="support-pill" class="stat support-pill">Assists: 0/3</span>
      <span class="stat" id="timer-stat">0s</span>
      <span class="stat" id="wrong-stat">Mistakes: 0</span>
      <button type="button" id="blueprint-btn" class="ghost">Blueprint</button>
      <button type="button" id="drop-btn" class="ghost">Drop Tools</button>
      <button type="button" id="specs-btn" class="ghost">Ola Models &amp; Faults</button>
      <button type="button" id="theme-toggle-btn" class="ghost" aria-label="Toggle light or dark theme">Theme: ${activeTheme === 'dark' ? 'Dark' : 'Light'}</button>
    </aside>

    <aside id="ola-drawer" class="ola-drawer hidden" aria-label="Ola EV Blueprint and Fault Bay">
      <div class="ola-head">
        <strong>Ola EV Blueprint &amp; Service Faults</strong>
        <button type="button" id="ola-close" class="ghost">Close</button>
      </div>
      <div class="modal-tabs ola-tabs">
        <button type="button" data-olatab="models" class="active">Models &amp; Blueprint</button>
        <button type="button" data-olatab="faults">Service Faults (${OLA_SERVICE_FAULTS.length})</button>
      </div>
      <div id="ola-pane-models" class="ola-pane">
        <div class="bp-grid">
          <div><span>L x W x H</span><strong>${OLA_S1_BLUEPRINT.lengthMm} x ${OLA_S1_BLUEPRINT.widthMm} x ${OLA_S1_BLUEPRINT.heightMm} mm</strong></div>
          <div><span>Wheelbase</span><strong>${OLA_S1_BLUEPRINT.wheelbaseMm} mm</strong></div>
          <div><span>Clearance / Seat</span><strong>${OLA_S1_BLUEPRINT.groundClearanceMm} / ${OLA_S1_BLUEPRINT.seatHeightMm} mm</strong></div>
          <div><span>Architecture</span><strong>Banana Pack + 12V DC-DC</strong></div>
        </div>
        <div id="ola-model-list" class="ola-list"></div>
      </div>
      <div id="ola-pane-faults" class="ola-pane hidden">
        <p class="ola-note">Verified non-overheating manufacturing &amp; service faults (click any fault to inspect in 3D):</p>
        <div id="ola-fault-list" class="ola-list"></div>
      </div>
    </aside>

    <div id="hover-tooltip" class="tooltip hidden"></div>

    <section class="dock" aria-label="Workbench controls">
      <div class="dock-left">
        <div class="meter-pill">
          <span class="label">Meter</span>
          <strong id="meter-value" class="meter-value">---</strong>
        </div>
        <div class="status-stack">
          <p id="status-msg" class="message"></p>
          <p id="hint-banner" class="hint hidden"></p>
        </div>
      </div>

      <div class="dock-right">
        <div id="actions-drawer" class="actions-drawer hidden"></div>
        <button type="button" id="pickup-btn" class="ghost">Pick Up</button>
        <button type="button" id="hint-pull-btn" class="ghost">Need Hint</button>
        <button type="button" id="drawer-toggle" class="ghost practice-only">Actions</button>
        <button type="button" id="declare-btn" class="declare-btn">Safe to work</button>
      </div>
    </section>

    <div id="result-modal" class="modal hidden" role="dialog" aria-modal="true">
      <div class="modal-card">
        <div class="modal-tabs">
          <button type="button" data-tab="verdict" class="active">Trainee Verdict</button>
          <button type="button" data-tab="instructor">Instructor Competency Report</button>
        </div>

        <div id="tab-verdict" class="tab-pane">
          <div class="verdict-row">
            <div id="verdict-badge" class="verdict"></div>
            <div id="vrtss-pill" class="vrtss-pill"></div>
          </div>
          <h2 id="grade-title"></h2>
          <ul id="reason-list" class="reasons"></ul>
          <div id="result-meta" class="result-meta"></div>
        </div>

        <div id="tab-instructor" class="tab-pane hidden">
          <div id="instructor-summary" class="instructor-summary"></div>
          <div id="skill-bars" class="skill-bars"></div>
          <div id="progress-delta" class="progress-delta"></div>
          <div id="timeline-box" class="timeline-box"></div>
        </div>

        <div class="modal-actions">
          <button type="button" id="download-json" class="ghost">Download JSON</button>
          <button type="button" id="retry-btn" class="primary">Retry</button>
        </div>
      </div>
    </div>

    <div id="leave-modal" class="modal leave-modal hidden" role="dialog" aria-modal="true" aria-labelledby="leave-title">
      <div class="modal-card leave-card">
        <h2 id="leave-title">Leave current session?</h2>
        <p class="leave-desc">Unsaved progress will be lost.</p>
        <div class="modal-actions">
          <button type="button" id="leave-stay" class="ghost">Stay</button>
          <button type="button" id="leave-confirm" class="primary">Go Home</button>
        </div>
      </div>
    </div>
  `;

  const hazardVignette = root.querySelector('#hazard-vignette');
  const homeBtn = root.querySelector('#home-btn');
  const leaveModal = root.querySelector('#leave-modal');
  const leaveStayBtn = root.querySelector('#leave-stay');
  const leaveConfirmBtn = root.querySelector('#leave-confirm');
  const themeToggleBtn = root.querySelector('#theme-toggle-btn');
  const modeBtns = root.querySelectorAll('[data-mode]');
  const povBtns = root.querySelectorAll('[data-pov]');
  const trapSelect = root.querySelector('#trap-select');
  const menuBtn = root.querySelector('#menu-btn');
  const compactMenu = root.querySelector('#compact-menu');
  const supportPill = root.querySelector('#support-pill');
  const blueprintBtn = root.querySelector('#blueprint-btn');
  const specsBtn = root.querySelector('#specs-btn');
  const olaDrawer = root.querySelector('#ola-drawer');
  const olaModelList = root.querySelector('#ola-model-list');
  const olaFaultList = root.querySelector('#ola-fault-list');
  const olaTabs = root.querySelectorAll('[data-olatab]');
  const olaPaneModels = root.querySelector('#ola-pane-models');
  const olaPaneFaults = root.querySelector('#ola-pane-faults');
  const voiceBtn = root.querySelector('#voice-btn');
  const timerStat = root.querySelector('#timer-stat');
  const wrongStat = root.querySelector('#wrong-stat');
  const tooltip = root.querySelector('#hover-tooltip');
  const meterValue = root.querySelector('#meter-value');
  const statusMsg = root.querySelector('#status-msg');
  const hintBanner = root.querySelector('#hint-banner');
  const actionsDrawer = root.querySelector('#actions-drawer');
  const pickupBtn = root.querySelector('#pickup-btn');
  const hintPullBtn = root.querySelector('#hint-pull-btn');
  const drawerToggle = root.querySelector('#drawer-toggle');
  const declareBtn = root.querySelector('#declare-btn');
  const resultModal = root.querySelector('#result-modal');
  const tabBtns = root.querySelectorAll('[data-tab]');
  const tabVerdict = root.querySelector('#tab-verdict');
  const tabInstructor = root.querySelector('#tab-instructor');
  const verdictBadge = root.querySelector('#verdict-badge');
  const vrtssPill = root.querySelector('#vrtss-pill');
  const gradeTitle = root.querySelector('#grade-title');
  const reasonList = root.querySelector('#reason-list');
  const resultMeta = root.querySelector('#result-meta');
  const instructorSummary = root.querySelector('#instructor-summary');
  const skillBars = root.querySelector('#skill-bars');
  const progressDelta = root.querySelector('#progress-delta');
  const timelineBox = root.querySelector('#timeline-box');

  for (const item of ACTION_BUTTONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'action-btn';
    btn.textContent = item.label;
    btn.dataset.action = item.action;
    btn.dataset.key = item.key;
    if (item.chargerOnly) btn.dataset.chargerOnly = '1';
    if (item.visibleWhen) {
      btn.dataset.visibleWhen = item.visibleWhen;
      btn.classList.add('hidden');
    }
    btn.addEventListener('click', () => {
      lastClickedKey = item.key;
      onAction(item.action);
    });
    actionsDrawer.appendChild(btn);
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.mode;
      onStartRound(activeMode, activeTrap);
    });
  });

  povBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      povBtns.forEach((b) => b.classList.toggle('active', b === btn));
      onCameraPreset(btn.dataset.pov);
    });
  });

  trapSelect.addEventListener('change', () => {
    activeTrap = trapSelect.value;
    onStartRound(activeMode, activeTrap);
  });
  menuBtn.addEventListener('click', () => {
    olaDrawer.classList.add('hidden');
    compactMenu.classList.toggle('hidden');
  });
  document.addEventListener('pointerdown', (e) => {
    if (root.contains(e.target) && document.pointerLockElement) document.exitPointerLock();
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      tabVerdict.classList.toggle('hidden', target !== 'verdict');
      tabInstructor.classList.toggle('hidden', target !== 'instructor');
    });
  });

  function renderOlaCatalog() {
    olaModelList.innerHTML = OLA_MODELS.map((m) => {
      const active = m.id === activeModelId ? 'selected' : '';
      const onSale = m.status === 'On Sale';
      return `
        <button type="button" class="ola-card ${active}" data-model-id="${m.id}" data-variant="${m.variant3d}">
          <div class="ola-card-top">
            <strong>${m.name}</strong>
            <span class="status-pill ${onSale ? 'live' : 'retired'}">${m.status}</span>
          </div>
          <div class="ola-spec">${m.category} | ${m.topSpeedKmh} | ${m.transmission}</div>
          <div class="ola-spec">${m.battery}</div>
          <div class="ola-sub">${m.motor} | Fork: ${m.frontFork}</div>
        </button>`;
    }).join('');
    olaModelList.querySelectorAll('[data-model-id]').forEach((card) => {
      card.addEventListener('click', () => {
        activeModelId = card.dataset.modelId;
        onSelectVariant?.(card.dataset.variant);
        renderOlaCatalog();
      });
    });

    olaFaultList.innerHTML = OLA_SERVICE_FAULTS.map(
      (f) => `
      <button type="button" class="ola-card" data-fault-key="${f.componentKey}">
        <div class="ola-card-top">
          <strong>${f.title}</strong>
          <span class="status-pill warn">Target: ${f.componentKey}</span>
        </div>
        <div class="ola-spec"><b>Symptom:</b> ${f.symptom}</div>
        <div class="ola-spec"><b>Root cause:</b> ${f.manufacturingRootCause}</div>
        <div class="ola-sub"><b>Service hazard:</b> ${f.serviceHazard}</div>
        <div class="ola-mitigation"><b>SafeState LOTO:</b> ${f.safestateMitigation}</div>
      </button>`
    ).join('');
    olaFaultList.querySelectorAll('[data-fault-key]').forEach((card) => {
      card.addEventListener('click', () => {
        onFocusPart?.(card.dataset.faultKey);
      });
    });
  }
  renderOlaCatalog();

  blueprintBtn.addEventListener('click', () => {
    blueprintActive = !blueprintActive;
    blueprintBtn.classList.toggle('active-toggle', blueprintActive);
    blueprintBtn.textContent = blueprintActive ? 'Blueprint: ON' : 'Blueprint';
    onToggleBlueprint?.(blueprintActive);
  });
  root.querySelector('#drop-btn').addEventListener('click', () => onDropTools?.());
  specsBtn.addEventListener('click', () => {
    compactMenu.classList.add('hidden');
    olaDrawer.classList.toggle('hidden');
  });
  root.querySelector('#ola-close').addEventListener('click', () => olaDrawer.classList.add('hidden'));
  olaTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.olatab;
      olaTabs.forEach((b) => b.classList.toggle('active', b === btn));
      olaPaneModels.classList.toggle('hidden', t !== 'models');
      olaPaneFaults.classList.toggle('hidden', t !== 'faults');
    });
  });

  drawerToggle.addEventListener('click', () => actionsDrawer.classList.toggle('hidden'));
  pickupBtn.addEventListener('click', () => onPickUp?.());
  hintPullBtn.addEventListener('click', () => onRequestHint());
  voiceBtn.addEventListener('click', () => {
    const next = onToggleVoice ? onToggleVoice() : false;
    voiceBtn.textContent = next ? 'Voice: ON' : 'Voice: OFF';
  });
  root.querySelector('#reset-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));
  root.querySelector('#retry-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));

  function setTheme(theme) {
    activeTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', activeTheme);
    themeToggleBtn.textContent = `Theme: ${activeTheme === 'dark' ? 'Dark' : 'Light'}`;
    try {
      localStorage.setItem('safestate-theme', activeTheme);
    } catch {
      // Ignore storage access errors.
    }
  }
  themeToggleBtn.addEventListener('click', () => {
    setTheme(activeTheme === 'dark' ? 'light' : 'dark');
  });

  function closeLeaveModal() {
    leaveModal.classList.add('hidden');
  }
  homeBtn.addEventListener('click', () => {
    if (document.pointerLockElement) document.exitPointerLock();
    if (hasUnsavedProgress?.()) {
      compactMenu.classList.add('hidden');
      olaDrawer.classList.add('hidden');
      leaveModal.classList.remove('hidden');
      leaveStayBtn.focus();
      return;
    }
    onGoHome?.();
  });
  leaveStayBtn.addEventListener('click', closeLeaveModal);
  leaveConfirmBtn.addEventListener('click', () => {
    closeLeaveModal();
    onGoHome?.();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !leaveModal.classList.contains('hidden')) {
      closeLeaveModal();
    }
  });
  declareBtn.addEventListener('click', () => {
    lastClickedKey = 'DECLARE_SAFE';
    onAction(ACTIONS.DECLARE_SAFE);
  });

  root.querySelector('#download-json').addEventListener('click', () => {
    if (!lastView?.report) return;
    const payload = {
      ...lastView.report,
      competency: lastScore,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safestate-competency-${lastView.mode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  function flashHazard() {
    hazardVignette.classList.remove('active');
    void hazardVignette.offsetWidth;
    hazardVignette.classList.add('active');
  }

  function setHoverInfo(info) {
    if (!info) {
      tooltip.classList.add('hidden');
      return;
    }
    lastDwellKey = info.key;
    tooltip.innerHTML = `<strong>${info.title}</strong><span>${info.hint}</span>`;
    tooltip.style.left = `${Math.min(window.innerWidth - 230, info.clientX + 14)}px`;
    tooltip.style.top = `${Math.max(70, info.clientY - 46)}px`;
    tooltip.classList.remove('hidden');
  }

  function noteClickedObject(key) {
    lastClickedKey = key;
  }

  function renderInstructorTab(view, score, history) {
    const pct = (v) => `${Math.round(v * 100)}%`;
    instructorSummary.innerHTML = `
      <div><span>VRTSS Score</span><strong>${pct(score.vrtss)}</strong></div>
      <div><span>Order (X)</span><strong>${pct(score.orderAccuracy)}</strong></div>
      <div><span>Precision (Y)</span><strong>${pct(score.actionAccuracy)}</strong></div>
      <div><span>Duration</span><strong>${view.elapsedSeconds}s</strong></div>
    `;

    const entries = [
      ['Power Isolation', score.skills.isolation],
      ['LOTO Lockout', score.skills.loto],
      ['Live-Dead-Live Proof', score.skills.verification],
      ['Hazard & Trap Catch', score.skills.hazardCatch],
    ];
    skillBars.innerHTML = entries
      .map(
        ([name, val]) => `
        <div class="skill-row">
          <div class="skill-head"><span>${name}</span><span>${val}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${val}%"></div></div>
        </div>`
      )
      .join('');

    if (history.length >= 2) {
      const first = history[0];
      const latest = history[history.length - 1];
      const delta = latest.vrtss - first.vrtss;
      progressDelta.textContent = `Session progression (${history.length} runs): First VRTSS ${first.vrtss}% -> Latest ${latest.vrtss}% (${delta >= 0 ? '+' : ''}${delta}%).`;
    } else {
      progressDelta.textContent = 'Run another round to compare pre/post competency progression.';
    }

    const rows = (view.report?.log || [])
      .map(
        (e) =>
          `<div class="log-row ${e.ok ? 'ok' : 'err'}"><span>${e.time}s</span><span>${e.action}</span><span>${e.ok ? 'OK' : 'ERR'}</span></div>`
      )
      .join('');
    timelineBox.innerHTML = rows || '<div class="log-row">No actions recorded.</div>';
  }

  function render(view) {
    const prev = lastView;
    lastView = view;
    activeMode = view.mode;
    activeTrap = view.selectedTrap || view.trap;

    if (prev && ((view.done && view.verdict === 'NOT_SAFE') || (view.testedWork && !prev.testedWork && view.voltage > 0))) {
      flashHazard();
    }

    modeBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === view.mode));
    trapSelect.value = activeTrap;
    trapSelect.classList.toggle('hidden', view.mode === 'test');
    drawerToggle.classList.toggle('hidden', view.mode === 'test');
    if (view.mode === 'test') actionsDrawer.classList.add('hidden');
    root.classList.toggle('test-mode', view.mode === 'test');
    timerStat.textContent = `${view.elapsedSeconds}s`;
    wrongStat.textContent = `Mistakes: ${view.wrongActions}`;
    meterValue.textContent = view.meterReading;
    meterValue.dataset.live = view.voltage && view.voltage > 0 ? '1' : '0';

    const mastered = getMasteredSteps();
    const isStepMastered = Boolean(view.expectedAction && mastered[view.expectedAction]);
    if (view.mode === 'test') {
      supportPill.textContent = 'Test: 0 Assists';
    } else if (isStepMastered && view.hintLevel === 0) {
      supportPill.textContent = 'Mastered Step';
    } else {
      supportPill.textContent = `Assists: ${view.hintLevel}/3`;
    }
    hintPullBtn.classList.toggle('hidden', view.mode !== 'practice' || view.done);

    if (view.wrongActions > 0 && prev && view.wrongActions > prev.wrongActions) {
      const failureType = classifyFailure({
        wrongActions: view.wrongActions,
        clickedKey: lastClickedKey,
        dwellKey: lastDwellKey,
        hintTarget: view.hintTarget,
      });
      statusMsg.textContent = `[${failureType}] ${view.message}`;
    } else {
      statusMsg.textContent = view.message;
    }

    if (view.hintLevel >= 3 && view.hintText) {
      hintBanner.textContent = `Adaptive Hint: ${view.hintText}`;
      hintBanner.classList.remove('hidden');
    } else {
      hintBanner.classList.add('hidden');
    }

    actionsDrawer.querySelectorAll('.action-btn').forEach((btn) => {
      if (btn.dataset.chargerOnly) {
        btn.classList.toggle('hidden', view.trap !== 'charger');
      }
      if (btn.dataset.visibleWhen) {
        btn.classList.toggle('hidden', !view[btn.dataset.visibleWhen] || view.done);
      }
      btn.classList.toggle('hinted', view.hintLevel >= 1 && view.hintTarget === btn.dataset.key);
    });
    declareBtn.classList.toggle('hinted', view.hintLevel >= 1 && view.hintTarget === 'DECLARE_SAFE');

    if (view.done) {
      const roundKey = `${view.elapsedSeconds}-${view.verdict}-${view.report?.log?.length || 0}`;
      if (recordedRoundKey !== roundKey) {
        recordedRoundKey = roundKey;
        lastScore = computeVRTSS(view.report);
        updateMastery(view.report);
        historyCache = saveAttempt(view.report, lastScore);
        tabBtns[0].click();
      }

      resultModal.classList.remove('hidden');
      const isSafe = view.verdict === 'SAFE';
      verdictBadge.textContent = isSafe ? 'SAFE TO WORK' : 'NOT SAFE';
      verdictBadge.className = `verdict ${isSafe ? 'safe' : 'unsafe'}`;
      vrtssPill.textContent = `VRTSS ${Math.round(lastScore.vrtss * 100)}%`;
      gradeTitle.textContent = view.grade || '';
      reasonList.innerHTML = '';
      const items = view.reasons.length ? view.reasons : ['Zero energy verified with Live-Dead-Live check and lockout closed.'];
      for (const reason of items) {
        const li = document.createElement('li');
        li.textContent = reason;
        reasonList.appendChild(li);
      }
      const trapLabel = view.mode === 'test' ? 'Blind' : view.trap;
      resultMeta.textContent = `Mode: ${view.mode} | Trap: ${trapLabel} | Time: ${view.elapsedSeconds}s | Mistakes: ${view.wrongActions}`;
      renderInstructorTab(view, lastScore, historyCache);
    } else {
      recordedRoundKey = null;
      resultModal.classList.add('hidden');
    }
  }

  function setHeldTool(label) {
    pickupBtn.classList.toggle('active-toggle', Boolean(label));
    pickupBtn.textContent = label ? `Put Down (${label})` : 'Pick Up';
  }

  return {
    render,
    setHoverInfo,
    noteClickedObject,
    setHeldTool,
    getXrMount: () => root.querySelector('#xr-mount'),
  };
}
