import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 日常构建走 trash/dist，最终发行构建走 dist。
// 只有 npm run dist 会设置 ZEPHYR_RELEASE_BUILD=1，避免测试产物污染发行目录。
const isRelease = process.env.ZEPHYR_RELEASE_BUILD === '1'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: isRelease ? 'dist' : 'trash/dist',
    emptyOutDir: true,
  },
})
