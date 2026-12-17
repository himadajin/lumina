import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/output/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 750 },
})
