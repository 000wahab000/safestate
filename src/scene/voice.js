import {
  getClipLanguage,
  normalizeVoiceLanguage,
  playSarvamClip,
  playSarvamLive,
  setClipLanguage,
  stopSarvamAudio,
} from './sarvamVoice.js';

const VOICE_LANG_KEY = 'safestate_voice_lang_v1';

let enabled = false;
let lastSpokenKey = '';
let language = readStoredLanguage();

function readStoredLanguage() {
  try {
    return normalizeVoiceLanguage(localStorage.getItem(VOICE_LANG_KEY));
  } catch {
    return 'en';
  }
}

setClipLanguage(language);

function getSynth() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return window.speechSynthesis;
}

function pickVoice(synth) {
  const voices = synth.getVoices?.() || [];
  return (
    voices.find((v) => /en/i.test(v.lang) && /(natural|aria|jenny|google|david|samantha)/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

function speakBrowser(text, { interrupt = true, rate = 1.04 } = {}) {
  const synth = getSynth();
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  if (interrupt) synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate = rate;
  utt.pitch = 1.0;
  const voice = pickVoice(synth);
  if (voice) utt.voice = voice;
  synth.speak(utt);
}

export function isVoiceEnabled() {
  return enabled;
}

export function getVoiceLanguage() {
  return language;
}

export function setVoiceLanguage(next) {
  language = setClipLanguage(next);
  lastSpokenKey = '';
  try {
    localStorage.setItem(VOICE_LANG_KEY, language);
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
  return language;
}

export function setVoiceEnabled(next) {
  enabled = Boolean(next);
  const synth = getSynth();
  if (!enabled) {
    stopSarvamAudio();
    if (synth) synth.cancel();
  }
  return enabled;
}

export async function speak(text, { interrupt = true, rate = 1.04 } = {}) {
  if (!enabled || !text) return;
  if (interrupt) {
    stopSarvamAudio();
    getSynth()?.cancel();
  }
  try {
    if (await playSarvamClip(text, getClipLanguage())) return;
  } catch {
    // Fall through to live Sarvam or browser speech.
  }
  if (getClipLanguage() === 'en') {
    try {
      if (await playSarvamLive(text)) return;
    } catch {
      // Fall through to browser speech.
    }
  }
  speakBrowser(text, { interrupt, rate });
}

export function buildVoiceLine(prev, next) {
  if (!next) return null;

  if (!prev || (prev.done && !next.done) || (next.elapsedSeconds === 0 && next.wrongActions === 0 && !next.switchOff && prev.switchOff)) {
    return next.mode === 'test'
      ? 'Test mode active. Isolate the scooter battery and watch for hidden hazards. No hints will be shown.'
      : 'Welcome to SafeState. Turn off the key switch, isolate all power sources, lock out, and verify zero voltage.';
  }

  if (next.done && !prev.done) {
    if (next.verdict === 'SAFE') {
      return `Safe to work. ${next.grade}.`;
    }
    const firstReason = next.reasons?.[0] || 'Safety checks incomplete.';
    return `Danger! Not safe to work. ${firstReason}`;
  }

  if (next.wrongActions > prev.wrongActions) {
    return `Not quite. ${next.message}`;
  }

  if (next.testedWork && !prev.testedWork && next.voltage > 0) {
    return 'Warning! Work point still reads 54 volts. Power is still feeding the controller. Check for a connected charger.';
  }

  if (next.needsLockClose && !prev.needsLockClose) return next.message;
  if (next.needsMeterReplacement && !prev.needsMeterReplacement) return next.message;
  if (prev.needsLockClose && !next.needsLockClose && next.lockFitted) return next.message;
  if (prev.needsMeterReplacement && !next.needsMeterReplacement && next.switchOff) return next.message;

  if (next.switchOff && !prev.switchOff) return 'Key switch off.';
  if (!next.chargerConnected && prev.chargerConnected) return 'Charger disconnected. Re-verify zero voltage before declaring safe.';
  if (next.batteryUnplugged && !prev.batteryUnplugged) return 'Main battery plug disconnected.';
  if (next.lockFitted && !prev.lockFitted) return 'Lockout device fitted. Check the latch to confirm it is closed.';
  if (next.lockClosed && !prev.lockClosed) return 'Lock verified closed. Now prove your meter on the 54 volt known source.';
  if (next.provenBefore && !prev.provenBefore) return 'Known source reads 54 volts. Meter proven live. Now test the work point.';
  if (next.testedWork && !prev.testedWork && next.voltage === 0) return 'Work point reads zero volts. Re-check the known source to prove your meter.';
  if (next.provenAfter && !prev.provenAfter) return 'Meter re-verified live. Press Safe to work to complete.';

  if (next.hintLevel > prev.hintLevel && next.hintText) {
    return `Hint: ${next.hintText}`;
  }

  return null;
}

export function announceTransition(prev, next) {
  const line = buildVoiceLine(prev, next);
  if (!line) return null;
  const key = `${next.elapsedSeconds}:${next.wrongActions}:${next.done}:${line}`;
  if (key === lastSpokenKey) return null;
  lastSpokenKey = key;
  speak(line);
  return line;
}
