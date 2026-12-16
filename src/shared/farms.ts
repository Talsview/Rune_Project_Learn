// Modelo de farm (alinhado aos guias de dinheiro da RuneScape Wiki) e seu cálculo.
import { cleanWikiText } from './wikitext'
import { evaluateCells, type Cell } from './formulas/engine'
import { geTax, type Value } from './formulas/functions'
import { FUNCTION_NAMES } from './formulas/functions'
import { sanitizeChain, type ChainSpec } from './chain'

export const FARM_CATEGORIES = [
  'combat',
  'gathering',
  'processing',
  'collecting',
  'skilling',
  'other'
] as const
export type FarmCategory = (typeof FARM_CATEGORIES)[number]
export const CATEGORY_LABELS: Record<FarmCategory, string> = {
  combat: 'Combate',
  gathering: 'Coleta de recursos',
  processing: 'Processamento',
  collecting: 'Coleta',
  skilling: 'Habilidade',
  other: 'Outro'
}

export const INTENSITIES = ['low', 'moderate', 'high'] as const
export type Intensity = (typeof INTENSITIES)[number]
export const INTENSITY_LABELS: Record<Intensity, string> = {
  low: 'Baixa',
  moderate: 'Moderada',
  high: 'Alta'
}

export const RHYTHM_MODES = ['run', 'hour', 'action', 'recurring'] as const
export type RhythmMode = (typeof RHYTHM_MODES)[number]
export const RHYTHM_LABELS: Record<RhythmMode, string> = {
  run: 'Por run',
  hour: 'Por hora',
  action: 'Por ação',
  recurring: 'Recorrente'
}
export const PERIOD_LABELS: Record<RhythmMode, string> = {
  run: 'por run',
  hour: 'por hora',
  action: 'por ação',
  recurring: 'por execução'
}

export interface FarmInput {
  id: string
  name: string
  label: string
  value: string
}

export interface FarmItem {
  id: string
  direction: 'out' | 'in'
  /** Nome do item na RuneScape Wiki (inglês) — usado pelo Mercado e por PRECO(). */
  wikiName: string
  /** Nome em português (exibição). */
  label: string
  /** Nome de variável opcional para usar a quantidade em fórmulas (o preço fica em preco_<nome>). */
  name: string
  qty: string
  price: string
  /** Vendido no Mercado Geral: aplica a taxa de 2% (só para itens produzidos). */
  sold: boolean
  /** Chance por período (vazio = sempre). Ex.: CHANCE(1; 500). */
  chance: string
  note: string
}

export interface FarmXp {
  id: string
  skill: string
  amount: string
}

export interface FarmFormula {
  id: string
  name: string
  label: string
  expr: string
}

export interface Farm {
  id: string
  name: string
  description: string
  category: FarmCategory
  intensity: Intensity
  members: boolean
  requirements: string
  pros: string
  cons: string
  notes: string
  rhythm: {
    mode: RhythmMode
    /** Minutos de uma run (modo run) ou duração da atividade (modo recorrente). */
    minutes: string
    /** Ações por hora (modo por ação). */
    actionsPerHour: string
    /** Intervalo até poder repetir, em minutos (modo recorrente). */
    recurrence: string
  }
  inputs: FarmInput[]
  items: FarmItem[]
  xp: FarmXp[]
  formulas: FarmFormula[]
  origin: 'manual' | 'template' | 'import' | 'wiki' | 'ai'
  wikiPage: string
  /** Farm em cadeia (modo simples). Quando existe, itens e XP são gerados a partir dele. */
  chain?: ChainSpec | null
  createdAt: string
  updatedAt: string
}

/** Configuração do Mercado Geral do RS3: 2% retido na venda; itens abaixo de 50 gp são isentos. */
export const GE_TAX = { rate: 0.02, exemptBelow: 50 }

export const RESERVED_NAMES = new Set([
  'minutos',
  'acoes_por_hora',
  'recorrencia',
  'receita',
  'taxa',
  'custo',
  'drops',
  'lucro',
  'lucro_garantido',
  'lucro_hora',
  'xp_hora',
  'roi',
  'true',
  'false',
  'e',
  'pi'
])

export const NAME_RE = /^[a-z_][a-z0-9_]{0,39}$/

export function newId(): string {
  const c = globalThis.crypto
  if (c && 'randomUUID' in c) return c.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

export function blankFarm(): Farm {
  const now = new Date().toISOString()
  return {
    id: newId(),
    name: 'Novo farm',
    description: '',
    category: 'other',
    intensity: 'moderate',
    members: true,
    requirements: '',
    pros: '',
    cons: '',
    notes: '',
    rhythm: { mode: 'run', minutes: '60', actionsPerHour: '', recurrence: '' },
    inputs: [],
    items: [blankItem('out')],
    xp: [],
    formulas: [],
    origin: 'manual',
    wikiPage: '',
    createdAt: now,
    updatedAt: now
  }
}

export function blankItem(direction: 'out' | 'in'): FarmItem {
  return {
    id: newId(),
    direction,
    wikiName: '',
    label: '',
    name: '',
    qty: '',
    price: '',
    sold: direction === 'out',
    chance: '',
    note: ''
  }
}

// ---------------- cálculo ----------------

export interface FarmResults {
  /** Valores por período (run, hora, ação ou execução). */
  revenue: number
  tax: number
  cost: number
  drops: number
  guaranteed: number
  profit: number
  /** Lucro por hora de jogo. */
  profitPerHour: number
  /** Duração de um período em minutos (null quando não se aplica). */
  periodMinutes: number | null
  roi: number | null
  xpPerHour: number
  xpBySkill: { skill: string; perHour: number }[]
  gpPerXp: number | null
  /** Só recorrentes: lucro máximo por dia. */
  perDay: number | null
  /** Capital para começar (custo de um período). */
  capital: number
}

export interface FarmEvaluation {
  values: Map<string, Value>
  errors: Map<string, string>
  results: FarmResults | null
  /** Quantas células têm erro. */
  errorCount: number
}

export const cellKey = {
  input: (id: string) => `in:${id}`,
  qty: (id: string) => `item:${id}:qty`,
  price: (id: string) => `item:${id}:price`,
  chance: (id: string) => `item:${id}:chance`,
  xp: (id: string) => `xp:${id}`,
  formula: (id: string) => `f:${id}`,
  minutes: 'minutos',
  aph: 'acoes_por_hora',
  recurrence: 'recorrencia'
}

const positive = (v: Value): string | undefined =>
  typeof v === 'number' && v > 0 ? undefined : 'Precisa ser maior que zero.'
const nonNegative = (v: Value): string | undefined =>
  typeof v === 'number' && v >= 0 ? undefined : 'Não pode ser negativo.'
const probability = (v: Value): string | undefined =>
  typeof v === 'number' && v >= 0 && v <= 1
    ? undefined
    : 'A chance precisa ficar entre 0 e 1. Use CHANCE(1; 500).'

/** Preço e limite de compra de um item no Mercado (nome da wiki). */
export type MarketLookup = (wikiName: string) =>
  | {
      price: number
      limit: number | null
      /** Preço para comprar (no modo escolhido). */
      buy?: number
      /** Preço para vender (no modo escolhido). */
      sell?: number
      /** Negociados por dia. */
      volD?: number | null
    }
  | undefined

/** De onde vem o preço de um item: digitado, do Mercado ou nenhum. */
export function priceSource(it: FarmItem, market?: MarketLookup): 'fixed' | 'market' | 'none' {
  if (it.price.trim()) return 'fixed'
  if (it.wikiName.trim() && market?.(it.wikiName.trim())) return 'market'
  return 'none'
}

export function evaluateFarm(farm: Farm, market?: MarketLookup): FarmEvaluation {
  const cells: Cell[] = []
  const mode = farm.rhythm.mode

  if (mode === 'run' || mode === 'recurring')
    cells.push({
      key: cellKey.minutes,
      name: 'minutos',
      label: 'Minutos',
      expr: farm.rhythm.minutes,
      numeric: true,
      check: positive
    })
  if (mode === 'action')
    cells.push({
      key: cellKey.aph,
      name: 'acoes_por_hora',
      label: 'Ações por hora',
      expr: farm.rhythm.actionsPerHour,
      numeric: true,
      check: positive
    })
  if (mode === 'recurring')
    cells.push({
      key: cellKey.recurrence,
      name: 'recorrencia',
      label: 'Recorrência',
      expr: farm.rhythm.recurrence,
      numeric: true,
      check: positive
    })

  for (const i of farm.inputs)
    cells.push({
      key: cellKey.input(i.id),
      name: i.name || undefined,
      label: i.label || i.name || 'Entrada',
      expr: i.value,
      numeric: true,
      emptyAs: 0
    })

  for (const f of farm.formulas)
    cells.push({
      key: cellKey.formula(f.id),
      name: f.name || undefined,
      label: f.label || f.name || 'Fórmula',
      expr: f.expr,
      emptyAs: 0
    })

  const itemLabel = (it: FarmItem) => it.label || it.wikiName || 'item'
  for (const it of farm.items) {
    cells.push({
      key: cellKey.qty(it.id),
      name: it.name || undefined,
      label: `Quantidade de ${itemLabel(it)}`,
      expr: it.qty,
      numeric: true,
      check: nonNegative,
      emptyAs: 0
    })
    cells.push({
      key: cellKey.price(it.id),
      name: it.name ? `preco_${it.name}` : undefined,
      label: `Preço de ${itemLabel(it)}`,
      expr: it.price,
      numeric: true,
      // preço vazio = preço do Mercado (se o item tiver nome da wiki e preço conhecido)
      emptyAs: (() => {
        const m = it.wikiName.trim() ? market?.(it.wikiName.trim()) : undefined
        if (!m) return 0
        return (it.direction === 'in' ? m.buy : m.sell) ?? m.price
      })(),
      check: nonNegative,
      priceOf: it.wikiName ? it.wikiName.toLowerCase() : undefined
    })
    if (it.chance.trim())
      cells.push({
        key: cellKey.chance(it.id),
        label: `Chance de ${itemLabel(it)}`,
        expr: it.chance,
        numeric: true,
        check: probability
      })
  }
  for (const x of farm.xp)
    cells.push({
      key: cellKey.xp(x.id),
      label: `XP de ${x.skill || 'habilidade'}`,
      expr: x.amount,
      numeric: true,
      check: nonNegative,
      emptyAs: 0
    })

  // resultados (podem ser usados em fórmulas: receita, taxa, custo, drops, lucro…)
  const outs = farm.items.filter((i) => i.direction === 'out')
  const ins = farm.items.filter((i) => i.direction === 'in')
  const itemDeps = (list: FarmItem[]) =>
    list.flatMap((i) => [
      cellKey.qty(i.id),
      cellKey.price(i.id),
      ...(i.chance.trim() ? [cellKey.chance(i.id)] : [])
    ])
  const n = (v: Value) => (typeof v === 'number' ? v : 0)
  const guaranteedOuts = outs.filter((i) => !i.chance.trim())
  const chanceOuts = outs.filter((i) => i.chance.trim())

  cells.push({
    key: 'receita',
    name: 'receita',
    label: 'Receita',
    computeDeps: itemDeps(guaranteedOuts),
    compute: (g) =>
      guaranteedOuts.reduce((s, i) => s + n(g(cellKey.qty(i.id))) * n(g(cellKey.price(i.id))), 0)
  })
  cells.push({
    key: 'taxa',
    name: 'taxa',
    label: 'Taxa do Mercado',
    computeDeps: itemDeps(guaranteedOuts),
    compute: (g) =>
      guaranteedOuts
        .filter((i) => i.sold)
        .reduce(
          (s, i) =>
            s + n(g(cellKey.qty(i.id))) * geTax(n(g(cellKey.price(i.id))), GE_TAX.rate, GE_TAX.exemptBelow),
          0
        )
  })
  cells.push({
    key: 'custo',
    name: 'custo',
    label: 'Custo',
    computeDeps: itemDeps(ins),
    compute: (g) =>
      ins.reduce(
        (s, i) =>
          s +
          n(g(cellKey.qty(i.id))) *
            n(g(cellKey.price(i.id))) *
            (i.chance.trim() ? n(g(cellKey.chance(i.id))) : 1),
        0
      )
  })
  cells.push({
    key: 'drops',
    name: 'drops',
    label: 'Drops (média)',
    computeDeps: itemDeps(chanceOuts),
    compute: (g) =>
      chanceOuts.reduce((s, i) => {
        const price = n(g(cellKey.price(i.id)))
        const net = price - (i.sold ? geTax(price, GE_TAX.rate, GE_TAX.exemptBelow) : 0)
        return s + n(g(cellKey.chance(i.id))) * n(g(cellKey.qty(i.id))) * net
      }, 0)
  })
  cells.push({
    key: 'lucro_garantido',
    name: 'lucro_garantido',
    label: 'Lucro garantido',
    computeDeps: ['receita', 'taxa', 'custo'],
    compute: (g) => n(g('receita')) - n(g('taxa')) - n(g('custo'))
  })
  cells.push({
    key: 'lucro',
    name: 'lucro',
    label: 'Lucro',
    computeDeps: ['lucro_garantido', 'drops'],
    compute: (g) => n(g('lucro_garantido')) + n(g('drops'))
  })
  const perHourDeps = mode === 'action' ? [cellKey.aph] : mode === 'hour' ? [] : [cellKey.minutes]
  const toHour = (v: number, g: (k: string) => Value): number =>
    mode === 'hour' ? v : mode === 'action' ? v * n(g(cellKey.aph)) : (v * 60) / n(g(cellKey.minutes))
  cells.push({
    key: 'lucro_hora',
    name: 'lucro_hora',
    label: 'Lucro por hora',
    computeDeps: ['lucro', ...perHourDeps],
    compute: (g) => toHour(n(g('lucro')), g)
  })
  cells.push({
    key: 'xp_hora',
    name: 'xp_hora',
    label: 'XP por hora',
    computeDeps: [...farm.xp.map((x) => cellKey.xp(x.id)), ...perHourDeps],
    compute: (g) =>
      toHour(
        farm.xp.reduce((s, x) => s + n(g(cellKey.xp(x.id))), 0),
        g
      )
  })
  cells.push({
    key: 'roi',
    name: 'roi',
    label: 'ROI',
    computeDeps: ['lucro', 'custo'],
    compute: (g) => (n(g('custo')) > 0 ? n(g('lucro')) / n(g('custo')) : 0)
  })

  const { values, errors } = evaluateCells(cells, {
    taxRate: GE_TAX.rate,
    taxExemptBelow: GE_TAX.exemptBelow,
    externalPrice: (name) => market?.(name)?.price
  })
  const num = (k: string) => {
    const v = values.get(k)
    return typeof v === 'number' ? v : 0
  }

  const coreKeys = ['lucro', 'lucro_hora']
  const results: FarmResults | null = coreKeys.some((k) => errors.has(k))
    ? null
    : {
        revenue: num('receita'),
        tax: num('taxa'),
        cost: num('custo'),
        drops: num('drops'),
        guaranteed: num('lucro_garantido'),
        profit: num('lucro'),
        profitPerHour: num('lucro_hora'),
        periodMinutes:
          mode === 'hour'
            ? 60
            : mode === 'action'
              ? num(cellKey.aph) > 0
                ? 60 / num(cellKey.aph)
                : null
              : num(cellKey.minutes),
        roi: num('custo') > 0 ? num('roi') : null,
        xpPerHour: num('xp_hora'),
        xpBySkill: aggregateXp(farm, values, mode),
        gpPerXp: num('xp_hora') > 0 ? num('lucro_hora') / num('xp_hora') : null,
        perDay:
          mode === 'recurring' && num(cellKey.recurrence) > 0
            ? num('lucro') * Math.floor(1440 / num(cellKey.recurrence))
            : null,
        capital: num('custo')
      }

  const userKeys = cells.filter((c) => !c.compute).map((c) => c.key)
  return { values, errors, results, errorCount: userKeys.filter((k) => errors.has(k)).length }
}

function aggregateXp(
  farm: Farm,
  values: Map<string, Value>,
  mode: RhythmMode
): { skill: string; perHour: number }[] {
  const per = (v: number) => {
    const m = values.get(cellKey.minutes)
    const a = values.get(cellKey.aph)
    if (mode === 'hour') return v
    if (mode === 'action') return typeof a === 'number' ? v * a : 0
    return typeof m === 'number' && m > 0 ? (v * 60) / m : 0
  }
  const map = new Map<string, number>()
  for (const x of farm.xp) {
    const v = values.get(cellKey.xp(x.id))
    if (typeof v !== 'number') continue
    const k = x.skill.trim() || 'Sem habilidade'
    map.set(k, (map.get(k) ?? 0) + per(v))
  }
  return [...map].map(([skill, perHour]) => ({ skill, perHour }))
}

// ---------------- validação e saneamento ----------------

export type FarmProblems = string[]

/** Problemas que impedem salvar (fórmulas com erro NÃO impedem: dá para salvar um rascunho). */
export function validateFarm(f: Farm): FarmProblems {
  const p: string[] = []
  if (!f.name.trim()) p.push('Dê um nome ao farm.')
  if (f.name.length > 80) p.push('O nome do farm pode ter no máximo 80 caracteres.')
  const names = new Map<string, number>()
  const add = (name: string, where: string) => {
    if (!name) return
    if (!NAME_RE.test(name))
      p.push(
        `O nome “${name}” (${where}) só pode ter letras minúsculas sem acento, números e _, e não pode começar com número.`
      )
    else if (RESERVED_NAMES.has(name) || FUNCTION_NAMES.has(name.toUpperCase()))
      p.push(`O nome “${name}” (${where}) é reservado pelo app. Escolha outro.`)
    names.set(name, (names.get(name) ?? 0) + 1)
  }
  f.inputs.forEach((i) => add(i.name, 'entrada'))
  f.formulas.forEach((x) => add(x.name, 'fórmula'))
  f.items.forEach((i) => {
    add(i.name, 'item')
    if (i.name) names.set(`preco_${i.name}`, (names.get(`preco_${i.name}`) ?? 0) + 1)
  })
  for (const [n, c] of names) if (c > 1) p.push(`O nome “${n}” está repetido. Cada nome precisa ser único.`)
  f.inputs.forEach((i) => !i.name && p.push('Toda entrada precisa de um nome.'))
  f.formulas.forEach((x) => !x.name && p.push('Toda fórmula precisa de um nome.'))
  const total = f.inputs.length + f.items.length + f.xp.length + f.formulas.length
  if (total > 300) p.push('Farm grande demais (máximo de 300 linhas).')
  return [...new Set(p)]
}

const str = (v: unknown, max = 2000): string =>
  typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : ''
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T =>
  list.includes(v as T) ? (v as T) : def
const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, 300) : []

/** Converte qualquer objeto (arquivo importado, dado vindo da interface) num Farm bem formado. */
export function sanitizeFarm(raw: unknown, opts: { newId?: boolean } = {}): Farm {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const r = (o.rhythm && typeof o.rhythm === 'object' ? o.rhythm : {}) as Record<string, unknown>
  const now = new Date().toISOString()
  return {
    id: !opts.newId && typeof o.id === 'string' && o.id.length <= 64 && o.id ? o.id : newId(),
    name: cleanWikiText(str(o.name, 80)) || 'Farm sem nome',
    description: str(o.description, 2000),
    category: oneOf(o.category, FARM_CATEGORIES, 'other'),
    intensity: oneOf(o.intensity, INTENSITIES, 'moderate'),
    members: o.members !== false,
    requirements: str(o.requirements, 2000),
    pros: str(o.pros, 2000),
    cons: str(o.cons, 2000),
    notes: str(o.notes, 4000),
    rhythm: {
      mode: oneOf(r.mode, RHYTHM_MODES, 'run'),
      minutes: str(r.minutes, 2000),
      actionsPerHour: str(r.actionsPerHour, 2000),
      recurrence: str(r.recurrence, 2000)
    },
    inputs: arr(o.inputs).map((i) => ({
      id: str(i.id, 64) || newId(),
      name: str(i.name, 40),
      label: str(i.label, 120),
      value: str(i.value)
    })),
    items: arr(o.items).map((i) => ({
      id: str(i.id, 64) || newId(),
      direction: i.direction === 'in' ? 'in' : 'out',
      wikiName: str(i.wikiName, 120),
      label: str(i.label, 120),
      name: str(i.name, 40),
      qty: str(i.qty),
      price: str(i.price),
      sold: i.sold !== false && i.direction !== 'in',
      chance: str(i.chance),
      note: str(i.note, 500)
    })),
    xp: arr(o.xp).map((x) => ({
      id: str(x.id, 64) || newId(),
      skill: str(x.skill, 60),
      amount: str(x.amount)
    })),
    formulas: arr(o.formulas).map((x) => ({
      id: str(x.id, 64) || newId(),
      name: str(x.name, 40),
      label: str(x.label, 120),
      expr: str(x.expr)
    })),
    origin: oneOf(o.origin, ['manual', 'template', 'import', 'wiki', 'ai'] as const, 'manual'),
    wikiPage: str(o.wikiPage, 300),
    chain: sanitizeChain(o.chain),
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : now,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : now
  }
}

// ---------------- arquivo .rplfarm ----------------

export const RPLFARM_FORMAT = 'rplfarm'
export const RPLFARM_VERSION = 1

export function toRplFarm(farm: Farm, appVersion: string): string {
  return JSON.stringify(
    {
      format: RPLFARM_FORMAT,
      version: RPLFARM_VERSION,
      app: `RuneProjectLearn ${appVersion}`,
      exportedAt: new Date().toISOString(),
      farm
    },
    null,
    2
  )
}

export function fromRplFarm(text: string): Farm {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Esse arquivo de farm está danificado e não pode ser aberto.')
  }
  const d = data as Record<string, unknown>
  if (!d || d.format !== RPLFARM_FORMAT)
    throw new Error('Este arquivo não é um farm do RuneProjectLearn (.rplfarm).')
  if (typeof d.version !== 'number' || d.version > RPLFARM_VERSION)
    throw new Error('Este farm foi feito numa versão mais nova do app. Atualize o RuneProjectLearn.')
  const farm = sanitizeFarm(d.farm, { newId: true })
  farm.origin = 'import'
  return farm
}

// ---------------- limite de compra ----------------

export interface LimitWarning {
  itemId: string
  wikiName: string
  /** Limite a cada 4 horas. */
  limit: number
  /** Quanto o farm consome por hora. */
  perHour: number
  /** Quanto o limite permite por hora (limite ÷ 4). */
  allowedPerHour: number
}

/** Itens gastos que, comprados no Mercado, passam do limite de compra (a cada 4 h). */
export function buyLimitWarnings(farm: Farm, ev: FarmEvaluation, market?: MarketLookup): LimitWarning[] {
  if (!market) return []
  const mode = farm.rhythm.mode
  const minutes = ev.values.get(cellKey.minutes)
  const aph = ev.values.get(cellKey.aph)
  const perHour = (q: number): number | null => {
    if (mode === 'hour') return q
    if (mode === 'action') return typeof aph === 'number' ? q * aph : null
    return typeof minutes === 'number' && minutes > 0 ? (q * 60) / minutes : null
  }
  const out: LimitWarning[] = []
  for (const it of farm.items) {
    if (it.direction !== 'in' || !it.wikiName.trim()) continue
    const info = market(it.wikiName.trim())
    if (!info?.limit) continue
    const q = ev.values.get(cellKey.qty(it.id))
    if (typeof q !== 'number') continue
    const ph = perHour(q)
    if (ph === null) continue
    const allowed = info.limit / 4
    if (ph > allowed)
      out.push({
        itemId: it.id,
        wikiName: it.wikiName,
        limit: info.limit,
        perHour: ph,
        allowedPerHour: allowed
      })
  }
  return out
}
