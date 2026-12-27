import { ACTIONS } from '../scene/actions.js';

const ACTION_BUTTONS = [
  { action: ACTIONS.SWITCH_OFF, label: '1. Switch Off', key: 'switch' },
  { action: ACTIONS.UNPLUG_CHARGER, label: 'Unplug Charger', key: 'charger_connector', chargerOnly: true },
  { action: ACTIONS.UNPLUG_BATTERY, label: '2. Unplug Battery', key: 'battery_connector' },
  { action: ACTIONS.FIT_LOCK, label: '3a. Fit Lock', key: 'lock' },
  { action: ACTIONS.CHECK_LOCK, label: '3b. Check Lock', key: 'lock' },
  { action: ACTIONS.CHECK_KNOWN_SOURCE, label: '4. Test Known Source', key: 'known_source' },
  { action: ACTIONS.TEST_WORK_POINT, label: '5. Test Work Point', key: 'work_point' },
];

export function createHud(root, { onAction, onStartRound }) {
  let activeMode = 'practice';
  let activeTrap = 'charger';
  let lastView = null;

  root.innerHTML = `
    <header class="topbar">
      <div class="brand">
        <strong>SafeState</strong>
        <span>EV Scooter Battery Isolation</span>
      </div>
      <div class="controls">
        <div class="segmented" role="group" aria-label="Mode">
          <button type="button" data-mode="practice" class="active">Practice</button>
          <button type="button" data-mode="test">Test</button>
        </div>
        <select id="trap-select" aria-label="Scenario">
          <option value="charger">Trap: Charger Connected</option>
          <option value="none">No Trap (Happy Path)</option>
        </select>
        <span class="stat" id="timer-stat">0s</span>
        <span class="stat" id="wrong-stat">Mistakes: 0</span>
        <button type="button" id="reset-btn" class="ghost">Reset</button>
      </div>
    </header>

    <aside class="panel" aria-label="Meter and actions">
      <div class="meter-box">
        <span class="label">Multimeter</span>
        <strong id="meter-value" class="meter-value">---</strong>
      </div>
      <p id="status-msg" class="message"></p>
      <p id="hint-banner" class="hint hidden"></p>
      <div id="action-list" class="action-list"></div>
      <button type="button" id="declare-btn" class="declare-btn">Safe to work</button>
      <p class="tip">Tip: Click 3D parts on the bench or use buttons above. Drag to orbit.</p>
    </aside>

    <div id="result-modal" class="modal hidden" role="dialog" aria-modal="true">
      <div class="modal-card">
        <div id="verdict-badge" class="verdict"></div>
        <h2 id="grade-title"></h2>
        <ul id="reason-list" class="reasons"></ul>
        <div id="result-meta" class="result-meta"></div>
        <div class="modal-actions">
          <button type="button" id="download-json" class="ghost">Download JSON</button>
          <button type="button" id="retry-btn" class="primary">Retry</button>
        </div>
      </div>
    </div>
  `;

  const modeBtns = root.querySelectorAll('[data-mode]');
  const trapSelect = root.querySelector('#trap-select');
  const timerStat = root.querySelector('#timer-stat');
  const wrongStat = root.querySelector('#wrong-stat');
  const meterValue = root.querySelector('#meter-value');
  const statusMsg = root.querySelector('#status-msg');
  const hintBanner = root.querySelector('#hint-banner');
  const actionList = root.querySelector('#action-list');
  const declareBtn = root.querySelector('#declare-btn');
  const resultModal = root.querySelector('#result-modal');
  const verdictBadge = root.querySelector('#verdict-badge');
  const gradeTitle = root.querySelector('#grade-title');
  const reasonList = root.querySelector('#reason-list');
  const resultMeta = root.querySelector('#result-meta');

  for (const item of ACTION_BUTTONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'action-btn';
    btn.textContent = item.label;
    btn.dataset.action = item.action;
    btn.dataset.key = item.key;
    if (item.chargerOnly) btn.dataset.chargerOnly = '1';
    btn.addEventListener('click', () => onAction(item.action));
    actionList.appendChild(btn);
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.mode;
      onStartRound(activeMode, activeTrap);
    });
  });

  trapSelect.addEventListener('change', () => {
    activeTrap = trapSelect.value;
    onStartRound(activeMode, activeTrap);
  });

  root.querySelector('#reset-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));
  root.querySelector('#retry-btn').addEventListener('click', () => onStartRound(activeMode, activeTrap));
  declareBtn.addEventListener('click', () => onAction(ACTIONS.DECLARE_SAFE));

  root.querySelector('#download-json').addEventListener('click', () => {
    if (!lastView?.report) return;
    const blob = new Blob([JSON.stringify(lastView.report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safestate-report-${lastView.mode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  function render(view) {
    lastView = view;
    activeMode = view.mode;
    activeTrap = view.trap;

    modeBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === view.mode));
    trapSelect.value = view.trap;
    timerStat.textContent = `${view.elapsedSeconds}s`;
    wrongStat.textContent = `Mistakes: ${view.wrongActions}`;
    meterValue.textContent = view.meterReading;
    meterValue.dataset.live = view.voltage && view.voltage > 0 ? '1' : '0';
    statusMsg.textContent = view.message;

    if (view.hintLevel >= 3 && view.hintText) {
      hintBanner.textContent = `Hint: ${view.hintText}`;
      hintBanner.classList.remove('hidden');
    } else {
      hintBanner.classList.add('hidden');
    }

    actionList.querySelectorAll('.action-btn').forEach((btn) => {
      if (btn.dataset.chargerOnly) {
        btn.classList.toggle('hidden', view.trap !== 'charger');
      }
      const isHinted = view.hintLevel >= 1 && view.hintTarget === btn.dataset.key;
      btn.classList.toggle('hinted', isHinted);
    });

    declareBtn.classList.toggle('hinted', view.hintLevel >= 1 && view.hintTarget === 'DECLARE_SAFE');

    if (view.done) {
      resultModal.classList.remove('hidden');
      const isSafe = view.verdict === 'SAFE';
      verdictBadge.textContent = isSafe ? 'SAFE TO WORK' : 'NOT SAFE';
      verdictBadge.className = `verdict ${isSafe ? 'safe' : 'unsafe'}`;
      gradeTitle.textContent = view.grade || '';
      reasonList.innerHTML = '';
      const items = view.reasons.length ? view.reasons : ['Zero energy verified with Live-Dead-Live check and lockout closed.'];
      for (const reason of items) {
        const li = document.createElement('li');
        li.textContent = reason;
        reasonList.appendChild(li);
      }
      resultMeta.textContent = `Mode: ${view.mode} | Trap: ${view.trap} | Time: ${view.elapsedSeconds}s | Mistakes: ${view.wrongActions}`;
    } else {
      resultModal.classList.add('hidden');
    }
  }

  return { render };
}
