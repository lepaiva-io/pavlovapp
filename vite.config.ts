import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // El registro lo hace main.tsx (virtual:pwa-register) para revisar y aplicar versiones nuevas solo
      injectRegister: null,
      // push-sw.js agrega las notificaciones push al service worker generado
      workbox: { importScripts: ['/push-sw.js'] },
      includeAssets: ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'TYBO · Hogar y familia',
        short_name: 'TYBO',
        description: 'Finanzas del hogar, documentos y mascotas de la familia.',
        theme_color: '#4A1D5C',
        background_color: '#FBF7F4',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
