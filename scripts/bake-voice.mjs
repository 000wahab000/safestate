import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
function clipFileName(text) {
  const slug = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `${slug || 'line'}.mp3`;
}

const LINES = [
  'Welcome to SafeState. Turn off the key switch, isolate all power sources, lock out, and verify zero voltage.',
  'Test mode active. Isolate the scooter battery and watch for hidden hazards. No hints will be shown.',
  'Key switch off.',
  'Charger disconnected. Re-verify zero voltage before declaring safe.',
  'Main battery plug disconnected.',
  'Lockout device fitted. Check the latch to confirm it is closed.',
  'Lock verified closed. Now prove your meter on the 54 volt known source.',
  'Known source reads 54 volts. Meter proven live. Now test the work point.',
  'Work point reads zero volts. Re-check the known source to prove your meter.',
  'Meter re-verified live. Press Safe to work to complete.',
  'Warning! Work point still reads 54 volts. Power is still feeding the controller. Check for a connected charger.',
  'Safe to work. Ready for supervised hands-on.',
  'Safe to work. Supervised.',
  'Danger! Not safe to work. Main power switch is still ON.',
  'Danger! Not safe to work. Battery connector is still plugged in.',
  'Danger! Not safe to work. Charger is still connected and feeding power to the work point.',
  'Danger! Not safe to work. Lockout device is not fitted and verified closed.',
  'Danger! Not safe to work. Live-Dead-Live meter verification is incomplete (known source -> work point -> known source).',
  'Hint: Turn the key switch OFF first.',
  'Hint: Unplug the charger cable so it cannot feed power.',
  'Hint: Unplug the main battery connector.',
  'Hint: Fit the lockout cover over the battery connector.',
  'Hint: Check the lock to verify it is closed.',
  'Hint: Test the meter on the Known Source first (Live).',
  'Hint: Test the Work Point with the meter (Dead).',
  'Hint: Re-test the meter on the Known Source (Live).',
  'Hint: Verification complete. Press "Safe to work".',
];

const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error('Set SARVAM_API_KEY to bake Sarvam coach clips.');
  process.exit(1);
}

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'voice');
await mkdir(outDir, { recursive: true });
const index = {};

for (const text of LINES) {
  const file = clipFileName(text);
  const res = await fetch('https://api.sarvam.ai/text-to-speech/stream', {
    method: 'POST',
    headers: {
      'api-subscription-key': key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text,
      language_code: 'en-IN',
      model: 'bulbul:v4-flash',
      speaker: 'aparna_en_edtech',
      pace: 1,
      loudness: 1,
      pitch: 0,
      speech_sample_rate: 24000,
      output_audio_codec: 'mp3',
    }),
  });
  if (!res.ok) {
    throw new Error(`Sarvam bake failed for "${text}": ${res.status} ${await res.text()}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(join(outDir, file), buf);
  index[text] = file;
  console.log(`baked ${file}`);
}

await writeFile(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`Wrote ${LINES.length} Sarvam clips.`);
