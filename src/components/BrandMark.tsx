/** The AXO lens: an aperture over a page, with the teal pupil that marks reading. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="var(--ink)" />
      <path d="M16 7a9 9 0 0 1 7.8 4.5M24.6 18.3A9 9 0 0 1 16 25M8.2 20.5A9 9 0 0 1 9.6 9.6"
        fill="none" stroke="var(--signal)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3.6" fill="var(--scan)" />
    </svg>
  )
}
