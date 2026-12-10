import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { classNames } from '../lib/classNames'

/** One choice of a picker. */
export interface PickerOption {
  readonly value: string
  readonly label: string
}

interface PickerProps {
  /** The visible name of the picker, for example "Zone". */
  readonly label: string
  readonly options: readonly PickerOption[]
  /** The value of the option that is in use. */
  readonly value: string
  /** Called with the value of the option that the user picks. */
  readonly onPick: (value: string) => void
  readonly className?: string
}

const TRIGGER =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-tc-brand-control bg-tc-brand-surface px-3.5 text-sm font-medium text-tc-brand-deep transition-colors hover:bg-tc-brand-soft focus-visible:ring-2 focus-visible:ring-tc-brand-mint'
const OPTION =
  'flex min-h-11 w-full items-center justify-between gap-3 rounded-tc-sm px-3 text-left text-sm text-tc-brand-ink hover:bg-tc-brand-soft focus-visible:bg-tc-brand-soft focus-visible:ring-2 focus-visible:ring-tc-brand-mint'

/**
 * A picker: a pill button that opens a short list of choices (a disclosure
 * of buttons). It is not a form control and it sends nothing: the choice
 * only changes what the screen shows.
 *
 * Keyboard: Enter or Space opens the list, and the choice in use has the
 * focus; the arrow keys, Home and End move between the choices; Enter picks;
 * Escape closes the list and puts the focus back on the picker. The list
 * closes when the focus leaves it.
 */
export function Picker({ label, options, value, onPick, className }: PickerProps) {
  const [open, setOpen] = useState(false)
  const labelId = useId()
  const triggerId = useId()
  const listId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const current = options.find((o) => o.value === value) ?? options[0]

  const choices = () => [...(list.current?.querySelectorAll<HTMLButtonElement>('button[data-option]') ?? [])]

  useEffect(() => {
    if (!open) return
    const all = choices()
    ;(all.find((b) => b.getAttribute('aria-pressed') === 'true') ?? all[0])?.focus()
  }, [open])

  const close = (focusTrigger: boolean) => {
    setOpen(false)
    if (focusTrigger) trigger.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
      return
    }
    const all = choices()
    const at = all.findIndex((b) => b === event.target)
    if (at < 0) return
    const next =
      event.key === 'ArrowDown' ? Math.min(all.length - 1, at + 1)
      : event.key === 'ArrowUp' ? Math.max(0, at - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? all.length - 1
      : null
    if (next === null) return
    event.preventDefault()
    all[next]?.focus()
  }

  // The list closes when the focus goes to a place outside the picker.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const to = event.relatedTarget
    if (to === null || !event.currentTarget.contains(to)) setOpen(false)
  }

  return (
    <div className={classNames('relative flex flex-wrap items-center gap-2', className)} onKeyDown={onKeyDown} onBlur={onBlur}>
      <span id={labelId} className="text-sm leading-5 font-semibold text-tc-brand-ink">
        {label}
      </span>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        aria-labelledby={`${labelId} ${triggerId}`}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((on) => !on)}
        className={TRIGGER}
      >
        {current?.label}
        <svg aria-hidden="true" focusable="false" viewBox="0 0 12 8" className={classNames('h-2 w-3 fill-current transition-transform', open && 'rotate-180')}>
          <path d="M1.4 0 6 4.6 10.6 0 12 1.4l-6 6-6-6z" />
        </svg>
      </button>
      {open ? (
        <ul
          ref={list}
          id={listId}
          aria-labelledby={labelId}
          className="absolute top-full left-0 z-[1100] mt-2 max-h-80 w-max max-w-[min(20rem,calc(100vw-3rem))] min-w-56 overflow-y-auto rounded-tc-md border border-tc-brand-line bg-tc-brand-surface p-1.5 shadow-tc-card"
        >
          {options.map((option) => {
            const on = option.value === current?.value
            return (
              <li key={option.value}>
                <button
                  type="button"
                  data-option
                  aria-pressed={on}
                  onClick={() => {
                    onPick(option.value)
                    close(true)
                  }}
                  className={classNames(OPTION, on && 'font-semibold')}
                >
                  {option.label}
                  {on ? (
                    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 12" className="h-3 w-4 shrink-0 fill-tc-brand-deep">
                      <path d="M5.6 11.6 0 6l1.4-1.4 4.2 4.2L14.6 0 16 1.4z" />
                    </svg>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
