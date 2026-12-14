import type { Role } from '@council/contracts'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AppLink } from './AppLink'
import { useStaffAccess } from '../data/useShowcase'
import { classNames } from '../lib/classNames'
import { Banner } from './Banner'
import { Brand } from './Brand'
import { COUNCIL_MENU, DATA_ISSUE_ROUTE, STAFF_MENU, type MenuEntry } from './menu'

interface CouncilShellProps {
  /** The h1 of the screen. */
  readonly title: string
  /** The subtitle. */
  readonly lead: string
  /** The council name, from the manifest. A label, never a choice. */
  readonly council: string
  /** The scope line. It comes after the subtitle. */
  readonly scope?: ReactNode
  readonly synthetic?: boolean
  /**
   * The role of the user. Default: officer. Only `staff` gets the staff menu.
   * Silo KC will supply it from the verified token.
   */
  readonly role?: Role
  /**
   * A number that goes up when the screen wants the focus on its h1, for
   * example after "Try again". 0 or no value: no focus move.
   */
  readonly focusRequest?: number
  readonly children: ReactNode
}

const ROW =
  'flex min-h-11 items-center gap-2.5 rounded-tc-md px-3 text-sm leading-5 no-underline transition-colors'

function MenuLink({ entry, pathname, sub }: { entry: MenuEntry; pathname: string; sub?: boolean }) {
  const current = pathname === entry.to
  const inSection = !current && entry.to !== '/' && pathname.startsWith(`${entry.to}/`)
  const on = current || inSection
  return (
    <AppLink
      to={entry.to}
      aria-current={current ? 'page' : undefined}
      className={classNames(
        ROW,
        sub && 'pl-[30px]',
        on
          ? 'bg-tc-brand-hover font-semibold text-tc-brand-surface'
          : 'font-medium text-tc-brand-onDeep hover:bg-tc-brand-hover hover:text-tc-brand-surface',
      )}
    >
      {sub ? null : (
        <span
          aria-hidden="true"
          className={classNames('h-2 w-2 flex-none rounded-full', on ? 'bg-tc-brand-mint' : 'bg-tc-brand-deepLine')}
        />
      )}
      {entry.label}
    </AppLink>
  )
}

/**
 * The frame of every screen: side menu, banner, title, subtitle, scope line,
 * then the blocks of the screen. From 1024 px the menu is a 248 px charcoal
 * column. Below 1024 px it is a top bar with a menu button.
 */
export function CouncilShell({
  title,
  lead,
  council,
  scope,
  synthetic = true,
  role = 'officer',
  focusRequest = 0,
  children,
}: CouncilShellProps) {
  const { pathname, key } = useLocation()
  const staff = role === 'staff'
  const headingRef = useRef<HTMLHeadingElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const mainId = 'main'
  const menu = staff ? STAFF_MENU : COUNCIL_MENU
  // The staff entries on a council page: only after the Worker served
  // operations.json in this visit. No request is made here.
  const { access } = useStaffAccess('read')
  const staffEntries = !staff && access.status === 'staff'

  // Close the small-screen menu after every move, also a move to the page
  // that is open now: each move has a new location key.
  useEffect(() => setOpen(false), [key])
  // After a move to another screen, put the focus on the h1, so that a screen
  // reader says the name of the new screen. The first page of a visit has the
  // key "default": it keeps the focus where the browser put it.
  useEffect(() => {
    if (key !== 'default') headingRef.current?.focus()
  }, [key])
  // When the screen asks (for example after "Try again"), put the focus on
  // the h1. The button that had the focus is gone, and the focus must not
  // fall back to the body.
  useEffect(() => {
    if (focusRequest > 0) headingRef.current?.focus()
  }, [focusRequest])

  /** The skip link moves the focus to main. It does not change the address. */
  function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    mainRef.current?.focus()
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    setOpen(false)
    menuButtonRef.current?.focus()
  }

  useEffect(() => {
    document.title = `${title} · TruCycle ${staff ? 'staff console' : 'council dashboard'}`
  }, [title, staff])

  return (
    <div className="min-h-screen bg-tc-brand-haze text-sm leading-5 text-tc-brand-ink lg:flex">
      <a
        href={`#${mainId}`}
        onClick={skipToMain}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-tc-md focus:bg-tc-brand-surface focus:px-4 focus:font-semibold focus:text-tc-brand-deep focus:shadow-tc-card"
      >
        Skip to main content
      </a>

      <header onKeyDown={closeOnEscape} className="on-dark bg-tc-brand-deep text-tc-brand-onDeep lg:w-[248px] lg:flex-none">
        <div className="lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:gap-1 lg:overflow-y-auto lg:px-3.5 lg:py-5">
        <div className="flex items-center justify-between gap-3 px-4 py-2 lg:block lg:p-0">
          <div className="lg:px-2 lg:py-1">
            <Brand />
            <p className="pl-11 text-xs leading-4 font-semibold text-tc-brand-onDeep lg:-mt-0.5 lg:pb-3.5">
              {staff ? 'Staff console' : 'Council dashboard'}
            </p>
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-tc-md border border-tc-brand-onDeep px-4 text-sm font-semibold text-tc-brand-surface hover:bg-tc-brand-hover lg:hidden"
          >
            <span aria-hidden="true" className="flex w-4 flex-col gap-[3px]">
              <span className="h-0.5 rounded-full bg-tc-brand-surface" />
              <span className="h-0.5 rounded-full bg-tc-brand-surface" />
              <span className="h-0.5 rounded-full bg-tc-brand-surface" />
            </span>
            Menu
          </button>
        </div>

        <div
          id={menuId}
          className={classNames(
            open ? 'flex' : 'hidden',
            'flex-col gap-2.5 px-3.5 pb-4 lg:flex lg:flex-1 lg:p-0',
          )}
        >
          <nav aria-label="Main">
            <ul className="flex flex-col gap-1">
              {menu.map((entry) => (
                <li key={entry.to}>
                  <MenuLink entry={entry} pathname={pathname} />
                  {entry.children ? (
                    <ul className="mt-1 flex flex-col gap-1">
                      {entry.children.map((child) => (
                        <li key={child.to}>
                          <MenuLink entry={child} pathname={pathname} sub />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
            {staffEntries ? (
              <>
                <p className="mt-3 px-3 pb-1 text-xs leading-4 font-semibold uppercase tracking-[0.04em] text-tc-brand-onDeep">
                  Staff console
                </p>
                <ul className="flex flex-col gap-1">
                  {STAFF_MENU.map((entry) => (
                    <li key={entry.to}>
                      <MenuLink entry={entry} pathname={pathname} />
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </nav>

          <div className="flex flex-col gap-2.5 lg:mt-auto lg:pt-4">
            <AppLink
              to={DATA_ISSUE_ROUTE}
              className="flex min-h-11 items-center justify-center rounded-tc-md border border-tc-brand-onDeep px-4 text-sm font-semibold text-tc-brand-surface no-underline hover:bg-tc-brand-hover"
            >
              Report a data issue
            </AppLink>
            <div className="mx-1 border-t border-tc-brand-deepLine" />
            <div className="flex items-center gap-2.5 p-2">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-2 border-tc-brand-deep bg-tc-brand-surface text-sm font-semibold text-tc-brand-deep outline outline-2 outline-tc-brand-mint"
              >
                {staff ? 'TS' : 'CO'}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-tc-brand-surface">{staff ? 'TruCycle staff' : 'Council officer'}</span>
                <span className="block text-xs leading-4 text-tc-brand-onDeep">{staff ? 'Internal view' : council}</span>
              </span>
            </div>
          </div>
        </div>
        </div>
      </header>

      <div className="flex min-w-0 flex-1 flex-col">
        <Banner synthetic={synthetic} />
        <main ref={mainRef} id={mainId} tabIndex={-1} className="mx-auto flex w-full max-w-[1184px] flex-col gap-6 px-4 pb-10 pt-7 outline-none sm:px-8">
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="text-[30px] leading-9 font-semibold tracking-[-0.02em] text-tc-brand-ink outline-offset-4">
              {title}
            </h1>
            <p className="mt-1 text-base leading-6 text-tc-brand-body">{lead}</p>
          </div>
          {scope}
          {children}
        </main>
      </div>
    </div>
  )
}
