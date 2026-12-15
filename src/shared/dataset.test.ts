import { describe, expect, it } from 'vitest'
import { buildDataset, datasetSummary, toJsonl } from './dataset'
import { parseRecipe, type PriceFn } from './recipes'
import { evaluateGuide } from './skillplan'

const recipe = parseRecipe('Steel arrowheads#1', {
  materials: [{ name: 'Steel bar', quantity: '1' }],
  output: { name: 'Steel arrowheads', quantity: '15' },
  skills: [{ name: 'Smithing', level: 20, experience: 37.5 }],
  ticks: 4
})!
const prices: Record<string, number> = { 'Steel bar': 1600, 'Steel arrowheads': 120, Coal: 200 }
const price: PriceFn = (n) =>
  prices[n] ? { buy: prices[n], sell: prices[n], volD: 100_000, limit: 10_000 } : undefined
const guide = evaluateGuide(
  {
    key: 'g',
    pageName: 'Money making guide/Smelting steel bars',
    version: '',
    activity: 'Smelting steel bars',
    category: 'Skilling',
    intensity: 'High',
    members: false,
    recurring: false,
    value: 900_000,
    json: {
      skill:
        '<span class="mmg-req mmg-skill" data-mmg-skill="smithing" data-mmg-level="30" data-mmg-imp="">30</span>',
      outputs: [{ name: 'Steel bar', qty: 1300, isph: true, pricetype: 'gemw' }],
      inputs: [{ name: 'Coal', qty: 1300, isph: true, pricetype: 'gemw' }]
    }
  },
  price,
  {}
)!

const input = {
  names: [
    ['Steel bar', 'Barra de aço'],
    ['Steel arrowheads', 'Ponta de flecha de aço'],
    ['Coal', 'Carvão mineral'],
    ['Untradeable thing', 'Coisa']
  ] as [string, string][],
  recipes: [recipe],
  guides: [guide],
  price,
  approved: [{ question: 'Monte um farm de lobos', answer: '```rplfarm\n{"name":"Lobos"}\n```' }]
}

describe('dados de treino (wiki em português e inglês)', () => {
  const { train, test } = buildDataset(input, { testShare: 0 })
  const all = [...train, ...test]
  const of = (kind: string, lang: string) => all.filter((e) => e.kind === kind && e.lang === lang)

  it('tem os dois idiomas para nomes, receitas, guias, dados do app e habilidade', () => {
    const sum = datasetSummary(all)
    for (const k of ['nome', 'receita', 'guia', 'dados', 'habilidade'])
      for (const l of ['pt', 'en']) expect(sum[`${k}-${l}`], `${k}-${l}`).toBeGreaterThan(0)
    expect(sum['aprovado-pt']).toBe(1)
  })

  it('nomes vêm da tabela oficial, só de itens do Mercado', () => {
    const pt = of('nome', 'pt').map((e) => e.conversations[2].content)
    expect(pt.some((a) => a.includes('**Steel bar**') && a.includes('Barra de aço'))).toBe(true)
    expect(pt.some((a) => a.includes('Untradeable'))).toBe(false)
  })

  it('receita cita os nomes nos dois idiomas, nível e XP', () => {
    const a = of('receita', 'pt')[0].conversations[2].content
    expect(a).toContain('Ponta de flecha de aço (Steel arrowheads)')
    expect(a).toContain('nível 20 em Metalurgia (Smithing)')
    expect(a).toContain('1× Barra de aço (Steel bar)')
    expect(a).toContain('37,5 XP')
  })

  it('exemplo com os dados do app faz a conta com a taxa', () => {
    const e = of('dados', 'pt')[0]
    expect(e.conversations[0].content).toContain('## Dados do app')
    // 15 pontas × (120 - 2) = 1.770; vender a barra: 1.600 - 32 = 1.568
    expect(e.conversations[2].content).toContain('+202 gp por ação')
  })

  it('guia traz requisitos e lucro da wiki', () => {
    const a = of('guia', 'en')[0].conversations[2].content
    expect(a).toContain('Smithing 30')
    expect(a).toContain('900,000 gp per hour')
  })

  it('separa uma parte para a prova e gera JSONL no formato de conversa', () => {
    const r = buildDataset(input, { testShare: 0.2 })
    expect(r.test.length).toBeGreaterThan(0)
    const line = JSON.parse(toJsonl(r.train).split('\n')[0])
    expect(line.conversations.map((c: { role: string }) => c.role)).toEqual(['system', 'user', 'assistant'])
    // mesma semente, mesmo resultado
    expect(toJsonl(buildDataset(input, { testShare: 0.2 }).train)).toBe(toJsonl(r.train))
  })
})
