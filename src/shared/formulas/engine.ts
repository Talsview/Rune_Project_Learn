// Calcula um conjunto de células (fórmulas e valores calculados) na ordem certa,
// detectando referência circular e propagando erros com mensagens claras.
import { buildFunctions, FormulaError, type FunctionContext, type Value } from './functions'
import { closest, parseFormula } from './parser'

export interface Cell {
  /** Identificador único da célula. */
  key: string
  /** Nome pelo qual outras fórmulas podem usar o valor (opcional). */
  name?: string
  /** Rótulo para mensagens (ex.: "Quantidade de Iron bar"). */
  label: string
  /** Fórmula digitada pelo usuário… */
  expr?: string
  /** …ou cálculo feito pelo app, com as chaves de que depende. */
  compute?: (get: (key: string) => Value) => Value
  computeDeps?: string[]
  /** Exige número como resultado. */
  numeric?: boolean
  /** Validação extra do resultado (retorna mensagem de erro). */
  check?: (v: Value) => string | undefined
  /** Valor usado quando o campo está vazio (como célula vazia no Excel). Sem isso, vazio é erro. */
  emptyAs?: Value
  /** Item a que pertence a célula de preço (nome da wiki, minúsculas), para PRECO("..."). */
  priceOf?: string
}

export interface EvalOptions {
  taxRate: number
  taxExemptBelow: number
  /** Preço de itens que não estão no farm (ex.: Mercado), para PRECO("..."). */
  externalPrice?: (name: string) => number | undefined
}

export interface EvalResult {
  values: Map<string, Value>
  errors: Map<string, string>
}

function describeEvalError(e: unknown): string {
  if (e instanceof FormulaError) return e.message
  const msg = e instanceof Error ? e.message : String(e)
  if (/Cannot convert .* to a number/i.test(msg))
    return 'Não dá para fazer conta com texto. Confira as aspas.'
  if (/Unexpected type of argument/i.test(msg)) return 'Tem um texto onde devia ter um número nessa conta.'
  if (/Too (few|many) arguments/i.test(msg)) return 'Quantidade de argumentos errada na função.'
  return 'Erro ao calcular: ' + msg
}

export function evaluateCells(cells: Cell[], opts: EvalOptions): EvalResult {
  const values = new Map<string, Value>()
  const errors = new Map<string, string>()
  const byKey = new Map(cells.map((c) => [c.key, c]))
  const keyByName = new Map<string, string>()
  for (const c of cells) if (c.name) keyByName.set(c.name, c.key)
  const priceKeyByItem = new Map<string, string>()
  for (const c of cells) if (c.priceOf) priceKeyByItem.set(c.priceOf, c.key)

  // 1) analisar fórmulas e montar dependências
  const deps = new Map<string, string[]>()
  const parsed = new Map<string, ReturnType<typeof parseFormula>>()
  for (const c of cells) {
    if (c.compute) {
      deps.set(c.key, c.computeDeps ?? [])
      continue
    }
    if (c.emptyAs !== undefined && !(c.expr ?? '').trim()) {
      deps.set(c.key, [])
      continue
    }
    const p = parseFormula(c.expr ?? '')
    parsed.set(c.key, p)
    if (!p.ok) {
      errors.set(c.key, p.error)
      deps.set(c.key, [])
      continue
    }
    const d: string[] = []
    for (const s of p.value.symbols) {
      const k = keyByName.get(s)
      if (!k) {
        const hint = closest(s, [...keyByName.keys()])
        errors.set(c.key, `“${s}” não existe.` + (hint ? ` Você quis dizer “${hint}”?` : ''))
        break
      }
      d.push(k)
    }
    for (const item of p.value.priceRefs) {
      const k = priceKeyByItem.get(item)
      if (k) d.push(k)
    }
    deps.set(c.key, d)
  }

  // 2) ordem de cálculo (busca em profundidade) com detecção de ciclo
  const order: string[] = []
  const state = new Map<string, 1 | 2>() // 1 = visitando, 2 = pronto
  const stack: string[] = []
  const visit = (k: string): void => {
    const s = state.get(k)
    if (s === 2) return
    if (s === 1) {
      const cycle = stack.slice(stack.indexOf(k)).concat(k)
      const names = cycle.map((x) => byKey.get(x)?.name ?? byKey.get(x)?.label ?? x)
      const msg = `Referência circular: ${names.join(' → ')}.`
      for (const x of cycle) if (!errors.has(x)) errors.set(x, msg)
      return
    }
    state.set(k, 1)
    stack.push(k)
    for (const d of deps.get(k) ?? []) if (byKey.has(d)) visit(d)
    stack.pop()
    state.set(k, 2)
    order.push(k)
  }
  for (const c of cells) visit(c.key)

  // 3) calcular
  const ctx: FunctionContext = {
    taxRate: opts.taxRate,
    taxExemptBelow: opts.taxExemptBelow,
    price: (name) => {
      const k = priceKeyByItem.get(name.toLowerCase())
      const v = k ? values.get(k) : undefined
      if (typeof v === 'number') return v
      return opts.externalPrice?.(name)
    }
  }
  const fns = buildFunctions(ctx)
  const scope = new Map<string, unknown>(Object.entries(fns))

  for (const k of order) {
    const c = byKey.get(k)!
    if (errors.has(k)) continue
    const bad = (deps.get(k) ?? []).find((d) => errors.has(d))
    if (bad) {
      const b = byKey.get(bad)
      errors.set(k, `Depende de “${b?.name ?? b?.label ?? bad}”, que tem erro.`)
      continue
    }
    try {
      let v: Value
      if (c.compute) {
        v = c.compute((key) => values.get(key) ?? 0)
      } else if (c.emptyAs !== undefined && !(c.expr ?? '').trim()) {
        v = c.emptyAs
      } else {
        const p = parsed.get(k)
        if (!p || !p.ok) continue
        for (const d of deps.get(k) ?? []) {
          const dc = byKey.get(d)
          if (dc?.name) scope.set(dc.name, values.get(d))
        }
        v = p.value.node.compile().evaluate(scope) as Value
      }
      if (typeof v === 'number') {
        if (Number.isNaN(v))
          throw new FormulaError('Essa conta não deu um número. Confira os valores usados.')
        if (!Number.isFinite(v))
          throw new FormulaError('Essa conta divide por zero. Confira se algum valor está vazio ou zerado.')
      } else if (typeof v !== 'string' && typeof v !== 'boolean') {
        throw new FormulaError('Esse cálculo não deu um número. Confira a fórmula.')
      }
      if (c.numeric && typeof v !== 'number') {
        if (typeof v === 'boolean') v = v ? 1 : 0
        else throw new FormulaError('Este campo precisa de um número, não de um texto.')
      }
      const extra = c.check?.(v)
      if (extra) throw new FormulaError(extra)
      values.set(k, v)
      if (c.name) scope.set(c.name, v)
    } catch (e) {
      errors.set(k, describeEvalError(e))
    }
  }
  return { values, errors }
}
