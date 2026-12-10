export const READ_ONLY_TEXT = 'Read only · No item actions'

interface BannerProps {
  /** False only when the manifest says that the snapshot is real data. */
  readonly synthetic?: boolean
}

/** The first block of every screen. */
export function Banner({ synthetic = true }: BannerProps) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-tc-brand-mintLine bg-tc-brand-mintSoft px-4 py-2 text-[13px] leading-5 font-semibold text-tc-brand-onMint sm:px-8">
      <p role="status">
        {synthetic
          ? 'Synthetic data. Every value is a sample. Weekly snapshot, not real time.'
          : 'Weekly snapshot, not real time.'}
      </p>
      <p>{READ_ONLY_TEXT}</p>
    </div>
  )
}
