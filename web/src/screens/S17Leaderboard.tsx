import { MIN_COUNCILS_FOR_POSITION } from '@council/contracts'
import type { Leaderboard } from '@council/contracts'
import { useState } from 'react'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { ACCOUNTS_BOARD } from '../flags'
import { Badge, Card, DataTable, LabelKey, LoadErrorCard, type Column } from '../parts'
import { RankTable } from '../parts/RankTable'
import { Picker } from './Picker'
import { Screen } from './Screen'
import { ALL_ZONES, AREA_NOT_KNOWN, filterZoneRows, rankedZoneOptions } from './zoneFilter'

type AccountRow = NonNullable<Leaderboard['accounts']['rows']>[number]

const ACCOUNT_COLUMNS: Column<AccountRow>[] = [
  { key: 'rank', header: 'Rank', numeric: true, render: (r) => r.rank },
  { key: 'account', header: 'Account', render: (r) => r.code_name },
  { key: 'band', header: 'Handovers band', render: (r) => r.band },
]

const BIG = 'text-[32px] leading-10 font-semibold tracking-[-0.02em] text-tc-brand-ink tabular-nums'

/** Position and quartile only. No other council is named and no other figure is shown. */
function PositionCard({ position }: { position: Leaderboard['council_position'] }) {
  return (
    <Card title="Council position" caption="Among the councils that take part, by the overall handover rate.">
      {position === null ? (
        <p role="note" className="mt-3.5 rounded-tc-md bg-tc-brand-soft px-4 py-3 font-semibold text-tc-brand-ink">
          {`Shown when ${MIN_COUNCILS_FOR_POSITION} or more councils take part`}
        </p>
      ) : (
        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <p className={BIG}>{`${position.position} of ${position.of} councils`}</p>
          <Badge tone="soft">{`Quartile ${position.quartile} of 4`}</Badge>
        </div>
      )}
    </Card>
  )
}

/** The accounts board shows only when the build flag, the data flag and the rows are all there. */
function showAccounts(accounts: Leaderboard['accounts']): accounts is { enabled: true; rows: AccountRow[] } {
  return ACCOUNTS_BOARD && accounts.enabled && accounts.rows !== null
}

function Body({ data, retry }: { data: Showcase; retry: () => void }) {
  const [zone, setZone] = useState(ALL_ZONES)
  // The guard of contract 1.2 on the ranked rows against the ward figures,
  // C1 and the partner channels of the other files.
  if (screenIsUnsafe(data, 'S17')) return <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} />
  const board = data.leaderboard
  // A ranked ward is named as in zones.json. The rank stays as published.
  const codeOf = new Map(data.zones.zones.map((z) => [z.name, z.zone_code]))
  const zoneRows = filterZoneRows(board.zones, zone, (r) => codeOf.get(r.label) ?? (r.label === 'Area not known' ? AREA_NOT_KNOWN : null))
  return (
    <>
      <PositionCard position={board.council_position} />

      <Card title="Zones" caption="The wards of your council, ranked by the handover rate. A rate shows only when both of its parts are published.">
        {/* Only zones with a ranked row: "Area not known" has none (review 7 m-2). */}
        <Picker label="Zone" options={rankedZoneOptions(data.zones, board.zones)} value={zone} onPick={setZone} className="mt-3.5" />
        <RankTable caption="Zones" labelHeader="Zone" rows={zoneRows} className="mt-3.5" />
      </Card>

      <Card title="Partner organisations" caption="Partner organisations by code name, ranked by handovers. A partner has no listed count, so it has no rate.">
        <RankTable caption="Partner organisations" labelHeader="Partner" rows={board.partners} className="mt-3.5" />
      </Card>

      {showAccounts(board.accounts) ? (
        <Card title="Accounts" caption="Opted-in accounts by code name, with a band of handovers. No account is named.">
          <DataTable
            caption="Accounts"
            columns={ACCOUNT_COLUMNS}
            rows={board.accounts.rows}
            rowKey={(r) => `${r.rank} ${r.code_name}`}
            className="mt-3.5"
          />
        </Card>
      ) : null}

      <Card title="What the labels mean">
        <LabelKey className="mt-3" />
      </Card>
    </>
  )
}

/** S17 Leaderboard. */
export function S17Leaderboard() {
  return (
    <Screen title="Leaderboard" lead="How the wards and partners of your council compare this week.">
      {(data, retry) => <Body data={data} retry={retry} />}
    </Screen>
  )
}
