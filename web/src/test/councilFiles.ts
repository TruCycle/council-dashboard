// TEST HELPER of silo KF. Only tests import this file. Synthetic data only.
import { cell } from '@council/contracts'
import type { Showcase } from '../data/showcase'
import { standin } from './standin'

/** A stand-in snapshot with synthetic council data and exports (silo KF). */
export function withCouncilFiles(): Showcase {
  const data = structuredClone(standin)
  data.councilData = {
    uploads: [
      {
        upload_id: 'upl-t-0002',
        dataset: 'bulky_waste_collections',
        period_start: '2026-11-01',
        period_end: '2026-11-30',
        source_system: 'Contractor monthly report',
        reported_to: 'Sample Waste Return',
        uploaded_by_role: 'officer',
        uploaded_at: '2026-12-03T09:30:00Z',
        version: 2,
        status: 'accepted',
        row_count: 12,
      },
    ],
    comparisons: [
      {
        label: 'Bulky waste collections booked',
        trucycle: cell.value(120),
        council: { label: 'Bulky waste collections booked', value: 2310, unit: 'bookings', source: 'council_upload', upload_id: 'upl-t-0002', version: 2 },
      },
      { label: 'Items listed', trucycle: cell.suppressed(), council: null },
    ],
  }
  data.exports = {
    history: [{ exported_at: '2026-11-30T14:40:00Z', snapshot_id: '2026-11-23-r1', file: 'sample_outcomes.csv', by_role: 'officer' }],
  }
  return data
}

