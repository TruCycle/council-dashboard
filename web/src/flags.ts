// Build-time flags. A flag is a constant in the code: to change one is a code
// change, with a review. No flag is read from the page, a query or the data.

/**
 * The accounts board of S17 (Leaderboard). OFF until owner decision D-35 and
 * the DPIA. The board shows only when this flag is true AND the snapshot has
 * `accounts.enabled` true AND rows (rows are null below MIN_ACCOUNTS_FOR_BOARD).
 */
export const ACCOUNTS_BOARD: boolean = false
