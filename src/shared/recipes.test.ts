import { describe, expect, it } from 'vitest'
import {
  bestNode,
  discover,
  indexRecipes,
  parseQty,
  parseRecipe,
  pathTo,
  rankOptions,
  recommendForSkill,
  verdicts,
  type PriceFn,
  type Recipe
} from './recipes'
import { chainFromPath, compileChain, evaluateChain, terminals } from './chain'
import { blankFarm, evaluateFarm } from './farms'

// receitas no formato do bucket 'recipe' da wiki (RS3)
const raw: [string, unknown][] = [
  [
    'Arrow shaft#yew',
    {
      ticks: '3',
      members: 'No',
      materials: [{ name: 'Yew logs', quantity: '1' }],
      outputs: [{ name: 'Arrow shaft', quantity: '50' }],
      skills: [{ name: 'Fletching', level: '70', experience: '17.5' }]
    }
  ],
  [
    'Arrow shaft#logs',
    {
      ticks: '3',
      materials: [{ name: 'Logs', quantity: '1' }],
      outputs: [{ name: 'Arrow shaft', quantity: '15' }],
      skills: [{ name: 'Fletching', level: '1', experience: '5' }]
    }
  ],
  [
    'Headless arrow',
    {
      ticks: '2',
      materials: [
        { name: 'Arrow shaft', quantity: '15' },
        { name: 'Feather', quantity: '15' }
      ],
      outputs: [{ name: 'Headless arrow', quantity: '15' }],
      skills: [{ name: 'Fletching', level: '1', experience: '15' }]
    }
  ],
  [
    'Bronze arrow',
    {
      ticks: '2',
      materials: [
        { name: 'Headless arrow', quantity: '15' },
        { name: 'Bronze arrowheads', quantity: '15' }
      ],
      outputs: [{ name: 'Bronze arrow', quantity: '15' }],
      skills: [{ name: 'Fletching', level: '1', experience: '19.5' }]
    }
  ],
  [
    'Rune arrow',
    {
      ticks: '2',
      materials: [
        { name: 'Headless arrow', quantity: '15' },
        { name: 'Rune arrowheads', quantity: '15' }
      ],
      outputs: [{ name: 'Rune arrow', quantity: '15' }],
      skills: [{ name: 'Fletching', level: '50', experience: '187.5' }]
    }
  ]
]
const recipes = raw.map(([k, j]) => parseRecipe(k, j)).filter((r): r is Recipe => !!r)
const prices: Record<string, number> = {
  'Yew logs': 451,
  Logs: 993,
  'Arrow shaft': 30,
  'Headless arrow': 60,
  Feather: 10,
  'Bronze arrowheads': 14,
  'Rune arrowheads': 107,
  'Bronze arrow': 118,
  'Rune arrow': 151
}
const price = (n: string) =>
  prices[n] !== undefined ? { buy: prices[n], sell: prices[n], volD: 1e9, limit: null } : undefined
const market = (n: string) => (prices[n] !== undefined ? { price: prices[n], limit: null } : undefined)

describe('receitas da wiki', () => {
  it('lê quantidades e o JSON', () => {
    expect(parseQty('1-3')).toBe(2)
    expect(parseQty('1,000')).toBe(1000)
    expect(recipes).toHaveLength(5)
    expect(recipes[0]).toMatchObject({ output: 'Arrow shaft', outputQty: 50, ticks: 3, members: false })
    expect(parseRecipe('x', { materials: [] })).toBeNull()
  })
})

describe('descobrir caminhos (exemplo das flechas, preços de 13/12/2026)', () => {
  const d = discover('Yew logs', indexRecipes(recipes), price)
  const byItem = (item: string) => [...d.nodes.values()].find((n) => n.item === item)!

  it('calcula quanto rende parar em cada etapa', () => {
    expect(byItem('Yew logs').profit).toBe(442)
    expect(byItem('Arrow shaft').profit).toBe(1500)
    expect(byItem('Headless arrow').profit).toBe(2450)
    expect(byItem('Bronze arrow').profit).toBe(4600)
    expect(byItem('Rune arrow').profit).toBe(1550)
    expect(byItem('Rune arrow').xp.Fletching).toBeCloseTo(692.5)
    expect(byItem('Bronze arrow').seconds).toBeCloseTo(9.8)
    // lucro por hora pelo tempo das receitas: 3600 / 9,8 s ≈ 367 toras por hora
    expect(byItem('Bronze arrow').rate).toBeCloseTo(3600 / 9.8)
    expect(byItem('Bronze arrow').gpPerHour).toBeCloseTo(4600 * (3600 / 9.8))
    expect(byItem('Yew logs').gpPerHour).toBeNull()
  })
  it('acha o melhor e avisa o que não vale', () => {
    // sem limite de mercado, cortar hastes é o mais rápido: 1.500 por tora em 1,8 s = 3M por hora
    expect(bestNode(d)?.item).toBe('Arrow shaft')
    const v = verdicts(d)
    expect(v[0]).toMatchObject({ kind: 'good', title: 'Vale a pena: Arrow shaft' })
    expect(v[0].text).toContain('+1.500 por Yew logs')
    expect(v[0].text).toContain('tempo da receita')
    // a flecha de bronze dá mais por tora, mas é mais lenta
    expect(v.find((x) => x.title === 'O mais caro não é o melhor')?.text).toContain('Bronze arrow')
    const bad = v.find((x) => x.kind === 'bad')!
    expect(bad.title).toBe('Não vale: Rune arrow')
    expect(bad.text).toContain('900 a menos')
    expect(bad.text).toContain('+675 XP')
  })
  it('tora comum: avisa para não parar nas hastes', () => {
    const d2 = discover('Logs', indexRecipes(recipes), price)
    const v = verdicts(d2)
    expect(v.find((x) => x.kind === 'warn')?.title).toBe('Não pare em Arrow shaft')
  })
  it('modo compro desconta a compra', () => {
    const d3 = discover('Yew logs', indexRecipes(recipes), price, { buy: true })
    expect([...d3.nodes.values()].find((n) => n.item === 'Bronze arrow')!.profit).toBe(4600 - 451)
  })

  it('vira um farm em cadeia com os mesmos números', () => {
    const node = byItem('Bronze arrow')
    expect(pathTo(d, node.id).map((n) => n.item)).toEqual([
      'Yew logs',
      'Arrow shaft',
      'Headless arrow',
      'Bronze arrow'
    ])
    const spec = chainFromPath(d, node.id, (s) => s, 100)
    const r = evaluateChain(spec, market)
    expect(r.gpPerActionHour).toBeCloseTo(460_000)
    expect(r.extraMinutes).toBeCloseTo((100 * 9.8) / 60)
    expect(r.xp[0]).toMatchObject({ skill: 'Fletching' })
    expect((r.xp[0].perHour * (60 + r.extraMinutes)) / 60).toBeCloseTo(13_250)
    expect(r.sellAll).toBeCloseTo(44_200) // vender a tora crua
    expect(terminals(spec).map((t) => t.node.wikiName)).toEqual(['Bronze arrow'])
    const t = r.nodes.get(terminals(spec)[0].node.id)!
    expect(t.perUnit.gp).toBe(116)
    // por flecha: penas (10) + ponta (14) e o XP de todas as etapas (17,5/50 + 1 + 1,3)
    expect(t.perUnit.extras).toBeCloseTo(24)
    expect(t.perUnit.xp.Fletching).toBeCloseTo(0.35 + 1 + 1.3)
    // o farm de fórmulas gerado dá o mesmo lucro por hora
    const farm = compileChain(blankFarm(), spec, market)
    const ev = evaluateFarm(farm, market)
    expect(ev.errorCount).toBe(0)
    expect(ev.results!.profitPerHour).toBeCloseTo(r.gpPerHour, 0)
    expect(farm.chain).toBe(spec)
  })
})

describe('destinos', () => {
  it('XP, processar e vender tudo', () => {
    const spec = {
      v: 1 as const,
      action: 'Matar lobo',
      perHour: 120,
      mode: 'collect' as const,
      startItem: '',
      costs: [{ id: 'c', wikiName: 'Potion', label: 'Poção', qty: 1, price: '2500' }],
      products: [
        {
          id: 'b',
          wikiName: 'Bones',
          label: 'Ossos',
          qty: 1,
          chance: 100,
          price: '300',
          dest: 'xp' as const,
          xpSkill: 'Prayer',
          xpEach: 4.5,
          xpMult: 3.5,
          step: null
        },
        {
          id: 'f',
          wikiName: 'Fur',
          label: 'Pele',
          qty: 1,
          chance: 100,
          price: '450',
          dest: 'sell' as const,
          xpSkill: '',
          xpEach: 0,
          xpMult: 1,
          step: null
        }
      ]
    }
    const r = evaluateChain(spec)
    expect(r.gpPerHour).toBe(120 * 441 - 2500)
    expect(r.xp).toEqual([{ skill: 'Prayer', perHour: 1890 }])
    expect(r.nodes.get('b')!.gpPerXp).toBeCloseTo((120 * 294) / 1890)
    expect(r.sellAll).toBe(120 * 441 + 120 * 294 - 2500)
  })
})

describe('liquidez, nível e limite de compra', () => {
  const idx = indexRecipes(recipes)
  const withMarket = (over: Record<string, Partial<{ volD: number; limit: number }>>) => (n: string) =>
    prices[n] !== undefined
      ? { buy: prices[n], sell: prices[n], volD: 1e9, limit: null, ...over[n] }
      : undefined

  it('o mais caro sem procura perde para o que vende', () => {
    // hastes e flechas de bronze quase sem procura; hastes sem ponta vendem bem
    const d = discover(
      'Yew logs',
      idx,
      withMarket({ 'Arrow shaft': { volD: 1000 }, 'Bronze arrow': { volD: 50 } })
    )
    const bronze = [...d.nodes.values()].find((n) => n.item === 'Bronze arrow')!
    expect(bronze.liquid).toBe(false)
    expect(bronze.limiter).toBe('market')
    expect(bestNode(d)?.item).toBe('Headless arrow')
    expect(verdicts(d).find((x) => x.title === 'O mais caro não é o melhor')?.text).toContain(
      'quase ninguém compra'
    )
  })

  it('não recomenda o que pede nível acima do seu', () => {
    const d = discover('Yew logs', idx, price, { levels: { fletching: 60 } })
    expect([...d.nodes.values()].filter((n) => n.id !== d.rootId).every((n) => n.locked)).toBe(true)
    expect(bestNode(d)?.item).toBe('Yew logs')
    expect(rankOptions(d)[0].group).toBe('locked')
  })

  it('limite de compra segura quantas por hora', () => {
    // compro as toras: 1.000 a cada 4 h = 250 por hora (o tempo da receita deixaria ~367)
    const d = discover('Yew logs', idx, withMarket({ 'Yew logs': { limit: 1000 } }), { buy: true })
    const bronze = [...d.nodes.values()].find((n) => n.item === 'Bronze arrow')!
    expect(bronze.limiter).toBe('limit')
    expect(bronze.rate).toBe(250)
    expect(verdicts(d).some((v) => v.title === 'Limite de compra')).toBe(true)
  })

  it('recomenda por habilidade, só com receitas dela', () => {
    const r = recommendForSkill('Fletching', recipes, idx, price, { buy: true, levels: { fletching: 99 } })
    expect(r.rows.length).toBeGreaterThan(0)
    expect(r.rows[0].gpPerHour).toBeGreaterThan(r.rows[r.rows.length - 1].gpPerHour ?? -Infinity)
    expect(r.rows.every((x) => x.steps.length >= 2)).toBe(true)
    const low = recommendForSkill('Fletching', recipes, idx, price, { buy: true, levels: { fletching: 1 } })
    expect(low.rows.every((x) => x.level <= 1)).toBe(true)
    expect(low.locked.length).toBeGreaterThan(0)
  })
})

describe('liquidez por dia', () => {
  it('sem dados de venda não é recomendado, e o mercado limita pela média por hora do dia', () => {
    const idx = indexRecipes(recipes)
    const fn = (n: string) =>
      prices[n] !== undefined
        ? {
            buy: prices[n],
            sell: prices[n],
            volD: n === 'Bronze arrow' ? null : n === 'Headless arrow' ? 2400 : 1e9,
            limit: null
          }
        : undefined
    const d = discover('Yew logs', idx, fn)
    const by = (i: string) => [...d.nodes.values()].find((n) => n.item === i)!
    expect(by('Bronze arrow').liquid).toBe(false)
    // 2.400 por dia = 100 por hora; cada tora vira 50 hastes sem ponta → no máximo 2 toras por hora
    expect(by('Headless arrow').limiter).toBe('market')
    expect(by('Headless arrow').rate).toBeCloseTo(2)
    expect(bestNode(d)?.item).not.toBe('Bronze arrow')
  })
})

describe('uma linha por produto na habilidade', () => {
  it('materiais da mesma receita viram uma linha só', () => {
    const rs = [
      parseRecipe('Steel bar#1', {
        materials: [
          { name: 'Iron ore', quantity: '1' },
          { name: 'Coal', quantity: '1' }
        ],
        output: { name: 'Steel bar', quantity: '1' },
        skills: [{ name: 'Smithing', level: 20, experience: 17.5 }],
        ticks: 2
      })!
    ]
    const p: Record<string, number> = { 'Iron ore': 300, Coal: 200, 'Steel bar': 1600 }
    const fn: PriceFn = (n) => (p[n] ? { buy: p[n], sell: p[n], volD: 1e9, limit: null } : undefined)
    const r = recommendForSkill('Smithing', rs, indexRecipes(rs), fn, { buy: true })
    expect(r.rows).toHaveLength(1)
    expect([r.rows[0].start, ...(r.rows[0].with ?? [])].sort()).toEqual(['Coal', 'Iron ore'])
  })
})
