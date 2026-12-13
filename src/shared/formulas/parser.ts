// Tradução das fórmulas em português (estilo Excel) para o math.js, com validação da árvore.
// Segurança: só números, textos, variáveis, operadores e as nossas funções são aceitos.
import { create, all, type MathNode } from 'mathjs'
import { FUNCTION_NAMES } from './functions'

const math = create(all)
const parse = math.parse
// Desliga funções que poderiam executar código arbitrário (recomendação de segurança do math.js).
const blocked = () => {
  throw new Error('Função desativada.')
}
math.import(
  {
    import: blocked,
    createUnit: blocked,
    evaluate: blocked,
    parse: blocked,
    simplify: blocked,
    derivative: blocked,
    compile: blocked,
    resolve: blocked
  },
  { override: true }
)

export interface Parsed {
  node: MathNode
  /** Variáveis usadas pela fórmula. */
  symbols: string[]
  /** Itens citados em PRECO("..."), em minúsculas. */
  priceRefs: string[]
}

export type ParseResult = { ok: true; value: Parsed } | { ok: false; error: string }

const stripAccents = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
export const normalizeFunctionName = (s: string): string => stripAccents(s).toUpperCase().replace(/\./g, '_')

const ALLOWED_OPS = new Set([
  'add',
  'subtract',
  'multiply',
  'divide',
  'pow',
  'unaryMinus',
  'unaryPlus',
  'equal',
  'unequal',
  'smaller',
  'larger',
  'smallerEq',
  'largerEq',
  'and',
  'or',
  'not'
])

/** Converte a sintaxe em português para a do math.js. Textos entre aspas não são alterados. */
export function preprocess(src: string): { code: string; unknownFunctions: string[] } {
  const unknownFunctions: string[] = []
  const text = src.replace(/[“”]/g, '"')
  const parts = text.split(/("(?:[^"\\]|\\.)*")/)
  const code = parts
    .map((part, i) => {
      if (i % 2 === 1) return part // texto entre aspas
      let p = part
      p = p.replace(/<>/g, '!=')
      p = p.replace(/(?<![<>=!])=(?!=)/g, '==')
      p = p.replace(/(\d+(?:[.,]\d+)?)\s*%/g, '($1/100)')
      p = p.replace(/,/g, '.')
      p = p.replace(/;/g, ',')
      p = p.replace(/\b(VERDADEIRO|FALSO)\b(?!\s*\()/gi, (m) =>
        m.toUpperCase() === 'VERDADEIRO' ? 'true' : 'false'
      )
      p = p.replace(/([A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ0-9_.]*)\s*\(/g, (_m, name: string) => {
        const n = normalizeFunctionName(name)
        if (!FUNCTION_NAMES.has(n)) unknownFunctions.push(name)
        return n + '('
      })
      return p
    })
    .join('')
  return { code, unknownFunctions }
}

function translateParseError(msg: string): string {
  const pos = /char (\d+)/.exec(msg)?.[1]
  const where = pos ? ` (perto do caractere ${pos})` : ''
  if (/end of expression/i.test(msg)) return 'A fórmula terminou no meio: falta um valor ou um parêntese.'
  if (/Parenthesis \) expected/i.test(msg)) return 'Falta fechar um parêntese.'
  if (/Unexpected operator/i.test(msg)) return `Operador fora do lugar${where}.`
  if (/Value expected/i.test(msg)) return `Falta um valor${where}.`
  if (/Unexpected type of argument|Unexpected end/i.test(msg)) return `Erro de digitação${where}.`
  return `Erro de digitação${where}.`
}

/** Analisa uma fórmula. Não executa nada. */
export function parseFormula(src: string): ParseResult {
  if (!src || !src.trim()) return { ok: false, error: 'Fórmula vazia.' }
  if (src.length > 2000) return { ok: false, error: 'Fórmula grande demais (máximo 2000 caracteres).' }
  const { code, unknownFunctions } = preprocess(src)
  if (unknownFunctions.length) {
    const name = unknownFunctions[0]
    return { ok: false, error: `A função ${name.toUpperCase()} não existe. Veja a lista em “Funções”.` }
  }
  let node: MathNode
  try {
    node = parse(code)
  } catch (e) {
    return { ok: false, error: translateParseError((e as Error).message) }
  }

  const symbols = new Set<string>()
  const priceRefs: string[] = []
  let problem = ''
  node.traverse((n, _path, parent) => {
    if (problem) return
    switch (n.type) {
      case 'ConstantNode': {
        const v = (n as unknown as { value: unknown }).value
        if (typeof v !== 'number' && typeof v !== 'string' && typeof v !== 'boolean')
          problem = 'Valor não suportado.'
        break
      }
      case 'ParenthesisNode':
        break
      case 'OperatorNode': {
        const fn = (n as unknown as { fn: string }).fn
        if (!ALLOWED_OPS.has(fn)) {
          const op = (n as unknown as { op: string }).op
          problem =
            op === '%' || fn === 'mod'
              ? 'Para resto da divisão use MOD(a; b).'
              : `O operador "${op}" não é aceito.`
        }
        break
      }
      case 'FunctionNode': {
        const fnNode = (n as unknown as { fn: MathNode }).fn
        const name = fnNode.type === 'SymbolNode' ? (fnNode as unknown as { name: string }).name : ''
        if (!FUNCTION_NAMES.has(name)) problem = `A função ${name || '?'} não existe.`
        if (name === 'PRECO') {
          const arg = (n as unknown as { args: MathNode[] }).args[0]
          const v =
            arg && arg.type === 'ConstantNode' ? (arg as unknown as { value: unknown }).value : undefined
          if (typeof v === 'string') priceRefs.push(v.toLowerCase())
          else problem = 'Use PRECO com o nome do item entre aspas, ex.: PRECO("Iron bar").'
        }
        break
      }
      case 'SymbolNode': {
        // o nome da função dentro de um FunctionNode também é um SymbolNode: ignorar
        if (parent && parent.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === n)
          break
        symbols.add((n as unknown as { name: string }).name)
        break
      }
      default:
        problem = 'Esse tipo de expressão não é aceito numa fórmula.'
    }
  })
  if (problem) return { ok: false, error: problem }
  return { ok: true, value: { node, symbols: [...symbols], priceRefs } }
}

/** Distância de edição, para sugerir nomes parecidos. */
export function closest(name: string, options: string[]): string | undefined {
  let best: string | undefined
  let bestD = Infinity
  for (const o of options) {
    const d = lev(name.toLowerCase(), o.toLowerCase())
    if (d < bestD) {
      bestD = d
      best = o
    }
  }
  return bestD <= Math.max(2, Math.floor(name.length / 3)) ? best : undefined
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]
}
