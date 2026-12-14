import { definitionAnchor, metricEntry } from '@council/contracts'
import { Fragment } from 'react'
import { AppLink } from './AppLink'
import { classNames } from '../lib/classNames'
import { CAPTION, TEXT_LINK } from './Card'

/** The route of the definition of one count or measure on S11: `/definitions#def-c1`. */
export function definitionPath(id: string): string {
  return `/definitions#${definitionAnchor(id)}`
}

/** The label of an entry of the metric dictionary. The id when there is none. */
function labelOf(id: string): string {
  return metricEntry(id)?.label ?? id
}

/**
 * A link to the definition of one count or measure. A screen reader says
 * "Definition of <label>".
 */
export function DefinitionLink({ id, className }: { id: string; className?: string }) {
  return (
    <AppLink to={definitionPath(id)} className={classNames(TEXT_LINK, '-my-3 inline-block py-3 font-medium', className)}>
      <span className="sr-only">Definition of </span>
      {labelOf(id)}
    </AppLink>
  )
}

/** "Definitions: Listed · Matched · …": one link for each count or measure of a block. */
export function DefinitionLinks({ ids, className }: { ids: readonly string[]; className?: string }) {
  return (
    <p className={classNames(CAPTION, className)}>
      Definitions:{' '}
      {ids.map((id, i) => (
        <Fragment key={id}>
          {i > 0 ? ' · ' : null}
          <DefinitionLink id={id} />
        </Fragment>
      ))}
    </p>
  )
}
