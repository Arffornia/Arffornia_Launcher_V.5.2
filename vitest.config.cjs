// Unit tests run in Node with Electron mocked. See test/unit/.
const { defineConfig } = require('vitest/config')
const { resolve } = require('path')
const vue = require('@vitejs/plugin-vue').default

module.exports = defineConfig({
  // Component tests (test/unit/renderer) mount .vue files.
  plugins: [vue()],
  test: {
    include: ['test/unit/**/*.test.js'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/main/**/*.js'],
      reporter: ['text-summary'],
      thresholds: { lines: 60 }
    }
  },
  resolve: {
    alias: {
      '@renderer': resolve(__dirname, 'src/renderer/src'),
      '@res': resolve(__dirname, 'resources'),
      '@': resolve(__dirname, 'src')
    }
  }
})
