// Shared safe-id check and tenant type to break circular imports cleanly.
import { snapshotIndexPath, type Role } from '@council/contracts'

export interface Tenant {
  council: string
  role: Role
}

/** True when the id matches the contract safe-id pattern. */
export function isSafeId(id: string): boolean {
  try {
    snapshotIndexPath(id) // throws on an id that is not safe (contract SAFE_ID)
    return true
  } catch {
    return false
  }
}
