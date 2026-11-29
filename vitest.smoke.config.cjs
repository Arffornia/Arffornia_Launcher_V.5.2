// Real launch smoke (test/smoke/), run by tools/launch-smoke.sh. Not part of `make test`.
const { defineConfig } = require('vitest/config')

module.exports = defineConfig({
  test: {
    include: ['test/smoke/**/*.smoke.js'],
    environment: 'node',
    pool: 'forks',
    fileParallelism: false
  }
})
