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
    // NOT `extend`: the tokens replace the Tailwind palette. A class of a
    // colour that is not a token (bg-white, text-red-500) makes no CSS.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      tc: { brand: tokens.brand, zone },
      // Preflight reads `colors.gray.400` for placeholder text. It is a token here.
      gray: { 400: tokens.brand.muted },
    },
    // The defaults that preflight and the ring utilities use.
    borderColor: ({ theme }) => ({ ...theme('colors'), DEFAULT: tokens.brand.line }),
    ringColor: ({ theme }) => ({ ...theme('colors'), DEFAULT: tokens.brand.deep }),
    ringOffsetColor: ({ theme }) => ({ ...theme('colors'), DEFAULT: tokens.brand.surface }),
    ringOpacity: { DEFAULT: '1' },
    placeholderColor: ({ theme }) => ({ ...theme('colors'), DEFAULT: tokens.brand.muted }),
    // The Tailwind default shadows are black. Only the token shadow exists.
    boxShadow: { 'tc-card': tokens.shadow.card, none: 'none' },
    extend: {
      borderRadius: {
        'tc-sm': tokens.radius.sm,
        'tc-md': tokens.radius.md,
        'tc-lg': tokens.radius.lg,
        'tc-xl': tokens.radius.xl,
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
