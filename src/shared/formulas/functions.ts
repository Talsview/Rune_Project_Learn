// Funções disponíveis nas fórmulas, no estilo do Excel em português.
// Os nomes são normalizados: maiúsculas, sem acento, "." vira "_" (ARREDONDAR.PARA.CIMA → ARREDONDAR_PARA_CIMA).

export type Value = number | string | boolean

export class FormulaError extends Error {}

const num = (v: Value, fn: string): number => {
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  const n = Number(String(v).replace(',', '.'))
  if (Number.isNaN(n)) throw new FormulaError(`${fn} esperava um número e recebeu o texto "${v}".`)
  return n
}

const flat = (args: Value[]): Value[] => args.flat(Infinity as 1) as Value[]

/** Arredondamento do Excel: metade para longe do zero. */
function round(x: number, digits = 0): number {
  const f = 10 ** digits
  const r = Math.round(Math.abs(x) * f + 1e-9) / f
  return Math.sign(x) * r
}

/** XP total necessária para um nível no RS3 (fórmula clássica até o 120). */
export function xpForLevel(level: number): number {
  let total = 0
  for (let l = 1; l < level; l++) total += Math.floor(l + 300 * 2 ** (l / 7))
  return Math.floor(total / 4)
}

export function levelForXp(xp: number): number {
  let lvl = 1
  while (lvl < 120 && xpForLevel(lvl + 1) <= xp) lvl++
  return lvl
}

export function formatHours(min: number): string {
  if (!Number.isFinite(min) || min <= 0) return '0 min'
  const total = Math.round(min)
  const h = Math.floor(total / 60)
  const m = total % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m} min`
}

export interface FunctionContext {
  /** Preço de um item pelo nome da wiki (inglês). */
  price(name: string): number | undefined
  taxRate: number
  taxExemptBelow: number
}

/** Taxa do Mercado Geral sobre UMA unidade vendida pelo preço dado. */
export function geTax(unitPrice: number, rate: number, exemptBelow: number): number {
  if (!(unitPrice >= exemptBelow)) return 0
  return Math.floor(unitPrice * rate)
}

export interface FunctionDoc {
  name: string
  signature: string
  description: string
  example: string
  group: 'Básicas' | 'Lógicas' | 'Avançadas' | 'Do jogo'
}

/** Documentação mostrada na ajuda de funções. */
export const FUNCTION_DOCS: FunctionDoc[] = [
  {
    group: 'Básicas',
    name: 'SOMA',
    signature: 'SOMA(a; b; …)',
    description: 'Soma todos os valores.',
    example: 'SOMA(ossos; carnes)'
  },
  {
    group: 'Básicas',
    name: 'MÉDIA',
    signature: 'MÉDIA(a; b; …)',
    description: 'Média dos valores.',
    example: 'MÉDIA(10; 20) → 15'
  },
  {
    group: 'Básicas',
    name: 'MÍNIMO',
    signature: 'MÍNIMO(a; b; …) ou MIN',
    description: 'Menor valor.',
    example: 'MÍNIMO(estanho; cobre)'
  },
  {
    group: 'Básicas',
    name: 'MÁXIMO',
    signature: 'MÁXIMO(a; b; …) ou MAX',
    description: 'Maior valor.',
    example: 'MÁXIMO(0; lucro)'
  },
  {
    group: 'Básicas',
    name: 'ARRED',
    signature: 'ARRED(x; casas)',
    description: 'Arredonda (metade para cima, como no Excel).',
    example: 'ARRED(barras * 1,1)'
  },
  {
    group: 'Básicas',
    name: 'ARREDONDAR.PARA.CIMA',
    signature: 'ARREDONDAR.PARA.CIMA(x; casas)',
    description: 'Arredonda sempre para cima.',
    example: 'ARREDONDAR.PARA.CIMA(itens / 28) → viagens ao banco'
  },
  {
    group: 'Básicas',
    name: 'ARREDONDAR.PARA.BAIXO',
    signature: 'ARREDONDAR.PARA.BAIXO(x; casas)',
    description: 'Arredonda sempre para baixo.',
    example: 'ARREDONDAR.PARA.BAIXO(minerio / 2)'
  },
  {
    group: 'Básicas',
    name: 'INT',
    signature: 'INT(x)',
    description: 'Parte inteira (para baixo).',
    example: 'INT(7,9) → 7'
  },
  {
    group: 'Básicas',
    name: 'ABS',
    signature: 'ABS(x)',
    description: 'Valor absoluto.',
    example: 'ABS(-5) → 5'
  },
  {
    group: 'Lógicas',
    name: 'SE',
    signature: 'SE(condição; se_sim; se_não)',
    description: 'Escolhe um valor conforme a condição.',
    example: 'SE(lucro > 0; "Vale"; "Não vale")'
  },
  {
    group: 'Lógicas',
    name: 'E',
    signature: 'E(a; b; …)',
    description: 'Verdadeiro se todas as condições forem verdadeiras.',
    example: 'E(nivel >= 60; vip = 1)'
  },
  {
    group: 'Lógicas',
    name: 'OU',
    signature: 'OU(a; b; …)',
    description: 'Verdadeiro se alguma condição for verdadeira.',
    example: 'OU(a > 0; b > 0)'
  },
  {
    group: 'Lógicas',
    name: 'NÃO',
    signature: 'NÃO(condição)',
    description: 'Inverte a condição.',
    example: 'NÃO(vip = 1)'
  },
  {
    group: 'Avançadas',
    name: 'RAIZ',
    signature: 'RAIZ(x)',
    description: 'Raiz quadrada.',
    example: 'RAIZ(144) → 12'
  },
  {
    group: 'Avançadas',
    name: 'POTÊNCIA',
    signature: 'POTÊNCIA(base; expoente)',
    description: 'Potência (também dá para usar ^).',
    example: 'POTÊNCIA(2; 10) → 1024'
  },
  {
    group: 'Avançadas',
    name: 'LOG',
    signature: 'LOG(x; base)',
    description: 'Logaritmo (base 10 se omitida).',
    example: 'LOG(1000) → 3'
  },
  {
    group: 'Avançadas',
    name: 'EXP',
    signature: 'EXP(x)',
    description: 'e elevado a x.',
    example: 'EXP(1) → 2,718…'
  },
  {
    group: 'Avançadas',
    name: 'MOD',
    signature: 'MOD(a; b)',
    description: 'Resto da divisão.',
    example: 'MOD(10; 3) → 1'
  },
  {
    group: 'Do jogo',
    name: 'PRECO',
    signature: 'PRECO("Nome do item")',
    description: 'Preço de um item deste farm pelo nome da wiki (inglês).',
    example: 'PRECO("Iron ore") * minerio'
  },
  {
    group: 'Do jogo',
    name: 'TAXA',
    signature: 'TAXA(preço)',
    description: 'Taxa de 2% do Mercado Geral sobre uma unidade (isento abaixo de 50 gp).',
    example: 'TAXA(1694) → 33'
  },
  {
    group: 'Do jogo',
    name: 'CHANCE',
    signature: 'CHANCE(a; b)',
    description: 'Chance "a em b" como número.',
    example: 'CHANCE(1; 500) → 0,002'
  },
  {
    group: 'Do jogo',
    name: 'ESPERADO',
    signature: 'ESPERADO(chance; valor)',
    description: 'Valor médio de algo que acontece com essa chance.',
    example: 'ESPERADO(CHANCE(1; 500); 48000000)'
  },
  {
    group: 'Do jogo',
    name: 'XP_NIVEL',
    signature: 'XP_NIVEL(nível)',
    description: 'XP total necessária para chegar ao nível.',
    example: 'XP_NIVEL(99) → 13.034.431'
  },
  {
    group: 'Do jogo',
    name: 'NIVEL_XP',
    signature: 'NIVEL_XP(xp)',
    description: 'Nível correspondente a uma XP total.',
    example: 'NIVEL_XP(1000000) → 73'
  },
  {
    group: 'Do jogo',
    name: 'HORAS',
    signature: 'HORAS(minutos)',
    description: 'Mostra minutos como texto “1h 08min”.',
    example: 'HORAS(minutos)'
  }
]

/** Cria as funções para um contexto de cálculo. */
export function buildFunctions(ctx: FunctionContext): Record<string, (...args: Value[]) => Value> {
  const nums = (args: Value[], fn: string): number[] => flat(args).map((v) => num(v, fn))
  const min = (...a: Value[]) => {
    const n = nums(a, 'MÍNIMO')
    if (!n.length) throw new FormulaError('MÍNIMO precisa de pelo menos um valor.')
    return Math.min(...n)
  }
  const max = (...a: Value[]) => {
    const n = nums(a, 'MÁXIMO')
    if (!n.length) throw new FormulaError('MÁXIMO precisa de pelo menos um valor.')
    return Math.max(...n)
  }
  return {
    SOMA: (...a) => nums(a, 'SOMA').reduce((s, x) => s + x, 0),
    MEDIA: (...a) => {
      const n = nums(a, 'MÉDIA')
      if (!n.length) throw new FormulaError('MÉDIA precisa de pelo menos um valor.')
      return n.reduce((s, x) => s + x, 0) / n.length
    },
    MINIMO: min,
    MIN: min,
    MAXIMO: max,
    MAX: max,
    ARRED: (x, d = 0) => round(num(x, 'ARRED'), num(d, 'ARRED')),
    ARREDONDAR_PARA_CIMA: (x, d = 0) => {
      const f = 10 ** num(d, 'ARREDONDAR.PARA.CIMA')
      const v = num(x, 'ARREDONDAR.PARA.CIMA')
      return (Math.sign(v) * Math.ceil(Math.abs(v) * f - 1e-9)) / f
    },
    ARREDONDAR_PARA_BAIXO: (x, d = 0) => {
      const f = 10 ** num(d, 'ARREDONDAR.PARA.BAIXO')
      const v = num(x, 'ARREDONDAR.PARA.BAIXO')
      return (Math.sign(v) * Math.floor(Math.abs(v) * f + 1e-9)) / f
    },
    INT: (x) => Math.floor(num(x, 'INT')),
    ABS: (x) => Math.abs(num(x, 'ABS')),
    SE: (c, a, b = false) => (c ? a : b),
    E: (...a) => flat(a).every(Boolean),
    OU: (...a) => flat(a).some(Boolean),
    NAO: (x) => !x,
    RAIZ: (x) => {
      const v = num(x, 'RAIZ')
      if (v < 0) throw new FormulaError('RAIZ de número negativo.')
      return Math.sqrt(v)
    },
    POTENCIA: (b, e) => num(b, 'POTÊNCIA') ** num(e, 'POTÊNCIA'),
    LOG: (x, base = 10) => Math.log(num(x, 'LOG')) / Math.log(num(base, 'LOG')),
    EXP: (x) => Math.exp(num(x, 'EXP')),
    MOD: (a, b) => {
      const x = num(a, 'MOD')
      const y = num(b, 'MOD')
      if (y === 0) throw new FormulaError('MOD com divisor zero.')
      return x - y * Math.floor(x / y)
    },
    PRECO: (name) => {
      const p = ctx.price(String(name))
      if (p === undefined)
        throw new FormulaError(`Não há preço para "${name}". Adicione esse item ao farm ou confira o nome.`)
      return p
    },
    TAXA: (p) => geTax(num(p, 'TAXA'), ctx.taxRate, ctx.taxExemptBelow),
    CHANCE: (a, b) => {
      const d = num(b, 'CHANCE')
      if (d === 0) throw new FormulaError('CHANCE com zero no "em quantos".')
      return num(a, 'CHANCE') / d
    },
    ESPERADO: (c, v) => num(c, 'ESPERADO') * num(v, 'ESPERADO'),
    XP_NIVEL: (n) => xpForLevel(Math.floor(num(n, 'XP_NIVEL'))),
    NIVEL_XP: (x) => levelForXp(num(x, 'NIVEL_XP')),
    HORAS: (m) => formatHours(num(m, 'HORAS'))
  }
}

/** Nomes internos de todas as funções (para validação e para impedir variáveis com esses nomes). */
export const FUNCTION_NAMES = new Set(
  Object.keys(buildFunctions({ price: () => 0, taxRate: 0, taxExemptBelow: 0 }))
)
