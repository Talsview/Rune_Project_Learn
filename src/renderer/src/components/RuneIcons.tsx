// Ícones próprios do RuneProjectLearn (identidade "Runa Arcana"): desenhados para o app, no mesmo traço dos
// ícones de interface (24 px, linha arredondada), então podem ficar lado a lado com eles.
import { forwardRef } from 'react'
import type { LucideIcon, LucideProps } from 'lucide-react'

function runeIcon(name: string, d: string): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, LucideProps>(function RuneIcon(
    { size = 24, strokeWidth = 1.75, color = 'currentColor', className, ...rest },
    ref
  ) {
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={['rune-icon', className].filter(Boolean).join(' ')}
        data-icon={name}
        {...rest}
      >
        <path d={d} />
      </svg>
    )
  })
  return Icon as unknown as LucideIcon
}

/** Painel: torre do castelo. */
export const TowerIcon = runeIcon(
  'torre',
  'M4 21V9l2-1V5h2v2h2V5h4v2h2V5h2v3l2 1v12M3 21h18M10 21v-4a2 2 0 0 1 4 0v4'
)
/** Mercado: balança de mercador. */
export const ScaleIcon = runeIcon(
  'balanca',
  'M12 4v16M8 20h8M5 7h14M5 7l-2.5 6.5a2.7 2.7 0 0 0 5 0L5 7M19 7l-2.5 6.5a2.7 2.7 0 0 0 5 0L19 7'
)
/** Farms: picareta. */
export const PickaxeIcon = runeIcon(
  'picareta',
  'M4.5 9.5C6 6 9.5 4 13.5 4.2 9.8 5.2 7.4 7 6 10M19.5 14.5C18 18 14.5 20 10.5 19.8 14.2 18.8 16.6 17 18 14M7 7l10 10M15.5 8.5l2-2M6.5 17.5l2-2'
)
/** Registros: pergaminho. */
export const ScrollIcon = runeIcon(
  'pergaminho',
  'M8 4h10a2 2 0 0 1 2 2v2h-4M8 4a2 2 0 0 0-2 2v12a2 2 0 0 1-2 2h11a2 2 0 0 0 2-2V8M8 4a2 2 0 0 1 2 2v1M10 11h4M10 15h4'
)
/** Assistente: orbe de cristal. */
export const OrbIcon = runeIcon(
  'orbe',
  'M12 3a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0-13ZM9.5 8.2a3 3 0 0 1 2.8-2M8 16l-1.5 5h11L16 16'
)
/** Minha conta: elmo. */
export const HelmIcon = runeIcon('elmo', 'M5 14a7 7 0 0 1 14 0v5H5v-5ZM12 7v12M8 13.5h2.5M13.5 13.5H16')
/** Configurações: engrenagem com runa no centro. */
export const RuneGearIcon = runeIcon(
  'engrenagem',
  'M12 3l2 2.6 3.2-.4.4 3.2L20 10l-1.3 2 1.3 2-2.4 1.6-.4 3.2-3.2-.4L12 21l-2-2.6-3.2.4-.4-3.2L4 14l1.3-2L4 10l2.4-1.6.4-3.2 3.2.4L12 3ZM12 9l2.2 3-2.2 3-2.2-3L12 9Z'
)
/** Privacidade: escudo com confirmação. */
export const ShieldIcon = runeIcon(
  'escudo',
  'M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3ZM9.5 12l2 2 3.5-4'
)
/** Quem criou: pena de escrever. */
export const QuillIcon = runeIcon(
  'pena',
  'M20 4c-6.5.8-11.5 5.5-13.2 12.5L6 20l3.5-.8C16.5 17.5 19.2 12.5 20 4ZM7.5 16.5 12 12M13.5 7.5l3 3'
)
/** Moedas (lucro). */
export const CoinsIcon = runeIcon(
  'moedas',
  'M8 7c0-1.4 2.2-2.5 5-2.5S18 5.6 18 7s-2.2 2.5-5 2.5S8 8.4 8 7ZM8 7v3.5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7M8 11.3c-2.3.3-4 1.1-4 2.2 0 1.4 2.2 2.5 5 2.5M4 13.5V17c0 1.4 2.2 2.5 5 2.5 1.6 0 3-.4 4-1'
)
/** Runa (marca pequena, avisos do app). */
export const RuneIcon = runeIcon('runa', 'M12 2.5 20 12l-8 9.5L4 12 12 2.5ZM10 8v8M10 8l4.5 2.5L10 13l5 3.5')
