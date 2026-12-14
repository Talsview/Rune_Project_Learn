// Receitas da RuneScape Wiki (bucket 'recipe') e a descoberta de caminhos:
// "tenho o item X — em que ele pode virar e quanto rende parar em cada etapa?".
// Tudo aqui é puro: recebe as receitas e uma função de preço.
import { geTax } from './formulas/functions'
import { GE_TAX } from './farms'

export interface RecipeMaterial {
  name: string
  qty: number
}

export interface Recipe {
  key: string
  output: string
  outputQty: number
  materials: RecipeMaterial[]
  skills: { name: string; level: number; xp: number }[]
  /** Ticks de jogo por ação (1 tick = 0,6 s). */
  ticks: number | null
  members: boolean
  method: string
}

/** Quantidade da wiki: "15", "1-3" (média), "1,000". */
export function parseQty(v: unknown): number {
  const s = String(v ?? '')
    .replace(/,/g, '')
    .trim()
  const range = /^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/.exec(s)
  if (range) return (Number(range[1]) + Number(range[2])) / 2
  const n = parseFloat(s)
  return Number.isFinite(n) && n > 0 ? n : 1
}

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

type Raw = Record<string, unknown>

/** Converte uma linha do bucket 'recipe' (production_json) numa receita. Devolve null se faltar o essencial. */
export function parseRecipe(key: string, json: unknown): Recipe | null {
  const j = (json && typeof json === 'object' ? json : {}) as Raw
  const outs = Array.isArray(j.outputs) ? (j.outputs as Raw[]) : j.output ? [j.output as Raw] : []
  const out = outs[0]
  const outName = String(out?.page ?? out?.name ?? '').trim()
  if (!outName) return null
  const materials: RecipeMaterial[] = (Array.isArray(j.materials) ? (j.materials as Raw[]) : [])
    .map((m) => ({ name: String(m.page ?? m.name ?? '').trim(), qty: parseQty(m.quantity) }))
    .filter((m) => m.name && m.name.toLowerCase() !== outName.toLowerCase())
  if (!materials.length) return null
  const skills = (Array.isArray(j.skills) ? (j.skills as Raw[]) : [])
    .map((s) => ({ name: String(s.name ?? '').trim(), level: num(s.level), xp: num(s.experience) }))
    .filter((s) => s.name)
  const ticks = num(j.ticks)
  return {
    key,
    output: outName,
    outputQty: parseQty(out?.quantity),
    materials,
    skills,
    ticks: ticks > 0 ? ticks : null,
    members: j.members === true || /^yes$/i.test(String(j.members ?? '')),
    method: String(j.method ?? '').trim()
  }
}

// ---------------- descoberta ----------------

/** Preço de um item para a descoberta (já no modo escolhido: Rápido ou Paciente). */
export interface MarketInfo {
  /** Quanto custa comprar. */
  buy: number
  /** Quanto se recebe vendendo (antes da taxa). */
  sell: number
  /** Negociados por dia (últimas 24 h; null = sem dados de venda). */
  volD: number | null
  /** Limite de compra a cada 4 horas (null = desconhecido). */
  limit: number | null
}
export type PriceFn = (name: string) => MarketInfo | undefined

/** Preço líquido de venda (já sem a taxa do Mercado). */
export const netSale = (price: number): number => price - geTax(price, GE_TAX.rate, GE_TAX.exemptBelow)

/** O que segura quantas unidades por hora dá para fazer. */
export type Limiter = 'recipe' | 'limit' | 'market' | 'gather' | 'unknown'

export interface PathNode {
  id: string
  parentId: string | null
  depth: number
  item: string
  /** Unidades deste item obtidas a partir de 1 unidade do item inicial. */
  units: number
  recipe: Recipe | null
  /** Materiais extras gastos nesta etapa (por 1 unidade do item inicial). */
  extras: { name: string; qty: number; price: number | null; limit: number | null }[]
  /** Preço de venda do item (antes da taxa; null = sem preço). */
  price: number | null
  /** Negociados por dia. */
  volD: number | null
  /** Quanto rende vender aqui (unidades × preço líquido). */
  saleValue: number | null
  /** Gastos acumulados com extras até aqui (null = algum extra sem preço). */
  extrasCost: number | null
  /** Lucro por 1 unidade do item inicial se parar aqui (já descontada a compra, no modo "compro"). */
  profit: number | null
  /** XP acumulado por habilidade. */
  xp: Record<string, number>
  /** Segundos acumulados de processamento por unidade do item inicial (null = tempo desconhecido). */
  seconds: number | null
  /** Níveis exigidos no caminho. */
  levels: Record<string, number>
  members: boolean
  /** Unidades do item inicial por hora (o menor dos limitadores). */
  rate: number | null
  limiter: Limiter
  /** Lucro por hora. */
  gpPerHour: number | null
  /** O mercado negocia por dia pelo menos o que você faria em 1 hora. */
  liquid: boolean
  /** Exige nível acima do seu. */
  locked: boolean
  children: string[]
}

export interface Discovery {
  start: string
  buy: boolean
  startPrice: number | null
  /** Limite de compra do item inicial (a cada 4 h). */
  startLimit?: number | null
  nodes: Map<string, PathNode>
  rootId: string
}

export interface DiscoverOptions {
  buy?: boolean
  maxDepth?: number
  maxNodes?: number
  maxChildren?: number
  /** Níveis do jogador por habilidade (nome em inglês, minúsculo). Ausente = não informado. */
  levels?: Record<string, number>
  /** Só receitas desta habilidade (nome em inglês). */
  skill?: string
  /** Unidades do item inicial que a pessoa coleta por hora (modo "coleto"). */
  gatherRate?: number
  /** Conta grátis: ignora receitas só para membros. */
  freeOnly?: boolean
}

export function indexRecipes(recipes: Recipe[]): Map<string, Recipe[]> {
  const byMaterial = new Map<string, Recipe[]>()
  for (const r of recipes)
    for (const m of r.materials) {
      const k = m.name.toLowerCase()
      const list = byMaterial.get(k) ?? []
      list.push(r)
      byMaterial.set(k, list)
    }
  return byMaterial
}

const startLimit = (d: Discovery): number | null => d.startLimit ?? null

const totalXp = (xp: Record<string, number>): number => Object.values(xp).reduce((a, b) => a + b, 0)

/**
 * Monta a árvore de caminhos a partir de um item. Valores por 1 unidade do item inicial.
 * Quantas por hora = o menor entre o tempo das receitas, o limite de compra dos materiais,
 * o que o mercado compra do produto por hora e (no modo "coleto") quanto a pessoa coleta.
 */
export function discover(
  start: string,
  byMaterial: Map<string, Recipe[]>,
  price: PriceFn,
  opts: DiscoverOptions = {}
): Discovery {
  const maxDepth = opts.maxDepth ?? 4
  const maxNodes = opts.maxNodes ?? 120
  const maxChildren = opts.maxChildren ?? 14
  const buy = !!opts.buy
  const sm = price(start)
  const startPrice = sm ? (buy ? sm.buy : sm.sell) : null
  const purchase = buy ? (sm?.buy ?? NaN) : 0
  const skill = opts.skill?.toLowerCase()
  const nodes = new Map<string, PathNode>()
  let seq = 0

  const finish = (
    p: Omit<
      PathNode,
      'id' | 'saleValue' | 'profit' | 'children' | 'rate' | 'limiter' | 'gpPerHour' | 'liquid' | 'locked'
    >,
    bought: { qty: number; limit: number | null }[]
  ): PathNode => {
    const saleValue = p.price !== null ? p.units * netSale(p.price) : null
    const profit =
      saleValue !== null && p.extrasCost !== null && Number.isFinite(purchase)
        ? saleValue - p.extrasCost - purchase
        : null
    // limitadores (em unidades do item inicial por hora)
    const caps: [Limiter, number][] = []
    if (p.seconds !== null && p.seconds > 0) caps.push(['recipe', 3600 / p.seconds])
    for (const b of bought) if (b.limit && b.qty > 0) caps.push(['limit', b.limit / 4 / b.qty])
    if (!buy && opts.gatherRate && opts.gatherRate > 0) caps.push(['gather', opts.gatherRate])
    const production = caps.length ? Math.min(...caps.map((c) => c[1])) : null
    // o mercado: em média, o que se negocia em 1 hora (dia ÷ 24)
    if (p.volD !== null && p.units > 0) caps.push(['market', p.volD / 24 / p.units])
    let rate: number | null = null
    let limiter: Limiter = 'unknown'
    for (const [k, v] of caps)
      if (rate === null || v < rate) {
        rate = v
        limiter = k
      }
    // sem tempo de receita (ex.: só vender o item), a hora depende da coleta: fica sem GP/h
    if (p.depth > 0 && (p.seconds === null || p.seconds <= 0) && limiter !== 'limit') rate = null
    if (p.depth === 0 && !(opts.gatherRate && !buy)) rate = null
    // liquidez: o mercado negocia por dia pelo menos o que você faria em 1 hora; sem dados de venda = não recomenda
    const liquid = p.volD !== null && p.volD > 0 && (production === null || p.volD >= p.units * production)
    const locked =
      !!opts.levels &&
      Object.entries(p.levels).some(([s, lv]) => {
        const have = opts.levels![s.toLowerCase()]
        return have !== undefined && have < lv
      })
    const node: PathNode = {
      ...p,
      id: `n${seq++}`,
      saleValue,
      profit,
      rate,
      limiter: rate === null ? 'unknown' : limiter,
      gpPerHour: profit !== null && rate !== null ? profit * rate : null,
      liquid,
      locked,
      children: []
    }
    nodes.set(node.id, node)
    return node
  }

  const root = finish(
    {
      parentId: null,
      depth: 0,
      item: start,
      units: 1,
      recipe: null,
      extras: [],
      price: sm?.sell ?? null,
      volD: sm?.volD ?? null,
      extrasCost: 0,
      xp: {},
      seconds: 0,
      levels: {},
      members: false
    },
    buy ? [{ qty: 1, limit: sm?.limit ?? null }] : []
  )

  const queue: PathNode[] = [root]
  while (queue.length && nodes.size < maxNodes) {
    const cur = queue.shift()!
    if (cur.depth >= maxDepth) continue
    const seenOnPath = new Set<string>()
    const boughtOnPath: { qty: number; limit: number | null }[] = buy
      ? [{ qty: 1, limit: sm?.limit ?? null }]
      : []
    for (let p: PathNode | undefined = cur; p; p = p.parentId ? nodes.get(p.parentId) : undefined) {
      seenOnPath.add(p.item.toLowerCase())
      p.extras.forEach((e) => boughtOnPath.push({ qty: e.qty, limit: e.limit }))
    }

    const best = new Map<string, PathNode>()
    for (const r of byMaterial.get(cur.item.toLowerCase()) ?? []) {
      if (skill && (r.skills[0]?.name ?? '').toLowerCase() !== skill) continue
      if (opts.freeOnly && r.members) continue
      if (seenOnPath.has(r.output.toLowerCase())) continue
      const mat = r.materials.find((m) => m.name.toLowerCase() === cur.item.toLowerCase())
      if (!mat) continue
      const actions = cur.units / mat.qty
      const extras = r.materials
        .filter((m) => m !== mat)
        .map((m) => {
          const mi = price(m.name)
          return { name: m.name, qty: m.qty * actions, price: mi?.buy ?? null, limit: mi?.limit ?? null }
        })
      const stepCost = extras.some((e) => e.price === null)
        ? null
        : extras.reduce((s, e) => s + e.qty * (e.price as number), 0)
      const xp = { ...cur.xp }
      const levels = { ...cur.levels }
      for (const s of r.skills) {
        xp[s.name] = (xp[s.name] ?? 0) + s.xp * actions
        levels[s.name] = Math.max(levels[s.name] ?? 0, s.level)
      }
      const out = price(r.output)
      // o nó é criado provisoriamente só para comparar; os definitivos entram depois
      const draft = {
        parentId: cur.id,
        depth: cur.depth + 1,
        item: r.output,
        units: r.outputQty * actions,
        recipe: r,
        extras,
        price: out?.sell ?? null,
        volD: out?.volD ?? null,
        extrasCost: cur.extrasCost === null || stepCost === null ? null : cur.extrasCost + stepCost,
        xp,
        seconds: cur.seconds === null || r.ticks === null ? null : cur.seconds + r.ticks * 0.6 * actions,
        levels,
        members: cur.members || r.members
      }
      const key = r.output.toLowerCase()
      const score = (n: { price: number | null; extrasCost: number | null; units: number }) =>
        n.price !== null && n.extrasCost !== null ? n.units * netSale(n.price) - n.extrasCost : -Infinity
      const prev = best.get(key)
      if (!prev || score(draft) > score(prev)) best.set(key, draft as unknown as PathNode)
    }
    const options = [...best.values()].map((d) =>
      finish(d as never, [...boughtOnPath, ...d.extras.map((e) => ({ qty: e.qty, limit: e.limit }))])
    )
    // fica com os melhores (por GP/h, depois por unidade); os outros saem da árvore
    options.sort(
      (a, b) =>
        (b.gpPerHour ?? -Infinity) - (a.gpPerHour ?? -Infinity) ||
        (b.profit ?? -Infinity) - (a.profit ?? -Infinity)
    )
    const room = Math.max(0, maxNodes - (nodes.size - options.length))
    const keep = options.slice(0, Math.min(maxChildren, room))
    for (const o of options) if (!keep.includes(o)) nodes.delete(o.id)
    for (const n of keep) {
      cur.children.push(n.id)
      queue.push(n)
    }
  }
  return { start, buy, startPrice, startLimit: sm?.limit ?? null, nodes, rootId: root.id }
}

export function pathTo(d: Discovery, id: string): PathNode[] {
  const out: PathNode[] = []
  for (let n = d.nodes.get(id); n; n = n.parentId ? d.nodes.get(n.parentId) : undefined) out.unshift(n)
  return out
}

/** Bom para recomendar: dá lucro, vende, você tem nível. */
export const recommendable = (n: PathNode): boolean =>
  !n.locked && n.liquid && n.profit !== null && n.profit > 0

/** O melhor caminho: maior lucro por hora entre os recomendáveis (sem GP/h, o maior lucro por unidade). */
export function bestNode(d: Discovery): PathNode | null {
  const all = [...d.nodes.values()].filter((n) => n.id !== d.rootId)
  const ok = all.filter(recommendable)
  const byHour = ok.filter((n) => n.gpPerHour !== null).sort((a, b) => b.gpPerHour! - a.gpPerHour!)
  if (byHour[0]) return byHour[0]
  const byUnit = ok.sort((a, b) => b.profit! - a.profit!)
  if (byUnit[0]) return byUnit[0]
  const root = d.nodes.get(d.rootId)!
  return root.profit !== null ? root : null
}

/** Todas as opções, da melhor para a pior, com o motivo de cada uma estar fora (se estiver). */
export function rankOptions(d: Discovery): (PathNode & { group: 'ok' | 'illiquid' | 'locked' | 'loss' })[] {
  return [...d.nodes.values()]
    .filter((n) => n.id !== d.rootId)
    .map((n) => ({
      ...n,
      group: (n.locked
        ? 'locked'
        : n.profit === null || n.profit <= 0
          ? 'loss'
          : !n.liquid
            ? 'illiquid'
            : 'ok') as 'ok' | 'illiquid' | 'locked' | 'loss'
    }))
    .sort((a, b) => {
      const g = { ok: 0, illiquid: 1, locked: 2, loss: 3 }
      return (
        g[a.group] - g[b.group] ||
        (b.gpPerHour ?? -Infinity) - (a.gpPerHour ?? -Infinity) ||
        (b.profit ?? -Infinity) - (a.profit ?? -Infinity)
      )
    })
}

export const LIMITER_LABELS: Record<Limiter, string> = {
  recipe: 'tempo da receita',
  limit: 'limite de compra',
  market: 'o que o mercado compra',
  gather: 'sua coleta',
  unknown: 'tempo desconhecido'
}

export interface Verdict {
  kind: 'good' | 'bad' | 'warn'
  title: string
  text: string
  nodeId: string
}

const fmt = (n: number): string => Math.round(n).toLocaleString('pt-BR')
const short = (n: number): string =>
  Math.abs(n) >= 1e6
    ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + 'M'
    : Math.abs(n) >= 1e4
      ? (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'K'
      : fmt(n)

/** Avisos em linguagem simples. `label` converte o nome da wiki para o nome exibido. */
export function verdicts(d: Discovery, label: (name: string) => string = (s) => s): Verdict[] {
  const out: Verdict[] = []
  const root = d.nodes.get(d.rootId)!
  const best = bestNode(d)
  const start = label(d.start)
  if (!best) return out

  if (best.id === root.id) {
    out.push({
      kind: 'good',
      title: `Melhor vender ${start} direto`,
      text: d.buy
        ? 'Com os preços de agora, nenhum processamento que você pode fazer dá lucro e vende bem.'
        : `Com os preços de agora, nenhuma transformação que você pode fazer rende mais e vende bem.`,
      nodeId: root.id
    })
    return out
  }

  const perHour =
    best.gpPerHour !== null
      ? ` Fazendo ${fmt(best.rate!)} por hora (${LIMITER_LABELS[best.limiter]}): ${short(best.gpPerHour)} gp/h.`
      : ''
  out.push({
    kind: 'good',
    title: `Vale a pena: ${label(best.item)}`,
    text: `${best.profit! >= 0 ? '+' : ''}${fmt(best.profit!)} por ${start}.${perHour}`,
    nodeId: best.id
  })

  // o mais caro (maior lucro por unidade) nem sempre é o melhor por hora
  const ranked = rankOptions(d)
  const topUnit = ranked
    .filter((n) => !n.locked && n.profit !== null)
    .sort((a, b) => b.profit! - a.profit!)[0]
  if (topUnit && topUnit.id !== best.id && topUnit.profit! > best.profit! && best.gpPerHour !== null) {
    const why = !topUnit.liquid
      ? topUnit.volD === null
        ? 'não tem dados de venda (quase ninguém negocia)'
        : `quase ninguém compra (${fmt(topUnit.volD)} negociados por dia)`
      : topUnit.gpPerHour !== null
        ? `rende só ${short(topUnit.gpPerHour)} gp/h (${LIMITER_LABELS[topUnit.limiter]})`
        : 'é lento'
    out.push({
      kind: 'warn',
      title: 'O mais caro não é o melhor',
      text: `${label(topUnit.item)} dá +${fmt(topUnit.profit!)} por ${start}, mas ${why}.`,
      nodeId: topUnit.id
    })
  }

  // liquidez e limite de compra do melhor
  if (best.volD !== null && best.rate !== null && best.volD > 0) {
    const make = best.units * best.rate
    const share = make / best.volD
    out.push(
      share <= 0.25
        ? {
            kind: 'good',
            title: 'Vende bem',
            text: `O mercado negocia ~${fmt(best.volD)} por dia. Em 1 hora você faria ${fmt(make)} (${Math.round(share * 100)}% do dia).`,
            nodeId: best.id
          }
        : {
            kind: 'warn',
            title: 'Você seria boa parte do mercado',
            text: `Em 1 hora você faria ${fmt(make)}, ${Math.round(share * 100)}% do que se negocia num dia inteiro (~${fmt(best.volD)}). Venda aos poucos para não derrubar o preço.`,
            nodeId: best.id
          }
    )
  }
  if (best.limiter === 'limit') {
    // o material cujo limite (a cada 4 h) segura mais
    const bought = [
      ...(d.buy ? [{ name: d.start, qty: 1, limit: startLimit(d) }] : []),
      ...pathTo(d, best.id).flatMap((n) => n.extras)
    ].filter((b) => b.limit && b.qty > 0)
    const tight = bought.sort((a, b) => a.limit! / 4 / a.qty - b.limit! / 4 / b.qty)[0]
    if (tight)
      out.push({
        kind: 'warn',
        title: 'Limite de compra',
        text: `${label(tight.name)} só pode ser comprado ${fmt(tight.limit!)} vezes a cada 4 horas: isso segura você em ${fmt(best.rate!)} por hora.`,
        nodeId: best.id
      })
  }

  // não parar no meio do caminho do melhor
  if (!d.buy)
    for (const n of pathTo(d, best.id).slice(1, -1))
      if (n.profit !== null && root.profit !== null && n.profit < root.profit) {
        out.push({
          kind: 'warn',
          title: `Não pare em ${label(n.item)}`,
          text: `Parar aí rende ${fmt(n.profit)}, menos do que vender ${start} (${fmt(root.profit)}). Vá até o fim.`,
          nodeId: n.id
        })
        break
      }

  // um caminho que perde para parar antes (às vezes só compensa pelo XP)
  const bad = ranked
    .filter((n) => n.parentId && !n.locked && n.profit !== null)
    .map((n) => ({ n, parent: d.nodes.get(n.parentId!)! }))
    .filter(({ n, parent }) => parent.profit !== null && n.profit! < parent.profit && n.children.length === 0)
    .sort((a, b) => totalXp(b.n.xp) - totalXp(a.n.xp))[0]
  if (bad) {
    const xpGain = totalXp(bad.n.xp) - totalXp(best.xp)
    out.push({
      kind: 'bad',
      title: `Não vale: ${label(bad.n.item)}`,
      text:
        `Rende ${fmt(bad.parent.profit! - bad.n.profit!)} a menos por ${start} do que parar em ${label(bad.parent.item)}.` +
        (xpGain > 0 ? ` Só compensa pelo XP: +${fmt(xpGain)} XP por ${start}.` : ''),
      nodeId: bad.n.id
    })
  }
  return out
}

// ---------------- por habilidade ----------------

export interface SkillPick {
  /** Habilidade (nome em inglês). */
  skill: string
  /** Item base (de onde parte). */
  start: string
  /** Outros materiais que levam ao mesmo produto pela mesma receita (ex.: Iron ore e Coal → Steel bar). */
  with?: string[]
  /** Itens do caminho (do item base ao produto). */
  steps: string[]
  profit: number | null
  gpPerHour: number | null
  rate: number | null
  limiter: Limiter
  volD: number | null
  /** Maior nível exigido na habilidade. */
  level: number
  group: 'ok' | 'illiquid' | 'locked'
}

export interface SkillRecommendations {
  skill: string
  /** Nível do jogador (null = não informado no perfil). */
  level: number | null
  rows: SkillPick[]
  illiquid: SkillPick[]
  locked: SkillPick[]
  /** Quantos itens base foram analisados. */
  candidates: number
}

/** Itens base de uma habilidade: materiais das receitas dela que têm preço no Mercado. */
export function skillCandidates(recipes: Recipe[], skill: string, price: PriceFn): string[] {
  const sk = skill.toLowerCase()
  const out = new Map<string, string>()
  for (const r of recipes) {
    if ((r.skills[0]?.name ?? '').toLowerCase() !== sk) continue
    for (const m of r.materials) if (price(m.name)) out.set(m.name.toLowerCase(), m.name)
  }
  return [...out.values()]
}

/** As melhores opções de uma habilidade para o jogador, ordenadas por lucro por hora. */
export function recommendForSkill(
  skill: string,
  recipes: Recipe[],
  byMaterial: Map<string, Recipe[]>,
  price: PriceFn,
  opts: { buy: boolean; levels?: Record<string, number>; freeOnly?: boolean }
): SkillRecommendations {
  const candidates = skillCandidates(recipes, skill, price)
  const rows: SkillPick[] = []
  const illiquid: SkillPick[] = []
  const locked: SkillPick[] = []
  const pick = (d: Discovery, n: PathNode, group: SkillPick['group']): SkillPick => ({
    skill,
    start: d.start,
    steps: pathTo(d, n.id).map((x) => x.item),
    profit: n.profit,
    gpPerHour: n.gpPerHour,
    rate: n.rate,
    limiter: n.limiter,
    volD: n.volD,
    level: Math.max(
      0,
      ...Object.entries(n.levels)
        .filter(([k]) => k.toLowerCase() === skill.toLowerCase())
        .map(([, v]) => v)
    ),
    group
  })
  for (const c of candidates) {
    const d = discover(c, byMaterial, price, {
      buy: opts.buy,
      levels: opts.levels,
      skill,
      maxDepth: 3,
      maxNodes: 50,
      freeOnly: opts.freeOnly
    })
    const ranked = rankOptions(d).filter((n) => n.profit !== null && n.profit > 0)
    const ok = ranked.find((n) => n.group === 'ok')
    if (ok) rows.push(pick(d, ok, 'ok'))
    else {
      const il = ranked.find((n) => n.group === 'illiquid')
      if (il) illiquid.push(pick(d, il, 'illiquid'))
    }
    const lk = ranked.find((n) => n.group === 'locked')
    if (lk && (!ok || (lk.gpPerHour ?? 0) > (ok.gpPerHour ?? 0))) locked.push(pick(d, lk, 'locked'))
  }
  const order = (a: SkillPick, b: SkillPick) =>
    (b.gpPerHour ?? -Infinity) - (a.gpPerHour ?? -Infinity) || (b.profit ?? 0) - (a.profit ?? 0)
  /** Uma linha por produto: materiais diferentes da mesma receita viram "com". */
  const merge = (list: SkillPick[]): SkillPick[] => {
    const by = new Map<string, SkillPick>()
    for (const p of [...list].sort(order)) {
      const k = p.steps.slice(1).join('>').toLowerCase()
      const cur = by.get(k)
      if (!cur) by.set(k, { ...p, with: [] })
      else if (cur.gpPerHour === p.gpPerHour || Math.abs((cur.profit ?? 0) - (p.profit ?? 0)) < 1)
        cur.with = [...(cur.with ?? []), p.start]
      else by.set(k + '#' + p.start, { ...p, with: [] })
    }
    return [...by.values()]
  }
  const lv = opts.levels?.[skill.toLowerCase()]
  return {
    skill,
    level: lv ?? null,
    rows: merge(rows).sort(order).slice(0, 30),
    illiquid: merge(illiquid).sort(order).slice(0, 15),
    locked: locked.sort((a, b) => a.level - b.level || order(a, b)).slice(0, 15),
    candidates: candidates.length
  }
}

// ---------------- transporte entre processos ----------------

export interface DiscoveryDTO {
  start: string
  buy: boolean
  startPrice: number | null
  startLimit?: number | null
  rootId: string
  nodes: PathNode[]
  /** Erro na última atualização dos preços (o cálculo usa os últimos guardados). */
  pricesError: string | null
  /** Quando os preços foram atualizados. */
  pricesAt: string | null
  /** As receitas da wiki já foram baixadas. */
  recipesReady: boolean
}

export function toDTO(d: Discovery, extra: Omit<DiscoveryDTO, keyof Discovery | 'nodes'>): DiscoveryDTO {
  return {
    start: d.start,
    buy: d.buy,
    startPrice: d.startPrice,
    rootId: d.rootId,
    nodes: [...d.nodes.values()],
    ...extra
  }
}

export function fromDTO(dto: DiscoveryDTO): Discovery {
  return {
    start: dto.start,
    buy: dto.buy,
    startPrice: dto.startPrice,
    rootId: dto.rootId,
    nodes: new Map(dto.nodes.map((n) => [n.id, n]))
  }
}

export interface ItemHit {
  /** Nome na wiki (inglês) — é ele que o app guarda. */
  en: string
  /** Nome em português, se conhecido. */
  pt: string | null
  /** Negociável no Mercado Geral. */
  ge: boolean
}

export const normName = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9()' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Busca nos dois idiomas, sem acento e sem diferenciar maiúsculas. */
export function searchItems(
  entries: { en: string; pt: string | null; ge: boolean; nEn: string; nPt: string }[],
  q: string,
  limit = 20
): ItemHit[] {
  const t = normName(q)
  if (t.length < 2) return []
  const scored: { e: (typeof entries)[number]; s: number }[] = []
  for (const e of entries) {
    let s = Infinity
    for (const n of [e.nEn, e.nPt]) {
      if (!n) continue
      if (n === t) s = Math.min(s, 0)
      else if (n.startsWith(t)) s = Math.min(s, 1)
      else if (n.includes(' ' + t)) s = Math.min(s, 2)
      else if (n.includes(t)) s = Math.min(s, 3)
    }
    if (s < Infinity) scored.push({ e, s: s * 2 + (e.ge ? 0 : 1) })
  }
  scored.sort((a, b) => a.s - b.s || a.e.en.length - b.e.en.length || a.e.en.localeCompare(b.e.en))
  return scored.slice(0, limit).map(({ e }) => ({ en: e.en, pt: e.pt, ge: e.ge }))
}
