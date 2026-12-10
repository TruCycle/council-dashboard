# @council/web

The web app of the TruCycle council dashboard. Vite, React, TypeScript, Tailwind 3.4. It is read-only for council officers (rule R-23).

## Commands

Run them from the repo root.

| Task | Command |
|---|---|
| All checks and the build | `npm run check` |
| Built CSS palette and bundle leak checks (after the build) | `npm run check:dist` |
| Local server | `npm run dev -w @council/web` |
| Build only | `npm run build -w @council/web` |

## Design source

- **Source repo:** `TruCycle/web-frontend`, commit `bcd48af`.
- **Tokens:** `design/tokens.json`. `tailwind.config.js` reads it. Classes: `tc-brand-*`, `tc-zone-1` to `tc-zone-5`, `rounded-tc-sm|md|lg|xl`, `shadow-tc-card`.
- **Tokens only.** `theme.colors` holds the tokens and `transparent`, `current`, `inherit`. A class of another colour (`bg-white`, `text-red-500`) makes no CSS. The only shadow is `shadow-tc-card`.
- **Built CSS.** `postcss.config.js` writes the empty shadow of Tailwind (`#0000`) as `rgb(0 0 0 / 0)`, so that the built-CSS scan passes. The look does not change.
- **Do not write a colour in `src/`.** Use a token class, or `theme()` in CSS. `npm run check:palette` finds a literal colour.
- **Font:** Inter Variable from `@fontsource-variable/inter`. It is in the bundle. No outside font, script or tile is loaded.

| File here | Copied from (commit `bcd48af`) | Changes |
|---|---|---|
| `src/assets/logo.svg` | `src/assets/logo.svg` | None |
| `src/parts/Button.tsx` | `src/shared/ui/button/Button.tsx` | Import path. The class recipe is exported as `buttonClasses`. `white` became `tc-brand-surface` |
| `src/parts/LoadingState.tsx` | `src/shared/ui/loading/LoadingState.tsx` | Import path. The turning-logo variant and the `size` prop are removed: the dashboard shows a skeleton only. `aria-busy` is removed, so that the label is spoken |
| `src/lib/classNames.ts` | `src/shared/utils/classNames.ts` | None |
| `tcShimmer` in `src/index.css` | `src/shared/styles/global.css` | Token colours through `theme()` |

Not copied: `Modal`, `ToastProvider`, `CustomSelect`, `PaginationControls`. Each one needs `lucide-react` or more files, and no screen of silo KD uses them.

## Parts (`src/parts`)

Import from `src/parts/index.ts`.

| Part | Use |
|---|---|
| `CouncilShell` | Frame of a screen: side menu, banner, h1, subtitle, scope line. Top bar with a menu button below 1024 px. After a route change the focus goes to the h1. `role` (default `officer`) selects the menu |
| `Banner` | "Synthetic data" status and "Read only · No item actions" |
| `ScopeLine` | Council (a label, never a choice), week, snapshot time, next snapshot |
| `StatTile` | One primary number. Tones: `plain`, `tinted`, `dark`. Optional definition link |
| `DataTable` | Real table: caption, `th scope`, right-aligned numeric columns, footer row, scrolls inside its card. It is a tab stop only while it scrolls |
| `StateCell` | One contract `Cell`. Each state has visible text and screen-reader text |
| `OutcomeBar` | Stacked bar and key. It draws published parts only, as shares of a published total. The rest of the track has no number. Show the same data in a `DataTable` |
| `ShareBar` | One funnel row: label, figure, share, bar |
| `SourceBadge` | `trucycle` or `council_upload` |
| `Card`, `Badge`, `LabelKey`, `LoadErrorCard`, `LinkButton`, `Button`, `LoadingState`, `Brand` | Small shared pieces |
| `COUNCIL_MENU`, `STAFF_MENU` | The menu entries and their routes |

## Rules for a screen

1. Use `Screen` (`src/screens/Screen.tsx`). It loads the data and shows the loading and error states.
2. Order: banner, title, subtitle, scope line, primary numbers, detail, label key.
3. One `h1` (the shell makes it). Each card title is an `h2`.
4. Show each figure with `StateCell`. Never show a missing figure as zero.
5. A chart always has the same data in a table.
6. Mint is a fill. Do not use mint for text.
7. No control, route or call for an item action (R-23). No call to an outside host. Network code lives only in `src/data/`, and it only reads.
8. No arithmetic on published figures. Do not add or subtract cells: a subtraction can reveal a suppressed count. A share (one published value divided by another, `sharePercent`) is the one exception.
9. Before a screen shows a line of figures next to its total, run the line through `findRecoverableCells` of the contract (see `src/data/guards.ts` and the zone table of S2). Do not write a second suppression rule.

## Data

- Screens read data only through `src/data/source.ts`: `loadShowcase(): Promise<Showcase>`.
- Today it returns the stand-in `src/data/standin.ts` (synthetic, invented names).
- To swap to the fixtures of silo KA, change the one import in `source.ts` to `import { showcase } from '@council/fixtures/showcase'` and add the dependency. Then delete `standin.ts`.
- `@council/fixtures/showcase` holds council A only. Never import the package root (`@council/fixtures`): it holds other councils, and `npm run check:dist` fails the build.
- The stand-in makes each column with `protectTable` of the contract. `src/data/guards.test.ts` proves that no line of it gives away a suppressed figure.

## Routes

| Route | Screen | State |
|---|---|---|
| `/sign-in` | S1 Sign in | Built (static: Cloudflare Access does the sign-in) |
| `/` | S2 Overview | Built |
| `/outcomes` | S3 Outcomes | Built |
| `/outcomes/funnel` | S4 Rehome funnel | Built |
| `/states` | S18 States | Built |
| Other menu entries, `/data-issue`, `/privacy`, `/accessibility` | S5 to S17 and support pages | Placeholder: "This screen is built by another silo" |
| `/staff/operations`, `/staff/admin` | S12, S13 | "Not available" unless the role is `staff`. No route passes a role yet: silo KC will supply it from the verified token |

## Tests

`src/**/*.test.tsx` with vitest, Testing Library and jsdom. Each component test file starts with `// @vitest-environment jsdom`.
