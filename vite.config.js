import { resolve } from 'node:path';
import { defineConfig } from 'vite';

function sarvamTtsProxy() {
  return {
    name: 'sarvam-tts-proxy',
    configureServer(server) {
      server.middlewares.use('/safestate/api/tts', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('POST only');
          return;
        }
        const key = process.env.SARVAM_API_KEY;
        if (!key) {
          res.statusCode = 503;
          res.end('SARVAM_API_KEY is not set');
          return;
        }
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        let text = '';
        try {
          text = JSON.parse(Buffer.concat(chunks).toString('utf8')).text || '';
        } catch {
          res.statusCode = 400;
          res.end('Invalid JSON');
          return;
        }
        if (!text || text.length > 3500) {
          res.statusCode = 400;
          res.end('Text is required');
          return;
        }
        const upstream = await fetch('https://api.sarvam.ai/text-to-speech/stream', {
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
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg');
        res.end(Buffer.from(await upstream.arrayBuffer()));
      });
    },
  };
}

export default defineConfig({
  base: '/safestate/',
  plugins: [sarvamTtsProxy()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        simulator: resolve(__dirname, 'simulator.html'),
      },
    },
  },
});
