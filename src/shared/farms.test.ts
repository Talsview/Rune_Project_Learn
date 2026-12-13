import { describe, expect, it } from 'vitest'
import {
  buyLimitWarnings,
  evaluateFarm,
  fromRplFarm,
  priceSource,
  sanitizeFarm,
  toRplFarm,
  validateFarm,
  type MarketLookup
} from './farms'
import { FARM_TEMPLATES } from './farmTemplates'

const tpl = (key: string) => FARM_TEMPLATES.find((t) => t.key === key)!.build()

// Mercado simulado (preços de 12/12/2026)
const PRICES: Record<string, { price: number; limit: number | null }> = {
  'Wolf bones': { price: 733, limit: 10000 },
  'Raw wolf meat': { price: 2162, limit: 10000 },
  'Iron bar': { price: 1694, limit: 10000 },
  'Iron ore': { price: 489, limit: 25000 },
  'Bronze arrowheads': { price: 14, limit: 10000 },
  'Tin stone spirit': { price: 47, limit: 300 },
  'Copper stone spirit': { price: 29, limit: 300 }
}
const market: MarketLookup = (n) => PRICES[n]

describe('modelos de farm', () => {
  it('todos calculam sem erros', () => {
    for (const t of FARM_TEMPLATES) {
      const ev = evaluateFarm(t.build(), market)
      expect([...ev.errors.entries()], t.key).toEqual([])
      expect(validateFarm(t.build()), t.key).toEqual([])
    }
  })

  it('Lobos: receita, taxa de 2% e lucro por hora', () => {
    const r = evaluateFarm(tpl('wolves'), market).results!
    expect(r.revenue).toBe(363 * 733 + 363 * 2162)
    expect(r.tax).toBe(363 * 14 + 363 * 43) // floor(733*0,02)=14 · floor(2162*0,02)=43
    expect(r.profit).toBe(r.revenue - r.tax)
    expect(r.profitPerHour).toBeCloseTo((r.profit * 60) / 35)
  })

  it('Ferro: drop raro entra como valor médio, separado do garantido', () => {
    const ev = evaluateFarm(tpl('iron'), market)
    const r = ev.results!
    expect(r.drops).toBeCloseTo((1 / 500) * (48_000_000 - 960_000))
    expect(r.profit).toBeCloseTo(r.guaranteed + r.drops)
    expect(ev.values.get('minutos')).toBeCloseTo((2106 * 1.2) / 60 + (1053 * 1.5) / 60)
  })

  it('Pontas: isentas da taxa e com custo dos espíritos', () => {
    const r = evaluateFarm(tpl('bronze'), market).results!
    expect(r.revenue).toBe(638 * 75 * 14)
    expect(r.tax).toBe(0)
    expect(r.cost).toBe(250 * 47 + 250 * 29)
    expect(r.roi).toBeCloseTo(r.profit / r.cost)
  })

  it('modo por ação converte para hora', () => {
    const f = tpl('blank')
    f.rhythm = { mode: 'action', minutes: '', actionsPerHour: '400', recurrence: '' }
    f.items[0] = { ...f.items[0], qty: '1', price: '1000', sold: false }
    expect(evaluateFarm(f).results!.profitPerHour).toBe(400_000)
  })

  it('recorrente calcula o lucro por dia', () => {
    const f = tpl('blank')
    f.rhythm = { mode: 'recurring', minutes: '8', actionsPerHour: '', recurrence: '80' }
    f.items[0] = { ...f.items[0], qty: '10', price: '1000', sold: false }
    expect(evaluateFarm(f).results!.perDay).toBe(10_000 * 18)
  })
})

describe('Mercado nos farms', () => {
  it('preço vazio usa o Mercado; preço digitado tem prioridade', () => {
    const f = tpl('wolves')
    expect(priceSource(f.items[0], market)).toBe('market')
    f.items[0].price = '1000'
    expect(priceSource(f.items[0], market)).toBe('fixed')
    expect(evaluateFarm(f, market).results!.revenue).toBe(363 * 1000 + 363 * 2162)
  })
  it('sem Mercado, preço vazio vale zero', () => {
    expect(evaluateFarm(tpl('wolves')).results!.revenue).toBe(0)
  })
  it('PRECO() busca itens fora do farm no Mercado', () => {
    const f = tpl('iron')
    const ev = evaluateFarm(f, market)
    const id = f.formulas.find((x) => x.name === 'decisao')!.id
    expect(ev.values.get(`f:${id}`)).toBe('Vale fundir')
  })
  it('avisa quando o insumo passa do limite de compra (4 h)', () => {
    const f = tpl('bronze')
    const ev = evaluateFarm(f, market)
    const w = buyLimitWarnings(f, ev, market)
    // 250 espíritos por run de ~67 min ≈ 224/h; limite 300 a cada 4 h = 75/h
    expect(w.map((x) => x.wikiName).sort()).toEqual(['Copper stone spirit', 'Tin stone spirit'])
    expect(w[0].allowedPerHour).toBe(75)
  })
})

describe('validação e arquivos', () => {
  it('recusa nomes repetidos e reservados', () => {
    const f = tpl('bronze')
    f.inputs.push({ id: 'x', name: 'estanho', label: '', value: '1' })
    f.formulas.push({ id: 'y', name: 'lucro', label: '', expr: '1' })
    const p = validateFarm(f).join(' ')
    expect(p).toMatch(/repetido/)
    expect(p).toMatch(/reservado/)
  })
  it('exporta e importa .rplfarm com novo id', () => {
    const f = tpl('wolves')
    const back = fromRplFarm(toRplFarm(f, '0.3.0'))
    expect(back.id).not.toBe(f.id)
    expect(back.name).toBe(f.name)
    expect(back.origin).toBe('import')
  })
  it('recusa arquivo de outro formato', () => {
    expect(() => fromRplFarm('{"format":"outro"}')).toThrow(/rplfarm/)
  })
  it('saneia dados estranhos', () => {
    const f = sanitizeFarm({ name: 123, rhythm: { mode: 'xpto' }, items: [{ direction: 'in', sold: true }] })
    expect(f.rhythm.mode).toBe('run')
    expect(f.items[0].sold).toBe(false)
  })
})
