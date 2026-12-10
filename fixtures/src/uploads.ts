/**
 * Synthetic upload files, as CSV text. Totals only: no person and no address.
 * The zone codes are those of council-a.
 */
import { UPLOAD_TEMPLATES, type UploadDataset } from '@council/contracts'

function csv(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return [header, ...rows].map((row) => row.join(',')).join('\n') + '\n'
}

export interface UploadFixture {
  /** The dataset that the file is uploaded as. */
  dataset: UploadDataset
  csv: string
}

const valid: Record<UploadDataset, string> = {
  bulky_waste_collections: csv(UPLOAD_TEMPLATES.bulky_waste_collections, [
    ['2026-11-01', '2026-11-30', 'a-w01', 212, 388],
    ['2026-11-01', '2026-11-30', 'a-w02', 174, 301],
    ['2026-11-01', '2026-11-30', 'a-w03', 251, 467],
    ['2026-11-01', '2026-11-30', 'a-w04', 0, 0],
  ]),
  flytipping_clearance: csv(UPLOAD_TEMPLATES.flytipping_clearance, [
    ['2026-11-30', '2026-12-06', 'a-w01', 6, 5],
    ['2026-11-30', '2026-12-06', 'a-w03', 8, 6],
    ['2026-11-30', '2026-12-06', 'a-w07', 7, 5],
    ['2026-11-30', '2026-12-06', 'a-w09', 5, 3],
  ]),
  reuse_shop_tonnage: csv(UPLOAD_TEMPLATES.reuse_shop_tonnage, [
    ['2026-11-01', '2026-11-30', 'Reuse shop one', 11.2, 7.9],
    ['2026-11-01', '2026-11-30', 'Reuse shop two', 7.2, 4.1],
    ['2026-10-01', '2026-10-31', 'Reuse shop one', 10.6, 7.3],
  ]),
}

export const uploadFixtures: {
  /** One correct file for each template. */
  valid: Record<UploadDataset, string>
  /** A correct header, and one cell that is a spreadsheet formula. Must be refused. */
  formulaCell: UploadFixture
  /** A header that is not the template of the dataset. Must be refused. */
  wrongHeader: UploadFixture
  /** A correct header, and one cell that starts with a tab. Must be refused. */
  tabCell: UploadFixture
} = {
  valid,
  formulaCell: {
    dataset: 'bulky_waste_collections',
    csv: csv(UPLOAD_TEMPLATES.bulky_waste_collections, [
      ['2026-11-01', '2026-11-30', 'a-w01', 212, 388],
      ['2026-11-01', '2026-11-30', 'a-w02', 174, 301],
      ['2026-11-01', '2026-11-30', 'a-w03', '=SUM(D2:D3)', 689],
    ]),
  },
  wrongHeader: {
    dataset: 'flytipping_clearance',
    csv: csv(
      ['period_start', 'period_end', 'ward', 'incidents_reported', 'incidents_cleared'],
      [
        ['2026-11-30', '2026-12-06', 'a-w01', 6, 5],
        ['2026-11-30', '2026-12-06', 'a-w03', 8, 6],
      ],
    ),
  },
  tabCell: {
    dataset: 'reuse_shop_tonnage',
    csv: csv(UPLOAD_TEMPLATES.reuse_shop_tonnage, [
      ['2026-11-01', '2026-11-30', 'Reuse shop one', 11.2, 7.9],
      ['2026-11-01', '2026-11-30', 'Reuse shop two', '\t7', 4.1],
    ]),
  },
}
