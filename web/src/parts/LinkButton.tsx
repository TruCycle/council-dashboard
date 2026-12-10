import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buttonClasses, type ButtonVariant } from './Button'

interface LinkButtonProps {
  readonly to: string
  readonly variant?: ButtonVariant
  readonly className?: string
  readonly children: ReactNode
}

/** A link to another screen that looks like a button. It never sends data. */
export function LinkButton({ to, variant, className, children }: LinkButtonProps) {
  return (
    <Link to={to} className={buttonClasses(variant, className)}>
      {children}
    </Link>
  )
}
