import { describe, expect, it } from 'vitest'
import { durationMinutes, profit, validateRun, type RunInput } from './runs'

const base: RunInput = {
  date: '2026-12-13',
  start: '21:00',
  end: '21:35',
  kind: 'farm',
  title: 'Farm de Lobos',
  farmId: null,
  qty: 363,
  value: 1_000_000,
  cost: 200_000,
  skill: null,
  xp: null,
  note: null
}

describe('durationMinutes', () => {
  it('calcula a duração no mesmo dia', () => expect(durationMinutes('21:00', '21:35')).toBe(35))
  it('passa da meia-noite', () => expect(durationMinutes('23:30', '00:15')).toBe(45))
  it('sem horário é zero', () => expect(durationMinutes(null, '10:00')).toBe(0))
})

describe('profit', () => {
  it('valor menos custo', () => expect(profit(base)).toBe(800_000))
})

describe('validateRun', () => {
  it('aceita um registro completo', () => expect(validateRun(base)).toEqual({}))
  it('exige título', () => expect(validateRun({ ...base, title: '  ' }).title).toBeTruthy())
  it('recusa data impossível', () => expect(validateRun({ ...base, date: '2026-02-30' }).date).toBeTruthy())
  it('recusa valores negativos', () => {
    const e = validateRun({ ...base, value: -1, cost: -5, qty: -2 })
    expect(e.value && e.cost && e.qty).toBeTruthy()
  })
  it('término sem início', () => expect(validateRun({ ...base, start: null }).start).toBeTruthy())
})
