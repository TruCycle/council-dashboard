import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as boundariesEntry from '@council/fixtures/boundaries'
import * as councilsEntry from '@council/fixtures/councils'
import * as eventsEntry from '@council/fixtures/events'
import * as showcaseEntry from '@council/fixtures/showcase'
import * as uploadsEntry from '@council/fixtures/uploads'
import * as all from '@council/fixtures'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')) as {
  exports: Record<string, string>
}

/** The source files that a module loads: the module and every relative import, followed. */
function moduleGraph(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry)) return seen
  seen.add(entry)
  const text = readFileSync(entry, 'utf8')
  for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
    moduleGraph(resolve(dirname(entry), `${match[1]}.ts`), seen)
  }
  return seen
}

describe('package entries', () => {
  it('has the agreed export map', () => {
    expect(pkg.exports).toEqual({
      '.': './src/index.ts',
      './showcase': './src/showcase.ts',
      './councils': './src/councils.ts',
      './events': './src/events.ts',
      './expected-totals': './src/expected-totals.ts',
      './uploads': './src/uploads.ts',
      './boundaries': './src/boundaries.ts',
    })
  })

  it('gives the showcase entry the showcase only', () => {
    expect(Object.keys(showcaseEntry).sort()).toEqual([
      'showcase',
      'showcaseAccountsBoard',
      'showcaseBoundary',
      'showcaseFiles',
      'showcaseRaw',
    ])
    expect(showcaseEntry.showcase).toBe(all.showcase)
  })

  it('gives each other entry its own part', () => {
    expect(councilsEntry.COUNCILS).toBe(all.COUNCILS)
    expect(eventsEntry.generateEvents).toBe(all.generateEvents)
    expect(uploadsEntry.uploadFixtures).toBe(all.uploadFixtures)
    expect(boundariesEntry.boundaries).toBe(all.boundaries)
  })

  it('loads no data of another council with the showcase entry', () => {
    const files = [...moduleGraph(resolve(here, 'showcase.ts'))]
    expect(files.length).toBeGreaterThan(2)
    for (const name of ['councils.ts', 'events.ts', 'uploads.ts', 'boundaries.ts', 'index.ts', 'edge-events.ts']) {
      expect(files.map((f) => f.split('/').at(-1))).not.toContain(name)
    }
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      expect(text, file).not.toMatch(/CANARY/i)
      expect(text, file).not.toMatch(/council-[b-z]\b/)
      expect(text, file).not.toMatch(/\b[b-z]-w\d/)
      expect(text, file).not.toMatch(/generateEvents|uploadFixtures/)
    }
  })

  it('follows imports in that test: the full entry does reach the canary', () => {
    const files = [...moduleGraph(resolve(here, 'index.ts'))]
    expect(files.some((file) => /CANARY/.test(readFileSync(file, 'utf8')))).toBe(true)
  })

  it('generates nothing when the full entry is imported', () => {
    for (const file of moduleGraph(resolve(here, 'index.ts'))) {
      // A call of the generator at the top level of a module starts in column 1.
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/^(export )?const \w+ = (generateEvents|computeExpectedTotals)\(/m)
    }
    expect('defaultEvents' in all).toBe(false)
    expect('expectedTotals' in all).toBe(false)
  })
})
