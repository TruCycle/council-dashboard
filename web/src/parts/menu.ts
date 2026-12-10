/** One entry of the side menu. `screen` is the screen id of the PRD. */
export interface MenuEntry {
  readonly screen: string
  readonly label: string
  readonly to: string
  readonly children?: readonly MenuEntry[]
}

/**
 * The menu of a council officer. It has no entry for an item action
 * (rule R-23) and no choice of council.
 */
export const COUNCIL_MENU: readonly MenuEntry[] = [
  { screen: 'S2', label: 'Overview', to: '/' },
  {
    screen: 'S3',
    label: 'Outcomes',
    to: '/outcomes',
    children: [
      { screen: 'S4', label: 'Rehome funnel', to: '/outcomes/funnel' },
      { screen: 'S6', label: 'Stayed with owner', to: '/outcomes/stayed-with-owner' },
    ],
  },
  { screen: 'S5', label: 'Exchange flows', to: '/exchange-flows' },
  { screen: 'S7', label: 'Zones', to: '/zones' },
  { screen: 'S16', label: 'Bulky waste chain', to: '/bulky-waste-chain' },
  { screen: 'S8', label: 'Fly-tipping', to: '/fly-tipping' },
  { screen: 'S17', label: 'Leaderboard', to: '/leaderboard' },
  { screen: 'S9', label: 'Council data', to: '/council-data' },
  { screen: 'S10', label: 'Exports', to: '/exports' },
  { screen: 'S11', label: 'Definitions', to: '/definitions' },
  { screen: 'S18', label: 'States', to: '/states' },
]

/**
 * The menu of TruCycle staff. The shell shows it only when its `role` is
 * `staff`. The default role is `officer`, so today no page shows this menu.
 * Silo KC will supply the role from the verified token. The menu is not a
 * security control: the Worker decides what a role can read.
 */
export const STAFF_MENU: readonly MenuEntry[] = [
  { screen: 'S12', label: 'Operations', to: '/staff/operations' },
  { screen: 'S13', label: 'Admin', to: '/staff/admin' },
]

/** Where "Report a data issue" goes. */
export const DATA_ISSUE_ROUTE = '/data-issue'

export function flatMenu(menu: readonly MenuEntry[]): MenuEntry[] {
  return menu.flatMap((entry) => [entry, ...(entry.children ?? [])])
}
