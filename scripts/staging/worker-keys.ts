// Test helper for scripts/staging/staging.test.mjs. Prints, one per line, the
// storage keys that the Worker reads for one council and one snapshot: the
// index, every contract snapshot file and the boundary. It uses the Worker's
// own `dataKey`, so the upload script's key list is checked against the code
// that reads the bucket. No network.
// Usage: vite-node scripts/staging/worker-keys.ts <council> <snapshot id>
import { SNAPSHOT_FILES } from '@council/contracts'
import { BOUNDARY_FILE, dataKey } from '../../worker/src/paths'

const [council, snapshotId] = process.argv.slice(2)
if (!council || !snapshotId) throw new Error('Usage: worker-keys.ts <council> <snapshot id>')
const keys = [
  dataKey(council, { kind: 'index' }),
  ...[...SNAPSHOT_FILES, BOUNDARY_FILE].map((file) => dataKey(council, { kind: 'file', snapshotId, file })),
]
console.log(JSON.stringify({ keys, snapshotFiles: SNAPSHOT_FILES }))
