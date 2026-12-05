import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5273 },
  build: { target: 'es2019', assetsInlineLimit: 0 }
})
