import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  publicDir: 'extension',
  plugins: [tailwindcss()],
})
