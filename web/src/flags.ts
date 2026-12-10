// Feature flags of the web app. A simple list of exported constants. A flag is
// off until the owner decides. Tests may turn a flag on with vi.mock.

/**
 * The upload control of S9 (Council data). Off: owner decision D-38 (a live
 * upload route in the pilot, and who accredits officials) is open. With the
 * flag off, S9 shows the rules, the templates, the history and the side-by-side
 * panel, and renders no upload control.
 */
export const UPLOADS_ENABLED = false
