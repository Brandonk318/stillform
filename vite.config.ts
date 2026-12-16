import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function mediaPipeWasmPlugin(): Plugin {
  const wasmSrc = path.resolve('node_modules/@mediapipe/tasks-vision/wasm');
  return {
    name: 'stillform-mediapipe-wasm',
    configureServer(server) {
      server.middlewares.use('/mediapipe-wasm', (req, res, next) => {
        const clean = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!clean || clean.includes('..')) return next();
        const filePath = path.join(wasmSrc, clean);
        if (!fs.existsSync(filePath)) return next();
        if (clean.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        else if (clean.endsWith('.js')) res.setHeader('Content-Type', 'application/javascript');
        fs.createReadStream(filePath).pipe(res);
      });
    },
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir, 'mediapipe-wasm') : path.resolve('dist/mediapipe-wasm');
      if (!fs.existsSync(wasmSrc)) return;
      fs.mkdirSync(outDir, { recursive: true });
      for (const entry of fs.readdirSync(wasmSrc)) {
        if (entry.endsWith('.wasm') || entry.endsWith('.js')) {
          fs.copyFileSync(path.join(wasmSrc, entry), path.join(outDir, entry));
        }
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), mediaPipeWasmPlugin()],
  build: {
    assetsInlineLimit: 4096,
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
});
