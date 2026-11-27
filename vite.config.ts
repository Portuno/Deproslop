import { copyFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { fetchAllowedFeed } from './shared/fetch-feed.mjs'

function spa404(): Plugin {
  return {
    name: 'spa-404',
    apply: 'build',
    closeBundle() {
      try {
        copyFileSync('dist/index.html', 'dist/404.html')
      } catch {
        /* el build todavía no escribió el html */
      }
    },
  }
}

function feedProxy(): Plugin {
  const attach = (middlewares: Connect.Server) => {
    middlewares.use('/api/feed', (req: IncomingMessage, res: ServerResponse) => {
      const rawUrl = req.url || ''
      const query = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?') + 1) : ''
      const target = new URLSearchParams(query).get('url') || ''
      void fetchAllowedFeed(target).then((result) => {
        res.statusCode = result.status
        res.setHeader('Content-Type', result.type)
        res.setHeader('Cache-Control', result.status >= 400 ? 'no-store' : 'public, max-age=120')
        res.end(result.body)
      })
    })
  }
  return {
    name: 'mesa-feed-proxy',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    feedProxy(),
    spa404(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32.png', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Mesa — Deprocast y Slop Stop',
        short_name: 'Mesa',
        description: 'Cómo va Deprocast, y un votador de slop, en el teléfono.',
        lang: 'es',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#12140e',
        theme_color: '#12140e',
        categories: ['productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        share_target: {
          action: '/compartir',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,json,woff,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname.startsWith('/api/feed'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'feeds',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
          {
            urlPattern: /^https:\/\/api\.github\.com\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'github-api',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 14 },
            },
          },
        ],
      },
    }),
  ],
  server: { host: '0.0.0.0', port: 43127, strictPort: true, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 43127, strictPort: true, allowedHosts: true },
})
