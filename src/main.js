import './style.css';
// Swap this single import to './logic/index.js' when Person A merges src/logic at Session 3.
import { startRound, doAction, tick } from './scene/fakeLogic.js';
import { createWorkbench } from './scene/workbench.js';
import { createHud } from './ui/hud.js';

const canvas = document.getElementById('scene-canvas');
const hudRoot = document.getElementById('hud');

let workbench;
let hud;

function sync(view) {
  workbench.applyView(view);
  hud.render(view);
}

function handleAction(action) {
  sync(doAction(action));
}

function handleStartRound(mode, trap) {
  sync(startRound(mode, trap));
}

workbench = createWorkbench(canvas, handleAction);
hud = createHud(hudRoot, {
  onAction: handleAction,
  onStartRound: handleStartRound,
});

handleStartRound('practice', 'charger');

setInterval(() => {
  sync(tick(1));
}, 1000);
