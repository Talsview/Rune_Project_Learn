// O que farmar com cada habilidade.
// 1) As habilidades em grupos, como no jogo: Produção (transforma itens), Coleta (tira do mundo),
//    Suporte e Combate. Cada grupo é recomendado de um jeito.
// 2) Os guias de dinheiro da RuneScape Wiki (o que os jogadores realmente fazem), recalculados com
//    os preços de agora e filtrados pelos níveis do jogador.
// 3) A comparação entre as opções: o melhor por hora e o que dá quase o mesmo sendo mais fácil.
import { RS3_SKILLS, parseSkillReqs } from './assistant'
import { plainText, type MmgEntry, type MmgJson } from './mmg'
import { netSale, type PriceFn, type SkillRecommendations } from './recipes'

// ---------------- grupos de habilidades ----------------

export type SkillGroupId = 'producao' | 'coleta' | 'suporte' | 'combate'

export const SKILL_GROUPS: { id: SkillGroupId; label: string; hint: string; skills: string[] }[] = [
  {
    id: 'producao',
    label: 'Produção',
    hint: 'Transformam um item em outro: compre ou colete o material, processe e venda.',
    skills: [
      'smithing',
      'crafting',
      'fletching',
      'cooking',
      'herblore',
      'runecrafting',
      'firemaking',
      'construction',
      'invention'
    ]
  },
  {
    id: 'coleta',
    label: 'Coleta',
    hint: 'Tiram recursos do mundo: venda cru ou processe numa habilidade de produção.',
    skills: ['mining', 'fishing', 'woodcutting', 'farming', 'hunter', 'divination', 'archaeology']
  },
  {
    id: 'suporte',
    label: 'Suporte',
    hint: 'Atividades com recompensas próprias (baús, tarefas, recompensas de minijogos).',
    skills: ['agility', 'thieving', 'slayer', 'dungeoneering']
  },
  {
    id: 'combate',
    label: 'Combate',
    hint: 'Matar monstros e chefes. Os lugares de monstros por nível chegam numa próxima versão.',
    skills: [
      'attack',
      'strength',
      'defence',
      'constitution',
      'ranged',
      'magic',
      'prayer',
      'summoning',
      'necromancy'
    ]
  }
]

const GROUP_OF = new Map(SKILL_GROUPS.flatMap((g) => g.skills.map((s) => [s, g.id] as const)))
export const skillGroup = (id: string): SkillGroupId => GROUP_OF.get(id.toLowerCase()) ?? 'suporte'

const SKILL_ID_BY_NAME = new Map(
  RS3_SKILLS.flatMap((s) => [
    [s.id, s.id],
    [s.en.toLowerCase(), s.id],
    [s.pt.toLowerCase(), s.id]
  ])
)
/** Id da habilidade a partir do id, do nome em inglês ou em português. */
export const skillId = (name: string): string | null =>
  SKILL_ID_BY_NAME.get(name.trim().toLowerCase()) ?? null

// ---------------- requisitos dos guias ----------------

export interface GuideReq {
  /** Id da habilidade, ou 'combat' (nível de combate). */
  skill: string
  level: number
  /** Só recomendado (não impede). */
  optional: boolean
  /** 0 = exigido sozinho; mesmo número = alternativas (basta uma). */
  group: number
}

/**
 * Lê os requisitos do HTML do guia: `<span class="mmg-req mmg-skill" data-mmg-skill="attack" data-mmg-level="10" data-mmg-imp="">`.
 * Alternativas ficam dentro de `<span class="mmg-req mmg-req-or">`; `data-mmg-imp="recommended"` = só recomendado.
 */
export function parseGuideReqs(raw: unknown): GuideReq[] {
  const html = typeof raw === 'string' ? raw : ''
  const out: GuideReq[] = []
  const stack: { group: number; optional: boolean }[] = []
  let nextGroup = 1
  for (const m of html.matchAll(/<span\b([^>]*)>|<\/span>/gi)) {
    if (!m[1] && m[0].startsWith('</')) {
      stack.pop()
      continue
    }
    const attrs = m[1] ?? ''
    const attr = (k: string) => new RegExp(`${k}\\s*=\\s*\\\\?"([^"\\\\]*)\\\\?"`, 'i').exec(attrs)?.[1] ?? ''
    const parent = stack[stack.length - 1] ?? { group: 0, optional: false }
    const optional = parent.optional || /recommended/i.test(attr('data-mmg-imp'))
    const isOr = /mmg-req-or/.test(attr('class'))
    const group = isOr ? nextGroup++ : parent.group
    stack.push({ group, optional })
    const skill = attr('data-mmg-skill').toLowerCase()
    const level = Number(attr('data-mmg-level'))
    if (!skill || !(level >= 1 && level <= 200)) continue
    const id = skill === 'combat' ? 'combat' : skillId(skill)
    if (id) out.push({ skill: id, level, optional, group })
  }
  // guia antigo ou escrito à mão ("48 [[Herblore]]"): lê o texto
  if (!out.length && html) return parseSkillReqs(html).map((r) => ({ ...r, optional: false, group: 0 }))
  return out
}

/** Nível de combate do RuneScape 3 a partir dos níveis (null se faltar algum). */
export function combatLevel(levels: Record<string, number>): number | null {
  const need = ['attack', 'strength', 'defence', 'constitution', 'ranged', 'magic', 'prayer', 'summoning']
  if (need.some((k) => levels[k] === undefined)) return null
  const l = (k: string) => levels[k] ?? 1
  const offence = Math.max(
    l('attack') + l('strength'),
    2 * l('magic'),
    2 * l('ranged'),
    2 * (levels.necromancy ?? 1)
  )
  return Math.floor(
    (1.3 * offence +
      l('defence') +
      l('constitution') +
      Math.floor(l('prayer') / 2) +
      Math.floor(l('summoning') / 2)) /
      4
  )
}

export interface ReqCheck {
  ok: boolean
  missing: { skill: string; level: number; have: number }[]
  /** Habilidades exigidas que o jogador não informou. */
  unknown: string[]
}

/** Confere os requisitos com os níveis (id → nível). Nível não informado não impede, mas é avisado. */
export function checkReqs(reqs: GuideReq[], levels: Record<string, number>): ReqCheck {
  const missing: ReqCheck['missing'] = []
  const unknown = new Set<string>()
  const combat = combatLevel(levels)
  const have = (r: GuideReq) => (r.skill === 'combat' ? combat : (levels[r.skill] ?? null))
  const need = reqs.filter((r) => !r.optional)
  for (const r of need.filter((r) => r.group === 0)) {
    const h = have(r)
    if (h === null) unknown.add(r.skill)
    else if (h < r.level) missing.push({ skill: r.skill, level: r.level, have: h })
  }
  const groups = new Map<number, GuideReq[]>()
  for (const r of need.filter((r) => r.group > 0)) groups.set(r.group, [...(groups.get(r.group) ?? []), r])
  for (const alts of groups.values()) {
    if (alts.some((r) => (have(r) ?? -1) >= r.level)) continue
    if (alts.some((r) => have(r) === null)) {
      alts.filter((r) => have(r) === null).forEach((r) => unknown.add(r.skill))
      continue
    }
    // nenhuma alternativa: mostra a que falta menos
    const best = alts
      .map((r) => ({ skill: r.skill, level: r.level, have: have(r) ?? 0 }))
      .sort((a, b) => a.level - a.have - (b.level - b.have))[0]
    if (best) missing.push(best)
  }
  return { ok: missing.length === 0, missing, unknown: [...unknown] }
}

// ---------------- guias recalculados com os preços de agora ----------------

export interface GuideRowFull {
  key: string
  pageName: string
  version: string
  activity: string
  category: string
  intensity: string
  members: boolean
  recurring: boolean
  value: number | null
  json: MmgJson
}

export interface GuideLine {
  name: string
  /** Quantas por hora. */
  perHour: number
  /** Preço usado por unidade (venda já sem a taxa, ou compra). */
  unit: number | null
  /** Tem preço no Mercado agora (senão usa o valor do guia). */
  market: boolean
  volD: number | null
  limit: number | null
}

export type Effort = 'low' | 'moderate' | 'high' | null

export interface GuideOption {
  key: string
  pageName: string
  activity: string
  version: string
  category: string
  effort: Effort
  members: boolean
  reqs: GuideReq[]
  check: ReqCheck
  /** Maior nível exigido em cada habilidade (id → nível), para comparar a dificuldade. */
  levelBySkill: Record<string, number>
  /** Lucro por hora com os preços de agora. */
  gpPerHour: number
  /** Lucro por hora que a wiki calculou (preço guia). */
  wikiValue: number | null
  inputs: GuideLine[]
  outputs: GuideLine[]
  xp: { skill: string; perHour: number }[]
  /** Saídas que o mercado negocia menos por dia do que você faria em 1 hora. */
  illiquid: string[]
  /** Entradas cujo limite de compra (a cada 4 h) não dá 1 hora. */
  limited: string[]
  /** Outros requisitos em texto (missões, itens). */
  otherReqs: string
  /** Habilidades ligadas ao guia (requisitos e XP). */
  skills: string[]
}

const num = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/,/g, '')) : NaN
  return Number.isFinite(x) ? x : null
}
const truthy = (v: unknown): boolean => v === true || v === 'true' || v === 'yes' || v === 1
const list = (v: unknown): MmgEntry[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [])

export function effortOf(raw: string): Effort {
  const s = raw.toLowerCase()
  if (s.startsWith('low')) return 'low'
  if (s.startsWith('mod') || s.startsWith('med')) return 'moderate'
  if (s.startsWith('high')) return 'high'
  return null
}

/** Recalcula um guia com os preços do app. Guias recorrentes (diárias etc.) ficam de fora: não são por hora. */
export function evaluateGuide(
  g: GuideRowFull,
  price: PriceFn,
  levels: Record<string, number>
): GuideOption | null {
  if (g.recurring) return null
  const j = g.json ?? {}
  const prices = (j.prices && typeof j.prices === 'object' ? j.prices : {}) as Record<string, unknown>
  const perKill = truthy(j.isperkill)
  const kph = num(prices.default_kph)
  const perHour = (e: { qty?: unknown; isph?: unknown }) => {
    const q = num(e.qty) ?? 0
    return perKill && kph && e.isph === false ? q * kph : q
  }
  let total = 0
  const line = (e: MmgEntry, side: 'in' | 'out'): GuideLine | null => {
    const name = typeof e.name === 'string' ? e.name.trim() : ''
    if (!name) return null
    const qty = perHour(e)
    const coins = /^coins?$/i.test(name)
    const p = coins ? undefined : price(name)
    const wiki = num(e.value)
    const taxable = e.pricetype === 'gemw'
    let unit: number | null
    if (coins) unit = 1
    else if (p) unit = side === 'out' ? netSale(p.sell) : p.buy
    else if (wiki !== null) unit = side === 'out' && taxable ? netSale(wiki) : wiki
    else unit = null
    if (unit !== null) total += (side === 'out' ? 1 : -1) * unit * qty
    return { name, perHour: qty, unit, market: !!p, volD: p?.volD ?? null, limit: p?.limit ?? null }
  }
  const inputs = list(j.inputs)
    .map((e) => line(e, 'in'))
    .filter((x): x is GuideLine => !!x)
  const outputs = list(j.outputs)
    .map((e) => line(e, 'out'))
    .filter((x): x is GuideLine => !!x)
  const xp = list(j.xp)
    .map((x) => x as Record<string, unknown>)
    .map((x) => ({
      skill: skillId(String(x.skill ?? '')) ?? '',
      perHour: perHour({ qty: x.xp, isph: x.isph })
    }))
    .filter((x) => x.skill && x.perHour > 0)
  const reqs = parseGuideReqs(j.skill)
  const levelBySkill: Record<string, number> = {}
  for (const r of reqs)
    if (!r.optional && r.skill !== 'combat')
      levelBySkill[r.skill] = Math.max(levelBySkill[r.skill] ?? 0, r.level)
  const skills = new Set<string>([
    ...reqs.filter((r) => r.skill !== 'combat').map((r) => r.skill),
    ...xp.map((x) => x.skill)
  ])
  const other = [plainText(j.quest), plainText(j.item), plainText(j.other)]
    .filter((x) => x && !/^none$/i.test(x.trim()))
    .join(' · ')
    .replace(/\s*\n\s*/g, ' · ')
  return {
    key: g.key,
    pageName: g.pageName,
    activity: g.activity,
    version: g.version,
    category: g.category,
    effort: effortOf(g.intensity),
    members: g.members,
    reqs,
    check: checkReqs(reqs, levels),
    levelBySkill,
    gpPerHour: total,
    wikiValue: g.value,
    inputs,
    outputs,
    xp,
    illiquid: outputs.filter((o) => o.market && o.volD !== null && o.volD < o.perHour).map((o) => o.name),
    limited: inputs.filter((i) => i.limit !== null && i.limit / 4 < i.perHour).map((i) => i.name),
    otherReqs: other.slice(0, 300),
    skills: [...skills]
  }
}

/** O guia é desta habilidade? (exige ou dá XP nela; em combate, qualquer guia de combate). */
export function guideFits(o: GuideOption, skill: string): boolean {
  const id = skillId(skill) ?? skill
  if (o.skills.includes(id)) return true
  if (skillGroup(id) === 'combate')
    return /^combat/i.test(o.category) || o.reqs.some((r) => r.skill === 'combat')
  return new RegExp(`\\b${RS3_SKILLS.find((s) => s.id === id)?.en ?? id}\\b`, 'i').test(o.category)
}

// ---------------- comparação: o melhor e o mais fácil ----------------

export interface PlanOption {
  kind: 'guide' | 'recipe' | 'farm'
  id: string
  title: string
  gpPerHour: number
  /** Nível exigido na habilidade escolhida (0 = sem requisito). */
  level: number
  effort: Effort
}

const EFFORT_RANK: Record<string, number> = { low: 0, moderate: 1, high: 2 }

export interface PlanInsight {
  best: PlanOption | null
  /** Quase o mesmo lucro (≥ 75%) com nível bem menor ou menos esforço. */
  easier: { option: PlanOption; share: number } | null
  /** A opção que pede o maior nível, quando ela não é a melhor. */
  hardest: { option: PlanOption; share: number } | null
}

export function planInsight(options: PlanOption[]): PlanInsight {
  const good = options.filter((o) => Number.isFinite(o.gpPerHour) && o.gpPerHour > 0)
  if (!good.length) return { best: null, easier: null, hardest: null }
  const best = good.reduce((a, b) => (b.gpPerHour > a.gpPerHour ? b : a))
  const easierThan = (o: PlanOption) =>
    o.level <= best.level - 10 ||
    (o.effort !== null && best.effort !== null && EFFORT_RANK[o.effort] < EFFORT_RANK[best.effort])
  const easierList = good
    .filter((o) => o !== best && o.gpPerHour >= best.gpPerHour * 0.75 && easierThan(o))
    .sort((a, b) => b.gpPerHour - a.gpPerHour)
  const top = good.reduce((a, b) =>
    b.level > a.level || (b.level === a.level && b.gpPerHour > a.gpPerHour) ? b : a
  )
  return {
    best,
    easier: easierList[0] ? { option: easierList[0], share: easierList[0].gpPerHour / best.gpPerHour } : null,
    hardest:
      top !== best && top.level > best.level ? { option: top, share: top.gpPerHour / best.gpPerHour } : null
  }
}

// ---------------- o que vai para a tela ----------------

/** Coletar e processar: quanto a mais rende transformar o que você coletou. */
export interface ProcessHint {
  /** Item coletado. */
  item: string
  /** Produto final do melhor caminho. */
  product: string
  steps: string[]
  /** Lucro a mais por hora de coleta (sem contar o tempo de processar). */
  extraPerHour: number
}

export type PlannedGuide = GuideOption & { process?: ProcessHint }

export interface SkillPlan {
  /** Habilidade (nome em inglês). */
  skill: string
  group: SkillGroupId
  level: number | null
  /** Guias da wiki que você já consegue fazer, por lucro por hora. */
  guides: PlannedGuide[]
  /** Guias desta habilidade que pedem nível maior (os mais perto primeiro). */
  guidesLocked: GuideOption[]
  /** Quantos guias da wiki o app tem (0 = ainda não baixados). */
  guidesTotal: number
  /** Pelas receitas (comprar ou coletar o item base e processar); null se a habilidade não tem receitas. */
  recipes: SkillRecommendations | null
  /** Produtos das receitas desta habilidade (minúsculas): um farm que produz um deles é desta habilidade. */
  products: string[]
}

/** Guias de uma habilidade: os que dá para fazer e os que pedem nível maior. */
export function guidesForSkill(
  all: GuideOption[],
  skill: string,
  opts: { freeOnly?: boolean; limit?: number } = {}
): { ok: GuideOption[]; locked: GuideOption[] } {
  const fit = all.filter((o) => guideFits(o, skill) && (!opts.freeOnly || !o.members) && o.gpPerHour > 0)
  const ok = fit.filter((o) => o.check.ok).sort((a, b) => b.gpPerHour - a.gpPerHour)
  const gap = (o: GuideOption) => o.check.missing.reduce((s, m) => s + (m.level - m.have), 0)
  const locked = fit.filter((o) => !o.check.ok).sort((a, b) => gap(a) - gap(b) || b.gpPerHour - a.gpPerHour)
  return { ok: ok.slice(0, opts.limit ?? 30), locked: locked.slice(0, 12) }
}
