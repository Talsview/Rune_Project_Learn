// Farm em cadeia: uma ação gera produtos, e cada produto tem um destino
// (vender, virar XP, processar em outro item ou guardar). É o modo simples do editor de farms:
// o usuário mexe só em números, e o app gera por baixo o farm de fórmulas (compatível com
// Painel, Registros, Assistente e exportação).
import { blankFarm, newId, type Farm, type FarmItem, type MarketLookup } from './farms'
import { netSale, pathTo, type Discovery } from './recipes'
import { RS3_SKILLS } from './assistant'

const skillPt = (en: string): string =>
  RS3_SKILLS.find((s) => s.en.toLowerCase() === en.toLowerCase())?.pt ?? en

export const DESTS = ['sell', 'xp', 'process', 'keep'] as const
export type Dest = (typeof DESTS)[number]
export const DEST_LABELS: Record<Dest, string> = {
  sell: 'Vender',
  xp: 'Virar XP',
  process: 'Processar',
  keep: 'Guardar'
}

export interface ChainExtra {
  id: string
  wikiName: string
  label: string
  /** Quantidade gasta por ação de processamento. */
  qty: number
  /** Preço fixo (vazio = Mercado). */
  price: string
}

export interface ChainStep {
  /** Receita da wiki usada (vazio = digitada pelo usuário). */
  recipeKey: string
  /** Quantas unidades do item entram em uma ação. */
  input: number
  /** Quantas unidades saem de uma ação. */
  output: number
  /** % de acerto (100 = sempre). */
  success: number
  /** Ticks por ação (0,6 s cada). 0 = não conta tempo. */
  ticks: number
  skill: string
  xpPerAction: number
  extras: ChainExtra[]
  /** O item produzido, com o próprio destino. */
  product: ChainNode
}

export interface ChainNode {
  id: string
  wikiName: string
  label: string
  /** Só nos produtos da ação: quantos por ação. */
  qty: number
  /** Só nos produtos da ação: % de chance por ação (100 = sempre). */
  chance: number
  /** Preço fixo (vazio = Mercado). */
  price: string
  dest: Dest
  /** Destino XP: habilidade, XP por unidade e multiplicador (altar, bônus…). */
  xpSkill: string
  xpEach: number
  xpMult: number
  /** Destino processar. */
  step: ChainStep | null
}

export interface ChainCost {
  id: string
  wikiName: string
  label: string
  /** Quantidade gasta por hora. */
  qty: number
  price: string
}

export interface ChainSpec {
  v: 1
  /** O que a pessoa faz (ex.: Matar lobo, Cortar tora de teixo). */
  action: string
  /** Quantas ações por hora. */
  perHour: number
  /** Coleta o item inicial ou compra no Mercado. */
  mode: 'collect' | 'buy'
  /** Item de onde a cadeia partiu (para avisar quando o melhor caminho mudar). */
  startItem: string
  products: ChainNode[]
  costs: ChainCost[]
}

// ---------------- criação ----------------

export function blankNode(p: Partial<ChainNode> = {}): ChainNode {
  return {
    id: newId(),
    wikiName: '',
    label: '',
    qty: 1,
    chance: 100,
    price: '',
    dest: 'sell',
    xpSkill: '',
    xpEach: 0,
    xpMult: 1,
    step: null,
    ...p
  }
}

export function blankChain(): ChainSpec {
  return {
    v: 1,
    action: '',
    perHour: 100,
    mode: 'collect',
    startItem: '',
    products: [blankNode()],
    costs: []
  }
}

/** Cadeia a partir de um caminho descoberto (do item inicial até o nó escolhido). */
export function chainFromPath(
  d: Discovery,
  nodeId: string,
  label: (n: string) => string,
  perHour?: number
): ChainSpec {
  const path = pathTo(d, nodeId)
  const root = blankNode({ wikiName: d.start, label: label(d.start), qty: 1 })
  let cur = root
  for (const n of path.slice(1)) {
    const r = n.recipe!
    const mat = r.materials.find((m) => m.name.toLowerCase() === cur.wikiName.toLowerCase())!
    const next = blankNode({ wikiName: n.item, label: label(n.item) })
    cur.dest = 'process'
    cur.step = {
      recipeKey: r.key,
      input: mat.qty,
      output: r.outputQty,
      success: 100,
      ticks: r.ticks ?? 0,
      skill: r.skills[0]?.name ?? '',
      xpPerAction: r.skills[0]?.xp ?? 0,
      extras: r.materials
        .filter((m) => m !== mat)
        .map((m) => ({ id: newId(), wikiName: m.name, label: label(m.name), qty: m.qty, price: '' })),
      product: next
    }
    cur = next
  }
  const last = path[path.length - 1]
  const seconds = last.seconds ?? 0
  const buy = d.buy
  const rate =
    perHour && perHour > 0
      ? perHour
      : buy && last.rate
        ? Math.floor(last.rate)
        : buy && seconds > 0
          ? Math.floor(3600 / seconds)
          : 100
  return {
    v: 1,
    action: buy ? `Processar ${label(d.start)}` : `Coletar ${label(d.start)}`,
    perHour: rate,
    mode: buy ? 'buy' : 'collect',
    startItem: d.start,
    products: [root],
    costs: buy ? [{ id: newId(), wikiName: d.start, label: label(d.start), qty: rate, price: '' }] : []
  }
}

// ---------------- cálculo ----------------

export interface ChainLine {
  /** Explicação em uma frase ("Pele: 120 × 450 = …"). */
  text: string
  gp: number
}

export interface NodeResult {
  /** Unidades por hora de ação. */
  flow: number
  /** Preço usado (null = sem preço). */
  price: number | null
  /** Destino XP: quanto GP por hora deixa de ganhar por XP (null = sem preço). */
  gpPerXp: number | null
  /** Destino processar: GP a mais (ou a menos) por hora do que vender o item cru. */
  processGain: number | null
  /** Só nos destinos finais: GP por unidade (vender), e XP e gastos do caminho inteiro por unidade final. */
  perUnit: { gp: number; xp: Record<string, number>; extras: number }
}

export interface ChainResult {
  /** Lucro por hora de jogo (inclui o tempo de processamento). */
  gpPerHour: number
  /** Lucro de uma hora de ação (sem o tempo extra). */
  gpPerActionHour: number
  revenue: number
  costs: number
  extraMinutes: number
  xp: { skill: string; perHour: number }[]
  lines: ChainLine[]
  nodes: Map<string, NodeResult>
  missing: string[]
  /** Preço usado em cada gasto (por id). */
  costUnit: Record<string, number>
  /** Mesmo farm vendendo tudo na hora (para comparar). */
  sellAll: number
}

const fmt = (n: number): string => Math.round(n).toLocaleString('pt-BR')
const fmt1 = (n: number): string => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

/** Preço fixo, ou o do Mercado: o de compra para gastos e o de venda para o que se vende. */
function priceOf(
  name: string,
  fixed: string,
  market: MarketLookup | undefined,
  side: 'buy' | 'sell'
): number | null {
  const f = parseFloat(fixed.replace(/\./g, '').replace(',', '.'))
  if (fixed.trim() && Number.isFinite(f)) return f
  const m = name.trim() ? market?.(name.trim()) : undefined
  return m ? ((side === 'buy' ? m.buy : m.sell) ?? m.price) : null
}

export function evaluateChain(
  spec: ChainSpec,
  market?: MarketLookup,
  opts: { sellAll?: boolean } = {}
): ChainResult {
  const lines: ChainLine[] = []
  const nodes = new Map<string, NodeResult>()
  const missing = new Set<string>()
  const xp: Record<string, number> = {}
  let revenue = 0
  let costs = 0
  let extraMinutes = 0
  const name = (n: { label: string; wikiName: string }) => n.label || n.wikiName || 'item'

  /** Calcula um nó com `flow` unidades por hora; devolve o GP gerado pelo destino. */
  type Up = { cost: number; xp: Record<string, number> }
  const terminal = (flow: number, up: Up, ownXp: Record<string, number> = {}) => {
    const xp: Record<string, number> = { ...ownXp }
    if (flow > 0) for (const [k, v] of Object.entries(up.xp)) xp[k] = (xp[k] ?? 0) + v / flow
    return { extras: flow > 0 ? up.cost / flow : 0, xp }
  }
  const walk = (n: ChainNode, flow: number, up: Up = { cost: 0, xp: {} }): number => {
    const price = priceOf(n.wikiName, n.price, market, 'sell')
    if (price === null && n.wikiName) missing.add(n.wikiName)
    const dest: Dest = opts.sellAll && n.dest !== 'keep' ? 'sell' : n.dest
    const res: NodeResult = {
      flow,
      price,
      gpPerXp: null,
      processGain: null,
      perUnit: { gp: 0, xp: {}, extras: 0 }
    }
    nodes.set(n.id, res)
    const rawValue = price !== null ? flow * netSale(price) : null

    if (dest === 'sell') {
      const v = rawValue ?? 0
      revenue += v
      res.perUnit = { gp: price !== null ? netSale(price) : 0, ...terminal(flow, up) }
      if (price !== null)
        lines.push({
          text: `${name(n)}: ${fmt1(flow)} × ${fmt(price)} = ${fmt(flow * price)} − taxa (${fmt(flow * price - v)}) = ${fmt(v)}`,
          gp: v
        })
      return v
    }
    if (dest === 'xp') {
      const each = n.xpEach * (n.xpMult || 1)
      const total = flow * each
      if (n.xpSkill && total > 0) xp[n.xpSkill] = (xp[n.xpSkill] ?? 0) + total
      res.perUnit = { gp: 0, ...terminal(flow, up, n.xpSkill ? { [n.xpSkill]: each } : {}) }
      if (rawValue !== null && total > 0) res.gpPerXp = rawValue / total
      lines.push({
        text: `${name(n)}: vira ${fmt(total)} XP de ${n.xpSkill ? skillPt(n.xpSkill) : '?'}${rawValue !== null ? ` (deixa de vender ${fmt(rawValue)})` : ''}`,
        gp: 0
      })
      return 0
    }
    if (dest === 'keep') {
      res.perUnit = { gp: 0, ...terminal(flow, up) }
      lines.push({ text: `${name(n)}: guardado (${fmt1(flow)} por hora)`, gp: 0 })
      return 0
    }
    // processar
    const s = n.step
    if (!s || !(s.input > 0)) {
      lines.push({ text: `${name(n)}: processamento sem receita`, gp: 0 })
      return 0
    }
    const actions = flow / s.input
    const out = (actions * s.output * Math.min(Math.max(s.success, 0), 100)) / 100
    let extrasCost = 0
    for (const e of s.extras) {
      const p = priceOf(e.wikiName, e.price, market, 'buy')
      if (p === null) {
        if (e.wikiName) missing.add(e.wikiName)
        continue
      }
      const c = actions * e.qty * p
      extrasCost += c
      lines.push({
        text: `${e.label || e.wikiName}: ${fmt1(actions * e.qty)} × ${fmt(p)} = −${fmt(c)}`,
        gp: -c
      })
    }
    costs += extrasCost
    if (s.skill && s.xpPerAction > 0) xp[s.skill] = (xp[s.skill] ?? 0) + actions * s.xpPerAction
    if (!(spec.mode === 'buy')) extraMinutes += (actions * s.ticks * 0.6) / 60
    const stepXp: Record<string, number> = { ...up.xp }
    if (s.skill && s.xpPerAction > 0) stepXp[s.skill] = (stepXp[s.skill] ?? 0) + actions * s.xpPerAction
    const down = walk(s.product, out, { cost: up.cost + extrasCost, xp: stepXp })
    if (rawValue !== null) res.processGain = down - extrasCost - rawValue
    return down - extrasCost
  }

  for (const p of spec.products) {
    const flow = Math.max(spec.perHour, 0) * Math.max(p.qty, 0) * (Math.min(Math.max(p.chance, 0), 100) / 100)
    walk(p, flow)
  }
  const costUnit: Record<string, number> = {}
  for (const c of spec.costs) {
    const p = priceOf(c.wikiName, c.price, market, 'buy')
    if (p !== null) costUnit[c.id] = p
    if (p === null) {
      if (c.wikiName) missing.add(c.wikiName)
      continue
    }
    costs += c.qty * p
    lines.push({
      text: `${c.label || c.wikiName}: ${fmt1(c.qty)} × ${fmt(p)} = −${fmt(c.qty * p)}`,
      gp: -c.qty * p
    })
  }
  const gpPerActionHour = revenue - costs
  const factor = 60 / (60 + extraMinutes)
  const result: ChainResult = {
    gpPerHour: gpPerActionHour * factor,
    gpPerActionHour,
    revenue,
    costs,
    extraMinutes,
    xp: Object.entries(xp)
      .map(([skill, v]) => ({ skill, perHour: v * factor }))
      .sort((a, b) => b.perHour - a.perHour),
    lines,
    nodes,
    missing: [...missing],
    costUnit,
    sellAll: 0
  }
  result.sellAll = opts.sellAll ? result.gpPerHour : evaluateChain(spec, market, { sellAll: true }).gpPerHour
  return result
}

/** Os destinos finais (onde o item sai do farm), com o caminho de rótulos. Usado no registro de sessão. */
export function terminals(spec: ChainSpec): { node: ChainNode; path: string }[] {
  const out: { node: ChainNode; path: string }[] = []
  const walk = (n: ChainNode, path: string[]) => {
    const here = [...path, n.label || n.wikiName]
    if (n.dest === 'process' && n.step) walk(n.step.product, here)
    else out.push({ node: n, path: here.join(' → ') })
  }
  spec.products.forEach((p) => walk(p, []))
  return out
}

// ---------------- conversão para o farm de fórmulas ----------------

const round = (n: number): string => String(Math.round(n * 10000) / 10000).replace('.', ',')

/**
 * Gera o farm de fórmulas equivalente (uma "run" = 1 hora de ação + o tempo de processamento),
 * para o resto do app (Painel, Registros, Assistente, exportação) funcionar igual.
 */
export function compileChain(farm: Farm, spec: ChainSpec, market?: MarketLookup): Farm {
  const r = evaluateChain(spec, market)
  const items: FarmItem[] = []
  const add = (p: Partial<FarmItem> & Pick<FarmItem, 'direction'>) =>
    items.push({
      id: newId(),
      wikiName: '',
      label: '',
      name: '',
      qty: '',
      price: '',
      sold: false,
      chance: '',
      note: '',
      ...p
    })
  const walk = (n: ChainNode) => {
    const flow = r.nodes.get(n.id)?.flow ?? 0
    if (n.dest === 'sell')
      add({
        direction: 'out',
        wikiName: n.wikiName,
        label: n.label,
        qty: round(flow),
        price: n.price,
        sold: true
      })
    else if (n.dest === 'process' && n.step) {
      const actions = flow / (n.step.input || 1)
      for (const e of n.step.extras)
        add({
          direction: 'in',
          wikiName: e.wikiName,
          label: e.label,
          qty: round(actions * e.qty),
          price: e.price
        })
      walk(n.step.product)
    }
  }
  spec.products.forEach(walk)
  for (const c of spec.costs)
    add({ direction: 'in', wikiName: c.wikiName, label: c.label, qty: round(c.qty), price: c.price })
  return {
    ...farm,
    rhythm: { mode: 'run', minutes: round(60 + r.extraMinutes), actionsPerHour: '', recurrence: '' },
    inputs: [],
    formulas: [],
    items,
    xp: r.xp.map((x) => ({
      id: newId(),
      skill: x.skill,
      amount: round((x.perHour * (60 + r.extraMinutes)) / 60)
    })),
    chain: spec
  }
}

export function newChainFarm(spec: ChainSpec, name: string, market?: MarketLookup): Farm {
  return compileChain({ ...blankFarm(), name, category: 'processing', origin: 'manual' }, spec, market)
}

// ---------------- validação de dados vindos de fora ----------------

const n = (v: unknown, def: number, min = 0, max = 1e9): number => {
  const x = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
  return Number.isFinite(x) ? Math.min(Math.max(x, min), max) : def
}
const s = (v: unknown, max = 120): string => (typeof v === 'string' ? v.slice(0, max) : '')
const id = (v: unknown): string => (typeof v === 'string' && v && v.length <= 64 ? v : newId())

function sanitizeNode(raw: unknown, depth: number): ChainNode {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const st = o.step && typeof o.step === 'object' && depth < 8 ? (o.step as Record<string, unknown>) : null
  const dest = DESTS.includes(o.dest as Dest) ? (o.dest as Dest) : 'sell'
  return {
    id: id(o.id),
    wikiName: s(o.wikiName),
    label: s(o.label),
    qty: n(o.qty, 1),
    chance: n(o.chance, 100, 0, 100),
    price: s(o.price, 30),
    dest: dest === 'process' && !st ? 'sell' : dest,
    xpSkill: s(o.xpSkill, 60),
    xpEach: n(o.xpEach, 0),
    xpMult: n(o.xpMult, 1, 0, 100),
    step: st
      ? {
          recipeKey: s(st.recipeKey, 300),
          input: n(st.input, 1, 0.0001),
          output: n(st.output, 1),
          success: n(st.success, 100, 0, 100),
          ticks: n(st.ticks, 0, 0, 10000),
          skill: s(st.skill, 60),
          xpPerAction: n(st.xpPerAction, 0),
          extras: (Array.isArray(st.extras) ? st.extras : []).slice(0, 20).map((e) => {
            const x = (e && typeof e === 'object' ? e : {}) as Record<string, unknown>
            return {
              id: id(x.id),
              wikiName: s(x.wikiName),
              label: s(x.label),
              qty: n(x.qty, 1),
              price: s(x.price, 30)
            }
          }),
          product: sanitizeNode(st.product, depth + 1)
        }
      : null
  }
}

export function sanitizeChain(raw: unknown): ChainSpec | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  return {
    v: 1,
    action: s(o.action),
    perHour: n(o.perHour, 100, 0, 1e7),
    mode: o.mode === 'buy' ? 'buy' : 'collect',
    startItem: s(o.startItem),
    products: (Array.isArray(o.products) ? o.products : []).slice(0, 30).map((p) => sanitizeNode(p, 0)),
    costs: (Array.isArray(o.costs) ? o.costs : []).slice(0, 30).map((c) => {
      const x = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>
      return {
        id: id(x.id),
        wikiName: s(x.wikiName),
        label: s(x.label),
        qty: n(x.qty, 1),
        price: s(x.price, 30)
      }
    })
  }
}

/** Todos os itens (nomes da wiki) usados numa cadeia — para manter os preços atualizados. */
export function chainNames(spec: ChainSpec | null | undefined): string[] {
  if (!spec) return []
  const out: string[] = []
  const walk = (n: ChainNode) => {
    if (n.wikiName) out.push(n.wikiName)
    if (n.step) {
      n.step.extras.forEach((e) => e.wikiName && out.push(e.wikiName))
      walk(n.step.product)
    }
  }
  spec.products.forEach(walk)
  spec.costs.forEach((c) => c.wikiName && out.push(c.wikiName))
  return out
}
