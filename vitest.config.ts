import { defineConfig } from 'vitest/config'

// Unit tests of every workspace. End-to-end tests have their own runner.
export default defineConfig({
  test: {
    include: ['{contracts,fixtures,builder,worker,web}/**/*.test.{ts,tsx}'],
    passWithNoTests: false,
  },
})
