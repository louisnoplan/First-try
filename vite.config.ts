import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        // pdf.js nur bei Bedarf laden (Assistent braucht ohnehin Internet)
        globIgnores: ['**/pdf-*.js', '**/pdf.worker*', 'screenshots/**'],
      },
      manifest: {
        id: '/',
        name: 'Explain It',
        short_name: 'Explain It',
        description: 'Sprachen (Vokabeln und Grammatik) und Fachbegriffe lernen – mit Spaced Repetition und KI-Bewertung.',
        lang: 'de',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#2563eb',
        categories: ['education', 'productivity'],
        shortcuts: [
          { name: 'Vokabeln lernen', short_name: 'Vokabeln', url: '/lernen?modus=vocab', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Grammatik üben', short_name: 'Grammatik', url: '/lernen?modus=grammar', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Begriffe lernen', short_name: 'Begriffe', url: '/lernen?modus=terms', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Statistik', url: '/statistik', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
        screenshots: [
          { src: '/screenshots/1-start.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'Startseite mit fälligen Karten' },
          { src: '/screenshots/2-lernen.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'Vokabeln lernen mit Multiple Choice' },
          { src: '/screenshots/3-statistik.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'Statistik mit Lernserie' },
          { src: '/screenshots/4-assistent.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'KI-Assistent erstellt Karten aus Folien' },
        ],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'api/**/*.test.ts'],
    // Feste Zeitzone (inkl. Sommerzeit) für reproduzierbare Datumstests
    env: { TZ: 'Europe/Berlin' },
  },
});
