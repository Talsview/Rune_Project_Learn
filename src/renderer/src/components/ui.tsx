// Componentes base do design system. Um componente para cada coisa (IHC: consistência).
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { EmptyChest } from './Brand'
import { X } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'sm'
  icon?: LucideIcon
  /** Botão só com ícone: o rótulo vira aria-label e title. */
  iconOnly?: boolean
  label?: string
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconOnly,
  label,
  children,
  className = '',
  ...rest
}: ButtonProps) {
  const cls = [
    'btn',
    variant !== 'secondary' && variant,
    size === 'sm' && 'sm',
    iconOnly && 'icon-only',
    className
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      type="button"
      className={cls}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : rest.title}
      {...rest}
    >
      {Icon && <Icon size={size === 'sm' ? 16 : 18} aria-hidden="true" />}
      {!iconOnly && (children ?? label)}
    </button>
  )
}

export function Card({
  title,
  actions,
  children
}: {
  title?: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="card">
      {(title || actions) && (
        <div className="card-h">
          {title && <h2>{title}</h2>}
          {actions && <div className="right">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Kpi({ label, value, highlight }: { label: string; value: ReactNode; highlight?: boolean }) {
  return (
    <div className={'kpi' + (highlight ? ' hl' : '')}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-pic">
        <EmptyChest size={88} />
        <span className="empty-badge">
          <Icon size={18} aria-hidden="true" />
        </span>
      </span>
      <b>{title}</b>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function Field({
  label,
  hint,
  error,
  children
}: {
  label: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : (
        hint && <span className="field-hint">{hint}</span>
      )}
    </label>
  )
}

export interface SegOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

/** Controle segmentado (grupo de opções exclusivas), navegável por setas. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: SegOption<T>[]
  onChange: (v: T) => void
}) {
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = options.findIndex((o) => o.value === value)
    const next = options[(i + (e.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length]
    onChange(next.value)
    e.preventDefault()
  }
  return (
    <div className="seg" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
        >
          {o.icon && <o.icon size={16} aria-hidden="true" />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Diálogo modal nativo: Esc e clique fora fecham. */
export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : undefined}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
      aria-labelledby="dlg-title"
    >
      <div className="dlg-h">
        <h2 id="dlg-title">{title}</h2>
        <Button
          variant="ghost"
          iconOnly
          icon={X}
          label="Fechar"
          onClick={onClose}
          style={{ marginLeft: 'auto' }}
        />
      </div>
      <div className="dlg-b">{children}</div>
      {footer && <div className="dlg-f">{footer}</div>}
    </dialog>
  )
}
