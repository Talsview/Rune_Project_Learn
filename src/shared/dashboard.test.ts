import { describe, expect, it } from 'vitest'
import { byActivity, compareFarms, cumulative, delta, periodRange, totals } from './dashboard'
import { DEFAULT_BOSS, nextSpawns, sanitizeBoss } from './boss'
import type { Run } from './runs'

const run = (p: Partial<Run>): Run => ({
  id: Math.random().toString(),
  date: '2026-12-10',
  start: null,
  end: null,
  kind: 'farm',
  title: 'X',
  farmId: null,
  qty: null,
  value: 0,
  cost: 0,
  skill: null,
  xp: null,
  note: null,
  createdAt: '',
  updatedAt: '',
  ...p
})

describe('períodos', () => {
  const today = new Date(2026, 11, 13) // 13/12/2026
  it('7 dias inclui hoje e compara com os 7 anteriores', () => {
    expect(periodRange('7d', today)).toEqual({
      from: '2026-12-07',
      to: '2026-12-13',
      prevFrom: '2026-11-30',
      prevTo: '2026-12-06'
    })
  })
  it('este mês compara com o mês anterior até o mesmo dia', () => {
    expect(periodRange('month', today)).toMatchObject({
      from: '2026-12-01',
      prevFrom: '2026-11-01',
      prevTo: '2026-11-13'
    })
  })
  it('mês anterior mais curto', () => {
    expect(periodRange('month', new Date(2026, 2, 31)).prevTo).toBe('2026-02-28')
  })
})

describe('totais', () => {
  it('GP/h só considera atividades com horário', () => {
    const t = totals([
      run({ value: 600, start: '10:00', end: '11:00' }),
      run({ value: 1000 }) // sem horário: entra no lucro, não na média
    ])
    expect(t.profit).toBe(1600)
    expect(t.gph).toBe(600)
    expect(t.minutes).toBe(60)
  })
  it('variação', () => {
    expect(delta(150, 100)).toBe(50)
    expect(delta(50, 0)).toBeNull()
  })
})

describe('acumulado e por atividade', () => {
  it('acumula por dia, em ordem', () => {
    const c = cumulative([
      run({ date: '2026-12-02', value: 5 }),
      run({ date: '2026-12-01', value: 10 }),
      run({ date: '2026-12-02', value: 1 })
    ])
    expect(c).toEqual([
      { date: '2026-12-01', value: 10 },
      { date: '2026-12-02', value: 16 }
    ])
  })
  it('agrupa pelo farm ligado ou pelo título', () => {
    const rows = byActivity(
      [
        run({ farmId: 'f1', title: 'qualquer', value: 10 }),
        run({ farmId: 'f1', title: 'outro nome', value: 5 }),
        run({ title: 'Missão', kind: 'quest', value: 1 })
      ],
      (id) => (id === 'f1' ? 'Farm de Lobos' : undefined)
    )
    expect(rows[0]).toMatchObject({ label: 'Farm de Lobos', profit: 15, count: 2 })
    expect(rows[1].label).toBe('Missão')
  })
})

describe('estimado × real', () => {
  it('compara GP/h real com o estimado', () => {
    const rows = compareFarms(
      [
        { id: 'f1', name: 'Lobos' },
        { id: 'f2', name: 'Sem runs' }
      ],
      [
        run({ farmId: 'f1', value: 900, start: '10:00', end: '10:30' }),
        run({ farmId: 'f1', value: 900, start: '11:00', end: '11:30' })
      ],
      () => 2000
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ runs: 2, minutes: 60, realGph: 1800, estimatedGph: 2000 })
    expect(rows[0].diff).toBeCloseTo(-10)
  })
})

describe('boss sazonal', () => {
  it('a cada 1 h no minuto 45 (UTC)', () => {
    const now = new Date(Date.UTC(2026, 11, 13, 10, 50))
    const s = nextSpawns({ ...DEFAULT_BOSS, active: true }, now, 2)
    expect(s.map((d) => d.toISOString())).toEqual(['2026-12-13T11:45:00.000Z', '2026-12-13T12:45:00.000Z'])
  })
  it('a cada 3 h a partir das 2 h (UTC)', () => {
    const now = new Date(Date.UTC(2026, 11, 13, 6, 0))
    const s = nextSpawns({ ...DEFAULT_BOSS, everyHours: 3, minuteUtc: 0, firstHourUtc: 2 }, now, 2)
    expect(s.map((d) => d.getUTCHours())).toEqual([8, 11])
  })
  it('saneia valores', () => {
    expect(sanitizeBoss({ everyHours: 99, minuteUtc: -3, name: '  ' })).toMatchObject({
      everyHours: 24,
      minuteUtc: 0,
      name: 'Boss do evento'
    })
  })
})
