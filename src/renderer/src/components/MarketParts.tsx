// Peças do Mercado: status no topo, campo de item com sugestões da wiki, variação e gráfico.
import { useEffect, useId, useRef, useState } from 'react'
import { LineChart } from './Charts'
import { RefreshCw, WifiOff } from 'lucide-react'
import type { PricePoint } from '@shared/market'
import { Button } from './ui'
import { timeAgo, useMarket } from '@renderer/lib/market'
import { useToast } from './Toast'
import { full } from '@renderer/lib/format'

/** Status dos preços no topo do app (IHC: visibilidade do status do sistema). */
export function MarketStatus() {
  const { state, refresh } = useMarket()
  const toast = useToast()
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000) // "há X min" sempre atual
    return () => clearInterval(t)
  }, [])
  if (!state) return null
  const s = state.status
  const tracked = state.watch.length + state.farmItems.length
  const label = s.running
    ? 'Atualizando preços…'
    : s.error
      ? `Sem atualizar · preços ${timeAgo(s.updatedAt)}`
      : tracked === 0
        ? 'Nenhum item acompanhado'
        : `Preços atualizados ${timeAgo(s.updatedAt)}`
  return (
    <div
      className={'market-status' + (s.error ? ' err' : '')}
      role="status"
      aria-live="polite"
      title={s.error ?? undefined}
    >
      {s.error && <WifiOff size={16} aria-hidden="true" />}
      <span>{label}</span>
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        icon={RefreshCw}
        label="Atualizar preços agora"
        disabled={s.running}
        className={s.running ? 'spin' : undefined}
        onClick={async () => {
          await refresh()
          const st = await window.rpl.market.state()
          if (st.status.error)
            toast('Não foi possível atualizar: ' + st.status.error, { type: 'err', timeout: 8000 })
        }}
      />
    </div>
  )
}

/** Campo de nome de item com sugestões da RuneScape Wiki (reconhecer em vez de lembrar). */
export function WikiItemInput({
  value,
  onChange,
  placeholder,
  id: idProp,
  ariaInvalid
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  id?: string
  ariaInvalid?: boolean
}) {
  const autoId = useId()
  const listId = autoId + '-list'
  const [options, setOptions] = useState<string[]>([])
  const seq = useRef(0)

  useEffect(() => {
    const q = value.trim()
    if (q.length < 2 || !window.rpl) return
    const my = ++seq.current
    const t = setTimeout(async () => {
      try {
        const r = await window.rpl.market.search(q)
        if (my === seq.current) setOptions(r)
      } catch {
        /* sem internet: sem sugestões */
      }
    }, 300)
    return () => clearTimeout(t)
  }, [value])

  return (
    <>
      <input
        id={idProp}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={ariaInvalid || undefined}
      />
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </>
  )
}

/** Variação com seta e cor (cor nunca sozinha). */
export function ChangeBadge({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="muted small">—</span>
  if (Math.abs(pct) < 0.05) return <span className="badge">0%</span>
  const up = pct > 0
  return (
    <span className={'badge ' + (up ? 'up' : 'down')}>
      {up ? '▲' : '▼'} {Math.abs(pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
    </span>
  )
}

/** Gráfico do histórico de preço. */
export function PriceChart({ points, label }: { points: PricePoint[]; label: string }) {
  return (
    <LineChart
      points={points.map((p) => ({
        x: p.t,
        y: p.price,
        label: `${new Date(p.t).toLocaleDateString('pt-BR')}: ${full(p.price)} gp`
      }))}
      label={label}
      empty="Sem histórico suficiente ainda"
    />
  )
}
