// Catálogo de itens (nomes em inglês e português), receitas da wiki e a descoberta de caminhos.
import { friendlyError } from './friendly'
import * as wiki from './services/wiki'
import * as market from './db/market'
import * as repo from './db/recipes'
import {
  bestNode,
  discover,
  indexRecipes,
  pathTo,
  normName,
  recommendForSkill,
  searchItems,
  toDTO,
  type DiscoveryDTO,
  type ItemHit,
  type PriceFn,
  type Recipe
} from '../shared/recipes'
import { sidePrices } from '../shared/market'
import {
  guideFact,
  levelInQuestion,
  priceFact,
  recipeFact,
  skillLevelFacts,
  uniqueRecipes
} from '../shared/facts'
import * as guidesDb from './db/guides'
import {
  evaluateGuide,
  guidesForSkill,
  skillGroup,
  type GuideOption,
  type GuideRowFull,
  type PlannedGuide,
  type SkillPlan
} from '../shared/skillplan'
import { RS3_SKILLS } from '../shared/assistant'
import { loadSettings } from './settings'
import type { CatalogStatus } from '../shared/types'

type Entry = { en: string; pt: string | null; ge: boolean; nEn: string; nPt: string }

let cache: {
  recipes: Recipe[]
  index: Map<string, Recipe[]>
  entries: Entry[]
  names: [string, string][]
} | null = null
let recipesRunning = false
let namesRunning = false
let namesProgress: number | null = null
let notify: (channel: 'catalog:updated' | 'market:updated') => void = () => {}

export function setNotify(fn: typeof notify): void {
  notify = fn
}

let geCount = -1

function load() {
  const n = market.geCount()
  if (cache && n === geCount) return cache
  geCount = n
  const recipes = repo.loadRecipes()
  const names = repo.loadNames()
  const pt = new Map(names.map(([en, p]) => [en.toLowerCase(), p]))
  const ge = new Set(market.geItemNames().map((n) => n.toLowerCase()))
  const all = new Map<string, string>()
  const add = (n: string) => n && !all.has(n.toLowerCase()) && all.set(n.toLowerCase(), n)
  market.geItemNames().forEach(add)
  for (const r of recipes) {
    add(r.output)
    r.materials.forEach((m) => add(m.name))
  }
  // só entram nomes da wiki em português que são itens conhecidos (evita páginas de NPCs, missões…)
  const entries: Entry[] = [...all.values()].map((en) => {
    const p = pt.get(en.toLowerCase()) ?? null
    return { en, pt: p, ge: ge.has(en.toLowerCase()), nEn: normName(en), nPt: p ? normName(p) : '' }
  })
  cache = { recipes, index: indexRecipes(recipes), entries, names }
  return cache
}

export function invalidate(): void {
  cache = null
}

export function status(): CatalogStatus {
  const r = market.getSync('recipes')
  const n = market.getSync('names')
  return {
    recipes: { count: repo.countRecipes(), updatedAt: r.updatedAt, error: r.error, running: recipesRunning },
    names: {
      count: load().names.length,
      updatedAt: n.updatedAt,
      error: n.error,
      running: namesRunning,
      progress: namesProgress
    }
  }
}

export function search(q: string): ItemHit[] {
  return searchItems(load().entries, String(q ?? '').slice(0, 80))
}

/** Pares [inglês, português] para a interface exibir os nomes. */
export function names(): [string, string][] {
  return load().names
}

export async function syncRecipes(): Promise<CatalogStatus> {
  if (recipesRunning) return status()
  recipesRunning = true
  notify('catalog:updated')
  try {
    const list = await wiki.fetchRecipes()
    if (list.length < 100) throw new Error('A wiki devolveu poucas receitas; tente mais tarde.')
    repo.saveRecipes(list)
    market.setSync('recipes', true)
  } catch (e) {
    market.setSync('recipes', false, friendlyError(e))
  } finally {
    recipesRunning = false
    invalidate()
    notify('catalog:updated')
  }
  return status()
}

export async function syncNames(): Promise<CatalogStatus> {
  if (namesRunning) return status()
  namesRunning = true
  namesProgress = 0
  notify('catalog:updated')
  try {
    const list = await wiki.fetchWikiPtNames()
    namesProgress = 90
    // o mesmo nome em inglês pode ter vários ids (anotado, versões): fica o id negociável no Mercado
    const geIds = new Set(market.loadItems().map((i) => i.id))
    const best = new Map<string, { pt: string; ge: boolean }>()
    for (const t of list) {
      if (t.pt.toLowerCase() === t.en.toLowerCase()) continue
      const k = t.en.toLowerCase()
      const ge = geIds.has(t.id)
      const cur = best.get(k)
      if (!cur || (ge && !cur.ge)) best.set(k, { pt: t.pt, ge })
    }
    const enByKey = new Map(list.map((t) => [t.en.toLowerCase(), t.en]))
    const pairs: [string, string][] = [...best].map(([k, v]) => [enByKey.get(k) ?? k, v.pt])
    if (pairs.length < 500) throw new Error('A wiki devolveu poucos nomes em português; tente mais tarde.')
    repo.saveNames(pairs)
    market.setSync('names', true)
  } catch (e) {
    market.setSync('names', false, friendlyError(e))
  } finally {
    namesRunning = false
    namesProgress = null
    invalidate()
    notify('catalog:updated')
  }
  return status()
}

const DAY = 86_400_000
const older = (iso: string | null, ms: number) => !iso || Date.now() - Date.parse(iso) > ms
let triedThisSession = false

/** Chamado pelo agendador: baixa na primeira vez e atualiza de tempos em tempos. */
export function scheduledSync(): void {
  const r = market.getSync('recipes')
  const n = market.getSync('names')
  const first = !triedThisSession
  triedThisSession = true
  if ((first && !r.updatedAt) || (r.updatedAt && older(r.updatedAt, 7 * DAY))) void syncRecipes()
  // nomes: enquanto a tabela da wiki não estiver guardada (menos de 5 mil nomes), tenta a cada hora;
  // depois, uma vez por mês
  const fewNames = repo.loadNames().length < 5000
  if (fewNames || (n.updatedAt && older(n.updatedAt, 30 * DAY))) void syncNames()
}

/** Preços do banco no modo escolhido (Rápido ou Paciente). */
function priceFn(): PriceFn {
  const mode = loadSettings().priceMode
  const m = new Map(market.listPrices().map((p) => [p.name.toLowerCase(), p]))
  return (n) => {
    const p = m.get(n.toLowerCase())
    if (!p) return undefined
    const { buy, sell } = sidePrices(p, mode)
    return { buy, sell, volD: p.volD, limit: p.limit }
  }
}

function playerLevels(): Record<string, number> {
  const lv = loadSettings().profile.levels
  // perfil usa o id da habilidade (ex.: fletching); as receitas usam o nome em inglês (Fletching)
  const out: Record<string, number> = {}
  for (const s of RS3_SKILLS) if (lv[s.id] !== undefined) out[s.en.toLowerCase()] = lv[s.id]
  return out
}

export async function runDiscovery(
  start: string,
  buy: boolean,
  opts: { showLocked?: boolean; gatherRate?: number; skill?: string } = {}
): Promise<DiscoveryDTO> {
  const c = load()
  const name = String(start ?? '')
    .trim()
    .slice(0, 120)
  if (!name) throw new Error('Escolha um item.')
  const gather = Number(opts.gatherRate)
  const d = discover(name, c.index, priceFn(), {
    buy,
    levels: playerLevels(),
    freeOnly: !loadSettings().profile.members,
    skill: RS3_SKILLS.find((s) => s.en.toLowerCase() === String(opts.skill ?? '').toLowerCase())?.en,
    gatherRate: Number.isFinite(gather) && gather > 0 ? gather : undefined
  })
  const st = market.getSync('prices')
  return toDTO(d, { pricesError: st.error, pricesAt: st.updatedAt, recipesReady: c.recipes.length > 0 })
}

/** As 29 habilidades (na ordem do jogo), com quantas receitas cada uma tem. */
export function skills(): { skill: string; recipes: number }[] {
  const count = new Map<string, number>()
  for (const r of load().recipes) {
    const k = r.skills[0]?.name?.toLowerCase()
    if (k) count.set(k, (count.get(k) ?? 0) + 1)
  }
  return RS3_SKILLS.map((s) => ({ skill: s.en, recipes: count.get(s.en.toLowerCase()) ?? 0 }))
}

let guideCache: { n: number; rows: GuideRowFull[] } | null = null
function guideRowsCached(): GuideRowFull[] {
  const n = guidesDb.countGuides()
  if (!guideCache || guideCache.n !== n) guideCache = { n, rows: guidesDb.guideRows() }
  return guideCache.rows
}

export function bySkill(skill: string, buy: boolean): SkillPlan {
  const c = load()
  const sk = RS3_SKILLS.find((s) => s.en.toLowerCase() === String(skill).toLowerCase())
  if (!sk) throw new Error('Habilidade desconhecida.')
  const settings = loadSettings()
  const freeOnly = !settings.profile.members
  const levelsById = settings.profile.levels
  const price = priceFn()
  const hasRecipes = c.recipes.some((r) => r.skills[0]?.name?.toLowerCase() === sk.en.toLowerCase())
  const recipes = hasRecipes
    ? recommendForSkill(sk.en, c.recipes, c.index, price, { buy, levels: playerLevels(), freeOnly })
    : null

  const rows = guideRowsCached()
  const all = rows.map((g) => evaluateGuide(g, price, levelsById)).filter((o): o is GuideOption => !!o)
  const { ok, locked } = guidesForSkill(all, sk.id, { freeOnly })
  const group = skillGroup(sk.id)
  const guides: PlannedGuide[] = ok.map((o) =>
    group === 'coleta' ? withProcess(o, c.index, price, freeOnly) : o
  )
  return {
    skill: sk.en,
    group,
    level: levelsById[sk.id] ?? null,
    guides,
    guidesLocked: locked,
    guidesTotal: rows.length,
    recipes,
    products: [
      ...new Set(
        c.recipes
          .filter((r) => r.skills[0]?.name?.toLowerCase() === sk.en.toLowerCase())
          .map((r) => r.output.toLowerCase())
      )
    ]
  }
}

/** Coleta: se processar o principal item coletado rende mais do que vender cru. */
function withProcess(
  o: GuideOption,
  index: Map<string, Recipe[]>,
  price: PriceFn,
  freeOnly: boolean
): PlannedGuide {
  const main = o.outputs
    .filter((x) => x.market && x.unit !== null)
    .sort((a, b) => b.perHour * (b.unit ?? 0) - a.perHour * (a.unit ?? 0))[0]
  if (!main || !index.has(main.name.toLowerCase()) || !(main.perHour > 0)) return o
  const d = discover(main.name, index, price, {
    buy: false,
    levels: playerLevels(),
    gatherRate: main.perHour,
    maxDepth: 3,
    maxNodes: 60,
    freeOnly
  })
  const bn = bestNode(d)
  if (!bn || bn.id === d.rootId || bn.profit === null || main.unit === null) return o
  const extra = (bn.profit - main.unit) * main.perHour
  if (!(extra > Math.max(1000, 0.05 * main.unit * main.perHour))) return o
  return {
    ...o,
    process: {
      item: main.name,
      product: bn.item,
      steps: pathTo(d, bn.id).map((x) => x.item),
      extraPerHour: extra
    }
  }
}

// ---------------- dados para o assistente ----------------

const fmtN = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(n) ? '?' : Math.round(n).toLocaleString('pt-BR')

/** Itens citados na pergunta (nome em português ou inglês), os mais longos primeiro. */
export function itemsInText(text: string, max = 6): { en: string; pt: string | null }[] {
  const t = ` ${normName(text)} `
  const hits: { e: Entry; len: number }[] = []
  for (const e of load().entries) {
    if (!e.ge) continue
    const names = [e.nEn, e.nPt].filter((n) => n.length >= 4)
    // aceita plural em cada palavra: "pontas de flecha de aço" acha "ponta de flecha de aço"
    const m = names.find((n) => {
      const first = n.split(' ')[0]
      if (!t.includes(` ${first}`)) return false
      const re = new RegExp(
        ` ${n
          .split(' ')
          .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?')
          .join(' ')} `
      )
      return re.test(t)
    })
    if (m) hits.push({ e, len: m.length })
  }
  hits.sort((a, b) => b.len - a.len)
  const out: Entry[] = []
  for (const h of hits) {
    // "barra de aço" já cobre "aço"; evita repetir pedaços do mesmo nome
    if (out.some((o) => o.nEn.includes(h.e.nEn) || (h.e.nPt && o.nPt.includes(h.e.nPt)))) continue
    out.push(h.e)
    if (out.length >= max) break
  }
  return out.map((e) => ({ en: e.en, pt: e.pt }))
}

/**
 * Números e fatos do app para a pergunta, no mesmo formato dos dados de treino (shared/facts):
 * preços de agora, receitas e guias dos itens citados e, para cada habilidade citada, o que dá para
 * fazer no nível e os melhores métodos com os preços de agora. O modelo copia, não inventa.
 */
export function contextForQuestion(question: string): string {
  const c = load()
  const lines: string[] = []
  const price = priceFn()
  const names = new Map(c.names.map(([en, pt]) => [en.toLowerCase(), pt]))
  const nm = (en: string) => {
    const pt = names.get(en.toLowerCase())
    return pt && pt.toLowerCase() !== en.toLowerCase() ? `${pt} (${en})` : en
  }
  const guides = guideRowsCached()
    .map((g) => evaluateGuide(g, price, {}))
    .filter((o): o is GuideOption => !!o)

  for (const it of itemsInText(question, 4)) {
    const p = price(it.en)
    lines.push(
      priceFact(nm(it.en), p ? { buy: p.buy, sell: p.sell, volD: p.volD, limit: p.limit } : null, 'pt')
    )
    const makes = uniqueRecipes(c.index.get(it.en.toLowerCase()) ?? []).filter(
      (r) => r.output.toLowerCase() === it.en.toLowerCase()
    )
    for (const r of makes.slice(0, 2)) lines.push(recipeFact(r, nm, 'pt'))
    const usedIn = uniqueRecipes(
      c.recipes.filter((r) => r.materials.some((m) => m.name.toLowerCase() === it.en.toLowerCase()))
    )
    for (const r of usedIn.slice(0, 2)) lines.push(recipeFact(r, nm, 'pt'))
    for (const g of guides
      .filter((g) => g.outputs.some((o) => o.name.toLowerCase() === it.en.toLowerCase()))
      .slice(0, 2))
      lines.push(guideFact(g, nm, 'pt'))
  }

  const q = normName(question)
  const skillsAsked = RS3_SKILLS.filter(
    (s) => q.includes(normName(s.pt)) || q.includes(normName(s.en))
  ).slice(0, 2)
  const profile = loadSettings().profile.levels
  for (const sk of skillsAsked) {
    const level = levelInQuestion(question, sk) ?? profile[sk.id] ?? null
    if (level) lines.push(...skillLevelFacts(sk.en, level, c.recipes, nm, 'pt'))
    let plan: SkillPlan
    try {
      plan = bySkill(sk.en, true)
    } catch {
      continue
    }
    for (const g of plan.guides.slice(0, 3)) lines.push(guideFact(g, nm, 'pt'))
    for (const r of plan.recipes?.rows.slice(0, 3) ?? [])
      lines.push(
        `- Lucro agora: comprar ${[r.start, ...(r.with ?? [])].map(nm).join(' + ')} e fazer ${r.steps
          .slice(1)
          .map(nm)
          .join(' → ')}: ${fmtN(r.gpPerHour)} gp/h (${fmtN(r.profit)} por unidade, nível ${r.level})`
      )
  }
  return lines.slice(0, 45).join('\n')
}

/** Tudo que o gerador de dados de treino precisa: receitas, nomes, guias (com os preços de agora) e preços. */
export function datasetSource(): Omit<import('../shared/dataset').DatasetInput, 'approved'> {
  const c = load()
  const price = priceFn()
  const guides = guideRowsCached()
    .map((g) => evaluateGuide(g, price, {}))
    .filter((o): o is GuideOption => !!o)
  return { names: c.names, recipes: c.recipes, guides, price }
}
