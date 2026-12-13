// Cálculos do Painel: períodos, totais, acumulado, lucro por atividade e estimado × real dos farms.
import { durationMinutes, profit, type Run } from './runs'

export const PERIODS = ['7d', '30d', 'month', 'all'] as const
export type Period = (typeof PERIODS)[number]
export const PERIOD_LABELS: Record<Period, string> = {
  '7d': '7 dias',
  '30d': '30 dias',
  month: 'Este mês',
  all: 'Tudo'
}

const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export interface Range {
  from: string | null
  to: string
  /** Período anterior de mesmo tamanho (para comparar). */
  prevFrom: string | null
  prevTo: string | null
}

export function periodRange(p: Period, today = new Date()): Range {
  const to = iso(today)
  if (p === 'all') return { from: null, to, prevFrom: null, prevTo: null }
  if (p === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth(), 1)
    const prevFirst = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    // mês anterior até o mesmo dia (comparação justa no meio do mês)
    const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0)
    const prevTo = new Date(
      prevFirst.getFullYear(),
      prevFirst.getMonth(),
      Math.min(today.getDate(), lastPrev.getDate())
    )
    return { from: iso(first), to, prevFrom: iso(prevFirst), prevTo: iso(prevTo) }
  }
  const days = p === '7d' ? 7 : 30
  return {
    from: iso(addDays(today, -(days - 1))),
    to,
    prevFrom: iso(addDays(today, -(2 * days - 1))),
    prevTo: iso(addDays(today, -days))
  }
}

export const inRange = (r: Run, from: string | null, to: string | null): boolean =>
  (!from || r.date >= from) && (!to || r.date <= to)

export interface Totals {
  count: number
  profit: number
  minutes: number
  /** Lucro por hora, só das atividades com horário (as sem horário não entram na média). */
  gph: number | null
  xp: number
}

export function totals(runs: Run[]): Totals {
  let p = 0
  let m = 0
  let pTimed = 0
  let xp = 0
  for (const r of runs) {
    const min = durationMinutes(r.start, r.end)
    p += profit(r)
    m += min
    if (min > 0) pTimed += profit(r)
    xp += r.xp ?? 0
  }
  return { count: runs.length, profit: p, minutes: m, gph: m > 0 ? (pTimed * 60) / m : null, xp }
}

/** Variação percentual (null quando não dá para comparar). */
export function delta(now: number | null, before: number | null): number | null {
  if (now === null || before === null || before === 0) return null
  return ((now - before) / Math.abs(before)) * 100
}

/** Lucro acumulado, um ponto por dia com atividade. */
export function cumulative(runs: Run[]): { date: string; value: number }[] {
  const byDay = new Map<string, number>()
  for (const r of runs) byDay.set(r.date, (byDay.get(r.date) ?? 0) + profit(r))
  let acc = 0
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, value: (acc += v) }))
}

export interface ActivityRow {
  key: string
  label: string
  profit: number
  count: number
  minutes: number
}

/** Lucro agrupado por farm (quando ligado) ou pelo título da atividade. */
export function byActivity(runs: Run[], farmName: (id: string) => string | undefined): ActivityRow[] {
  const map = new Map<string, ActivityRow>()
  for (const r of runs) {
    const name = (r.farmId && farmName(r.farmId)) || r.title
    const key = r.farmId ? 'farm:' + r.farmId : 'title:' + r.title.trim().toLowerCase()
    const row = map.get(key) ?? { key, label: name, profit: 0, count: 0, minutes: 0 }
    row.profit += profit(r)
    row.count += 1
    row.minutes += durationMinutes(r.start, r.end)
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.profit - a.profit)
}

export interface FarmComparison {
  farmId: string
  name: string
  runs: number
  /** Minutos das runs com horário. */
  minutes: number
  realGph: number | null
  estimatedGph: number | null
  /** Diferença do real em relação ao estimado, em %. */
  diff: number | null
}

/** Compara o GP/h real (registros ligados ao farm) com o estimado pelo farm. */
export function compareFarms(
  farms: { id: string; name: string }[],
  runs: Run[],
  estimate: (farmId: string) => number | null
): FarmComparison[] {
  const out: FarmComparison[] = []
  for (const f of farms) {
    const mine = runs.filter((r) => r.farmId === f.id)
    const timed = mine.filter((r) => durationMinutes(r.start, r.end) > 0)
    const minutes = timed.reduce((s, r) => s + durationMinutes(r.start, r.end), 0)
    const realGph = minutes > 0 ? (timed.reduce((s, r) => s + profit(r), 0) * 60) / minutes : null
    const est = estimate(f.id)
    out.push({
      farmId: f.id,
      name: f.name,
      runs: mine.length,
      minutes,
      realGph,
      estimatedGph: est,
      diff: delta(realGph, est)
    })
  }
  return out.filter((c) => c.runs > 0).sort((a, b) => (b.realGph ?? -Infinity) - (a.realGph ?? -Infinity))
}
