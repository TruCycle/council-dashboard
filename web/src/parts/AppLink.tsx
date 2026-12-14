import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface AppLinkProps {
  /** A same-origin path of the app: `/zones`, `/exports?content=zones`, `/definitions#def-c1`. */
  readonly to: string
  readonly className?: string
  readonly 'aria-current'?: 'page'
  readonly children: ReactNode
}

/**
 * A character that may not be in a route: a C0 or C1 control character, a
 * space or any other white space (the URL parser drops tab, LF and CR, so
 * `/\t/host` is `//host`), DEL and a backslash (read as `/`).
 */
function hasBadRouteChar(to: string): boolean {
  for (const ch of to) {
    const c = ch.codePointAt(0) ?? 0
    if (c <= 0x20 || (c >= 0x7f && c <= 0x9f) || ch === '\\' || /\s/u.test(ch)) return true
  }
  return false
}

/**
 * True when `to` is a same-origin path of the app (rule R-23, review 11
 * F-1): a string that starts with `/` and not with `//`, with no control
 * character, white space or backslash.
 */
export function isAppRoute(to: unknown): to is string {
  return typeof to === 'string' && to.startsWith('/') && !to.startsWith('//') && !hasBadRouteChar(to)
}

/**
 * The one link of the app to another screen. Only this file imports `Link`
 * from react-router-dom (the R-23 check refuses it elsewhere). It throws a
 * render error for any `to` that is not a same-origin path, so a value from a
 * prop, the environment or the data can never send the officer to another
 * site.
 */
export function AppLink({ to, className, 'aria-current': ariaCurrent, children }: AppLinkProps) {
  if (!isAppRoute(to)) throw new Error('AppLink: the route is not a same-origin path of the app')
  return (
    <Link to={to} className={className} aria-current={ariaCurrent}>
      {children}
    </Link>
  )
}
