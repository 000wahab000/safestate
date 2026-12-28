import { ACTIONS } from '../scene/actions.js';
import { OLA_MODELS, OLA_S1_BLUEPRINT, OLA_SERVICE_FAULTS } from '../scene/olaModels.js';
import { classifyFailure, computeVRTSS, getMasteredSteps, saveAttempt, updateMastery } from './assessment.js';
import { FAMILIAR_KEY, hazardReminder, pullGuidance, roundCheckLabel, subtaskFor } from './guidance.js';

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

const STEP_TEXT = {
  [ACTIONS.SWITCH_OFF]: 'Step 1/7: Key Switch OFF',
  [ACTIONS.UNPLUG_CHARGER]: 'Trap: Unplug Tail Charger',
  [ACTIONS.UNPLUG_BATTERY]: 'Step 2/7: Unplug 54V Pack',
  [ACTIONS.FIT_LOCK]: 'Step 3/7: Fit LOTO Lock',
  [ACTIONS.CHECK_LOCK]: 'Step 4/7: Verify Lock Closed',
  [ACTIONS.CHECK_KNOWN_SOURCE]: 'Step 5/7: Prove 54V Source',
  [ACTIONS.TEST_WORK_POINT]: 'Step 6/7: Probe MCU 0V',
  [ACTIONS.DECLARE_SAFE]: 'Step 7/7: Declare Safe',
};

export function createHud(
  root,
  {
    onAction,
    onStartRound,
    onRequestHint,
    onCameraPreset,
    onToggleVoice,
    onVoiceLanguage,
    onToggleBlueprint,
    onSelectVariant,
    onFocusPart,
    onDropTools,
    onPickUp,
    onMoveKey,
    onInspection,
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
  let currentAimLabel = 'Free Look';
  let currentHandLabel = 'Empty';
  let lastFailureType = null;
  let pullGuidanceActive = false;

  root.innerHTML = `
    <div id="hazard-vignette" class="hazard-vignette"></div>

    <div id="look-crosshair" class="look-crosshair" aria-hidden="true"></div>

    <header class="topbar">
      <div class="brand">
        <strong>SafeState</strong>
        <span class="badge">IND-03 XR</span>
      </div>
      <div class="controls">
        <div class="segmented" role="group" aria-label="Mode">
          <button type="button" data-mode="practice" class="active">Practice</button>
          <button type="button" data-mode="test">Test</button>
        </div>
        <button type="button" id="voice-btn" class="ghost">Voice: ON</button>
        <select id="voice-lang" aria-label="Voice language">
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
          <option value="mr">मराठी</option>
        </select>
        <button type="button" id="reset-btn" class="ghost">Reset</button>
        <div id="xr-mount"></div>
        <button type="button" id="menu-btn" class="ghost">Menu</button>
      </div>
    </header>

    <div class="status-ribbon" aria-label="Activity and camera view">
      <div class="segmented pov-group" role="group" aria-label="Camera views">
        <button type="button" data-pov="overview" class="active">Overview</button>
        <button type="button" data-pov="isolation">Battery</button>
        <button type="button" data-pov="meter">Meter</button>
      </div>
      <button type="button" id="inspect-btn" class="ghost" aria-controls="inspection-panel" aria-expanded="false">Inspect scooter</button>
      <span id="doing-pill" class="stat doing-pill">Step 1/7: Key Switch OFF</span>
      <span id="aim-pill" class="stat aim-pill">Aim: Free Look | Hand: Empty</span>
      <span id="support-pill" class="stat support-pill">Assists: 0/3</span>
      <span class="stat" id="timer-stat">0s</span>
      <span class="stat" id="wrong-stat">Mistakes: 0</span>
    </div>

    <aside id="compact-menu" class="compact-menu hidden" aria-label="Bay menu">
      <select id="trap-select" aria-label="Scenario">
        <option value="charger">Trap: Charger Connected</option>
        <option value="open_lock">Trap: Open Lock</option>
        <option value="faulty_meter">Trap: Faulty Meter</option>
        <option value="random">Random Trap</option>
        <option value="none">No Trap (Happy Path)</option>
      </select>
      <button type="button" id="blueprint-btn" class="ghost">Blueprint</button>
      <button type="button" id="drop-btn" class="ghost">Drop Tools</button>
      <button type="button" id="specs-btn" class="ghost">Ola Models &amp; Faults</button>
      <button type="button" id="familiar-btn" class="ghost">How to use</button>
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

    <aside id="inspection-panel" class="inspection-panel hidden" aria-label="Scooter inspection">
      <div class="inspection-head">
        <div class="segmented" role="group" aria-label="Inspection view">
          <button type="button" data-inspection-view="teardown">Teardown</button>
          <button type="button" data-inspection-view="gen3">Gen 3 exploded</button>
        </div>
        <button type="button" id="inspection-exit" class="ghost">Exit inspection</button>
      </div>
      <div class="inspection-meta">
        <span id="inspection-generation"></span>
        <span id="inspection-count"></span>
      </div>
      <div aria-live="polite">
        <h2 id="inspection-title"></h2>
        <p id="inspection-description"></p>
        <div id="inspection-selected" class="inspection-selected hidden">
          <strong id="inspection-selected-name"></strong>
          <p id="inspection-selected-description"></p>
        </div>
      </div>
      <label id="inspection-slider-row" class="inspection-slider hidden">
        <span>Assembled</span>
        <input id="inspection-slider" type="range" min="0" max="100" value="100" aria-label="Exploded view separation">
        <span>Exploded</span>
      </label>
      <div class="inspection-actions">
        <button type="button" id="inspection-prev" class="ghost">Previous</button>
        <button type="button" id="inspection-next" class="primary">Next</button>
        <button type="button" id="inspection-reassemble" class="ghost">Reassemble</button>
      </div>
      <p id="inspection-notice" class="inspection-notice"></p>
    </aside>

    <div id="hover-tooltip" class="tooltip hidden"></div>

    <div class="controls-pad" aria-label="Movement and interaction controls">
      <div class="wasd-grid">
        <span class="wasd-spacer"></span>
        <button type="button" class="ctrl-key" data-move-key="KeyW" title="Move Forward (W)">W</button>
        <span class="wasd-spacer"></span>
        <button type="button" class="ctrl-key" data-move-key="KeyA" title="Strafe Left (A)">A</button>
        <button type="button" class="ctrl-key" data-move-key="KeyS" title="Move Back (S)">S</button>
        <button type="button" class="ctrl-key" data-move-key="KeyD" title="Strafe Right (D)">D</button>
      </div>
      <div class="ctrl-hint-col">
        <span><b>Click</b> Look / Act</span>
        <span><b>E</b> Pick Up / Drop</span>
        <span><b>Esc</b> Free Cursor</span>
      </div>
    </div>

    <section class="dock" aria-label="Workbench controls">
      <div class="dock-left">
        <div class="meter-pill">
          <span class="label">Meter</span>
          <strong id="meter-value" class="meter-value">---</strong>
        </div>
        <div class="status-stack">
          <p id="status-msg" class="message"></p>
          <p id="hazard-reminder" class="hazard-reminder hidden"></p>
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

    <div id="familiar-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="familiar-title">
      <div class="modal-card">
        <h2 id="familiar-title">How to use SafeState</h2>
        <ol class="familiar-steps">
          <li><strong>Look.</strong> Click the bay to look around. Use W A S D or the on-screen keys to walk.</li>
          <li><strong>Select.</strong> Click a part on the scooter, or open Actions in Practice and press the matching button.</li>
          <li><strong>Practice.</strong> Hints can appear. Need Hint asks for the next help. Look for a hidden hazard before you declare the bay safe.</li>
          <li><strong>Test.</strong> No hints. This is the unaided check of the same isolation procedure.</li>
        </ol>
        <div class="modal-actions">
          <button type="button" id="familiar-continue" class="primary">Continue</button>
        </div>
      </div>
    </div>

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
  `;

  const hazardVignette = root.querySelector('#hazard-vignette');
  const modeBtns = root.querySelectorAll('[data-mode]');
  const povBtns = root.querySelectorAll('[data-pov]');
  const trapSelect = root.querySelector('#trap-select');
  const menuBtn = root.querySelector('#menu-btn');
  const compactMenu = root.querySelector('#compact-menu');
  const supportPill = root.querySelector('#support-pill');
  const doingPill = root.querySelector('#doing-pill');
  const aimPill = root.querySelector('#aim-pill');
  const moveKeyBtns = root.querySelectorAll('[data-move-key]');
  const blueprintBtn = root.querySelector('#blueprint-btn');
  const specsBtn = root.querySelector('#specs-btn');
  const olaDrawer = root.querySelector('#ola-drawer');
  const olaModelList = root.querySelector('#ola-model-list');
  const olaFaultList = root.querySelector('#ola-fault-list');
  const olaTabs = root.querySelectorAll('[data-olatab]');
  const olaPaneModels = root.querySelector('#ola-pane-models');
  const olaPaneFaults = root.querySelector('#ola-pane-faults');
  const voiceBtn = root.querySelector('#voice-btn');
  const voiceLang = root.querySelector('#voice-lang');
  const timerStat = root.querySelector('#timer-stat');
  const wrongStat = root.querySelector('#wrong-stat');
  const tooltip = root.querySelector('#hover-tooltip');
  const meterValue = root.querySelector('#meter-value');
  const statusMsg = root.querySelector('#status-msg');
  const hazardReminderEl = root.querySelector('#hazard-reminder');
  const hintBanner = root.querySelector('#hint-banner');
  const familiarModal = root.querySelector('#familiar-modal');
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

  function refreshAimPill() {
    aimPill.textContent = `Aim: ${currentAimLabel} | Hand: ${currentHandLabel}`;
  }

  moveKeyBtns.forEach((btn) => {
    const code = btn.dataset.moveKey;
    const setDown = (down) => {
      btn.classList.toggle('active', down);
      onMoveKey?.(code, down);
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setDown(true);
    });
    btn.addEventListener('pointerup', () => setDown(false));
    btn.addEventListener('pointerleave', () => setDown(false));
    btn.addEventListener('pointercancel', () => setDown(false));
  });

  window.addEventListener('keydown', (e) => {
    const btn = root.querySelector(`[data-move-key="${e.code}"]`);
    if (btn) btn.classList.add('active');
  });
  window.addEventListener('keyup', (e) => {
    const btn = root.querySelector(`[data-move-key="${e.code}"]`);
    if (btn) btn.classList.remove('active');
  });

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
  function familiarSeen() {
    try {
      return localStorage.getItem(FAMILIAR_KEY) === '1';
    } catch {
      return false;
    }
  }
  function showFamiliarization() {
    familiarModal.classList.remove('hidden');
  }
  function hideFamiliarization() {
    familiarModal.classList.add('hidden');
    try {
      localStorage.setItem(FAMILIAR_KEY, '1');
    } catch {
      // Ignore storage quota errors in restricted browsers
    }
  }
  root.querySelector('#familiar-continue').addEventListener('click', hideFamiliarization);
  root.querySelector('#familiar-btn').addEventListener('click', () => {
    compactMenu.classList.add('hidden');
    showFamiliarization();
  });
  if (!familiarSeen()) showFamiliarization();
  voiceBtn.addEventListener('click', () => {
    const next = onToggleVoice ? onToggleVoice() : false;
    voiceBtn.textContent = next ? 'Voice: ON' : 'Voice: OFF';
  });
  if (voiceLang) {
    voiceLang.value = onVoiceLanguage ? onVoiceLanguage() : 'en';
    voiceLang.addEventListener('change', () => {
      if (onVoiceLanguage) voiceLang.value = onVoiceLanguage(voiceLang.value);
    });
  }
  root.querySelector('#reset-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));
  root.querySelector('#retry-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));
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
      currentAimLabel = 'Free Look';
      refreshAimPill();
      tooltip.classList.add('hidden');
      return;
    }
    lastDwellKey = info.key;
    currentAimLabel = info.title;
    refreshAimPill();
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
    root.querySelector('#inspect-btn').classList.toggle('hidden', view.mode !== 'practice' || view.done);
    timerStat.textContent = `${view.elapsedSeconds}s`;
    wrongStat.textContent = `Mistakes: ${view.wrongActions}`;
    meterValue.textContent = view.meterReading;
    meterValue.dataset.live = view.voltage && view.voltage > 0 ? '1' : '0';

    const mastered = getMasteredSteps();
    const isStepMastered = Boolean(view.expectedAction && mastered[view.expectedAction]);
    if (view.mode === 'test') {
      doingPill.textContent = view.done ? `Verdict: ${view.verdict}` : 'Blind Test: Verify & Lockout';
      supportPill.textContent = 'Test: 0 Assists';
    } else if (view.done) {
      doingPill.textContent = `Round Complete: ${view.verdict}`;
      supportPill.textContent = `Assists: ${view.hintLevel}/3`;
    } else {
      const stepText = (view.expectedAction && STEP_TEXT[view.expectedAction]) || 'Inspect Scooter Bay';
      const subtask = subtaskFor(view.expectedAction);
      doingPill.textContent = subtask ? `${subtask} · ${stepText}` : stepText;
      if (isStepMastered && view.hintLevel === 0) {
        supportPill.textContent = 'Mastered step · Need Hint available';
      } else {
        supportPill.textContent = `Assists: ${view.hintLevel}/3`;
      }
    }
    hintPullBtn.classList.toggle('hidden', view.mode !== 'practice' || view.done);

    if (view.wrongActions > 0 && prev && view.wrongActions > prev.wrongActions) {
      lastFailureType = classifyFailure({
        wrongActions: view.wrongActions,
        clickedKey: lastClickedKey,
        dwellKey: lastDwellKey,
        hintTarget: view.hintTarget || prev?.hintTarget,
      });
      statusMsg.textContent = `[${lastFailureType}] ${view.message}`;
    } else {
      statusMsg.textContent = view.message;
    }
    if (prev && view.expectedAction !== prev.expectedAction) {
      lastFailureType = null;
      pullGuidanceActive = false;
    }

    const reminder = hazardReminder(view);
    hazardReminderEl.textContent = reminder;
    hazardReminderEl.classList.toggle('hidden', !reminder);

    if (view.mode === 'practice' && pullGuidanceActive && !view.done) {
      const guide = pullGuidance({ failureType: lastFailureType, hintTarget: view.hintTarget });
      hintBanner.textContent = view.hintText ? `${guide} ${view.hintText}` : guide;
      hintBanner.classList.remove('hidden');
    } else if (view.hintLevel >= 3 && view.hintText) {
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
      resultMeta.textContent = `${roundCheckLabel(view.mode)} | Trap: ${trapLabel} | Time: ${view.elapsedSeconds}s | Mistakes: ${view.wrongActions} | Order ${Math.round(lastScore.orderAccuracy * 100)}% | Actions ${Math.round(lastScore.actionAccuracy * 100)}%`;
      renderInstructorTab(view, lastScore, historyCache);
    } else {
      recordedRoundKey = null;
      resultModal.classList.add('hidden');
    }
  }

  const inspectBtn = root.querySelector('#inspect-btn');
  const inspectionPanel = root.querySelector('#inspection-panel');
  const inspectionSlider = root.querySelector('#inspection-slider');
  let inspectionActive = false;

  const topbar = root.querySelector('.topbar');
  const statusRibbon = root.querySelector('.status-ribbon');
  const alignStatusRibbon = () => {
    const bottom = topbar.getBoundingClientRect().bottom;
    statusRibbon.style.top = bottom > 60 ? `${Math.ceil(bottom + 6)}px` : '';
  };
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(alignStatusRibbon);
    observer.observe(topbar);
  }
  window.addEventListener('resize', alignStatusRibbon);
  alignStatusRibbon();

  inspectBtn.addEventListener('click', () => {
    if (inspectionActive) onInspection?.('close');
    else {
      compactMenu.classList.add('hidden');
      olaDrawer.classList.add('hidden');
      actionsDrawer.classList.add('hidden');
      onInspection?.('open', 'teardown');
    }
  });
  root.querySelectorAll('[data-inspection-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.getAttribute('aria-pressed') !== 'true') {
        onInspection?.('open', btn.dataset.inspectionView);
      }
    });
  });
  root.querySelector('#inspection-exit').addEventListener('click', () => onInspection?.('close'));
  root.querySelector('#inspection-prev').addEventListener('click', () => onInspection?.('previous'));
  root.querySelector('#inspection-next').addEventListener('click', () => onInspection?.('next'));
  root.querySelector('#inspection-reassemble').addEventListener('click', () => onInspection?.('reassemble'));
  inspectionSlider.addEventListener('input', () => {
    onInspection?.('explosion', Number(inspectionSlider.value) / 100);
  });

  function renderInspection(state) {
    inspectionActive = Boolean(state.active);
    root.classList.toggle('inspecting', inspectionActive);
    inspectionPanel.classList.toggle('hidden', !inspectionActive);
    inspectBtn.classList.toggle('active-toggle', inspectionActive);
    inspectBtn.setAttribute('aria-expanded', String(inspectionActive));
    blueprintActive = Boolean(state.blueprint);
    blueprintBtn.classList.toggle('active-toggle', blueprintActive);
    blueprintBtn.textContent = blueprintActive ? 'Blueprint: ON' : 'Blueprint';
    if (!inspectionActive) return;

    setHoverInfo(null);
    root.querySelectorAll('[data-inspection-view]').forEach((btn) => {
      const selected = btn.dataset.inspectionView === state.view;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
    root.querySelector('#inspection-generation').textContent = state.generation;
    root.querySelector('#inspection-count').textContent = state.view === 'teardown'
      ? `Step ${state.step + 1} of ${state.stepCount}`
      : `${Math.round(state.explosion * 100)}% separated`;
    root.querySelector('#inspection-title').textContent = state.title;
    root.querySelector('#inspection-description').textContent = state.description;
    root.querySelector('#inspection-selected').classList.toggle('hidden', !state.selected);
    root.querySelector('#inspection-selected-name').textContent = state.selected?.name || '';
    root.querySelector('#inspection-selected-description').textContent = state.selected?.description || '';
    root.querySelector('#inspection-slider-row').classList.toggle('hidden', state.view !== 'gen3');
    inspectionSlider.value = String(Math.round(state.explosion * 100));
    root.querySelector('#inspection-prev').disabled = !state.canPrevious;
    root.querySelector('#inspection-next').disabled = !state.canNext;
    root.querySelector('#inspection-notice').textContent =
      `${state.notice} Training timer is paused. Select a component to read about it.`;
  }

  function setHeldTool(label) {
    currentHandLabel = label || 'Empty';
    refreshAimPill();
    pickupBtn.classList.toggle('active-toggle', Boolean(label));
    pickupBtn.textContent = label ? `Put Down (${label})` : 'Pick Up';
  }

  function noteHintPull() {
    pullGuidanceActive = true;
  }

  function clearPullGuidance() {
    pullGuidanceActive = false;
    lastFailureType = null;
  }

  return {
    render,
    renderInspection,
    setHoverInfo,
    noteClickedObject,
    noteHintPull,
    clearPullGuidance,
    setHeldTool,
    getXrMount: () => root.querySelector('#xr-mount'),
  };
}
