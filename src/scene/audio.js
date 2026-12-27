let ctx = null;

function ensureAudio() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
  const audio = ensureAudio();
  if (!audio) return;
  const now = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function playClick() {
  tone(320, 0.055, 'triangle', 0.1);
  tone(180, 0.04, 'square', 0.04, 0.02);
}

export function playLockClack() {
  tone(520, 0.05, 'triangle', 0.09);
  tone(780, 0.07, 'triangle', 0.09, 0.06);
}

export function playMeterBeep(isLive) {
  if (isLive) {
    tone(1480, 0.22, 'square', 0.06);
  } else {
    tone(880, 0.08, 'sine', 0.07);
    tone(1120, 0.1, 'sine', 0.07, 0.1);
  }
}

export function playSparkZap() {
  const audio = ensureAudio();
  if (!audio) return;
  const duration = 0.42;
  const bufferSize = Math.floor(audio.sampleRate * duration);
  const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
  }
  const noise = audio.createBufferSource();
  noise.buffer = buffer;

  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;

  const gain = audio.createGain();
  gain.gain.value = 0.22;

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  noise.start();

  tone(110, 0.35, 'sawtooth', 0.12);
}
