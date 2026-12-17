import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

function mediaPipeAndPrecachePlugin(): Plugin {
  const wasmSrc = path.resolve('node_modules/@mediapipe/tasks-vision/wasm');
  return {
    name: 'stillform-mediapipe-and-precache',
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
      server.middlewares.use('/precache-manifest.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ version: 'dev', assets: ['./', './index.html', './manifest.webmanifest'] }));
      });
    },
    writeBundle(options) {
      const distDir = options.dir ? path.resolve(options.dir) : path.resolve('dist');
      const outDir = path.join(distDir, 'mediapipe-wasm');
      if (fs.existsSync(wasmSrc)) {
        fs.mkdirSync(outDir, { recursive: true });
        for (const entry of fs.readdirSync(wasmSrc)) {
          if (entry.endsWith('.wasm') || entry.endsWith('.js')) {
            fs.copyFileSync(path.join(wasmSrc, entry), path.join(outDir, entry));
          }
        }
      }

      // Walk dist/ and emit precache-manifest.json for the PWA service worker
      const assets: string[] = [];
      let coreBytes = 0;
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            const rel = './' + path.relative(distDir, full).split(path.sep).join('/');
            if (rel === './sw.js' || rel === './precache-manifest.json' || rel.endsWith('.map')) continue;
            assets.push(rel);
            if (!rel.endsWith('.wasm')) {
              coreBytes += fs.statSync(full).size;
            }
          }
        }
      };
      walk(distDir);
      fs.writeFileSync(
        path.join(distDir, 'precache-manifest.json'),
        JSON.stringify(
          {
            version: `v4-${Date.now().toString(36)}`,
            generatedAt: new Date().toISOString(),
            coreBytes,
            assets: assets.sort(),
          },
          null,
          2,
        ),
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), mediaPipeAndPrecachePlugin()],
  build: {
    assetsInlineLimit: 4096,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)/ },
            { name: 'vendor-icons', test: /node_modules[\\/]lucide-react/ },
            { name: 'catalog-data', test: /src[\\/]data[\\/](bodyExercises|facialExercises|muscles57)/ },
          ],
        },
      },
    },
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
