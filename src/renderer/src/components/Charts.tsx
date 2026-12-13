// Gráficos em SVG, sem bibliotecas: linha com área e barras horizontais.
import { useEffect, useRef, useState } from 'react'
import { gp } from '@renderer/lib/format'

export interface LinePoint {
  x: number // ms
  y: number
  label?: string
}

const dateFmt = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

export function LineChart({
  points,
  label,
  empty = 'Sem dados suficientes ainda',
  yFmt = gp,
  height = 220,
  zeroBased = false
}: {
  points: LinePoint[]
  label: string
  empty?: string
  yFmt?: (v: number) => string
  height?: number
  zeroBased?: boolean
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = height
  const L = 64
  const R = 14
  const T = 14
  const B = 26
  if (points.length < 2)
    return (
      <svg
        ref={ref}
        className="chart"
        style={{ height: H }}
        viewBox={`0 0 ${w} ${H}`}
        role="img"
        aria-label={label}
      >
        <text x={w / 2} y={H / 2} textAnchor="middle">
          {empty}
        </text>
      </svg>
    )
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  let y0 = Math.min(...ys)
  let y1 = Math.max(...ys)
  const pad = (y1 - y0) * 0.1 || Math.abs(y1) * 0.05 || 1
  y0 = zeroBased ? Math.min(0, y0) : y0 - pad
  if (!zeroBased && Math.min(...ys) >= 0) y0 = Math.max(0, y0)
  y1 = y1 + pad
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (w - L - R)
  const Y = (y: number) => T + (1 - (y - y0) / (y1 - y0 || 1)) * (H - T - B)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('')
  const base = Y(Math.max(y0, 0))
  const ticks = [0, 1, 2, 3].map((i) => y0 + ((y1 - y0) * i) / 3)
  const last = points[points.length - 1]
  return (
    <svg
      ref={ref}
      className="chart"
      style={{ height: H }}
      viewBox={`0 0 ${w} ${H}`}
      role="img"
      aria-label={label}
    >
      {ticks.map((v) => (
        <g key={v}>
          <line className="grid-l" x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} />
          <text x={L - 8} y={Y(v) + 4} textAnchor="end">
            {yFmt(v)}
          </text>
        </g>
      ))}
      <path className="area" d={`${d}L${X(x1)},${base}L${X(x0)},${base}Z`} />
      <path className="line" d={d} />
      {points.length <= 60 &&
        points.map((p) => (
          <circle key={p.x} className="pt" cx={X(p.x)} cy={Y(p.y)} r={3}>
            <title>{p.label ?? `${dateFmt(p.x)}: ${yFmt(p.y)}`}</title>
          </circle>
        ))}
      <circle className="pt" cx={X(last.x)} cy={Y(last.y)} r={4.5} />
      <text x={L} y={H - 6}>
        {dateFmt(x0)}
      </text>
      <text x={w - R} y={H - 6} textAnchor="end">
        {dateFmt(x1)}
      </text>
    </svg>
  )
}

/** Barras horizontais com rótulo e valor (cor nunca sozinha: o valor está escrito). */
export function Bars({
  rows,
  fmt = gp
}: {
  rows: { key: string; label: string; value: number; hint?: string }[]
  fmt?: (v: number) => string
}) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)))
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar" key={r.key} title={r.hint ? `${r.label} · ${r.hint}` : r.label}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track" aria-hidden="true">
            <span
              className={'bar-fill' + (r.value < 0 ? ' neg' : '')}
              style={{ width: `${Math.max(2, (Math.abs(r.value) / max) * 100)}%` }}
            />
          </span>
          <b className={'num' + (r.value < 0 ? ' down' : '')}>{fmt(r.value)}</b>
        </div>
      ))}
    </div>
  )
}
