// Peças do editor de farms: campo de fórmula com resultado ao vivo e ajuda de funções.
import { useId, type ReactNode } from 'react'
import { FUNCTION_DOCS, type Value } from '@shared/formulas/functions'
import { Button, Dialog } from './ui'

/** Mostra um valor calculado no padrão brasileiro. */
export function fmtValue(v: Value | undefined): string {
  if (v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'Verdadeiro' : 'Falso'
  if (typeof v === 'string') return v
  const abs = Math.abs(v)
  return v.toLocaleString('pt-BR', { maximumFractionDigits: abs > 0 && abs < 1 ? 4 : 2 })
}

/**
 * Campo de fórmula. Mostra o resultado ao lado (como uma célula do Excel) ou o erro com o que fazer.
 * IHC: visibilidade do status e mensagens de erro que ajudam a corrigir.
 */
export function ExprInput({
  label,
  value,
  onChange,
  result,
  error,
  placeholder,
  hideLabel,
  showResult = true,
  width,
  note
}: {
  label: string
  value: string
  onChange: (v: string) => void
  result?: Value
  error?: string
  placeholder?: string
  hideLabel?: boolean
  showResult?: boolean
  width?: number | string
  /** Texto curto depois do resultado (ex.: "Mercado"). */
  note?: string
}) {
  const id = useId()
  const plain = /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(value) // número puro: não precisa repetir o resultado
  return (
    <div className="expr" style={width ? { width } : undefined}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'field-label'}>
        {label}
      </label>
      <input
        id={id}
        className="mono"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        data-err-root={error && !error.startsWith('Depende de') ? '' : undefined}
        aria-describedby={id + '-out'}
      />
      <span id={id + '-out'} className={error ? 'expr-err' : 'expr-val'} role={error ? 'alert' : undefined}>
        {error
          ? error
          : showResult && !plain && result !== undefined
            ? '= ' + fmtValue(result) + (note ? ` · ${note}` : '')
            : note || '\u00a0'}
      </span>
    </div>
  )
}

export function Section({
  title,
  hint,
  children,
  actions
}: {
  title: string
  hint?: ReactNode
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <section className="card">
      <div className="card-h">
        <div>
          <h2>{title}</h2>
          {hint && (
            <p className="muted small" style={{ margin: '2px 0 0' }}>
              {hint}
            </p>
          )}
        </div>
        {actions && <div className="right">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

const GROUPS = ['Básicas', 'Lógicas', 'Avançadas', 'Do jogo'] as const

export function FunctionHelp({
  open,
  onClose,
  variables
}: {
  open: boolean
  onClose: () => void
  variables: { name: string; label: string }[]
}) {
  return (
    <Dialog
      open={open}
      wide
      title="Funções e variáveis"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        Escreva como no Excel em português: vírgula para decimais (<code>1,5</code>), ponto e vírgula entre
        argumentos (<code>MÍNIMO(a; b)</code>), <code>=</code> e <code>&lt;&gt;</code> para comparar,{' '}
        <code>10%</code> para porcentagem e textos entre aspas. Não use ponto como separador de milhar.
      </p>
      <h3>Variáveis deste farm</h3>
      {variables.length ? (
        <div className="chips">
          {variables.map((v) => (
            <span key={v.name} className="chip" title={v.label}>
              <code>{v.name}</code>
              {v.label && <span className="muted"> · {v.label}</span>}
            </span>
          ))}
        </div>
      ) : (
        <p className="muted small">Dê nomes às entradas, itens e fórmulas para usá-los em outras contas.</p>
      )}
      {GROUPS.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          <table className="data">
            <tbody>
              {FUNCTION_DOCS.filter((d) => d.group === g).map((d) => (
                <tr key={d.name}>
                  <td style={{ width: '38%' }}>
                    <code>{d.signature}</code>
                  </td>
                  <td>
                    {d.description}
                    <span className="sub">
                      Ex.: <code>{d.example}</code>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Dialog>
  )
}
