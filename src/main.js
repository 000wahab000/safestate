import './style.css';
// Swap this single import to './logic/index.js' when Person A merges src/logic at Session 3.
import { startRound, doAction, tick, requestHint } from './logic/index.js';
import { createWorkbench } from './scene/workbench.js';
import { createHud } from './ui/hud.js';
import { announceTransition, isVoiceEnabled, setVoiceEnabled } from './scene/voice.js';
import { getMasteredSteps } from './ui/assessment.js';

const canvas = document.getElementById('scene-canvas');
const hudRoot = document.getElementById('hud');

let workbench;
let hud;
let lastSyncedView = null;
let roundHasActions = false;

function sync(view, { speak = true } = {}) {
  const prev = lastSyncedView;
  lastSyncedView = view;
  workbench.applyView(view);
  hud.render(view);
  if (speak) announceTransition(prev, view);
}

function handleAction(action, objectKey = null) {
  roundHasActions = true;
  if (objectKey) hud.noteClickedObject(objectKey);
  sync(doAction(action));
}

function handleStartRound(mode, trap) {
  roundHasActions = false;
  sync(startRound(mode, trap));
}

function handleRequestHint() {
  if (typeof requestHint === 'function') {
    sync(requestHint());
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
    onToggleBlueprint: (enabled) => workbench.setBlueprintMode(enabled),
    onSelectVariant: (variant) => workbench.setScooterVariant(variant),
    onFocusPart: (key) => workbench.focusComponent(key),
    onDropTools: () => workbench.dropTools(),
    onPickUp: () => workbench.pickUpOrDrop(),
    onGoHome: handleGoHome,
    hasUnsavedProgress,
  });

  workbench = await createWorkbench(canvas, hud.getXrMount(), {
    onAction: handleAction,
    onHover: (info) => hud.setHoverInfo(info),
    onRequestHint: handleRequestHint,
    onStartRound: handleStartRound,
    onHeldChange: (label) => hud.setHeldTool(label),
  });

  handleStartRound('practice', 'charger');

  setInterval(() => {
    const view = tick(1);
    // Verstraete et al. (2025): fade level-1 auto-push on steps mastered in prior rounds
    if (view.mode === 'practice' && view.hintLevel === 1 && view.expectedAction) {
      const mastered = getMasteredSteps();
      if (mastered[view.expectedAction]) {
        sync({ ...view, hintLevel: 0, hintTarget: null }, { speak: false });
        return;
      }
    }
    sync(view, { speak: view.hintLevel > (lastSyncedView?.hintLevel || 0) });
  }, 1000);
}

boot();
