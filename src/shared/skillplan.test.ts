import { describe, expect, it } from 'vitest'
import {
  checkReqs,
  combatLevel,
  evaluateGuide,
  guideFits,
  guidesForSkill,
  parseGuideReqs,
  planInsight,
  skillGroup,
  type GuideRowFull,
  type PlanOption
} from './skillplan'
import type { PriceFn } from './recipes'

const span = (skill: string, level: number, imp = '') =>
  `<span class="mmg-req mmg-skill" data-mmg-skill="${skill}" data-mmg-level="${level}" data-mmg-imp="${imp}">${level}&nbsp;[[File:x.png]]</span>`

describe('grupos de habilidades', () => {
  it('separa produção, coleta, suporte e combate', () => {
    expect(skillGroup('smithing')).toBe('producao')
    expect(skillGroup('mining')).toBe('coleta')
    expect(skillGroup('thieving')).toBe('suporte')
    expect(skillGroup('attack')).toBe('combate')
    expect(skillGroup('necromancy')).toBe('combate')
  })
})

describe('requisitos dos guias', () => {
  const html =
    '* ' +
    span('smithing', 30) +
    '\n* <span class="mmg-req mmg-req-or">' +
    span('attack', 50) +
    ' or ' +
    span('ranged', 50) +
    '</span>\n* ' +
    span('mining', 60, 'recommended') +
    '\n* ' +
    span('combat', 85)
  const reqs = parseGuideReqs(html)

  it('lê exigidos, alternativas e recomendados', () => {
    expect(reqs).toEqual([
      { skill: 'smithing', level: 30, optional: false, group: 0 },
      { skill: 'attack', level: 50, optional: false, group: 1 },
      { skill: 'ranged', level: 50, optional: false, group: 1 },
      { skill: 'mining', level: 60, optional: true, group: 0 },
      { skill: 'combat', level: 85, optional: false, group: 0 }
    ])
  })

  it('basta uma alternativa; recomendado não impede; combate calculado', () => {
    const lv = {
      attack: 40,
      strength: 62,
      defence: 53,
      constitution: 74,
      ranged: 53,
      magic: 66,
      prayer: 40,
      summoning: 21,
      smithing: 80,
      mining: 10
    }
    expect(combatLevel(lv)).toBe(82)
    const c = checkReqs(reqs, lv)
    expect(c.missing).toEqual([{ skill: 'combat', level: 85, have: 82 }])
    expect(checkReqs(reqs, { ...lv, attack: 90, magic: 70 }).ok).toBe(true)
  })

  it('nível não informado não impede, mas é avisado', () => {
    const c = checkReqs(parseGuideReqs(span('herblore', 90)), {})
    expect(c.ok).toBe(true)
    expect(c.unknown).toEqual(['herblore'])
  })
})

const prices: Record<string, { buy: number; sell: number; volD: number | null; limit: number | null }> = {
  'Steel bar': { buy: 1590, sell: 1580, volD: 2_000_000, limit: 10_000 },
  'Iron ore': { buy: 300, sell: 290, volD: 5_000_000, limit: 25_000 },
  Coal: { buy: 200, sell: 190, volD: 5_000_000, limit: 25_000 },
  'Rare thing': { buy: 9_000_000, sell: 9_000_000, volD: 0, limit: 2 }
}
const price: PriceFn = (n) => prices[n]

const guide = (over: Partial<GuideRowFull> & { json: GuideRowFull['json'] }): GuideRowFull => ({
  key: 'g',
  pageName: 'Money making guide/Smelting steel bars',
  version: '',
  activity: 'Smelting steel bars',
  category: 'Processing',
  intensity: 'High',
  members: false,
  recurring: false,
  value: 300_000,
  ...over
})

describe('guia recalculado com os preços de agora', () => {
  const g = guide({
    json: {
      skill: span('smithing', 30),
      inputs: [
        { name: 'Iron ore', qty: 1000, value: 280, isph: true, pricetype: 'gemw' },
        { name: 'Coal', qty: 1000, value: 180, isph: true, pricetype: 'gemw' }
      ],
      outputs: [{ name: 'Steel bar', qty: 1000, value: 1500, isph: true, pricetype: 'gemw' }],
      xp: [{ skill: 'Smithing', xp: 17500, isph: true }]
    }
  })

  it('lucro por hora com compra, venda e taxa', () => {
    const o = evaluateGuide(g, price, { smithing: 80 })!
    // venda 1580 - taxa 31 = 1549; compra 300 + 200
    expect(o.gpPerHour).toBe(1000 * 1549 - 1000 * 500)
    expect(o.check.ok).toBe(true)
    expect(o.levelBySkill).toEqual({ smithing: 30 })
    expect(o.xp).toEqual([{ skill: 'smithing', perHour: 17500 }])
    expect(o.illiquid).toEqual([])
    expect(guideFits(o, 'Smithing')).toBe(true)
    expect(guideFits(o, 'Mining')).toBe(false)
  })

  it('por kill multiplica pela quantidade de kills por hora; moedas valem 1', () => {
    const o = evaluateGuide(
      guide({
        category: 'Combat/Low',
        json: {
          isperkill: true,
          prices: { default_kph: 100 },
          skill: span('combat', 40),
          outputs: [
            { name: 'Coins', qty: 50, isph: false },
            { name: 'Coal', qty: 2, isph: false, pricetype: 'gemw' }
          ]
        }
      }),
      price,
      {}
    )!
    expect(o.gpPerHour).toBe(100 * 50 + 200 * (190 - 3))
    expect(guideFits(o, 'Attack')).toBe(true)
  })

  it('marca saída sem procura e entrada presa no limite de compra', () => {
    const o = evaluateGuide(
      guide({
        json: {
          inputs: [{ name: 'Rare thing', qty: 10, isph: true, pricetype: 'gemw' }],
          outputs: [{ name: 'Rare thing', qty: 20, isph: true, pricetype: 'gemw' }]
        }
      }),
      price,
      {}
    )!
    expect(o.illiquid).toEqual(['Rare thing'])
    expect(o.limited).toEqual(['Rare thing'])
  })

  it('guias recorrentes ficam de fora (não são por hora)', () => {
    expect(evaluateGuide(guide({ recurring: true, json: {} }), price, {})).toBeNull()
  })

  it('separa o que dá para fazer do que pede nível maior', () => {
    const a = evaluateGuide(g, price, { smithing: 80 })!
    const b = evaluateGuide({ ...g, key: 'b', json: { ...g.json, skill: span('smithing', 90) } }, price, {
      smithing: 80
    })!
    const r = guidesForSkill([a, b], 'smithing')
    expect(r.ok.map((x) => x.key)).toEqual(['g'])
    expect(r.locked.map((x) => x.key)).toEqual(['b'])
  })
})

describe('o mais difícil nem sempre é o melhor', () => {
  const o = (
    id: string,
    gpPerHour: number,
    level: number,
    effort: PlanOption['effort'] = null
  ): PlanOption => ({
    kind: 'guide',
    id,
    title: id,
    gpPerHour,
    level,
    effort
  })

  it('aponta o mais fácil que rende quase o mesmo e o mais difícil que rende menos', () => {
    const r = planInsight([
      o('barras de aço', 900_000, 30),
      o('pontas de bronze', 800_000, 5),
      o('runita', 500_000, 85)
    ])
    expect(r.best?.id).toBe('barras de aço')
    expect(r.easier?.option.id).toBe('pontas de bronze')
    expect(r.easier?.share).toBeCloseTo(0.889, 2)
    expect(r.hardest?.option.id).toBe('runita')
  })

  it('esforço menor também conta como mais fácil', () => {
    const r = planInsight([o('a', 1_000_000, 50, 'high'), o('b', 800_000, 50, 'low')])
    expect(r.easier?.option.id).toBe('b')
  })

  it('lucro alto não é penalizado', () => {
    const r = planInsight([o('a', 9_000_000, 90), o('b', 100_000, 10)])
    expect(r.best?.id).toBe('a')
    expect(r.easier).toBeNull()
  })
})
