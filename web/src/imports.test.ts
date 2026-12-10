import { describe, expect, it } from 'vitest'

// The text of every source file of the web app.
const sources = import.meta.glob<string>('./**/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true })

function isTestOnly(path: string): boolean {
  return /\.test\.tsx?$/.test(path) || path.startsWith('./test/')
}

const app = Object.entries(sources).filter(([path]) => !isTestOnly(path))

describe('imports of the app', () => {
  it('finds the source files', () => {
    const paths = app.map(([path]) => path)
    expect(paths).toContain('./data/source.ts')
    expect(paths).toContain('./main.tsx')
    expect(paths.length).toBeGreaterThan(30)
    expect(Object.keys(sources)).toContain('./test/standin.ts')
  })

  it('never imports test data: no app module names the stand-in or the test folder', () => {
    for (const [path, text] of app) {
      expect(text, path).not.toMatch(/standin/i)
      expect(text, path).not.toMatch(/from\s+['"][^'"]*\/test\//)
      expect(text, path).not.toMatch(/import\(\s*['"][^'"]*\/test\//)
    }
  })

  it('never imports the fixtures: they hold raw counts and other councils', () => {
    for (const [path, text] of app) expect(text, path).not.toContain('@council/fixtures')
  })

  it('keeps network code in src/data only', () => {
    for (const [path, text] of app) {
      if (path.startsWith('./data/')) continue
      expect(text, path).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/)
    }
  })
})
