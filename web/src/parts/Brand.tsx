import logoSrc from '../assets/logo.svg'

/** The 34 px logo and the word mark. For a charcoal surface. */
export function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <img src={logoSrc} alt="" width={34} height={34} className="h-[34px] w-[34px] flex-none" />
      <span className="text-lg leading-6 font-semibold tracking-[-0.02em] text-tc-brand-surface">TruCycle</span>
    </span>
  )
}
