import './style.css';
// Swap this single import to './logic/index.js' when Person A merges src/logic at Session 3.
import { startRound, doAction, tick, requestHint } from './logic/index.js';
import { createWorkbench } from './scene/workbench.js';
import { createHud } from './ui/hud.js';
import { announceTransition, getVoiceLanguage, isVoiceEnabled, setVoiceEnabled, setVoiceLanguage } from './scene/voice.js';
import { getMasteredSteps } from './ui/assessment.js';
import { fadePushedHints } from './ui/guidance.js';

const canvas = document.getElementById('scene-canvas');
const hudRoot = document.getElementById('hud');

let workbench;
let hud;
let lastSyncedView = null;
let hintPulledFor = null;
let roundHasActions = false;

function presentView(view) {
  const pulled = Boolean(view?.expectedAction && hintPulledFor === view.expectedAction);
  return fadePushedHints(view, getMasteredSteps(), pulled);
}

function sync(view, { speak = true } = {}) {
  const prev = lastSyncedView;
  if (hintPulledFor && view?.expectedAction !== hintPulledFor) hintPulledFor = null;
  const display = presentView(view);
  lastSyncedView = display;
  workbench.applyView(display);
  hud.render(display);
  if (speak) announceTransition(prev, display);
}

function exitInspection() {
  if (workbench?.isInspecting()) workbench.inspectionCommand('close');
}

function handleAction(action, objectKey = null) {
  exitInspection();
  roundHasActions = true;
  if (objectKey) hud.noteClickedObject(objectKey);
  sync(doAction(action));
}

function handleStartRound(mode, trap) {
  if (workbench?.isInspecting()) workbench.inspectionCommand('reset');
  hintPulledFor = null;
  roundHasActions = false;
  hud?.clearPullGuidance?.();
  sync(startRound(mode, trap));
}

function handleRequestHint() {
  exitInspection();
  if (typeof requestHint === 'function') {
    const view = requestHint();
    hintPulledFor = view.expectedAction;
    hud.noteHintPull();
    sync(view);
  }
}

async function handleGoHome() {
  if (workbench?.exitXrSession) {
    await workbench.exitXrSession();
  }
  window.location.assign('./index.html');
}

function hasUnsavedProgress() {
  return Boolean(lastSyncedView && !lastSyncedView.done && roundHasActions);
}

async function boot() {
  hud = createHud(hudRoot, {
    onAction: handleAction,
    onStartRound: handleStartRound,
    onRequestHint: handleRequestHint,
    onCameraPreset: (preset) => workbench.setCameraPreset(preset),
    onToggleVoice: () => setVoiceEnabled(!isVoiceEnabled()),
    onVoiceLanguage: (lang) => (lang ? setVoiceLanguage(lang) : getVoiceLanguage()),
    onToggleBlueprint: (enabled) => workbench.setBlueprintMode(enabled),
    onSelectVariant: (variant) => workbench.setScooterVariant(variant),
    onFocusPart: (key) => workbench.focusComponent(key),
    onDropTools: () => {
      exitInspection();
      workbench.dropTools();
    },
    onPickUp: () => {
      exitInspection();
      workbench.pickUpOrDrop();
    },
    onInspection: (command, value) => workbench?.inspectionCommand(command, value),
    onMoveKey: (code, down) => workbench.setControlKey(code, down),
    onGoHome: handleGoHome,
    hasUnsavedProgress,
  });

  workbench = await createWorkbench(canvas, hud.getXrMount(), {
    onAction: handleAction,
    onHover: (info) => hud.setHoverInfo(info),
    onRequestHint: handleRequestHint,
    onStartRound: handleStartRound,
    onHeldChange: (label) => hud.setHeldTool(label),
    onInspectionChange: (state) => hud.renderInspection(state),
  });

  handleStartRound('practice', 'charger');

  setInterval(() => {
    if (workbench.isInspecting()) return;
    const view = tick(1);
    const display = presentView(view);
    // Verstraete et al. (2025): hide pushed scaffolds on a mastered Practice step until Need Hint.
    sync(view, { speak: display.hintLevel > (lastSyncedView?.hintLevel || 0) });
  }, 1000);
}

boot();
