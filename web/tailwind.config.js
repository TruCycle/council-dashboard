// Every colour, radius and shadow comes from design/tokens.json (rule R-24).
// The tokens are a copy of TruCycle/web-frontend tailwind.config.js at commit
// bcd48af. Do not add a colour here: a token change is a K0 pull request.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const tokens = JSON.parse(readFileSync(join(here, '../design/tokens.json'), 'utf8'))

const zone = Object.fromEntries(tokens.zoneSteps.map((hex, i) => [String(i + 1), hex]))

/** @type {import('tailwindcss').Config} */
export default {
  content: [join(here, 'index.html'), join(here, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        tc: { brand: tokens.brand, zone },
      },
      borderRadius: {
        'tc-sm': tokens.radius.sm,
        'tc-md': tokens.radius.md,
        'tc-lg': tokens.radius.lg,
        'tc-xl': tokens.radius.xl,
      },
      boxShadow: {
        'tc-card': tokens.shadow.card,
      },
      fontFamily: {
        sans: [
          tokens.font.family,
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
}
