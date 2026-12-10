// Copied from TruCycle/web-frontend at commit bcd48af: src/shared/ui/button/Button.tsx
// Changes: the import of classNames; the class recipe is also exported as
// `buttonClasses`, so that a link can look like a button (see LinkButton).
import type { ButtonHTMLAttributes, PropsWithChildren } from 'react'
import { classNames } from '../lib/classNames'

export type ButtonVariant = 'primary' | 'secondary' | 'highlight' | 'danger'

type ButtonProps = PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>> & {
  readonly variant?: ButtonVariant
}

export function buttonClasses(variant?: ButtonVariant, className?: string): string {
  const variantClasses =
    variant === 'primary'
      ? 'bg-tc-brand-deep text-tc-brand-surface hover:bg-tc-brand-hover focus-visible:ring-tc-brand-mint'
      : variant === 'secondary'
      ? 'border border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft focus-visible:ring-tc-brand-mint'
      : variant === 'highlight'
      ? 'bg-tc-brand-mint text-tc-brand-onMint hover:bg-tc-brand-mintHover focus-visible:ring-tc-brand-deep'
      : variant === 'danger'
      ? 'border border-tc-brand-dangerLine bg-tc-brand-surface text-tc-brand-danger hover:bg-tc-brand-dangerSoft focus-visible:ring-tc-brand-dangerLine'
      : 'bg-tc-brand-soft text-tc-brand-deep hover:bg-tc-brand-line focus-visible:ring-tc-brand-mint'

  return classNames(
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-tc-md px-4 py-3 text-sm leading-5 font-semibold transition focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50',
    variantClasses,
    className,
  )
}

export function Button({
  children,
  className,
  variant,
  type = 'button',
  ...restProps
}: ButtonProps) {
  return (
    <button className={buttonClasses(variant, className)} type={type} {...restProps}>
      {children}
    </button>
  )
}
