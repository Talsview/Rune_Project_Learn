export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path d="M16 2 28 9v14L16 30 4 23V9z" fill="var(--accent)" />
      <path
        d="M16 8v16M10 12l6-4 6 4M11 20l5 4 5-4"
        fill="none"
        stroke="var(--accent-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
