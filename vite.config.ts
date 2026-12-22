import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    outDir: 'dist/public',
    target: ['es2020', 'safari16'],
    assetsDir: 'assets',
    sourcemap: false,
  },
  server: { host: '127.0.0.1' },
})
