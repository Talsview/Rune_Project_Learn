import { describe, expect, it } from 'vitest'
import { evaluateCells, type Cell } from './engine'
import { parseFormula, preprocess } from './parser'
import { xpForLevel, levelForXp, geTax } from './functions'

const opts = { taxRate: 0.02, taxExemptBelow: 50 }
const run = (cells: Cell[]) => evaluateCells(cells, opts)
const v = (name: string, expr: string): Cell => ({ key: name, name, label: name, expr })

describe('preprocess (português → math.js)', () => {
  it('vírgula decimal e ponto e vírgula', () =>
    expect(preprocess('MÍNIMO(1,5; 2)').code).toBe('MINIMO(1.5, 2)'))
  it('comparações do Excel', () => expect(preprocess('a = b <> c >= d').code).toBe('a == b != c >= d'))
  it('porcentagem', () => expect(preprocess('10%').code).toBe('(10/100)'))
  it('não mexe em textos', () => expect(preprocess('SE(a; "1,5; x"; 2)').code).toBe('SE(a, "1,5; x", 2)'))
  it('funções com pontos e acentos', () =>
    expect(preprocess('arredondar.para.cima(x)').code).toBe('ARREDONDAR_PARA_CIMA(x)'))
})

describe('parseFormula', () => {
  it('rejeita função inexistente', () => {
    const r = parseFormula('SOMAR(1; 2)')
    expect(r.ok).toBe(false)
  })
  it('rejeita atribuição e acesso a propriedades', () => {
    expect(parseFormula('a.b').ok).toBe(false)
    expect(parseFormula('[1, 2]').ok).toBe(false)
  })
  it('explica parêntese faltando', () => {
    const r = parseFormula('SOMA(1; 2')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/parêntese/)
  })
})

describe('evaluateCells', () => {
  it('calcula em ordem, independente da posição', () => {
    const r = run([v('c', 'a + b'), v('a', '2'), v('b', 'a * 3')])
    expect(r.values.get('c')).toBe(8)
  })
  it('detecta referência circular', () => {
    const r = run([v('a', 'b + 1'), v('b', 'a + 1')])
    expect(r.errors.get('a')).toMatch(/circular/)
  })
  it('sugere nome parecido', () => {
    const r = run([v('preco_barra', '10'), v('x', 'preco_barr * 2')])
    expect(r.errors.get('x')).toMatch(/preco_barra/)
  })
  it('propaga erro de dependência', () => {
    const r = run([v('a', '1 / 0'), v('b', 'a + 1')])
    expect(r.errors.get('a')).toMatch(/zero/)
    expect(r.errors.get('b')).toMatch(/Depende/)
  })
  it('SE com texto e comparação', () => {
    const r = run([v('lucro', '100'), v('d', 'SE(lucro > 50; "Vale"; "Não")')])
    expect(r.values.get('d')).toBe('Vale')
  })
  it('funções do Excel', () => {
    const r = run([
      v('a', 'ARRED(2,5)'),
      v('b', 'ARRED(-2,5)'),
      v('c', 'MÉDIA(1; 2; 3)'),
      v('d', 'MOD(-1; 3)'),
      v('e1', 'CHANCE(1; 500) * 48000000')
    ])
    expect(r.values.get('a')).toBe(3)
    expect(r.values.get('b')).toBe(-3)
    expect(r.values.get('c')).toBe(2)
    expect(r.values.get('d')).toBe(2)
    expect(r.values.get('e1')).toBe(96000)
  })
  it('campo numérico recusa texto', () => {
    const r = run([{ key: 'q', label: 'Quantidade', expr: '"abc"', numeric: true }])
    expect(r.errors.get('q')).toMatch(/número/)
  })
})

describe('funções do jogo', () => {
  it('XP por nível (RS3)', () => {
    expect(xpForLevel(2)).toBe(83)
    expect(xpForLevel(99)).toBe(13_034_431)
    expect(levelForXp(13_034_431)).toBe(99)
  })
  it('taxa do Mercado', () => {
    expect(geTax(4992, 0.02, 50)).toBe(99)
    expect(geTax(14, 0.02, 50)).toBe(0)
  })
})
