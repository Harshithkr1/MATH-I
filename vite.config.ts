import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      // Register manually in src/web/main.ts so we only enable the SW on https/localhost
      // (Electron/Capacitor use other schemes).
      injectRegister: null,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'EqImage',
        short_name: 'EqImage',
        description: 'Turn a photo into an equation and back. Runs on your device.',
        display: 'standalone',
        theme_color: '#1f6a5a',
        background_color: '#f6f4ef',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,woff2,woff}'],
        globIgnores: ['**/art/character.png', '**/art/backdrop.jpg'],
      },
    }),
  ],
  build: {
    outDir: 'dist',
  },
  test: {
    environment: 'node',
  },
});

