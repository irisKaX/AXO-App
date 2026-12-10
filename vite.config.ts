import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// `vite build` builds the hosted preview (GitHub Pages). `vite build --mode extension` builds the same
// app into extension/app, the native AXO page packaged with the extension (manifest V3 CSP: no inline scripts).
export default defineConfig(({ mode }) => mode === 'content' ? {
  publicDir: false,
  build: { lib: { entry: 'src/modules/xray/content.ts', name: 'AXOContent', formats: ['iife'], fileName: () => 'content.js' },
    outDir: 'extension/app', emptyOutDir: false },
} : mode === 'extension' ? {
  base: './',
  plugins: [tailwindcss()],
  build: { rollupOptions: { input: ['index.html', 'panel.html'] }, outDir: 'extension/app', emptyOutDir: true, modulePreload: false },
} : {
  base: '/AXO-App/',
  plugins: [tailwindcss()],
})
