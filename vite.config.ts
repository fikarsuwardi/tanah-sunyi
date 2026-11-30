/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';

/** FNV-1a over every output file, so the cache name changes whenever the build does. */
function fingerprint(parts: (string | Uint8Array)[]): string {
  let h = 0x811c9dc5;
  for (const part of parts) {
    if (typeof part === 'string') {
      for (let i = 0; i < part.length; i++) h = Math.imul(h ^ part.charCodeAt(i), 0x01000193);
    } else {
      for (let i = 0; i < part.length; i++) h = Math.imul(h ^ part[i], 0x01000193);
    }
  }
  return (h >>> 0).toString(36);
}

/**
 * Service worker: game bisa dimainkan offline setelah kunjungan pertama. Halaman diambil dari
 * jaringan dulu (agar versi baru masuk), aset lain dari cache dulu.
 */
function serviceWorkerSource(version: string, files: string[]): string {
  return `// Cache offline TANAH SUNYI. Dibuat oleh vite.config.ts.
const CACHE = 'ts-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('ts-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./').then((hit) => hit || Response.error())));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;
}

function offline(): Plugin {
  return {
    name: 'ts-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const names = Object.keys(bundle).filter((n) => !n.endsWith('.map') && n !== 'index.html').sort();
      const files = ['./', ...names.map((n) => `./${n}`), './favicon.svg'];
      const parts = names.flatMap((n) => {
        const out = bundle[n];
        return [n, out.type === 'chunk' ? out.code : out.source];
      });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorkerSource(fingerprint(parts), files) });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  server: { host: true, port: 5175 },
  preview: { host: true, port: 4175 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
