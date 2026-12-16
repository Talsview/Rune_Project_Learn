// Marca do RuneProjectLearn: um cristal com a runa "R" (desenho próprio do app).
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="brand-mark">
      <path d="M16 2l11 14-11 14L5 16z" fill="var(--surface-2)" stroke="var(--accent)" strokeWidth="2" />
      <path
        d="M13 10v12M13 10l6 3.5-6 3 6.5 5.5"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.5" cy="8.5" r="1.6" fill="var(--arcane)" />
    </svg>
  )
}

/** Cena do topo do Painel: céu estrelado e o cristal da marca (decorativa, fica à direita). */
export function HeroScene() {
  return (
    <svg
      className="hero-scene"
      viewBox="0 0 320 140"
      preserveAspectRatio="xMaxYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="var(--text)" opacity="0.6">
        <circle cx="20" cy="30" r="1.2" />
        <circle cx="70" cy="104" r="1" />
        <circle cx="110" cy="18" r="1.4" />
        <circle cx="262" cy="22" r="1.3" />
        <circle cx="292" cy="96" r="1" />
        <circle cx="236" cy="124" r="0.9" />
      </g>
      <circle cx="180" cy="70" r="52" fill="var(--accent)" opacity="0.1" />
      <path d="M180 28l25 42-25 42-25-42z" fill="var(--surface-2)" stroke="var(--accent)" strokeWidth="2" />
      <path
        d="M173 53v34M173 53l13 8-13 7 14 12"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="211" cy="42" r="3" fill="var(--arcane)" />
    </svg>
  )
}

/** Ilustração para telas vazias (ainda sem dados): um baú com uma runa. */
export function EmptyChest({ size = 96 }: { size?: number }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" className="empty-art">
      <ellipse cx="48" cy="82" rx="30" ry="5" fill="var(--accent)" opacity="0.12" />
      <path
        d="M18 44h60v30a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z"
        fill="var(--surface-2)"
        stroke="var(--border)"
        strokeWidth="2"
      />
      <path
        d="M18 44c0-12 9-20 30-20s30 8 30 20z"
        fill="var(--surface-3)"
        stroke="var(--border)"
        strokeWidth="2"
      />
      <path d="M18 44h60" stroke="var(--accent)" strokeWidth="2" />
      <path d="M48 50l6 8-6 8-6-8z" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
      <circle cx="70" cy="20" r="2" fill="var(--arcane)" />
      <circle cx="26" cy="16" r="1.5" fill="var(--accent)" />
      <circle cx="78" cy="34" r="1.2" fill="var(--accent)" />
    </svg>
  )
}
