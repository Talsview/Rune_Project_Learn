import { describe, expect, it } from 'vitest'
import { mmgToFarm, parseMinutes, plainText, type GuideRow } from './mmg'
import { evaluateFarm, validateFarm, type MarketLookup } from './farms'

const market: MarketLookup = (n) =>
  ({
    'Grimy avantoe': { price: 1043, limit: 10000 },
    'Clean avantoe': { price: 1151, limit: 10000 },
    Dragonhide: { price: 2000, limit: 10000 }
  })[n]

const hourly: GuideRow = {
  pageName: 'Money making guide/Cleaning grimy avantoe',
  version: '',
  recurring: false,
  value: 450000,
  json: {
    activity: 'Cleaning grimy avantoe',
    category: 'Skilling/Herblore',
    intensity: 'Moderate',
    skill: '<span data-mmg-skill="herblore">48 [[Herblore]]</span>',
    quest: 'None',
    inputs: [{ name: 'Grimy avantoe', qty: 5000, value: 1043, isph: true, pricetype: 'gemw' }],
    outputs: [{ name: 'Clean avantoe', qty: 5000, value: 1151, isph: true, pricetype: 'gemw' }],
    xp: [{ skill: 'Herblore', xp: 37500, isph: true }],
    prices: { input: 5215000, output: 5755000, value: 540000 }
  }
}

const perKill: GuideRow = {
  pageName: 'Money making guide/Killing dragons',
  version: 'Task',
  recurring: false,
  value: 1000000,
  json: {
    activity: 'Killing dragons',
    version: 'Task',
    category: 'Combat/Mid',
    intensity: 'High',
    members: 'No',
    isperkill: true,
    inputs: [{ name: 'Coins', qty: 5000, value: 1, isph: true, pricetype: 'value' }],
    outputs: [
      { name: 'Dragonhide', qty: 1, value: 2000, isph: false, pricetype: 'gemw' },
      { name: 'Untradeable trophy', qty: 0.01, value: 100000, isph: false, pricetype: 'value' }
    ],
    prices: { default_kph: 300 }
  }
}

describe('mmgToFarm', () => {
  it('guia por hora vira farm por hora com preços do Mercado', () => {
    const f = mmgToFarm(hourly)
    expect(f.rhythm.mode).toBe('hour')
    expect(f.category).toBe('skilling')
    expect(f.origin).toBe('wiki')
    expect(f.requirements).toContain('48 Herblore')
    expect(f.items.every((i) => i.price === '')).toBe(true)
    expect(validateFarm(f)).toEqual([])
    const r = evaluateFarm(f, market).results!
    expect(r.revenue).toBe(5000 * 1151)
    expect(r.tax).toBe(5000 * 23) // floor(1151 * 2%) = 23, como na wiki
    expect(r.xpPerHour).toBe(37500)
  })

  it('guia por kill vira farm por ação; itens por hora são divididos pelas ações', () => {
    const f = mmgToFarm(perKill)
    expect(f.rhythm.mode).toBe('action')
    expect(f.rhythm.actionsPerHour).toBe('300')
    expect(f.members).toBe(false)
    expect(f.name).toBe('Killing dragons (Task)')
    const coins = f.items.find((i) => i.label === 'Moedas')!
    expect(coins.qty).toBe('5000 / acoes_por_hora')
    expect(coins.price).toBe('1')
    const trophy = f.items.find((i) => i.wikiName === 'Untradeable trophy')!
    expect(trophy.price).toBe('100000')
    expect(trophy.sold).toBe(false)
    const r = evaluateFarm(f, market).results!
    expect(r.cost * 300).toBeCloseTo(5000)
    expect(r.profitPerHour).toBeCloseTo(300 * (2000 - 40) + 300 * 0.01 * 100000 - 5000)
  })
})

describe('auxiliares', () => {
  it('minutos de recorrência', () => {
    expect(parseMinutes('1440 minutes')).toBe(1440)
    expect(parseMinutes('7 days')).toBe(10080)
    expect(parseMinutes(80)).toBe(80)
  })
  it('limpa HTML e wiki', () => expect(plainText('<b>[[Quest|Missão]]</b> {{x}}')).toBe('Missão'))
})
