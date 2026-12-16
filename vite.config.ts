import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function walkFiles(dir: string, baseDir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir))
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/')
      if (rel !== 'sw.js' && rel !== '404.html') {
        results.push(`./${rel}`)
      }
    }
  }
  return results
}

function speakDrillPwaPlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'speakdrill-pwa-sw',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const distAbs = path.resolve(process.cwd(), outDir)
      if (!fs.existsSync(distAbs)) return

      const assets = walkFiles(distAbs, distAbs).sort()
      const hash = crypto
        .createHash('sha256')
        .update(assets.join('|'))
        .update(fs.readFileSync(path.join(distAbs, 'index.html')))
        .digest('hex')
        .slice(0, 10)

      const cacheVersion = `speakdrill-${hash}`
      const precacheList = ['./', ...assets]

      const swSource = `/* SpeakDrill PWA Service Worker (${cacheVersion}) */
const CACHE_NAME = ${JSON.stringify(cacheVersion)};
const FONT_CACHE_NAME = 'speakdrill-fonts-v1';
const PRECACHE_PATHS = ${JSON.stringify(precacheList, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).href);
      return cache.addAll(urls);
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('speakdrill-') && k !== CACHE_NAME && k !== FONT_CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache live OpenRouter API requests
  if (url.hostname === 'openrouter.ai' || url.hostname.endsWith('.openrouter.ai')) {
    return;
  }

  // Navigation requests: network-first with offline index.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const fallbackUrl = new URL('./index.html', self.registration.scope).href;
          const cached = (await caches.match(request)) || (await caches.match(fallbackUrl));
          return cached || Response.error();
        }),
    );
    return;
  }

  // Pretendard web font CDN: stale-while-revalidate
  if (url.hostname === 'cdn.jsdelivr.net') {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
    return;
  }

  // Same-origin static assets: cache-first
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});
`

      fs.writeFileSync(path.join(distAbs, 'sw.js'), swSource, 'utf8')
    },
  }
}

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/speak-drill/' : '/',
  plugins: [react(), tailwindcss(), speakDrillPwaPlugin()],
})
