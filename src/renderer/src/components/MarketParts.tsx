// Peças do Mercado: status no topo, campo de item com sugestões da wiki, variação e gráfico.
import { useEffect, useId, useRef, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import type { PricePoint } from '@shared/market'
import { Button } from './ui'
import { timeAgo, useMarket } from '@renderer/lib/market'
import { useToast } from './Toast'
import { full, gp } from '@renderer/lib/format'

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

/** Gráfico de linha simples do histórico de preço. */
export function PriceChart({ points, label }: { points: PricePoint[]; label: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = 220
  const L = 64
  const R = 12
  const T = 12
  const B = 26
  if (points.length < 2)
    return (
      <svg ref={ref} className="chart" viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label}>
        <text x={w / 2} y={H / 2} textAnchor="middle">
          Sem histórico suficiente ainda
        </text>
      </svg>
    )
  const xs = points.map((p) => p.t)
  const ys = points.map((p) => p.price)
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  let y0 = Math.min(...ys)
  let y1 = Math.max(...ys)
  const pad = (y1 - y0) * 0.1 || y1 * 0.05 || 1
  y0 = Math.max(0, y0 - pad)
  y1 = y1 + pad
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (w - L - R)
  const Y = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.price).toFixed(1)}`).join('')
  const ticks = [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3)
  const date = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const last = points[points.length - 1]
  return (
    <svg ref={ref} className="chart" viewBox={`0 0 ${w} ${H}`} role="img" aria-label={label}>
      {ticks.map((v) => (
        <g key={v}>
          <line className="grid-l" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} />
          <text x={L - 8} y={Y(v) + 4} textAnchor="end">
            {gp(v)}
          </text>
        </g>
      ))}
      <path className="area" d={`${d}L${X(x1)},${Y(y0)}L${X(x0)},${Y(y0)}Z`} />
      <path className="line" d={d} />
      <circle className="pt" cx={X(last.t)} cy={Y(last.price)} r={4}>
        <title>
          {date(last.t)}: {full(last.price)} gp
        </title>
      </circle>
      <text x={L} y={H - 6}>
        {date(x0)}
      </text>
      <text x={w - R} y={H - 6} textAnchor="end">
        {date(x1)}
      </text>
    </svg>
  )
}
