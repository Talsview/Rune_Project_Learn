import { describe, expect, it } from 'vitest'
import { levelInQuestion, recipeFact, skillLevelFacts, uniqueRecipes } from './facts'
import { parseRecipe } from './recipes'

const r = (key: string, out: string, lvl: number, mats: [string, string][], qty = '1') =>
  parseRecipe(key, {
    materials: mats.map(([name, quantity]) => ({ name, quantity })),
    output: { name: out, quantity: qty },
    skills: [{ name: 'Smithing', level: lvl, experience: 17.5 }],
    ticks: 4
  })!

const steel = r('Steel bar#1', 'Steel bar', 20, [
  ['Iron ore', '1'],
  ['Coal', '1']
])
const nm = (en: string) =>
  ({
    'Steel bar': 'Barra de aço (Steel bar)',
    'Iron ore': 'Minério de ferro (Iron ore)',
    Coal: 'Carvão mineral (Coal)'
  })[en] ?? en

describe('fatos da wiki (mesmo formato no app e no treino)', () => {
  it('receita em uma linha, em português e em inglês', () => {
    expect(recipeFact(steel, nm, 'pt')).toBe(
      '- Receita de Barra de aço (Steel bar): nível 20 em Metalurgia (Smithing); materiais: 1× Minério de ferro (Iron ore), 1× Carvão mineral (Coal); faz 1 por ação; 17,5 XP por ação'
    )
    expect(recipeFact(steel, (x) => x, 'en')).toBe(
      '- Recipe for Steel bar: level 20 Smithing; materials: 1× Iron ore, 1× Coal; makes 1 per action; 17.5 XP per action'
    )
  })

  it('tira receitas repetidas e itens repetidos da lista do nível', () => {
    const dup = r('Steel bar#2', 'Steel bar', 20, [
      ['Iron ore', '1'],
      ['Coal', '1']
    ])
    const sword = r('Bronze sword#1', 'Bronze sword', 4, [['Bronze bar', '1']])
    const sword2 = r('Bronze sword#2', 'Bronze sword', 4, [['Bronze bar', '2']])
    expect(uniqueRecipes([steel, dup, sword])).toHaveLength(2)
    const lines = skillLevelFacts('Smithing', 22, [steel, dup, sword, sword2], (x) => x, 'pt')
    expect(lines).toEqual([
      '- Itens de Metalurgia (Smithing) até o nível 22:',
      '  - Steel bar (nível 20)',
      '  - Bronze sword (nível 4)'
    ])
  })

  it('acha o nível citado junto da habilidade', () => {
    const sk = { pt: 'Metalurgia', en: 'Smithing' }
    expect(levelInQuestion('Tenho Metalurgia 30. O que posso fazer?', sk)).toBe(30)
    expect(levelInQuestion('tenho nível 45 de metalurgia', sk)).toBe(45)
    expect(levelInQuestion('I have 60 Smithing', sk)).toBe(60)
    expect(levelInQuestion('o que fazer com metalurgia?', sk)).toBeNull()
  })
})
