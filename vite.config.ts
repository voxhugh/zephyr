import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Keep development builds separate from release artifacts.
const isRelease = process.env.ZEPHYR_RELEASE_BUILD === '1'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: isRelease ? 'dist' : 'trash/dist',
    emptyOutDir: true,
  },
})
