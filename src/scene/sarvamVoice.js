const CLIP_INDEX_URL = `${import.meta.env.BASE_URL}voice/index.json`;

let clipIndex = null;
let clipIndexPromise = null;
let currentAudio = null;

export function clipFileName(text) {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `${slug || 'line'}.mp3`;
}

export async function loadClipIndex() {
  if (clipIndex) return clipIndex;
  if (!clipIndexPromise) {
    clipIndexPromise = fetch(CLIP_INDEX_URL)
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
      .then((data) => {
        clipIndex = data && typeof data === 'object' ? data : {};
        return clipIndex;
      });
  }
  return clipIndexPromise;
}

export function stopSarvamAudio() {
  if (!currentAudio) return;
  currentAudio.pause();
  currentAudio.src = '';
  currentAudio = null;
}

function playBlob(blob) {
  stopSarvamAudio();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  currentAudio = audio;
  return audio.play().finally(() => {
    if (currentAudio === audio) currentAudio = null;
    URL.revokeObjectURL(url);
  });
}

export async function playSarvamClip(text) {
  const index = await loadClipIndex();
  const file = index[text] || clipFileName(text);
  const res = await fetch(`${import.meta.env.BASE_URL}voice/${file}`);
  if (!res.ok) return false;
  const blob = await res.blob();
  if (!blob.size) return false;
  await playBlob(blob);
  return true;
}

export async function playSarvamLive(text) {
  const res = await fetch(`${import.meta.env.BASE_URL}api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  if (!blob.size) return false;
  await playBlob(blob);
  return true;
}
