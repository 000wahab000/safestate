import './style.css';
// Swap this single import to './logic/index.js' when Person A merges src/logic at Session 3.
import { startRound, doAction, tick, requestHint } from './scene/fakeLogic.js';
import { createWorkbench } from './scene/workbench.js';
import { createHud } from './ui/hud.js';
import { announceTransition, isVoiceEnabled, setVoiceEnabled } from './scene/voice.js';
import { getMasteredSteps } from './ui/assessment.js';

const canvas = document.getElementById('scene-canvas');
const hudRoot = document.getElementById('hud');

let workbench;
let hud;
let lastSyncedView = null;

function sync(view, { speak = true } = {}) {
  const prev = lastSyncedView;
  lastSyncedView = view;
  workbench.applyView(view);
  hud.render(view);
  if (speak) announceTransition(prev, view);
}

function exitInspection() {
  if (workbench?.isInspecting()) workbench.inspectionCommand('close');
}

function handleAction(action, objectKey = null) {
  exitInspection();
  if (objectKey) hud.noteClickedObject(objectKey);
  sync(doAction(action));
}

function handleStartRound(mode, trap) {
  if (workbench?.isInspecting()) workbench.inspectionCommand('reset');
  sync(startRound(mode, trap));
}

function handleRequestHint() {
  exitInspection();
  if (typeof requestHint === 'function') {
    sync(requestHint());
  }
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
