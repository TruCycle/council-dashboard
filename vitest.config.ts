import { defineConfig } from 'vitest/config'

// Unit tests of every workspace. End-to-end tests have their own runner.
export default defineConfig({
  test: {
    // Bound CPU contention for the fixture and suppression property checks.
    // Keep the existing per-test timeout; every test still runs.
    maxWorkers: 2,
    include: ['{contracts,fixtures,builder,worker,web}/**/*.test.{ts,tsx}'],
    passWithNoTests: false,
  },
})
