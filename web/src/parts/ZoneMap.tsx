import type { Cell } from '@council/contracts'
import { geoJSON, type LatLngBounds, type Layer, type PathOptions } from 'leaflet'
import { useEffect, useMemo } from 'react'
import { GeoJSON, MapContainer, ScaleControl, useMap } from 'react-leaflet'
import type { Boundary, BoundaryFeature } from '../data/boundary'
import { classNames } from '../lib/classNames'
import { formatCount } from '../lib/format'
import { describeCell } from './StateCell'
import './leaflet-tokens.css'
import './zoneMap.css'

/** The number of shading steps: the five zone steps of the tokens. */
export const STEP_COUNT = 5

/** The class of the text on each ward. It has `data-zone` with the ward code. */
export const WARD_LABEL = 'tc-ward-label'

export type Shade = { kind: 'step'; step: number } | { kind: 'zero' } | { kind: 'suppressed' } | { kind: 'none' }

/** One ward on the map: the cell of the measure that the map shows. */
export interface MapWard {
  zone_code: string
  name: string
  cell: Cell
}

/**
 * The step of each published value, by its rank among the values of the
 * wards: the smallest values are step 1, the largest step 5. Equal values
 * have the same step. Only a `value` cell has a step: a zero, a hidden or a
 * missing figure has none. No figure is added or worked out.
 */
export function shadeWards(cells: readonly Cell[]): (c: Cell) => Shade {
  const values = cells.flatMap((c) => (c.state === 'value' ? [c.value] : [])).sort((a, b) => a - b)
  return (c) => {
    if (c.state === 'suppressed') return { kind: 'suppressed' }
    if (c.state === 'zero') return { kind: 'zero' }
    if (c.state !== 'value') return { kind: 'none' }
    const rank = Math.max(0, values.indexOf(c.value))
    return { kind: 'step', step: Math.min(STEP_COUNT, 1 + Math.floor((rank * STEP_COUNT) / Math.max(1, values.length))) }
  }
}

function shadeClass(shade: Shade): string {
  return shade.kind === 'step' ? `tc-ward-step-${shade.step}` : `tc-ward-${shade.kind}`
}

/**
 * Fits the view to the wards, then fixes the zoom: never out beyond the
 * fitted wards, and in by one step at most. The view cannot leave the wards.
 */
function FitWards({ bounds }: { bounds: LatLngBounds }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(bounds, { animate: false })
    const zoom = map.getZoom()
    if (Number.isFinite(zoom)) {
      map.setMinZoom(zoom)
      map.setMaxZoom(zoom + 1)
    }
    map.setMaxBounds(bounds.pad(0.05))
  }, [map, bounds])
  return null
}

interface ZoneMapProps {
  readonly boundary: Boundary
  readonly wards: readonly MapWard[]
  /** The name of the measure, for the hidden text of the map. */
  readonly measureLabel: string
  readonly selected: string | null
  readonly onSelect: (zoneCode: string) => void
  readonly className?: string
}

/**
 * The ward map of S7, on Leaflet. Ward polygons only: no tile layer, no
 * marker, no pin, no address, no item. It makes no request: the polygons come
 * from the boundary file that data/boundary.ts has read and checked.
 * It has a metric scale bar (Leaflet's own control, text only) and a north
 * arrow drawn in the page. The map is Web Mercator, so north is up.
 *
 * The map is a picture of the table next to it. It has no tab stop and is
 * hidden from screen readers; the table is the keyboard path. A click on a
 * ward selects it, as the ward button of the table does.
 */
export function ZoneMap({ boundary, wards, measureLabel, selected, onSelect, className }: ZoneMapProps) {
  const byCode = useMemo(() => new Map(wards.map((w) => [w.zone_code, w])), [wards])
  const shade = useMemo(() => shadeWards(wards.map((w) => w.cell)), [wards])
  const bounds = useMemo(() => geoJSON(boundary as never).getBounds(), [boundary])
  // Leaflet sets the class of a path once, so a new style is a new layer.
  const key = `${measureLabel}|${selected ?? ''}|${wards.map((w) => describeCell(w.cell).visible).join('|')}`

  const style = (feature?: { properties?: { zone_code?: string } }): PathOptions => {
    const ward = byCode.get(feature?.properties?.zone_code ?? '')
    const classes = classNames(
      'tc-ward',
      ward ? shadeClass(shade(ward.cell)) : 'tc-ward-none',
      ward && ward.zone_code === selected && 'tc-ward-selected',
    )
    return { className: classes, color: 'currentColor', fillColor: 'currentColor', opacity: 1, fillOpacity: 1, weight: 1.5 }
  }

  const onEachFeature = (feature: BoundaryFeature, layer: Layer) => {
    const ward = byCode.get(feature.properties.zone_code)
    if (!ward) return
    const label = document.createElement('span')
    label.className = WARD_LABEL
    label.setAttribute('data-zone', ward.zone_code)
    const name = document.createElement('span')
    name.className = 'tc-ward-name'
    name.textContent = ward.name
    const value = document.createElement('span')
    value.className = 'tc-ward-value'
    // The same wording as the table cell. "Suppressed" has no number.
    value.textContent = describeCell(ward.cell).visible
    label.append(name, ' ', value)
    layer.bindTooltip(label, { permanent: true, direction: 'center', className: 'tc-ward-tooltip', opacity: 1, interactive: false })
    layer.on('click', () => onSelect(ward.zone_code))
    layer.on('add', () => (layer as Layer & { getElement?: () => Element | undefined }).getElement?.()?.setAttribute('data-zone', ward.zone_code))
  }

  return (
    <div aria-hidden="true" className={classNames('relative', className)}>
      <svg width="0" height="0" className="absolute" focusable="false">
        <defs>
          <pattern id="tc-ward-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" className="fill-tc-brand-soft" />
            <rect width="3" height="8" className="fill-tc-brand-control" />
          </pattern>
        </defs>
      </svg>
      <MapContainer
        bounds={bounds}
        zoomControl={false}
        attributionControl={false}
        keyboard={false}
        boxZoom={false}
        // No fade: an old ward label goes at once when the measure changes.
        fadeAnimation={false}
        maxBoundsViscosity={1}
        zoomSnap={1}
        className="h-[380px] w-full rounded-tc-md sm:h-[440px]"
      >
        <FitWards bounds={bounds} />
        <ScaleControl position="bottomleft" metric imperial={false} />
        <GeoJSON
          key={key}
          data={boundary as never}
          filter={(f: BoundaryFeature) => byCode.has(f.properties.zone_code)}
          style={style as never}
          onEachFeature={onEachFeature as never}
        />
      </MapContainer>
      <NorthArrow />
    </div>
  )
}

/** A north arrow over the top right corner of the map. Drawn in the page: no image, no request. */
function NorthArrow() {
  return (
    <div
      data-north-arrow
      className="pointer-events-none absolute top-3 right-3 z-[1000] flex flex-col items-center rounded-tc-sm border border-tc-brand-line bg-tc-brand-surface px-1.5 pt-1 pb-0.5"
    >
      <svg focusable="false" viewBox="0 0 16 20" className="h-5 w-4">
        <path d="M8 0 16 20 8 15 0 20z" className="fill-tc-brand-deep" />
        <path d="M8 0 8 15 0 20z" className="fill-tc-brand-control" />
      </svg>
      <span className="text-[11px] leading-4 font-semibold text-tc-brand-ink">N</span>
    </div>
  )
}

/** The steps of the map key: the smallest and largest published value in each step. */
export function stepRanges(wards: readonly MapWard[]): { step: number; text: string }[] {
  const shade = shadeWards(wards.map((w) => w.cell))
  return Array.from({ length: STEP_COUNT }, (_, i) => {
    const step = i + 1
    const values = wards
      .flatMap((w) => (w.cell.state === 'value' ? [w.cell.value] : []))
      .filter((v) => {
        const s = shade({ state: 'value', value: v })
        return s.kind === 'step' && s.step === step
      })
    if (values.length === 0) return { step, text: 'No ward' }
    const low = formatCount(Math.min(...values))
    const high = formatCount(Math.max(...values))
    return { step, text: low === high ? low : `${low} to ${high}` }
  })
}

const SWATCH = 'inline-block h-4 w-6 shrink-0 rounded-[4px] border border-tc-brand-line'
const STEP_BG = ['bg-tc-zone-1', 'bg-tc-zone-2', 'bg-tc-zone-3', 'bg-tc-zone-4', 'bg-tc-zone-5']

/** The key of the map: the five steps, a zero, "Suppressed" (hatched) and no figure. */
export function MapKey({ wards, className }: { wards: readonly MapWard[]; className?: string }) {
  return (
    <ul aria-label="Map key" className={classNames('flex flex-wrap gap-x-4 gap-y-2 text-[13px] leading-5 text-tc-brand-body', className)}>
      {stepRanges(wards).map(({ step, text }) => (
        <li key={step} className="flex items-center gap-2">
          <span data-step={step} className={classNames(SWATCH, STEP_BG[step - 1])} />
          <span>
            <span className="sr-only">Step {step}: </span>
            {text}
          </span>
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className={classNames(SWATCH, 'bg-tc-brand-surface')} />
        <span>0</span>
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden="true" focusable="false" className={classNames(SWATCH, 'p-0')} viewBox="0 0 24 16">
          <rect width="24" height="16" className="fill-tc-brand-soft" />
          {[0, 6, 12, 18, 24].map((x) => (
            <line key={x} x1={x} y1="16" x2={x + 8} y2="0" strokeWidth="2.5" className="stroke-tc-brand-control" />
          ))}
        </svg>
        <span>Suppressed</span>
      </li>
      <li className="flex items-center gap-2">
        <span className={classNames(SWATCH, 'bg-tc-brand-soft')} />
        <span>Not captured or no figure</span>
      </li>
    </ul>
  )
}
