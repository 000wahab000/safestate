import { describe, it, expect } from 'vitest';
import { ACTIONS } from '../src/scene/actions.js';
import { startRound, doAction } from '../src/scene/fakeLogic.js';
import { buildVoiceLine, setVoiceEnabled, isVoiceEnabled } from '../src/scene/voice.js';
import { clipFileName, clipForLine } from '../src/scene/sarvamVoice.js';

describe('Voice coach cues', () => {
  it('generates round start, live-trap warning, and verdict lines', () => {
    const start = startRound('practice', 'charger');
    expect(buildVoiceLine(null, start)).toMatch(/Welcome to SafeState/i);

    const afterSwitch = doAction(ACTIONS.SWITCH_OFF);
    expect(buildVoiceLine(start, afterSwitch)).toMatch(/Key switch off/i);

    const wrongPlug = doAction(ACTIONS.TEST_WORK_POINT);
    expect(buildVoiceLine(afterSwitch, wrongPlug)).toMatch(/Not quite/i);

    // Trigger live work point with charger still connected
    const v1 = startRound('test', 'charger');
    doAction(ACTIONS.SWITCH_OFF);
    doAction(ACTIONS.UNPLUG_BATTERY);
    doAction(ACTIONS.FIT_LOCK);
    doAction(ACTIONS.CHECK_LOCK);
    const beforeWork = doAction(ACTIONS.CHECK_KNOWN_SOURCE);
    const liveWork = doAction(ACTIONS.TEST_WORK_POINT);
    expect(buildVoiceLine(beforeWork, liveWork)).toMatch(/54 volts/i);

    const failVerdict = doAction(ACTIONS.DECLARE_SAFE);
    expect(buildVoiceLine(liveWork, failVerdict)).toMatch(/Danger! Not safe/i);
  });

  it('starts with voice off and toggles cleanly without browser speechSynthesis', () => {
    expect(isVoiceEnabled()).toBe(false);
    expect(setVoiceEnabled(true)).toBe(true);
    expect(isVoiceEnabled()).toBe(true);
    expect(setVoiceEnabled(false)).toBe(false);
    expect(isVoiceEnabled()).toBe(false);
  });

  it('maps a coach line to a stable Sarvam clip filename', () => {
    expect(clipFileName('Key switch off.')).toBe('key-switch-off.mp3');
    expect(clipFileName('')).toBe('line.mp3');
  });

  it('plays Hindi and Marathi packs by the English coach line', () => {
    const index = {
      clips: {
        hi: { 'Key switch off.': 'hi/03-switch.mp3' },
        mr: { 'Key switch off.': 'mr/03-switch.mp3' },
      },
    };
    expect(clipForLine(index, 'hi', 'Key switch off.')).toBe('hi/03-switch.mp3');
    expect(clipForLine(index, 'mr', 'Key switch off.')).toBe('mr/03-switch.mp3');
    expect(clipForLine(index, 'mr', 'Hint: Turn the key switch OFF first.')).toBeNull();
    expect(clipForLine(index, 'en', 'Key switch off.')).toBe('key-switch-off.mp3');
  });
});
