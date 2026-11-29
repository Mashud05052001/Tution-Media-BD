import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Open the connection to the API while the page is still loading.
 *
 * The API is on another origin, so the first request used to start with a
 * DNS lookup, a TCP connect and a TLS handshake — several round trips from
 * Bangladesh — and only after the JavaScript had downloaded and run. A
 * preconnect in the HTML starts all of that in parallel with the download.
 * Added only when the URL is known, so a build without one gets no tag
 * pointing nowhere.
 */
function preconnectApi(apiUrl: string | undefined): Plugin {
  return {
    name: 'preconnect-api',
    transformIndexHtml() {
      if (!apiUrl) return []
      const origin = new URL(apiUrl).origin
      return [
        { tag: 'link', attrs: { rel: 'preconnect', href: origin, crossorigin: '' }, injectTo: 'head-prepend' },
        { tag: 'link', attrs: { rel: 'dns-prefetch', href: origin }, injectTo: 'head-prepend' },
      ]
    },
  }
}

/**
 * List every built JS/CSS file in /precache.json.
 *
 * Pages are split into chunks that load on first visit, so a service worker
 * that caches only what was fetched leaves every unvisited page blank when
 * offline. public/sw.js reads this list on install and caches all of it
 * (a few hundred kB), so the installed app opens to any screen.
 */
function precacheList(): Plugin {
  return {
    name: 'precache-list',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/') && /\.(js|css)$/.test(f))
        .map((f) => `/${f}`)
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files) })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    preconnectApi(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL),
    precacheList(),
  ],
  // Google sign-in only works on origins listed for the OAuth client, so the
  // dev server must not wander to 5174 when 5173 is busy — it would load,
  // and the Google button would silently refuse to work.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
  resolve: {
    alias: {
      // "@/shared/types" instead of "../../../../shared/types"
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
