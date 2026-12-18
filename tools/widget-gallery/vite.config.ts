import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// One self-contained HTML file: every script, style, font and image is inlined by inline.mjs.
// '@axo' points at the extension source, so the gallery uses the real QR generator and Dashboard art.
const root = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  root,
  base: './',
  build: {
    outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  resolve: { alias: { '@axo': fileURLToPath(new URL('../../src', import.meta.url)) } },
})
