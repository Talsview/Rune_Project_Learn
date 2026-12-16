// Fontes de dados da RuneScape Wiki (conteúdo sob licença Creative Commons, com atribuição).
//  - Preços: api.weirdgloop.org/exchange/history/rs (latest e last90d)
//  - Limites de compra: Module:GELimits/data.json
//  - Nomes de itens: MediaWiki API (páginas Exchange:)
//  - Guias de dinheiro: API Bucket (money_making_guide)
//  - Receitas de produção: API Bucket (recipe)
//  - Preços em tempo real: prices.runescape.wiki (negociações enviadas pela Jagex)
//  - Nomes em português: tabela de traduções da wiki (Module:Translations/items), por id
import { getJson, getText, NetError } from './http'
import type { PricePoint } from '../../shared/market'
import type { MmgJson } from '../../shared/mmg'
import { parseRecipe, type Recipe } from '../../shared/recipes'

const PRICE_API = 'https://api.weirdgloop.org/exchange/history/rs'
/** Preços em tempo real (negociações reais enviadas pela Jagex). */
const RT_API = 'https://prices.runescape.wiki/api/v2/rs'
const WIKI = 'https://runescape.wiki'

export interface LatestPrice {
  name: string
  itemId: string
  price: number
  volume: number | null
  priceTs: string
  /** Preço de compra imediata (o maior lado). */
  high?: number | null
  /** Preço de venda imediata (o menor lado). */
  low?: number | null
  /** Quantos foram negociados na última hora. */
  volH?: number | null
}

/** Preço mais recente de vários itens (até 25 por consulta). */
export async function fetchLatest(names: string[]): Promise<LatestPrice[]> {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))]
  const out: LatestPrice[] = []
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25)
    const json = await getJson<Record<string, unknown>>(
      `${PRICE_API}/latest?name=${chunk.map(encodeURIComponent).join('|')}`
    )
    if (json && (json as { success?: boolean }).success === false)
      throw new NetError('O site de preços não respondeu direito. Tente de novo daqui a pouco.')
    for (const [name, raw] of Object.entries(json ?? {})) {
      const v = raw as { id?: unknown; price?: unknown; volume?: unknown; timestamp?: unknown }
      if (typeof v?.price !== 'number') continue
      out.push({
        name,
        itemId: String(v.id ?? ''),
        price: v.price,
        volume: typeof v.volume === 'number' ? v.volume : null,
        priceTs: typeof v.timestamp === 'string' ? v.timestamp : new Date().toISOString()
      })
    }
  }
  return out
}

/** Histórico de 90 dias de um item. */
export async function fetchHistory(name: string): Promise<PricePoint[]> {
  const json = await getJson<Record<string, unknown>>(`${PRICE_API}/last90d?name=${encodeURIComponent(name)}`)
  const list = json?.[name]
  if (!Array.isArray(list)) return []
  return list
    .map((p: { timestamp?: unknown; price?: unknown; volume?: unknown }) => ({
      t: typeof p.timestamp === 'number' ? p.timestamp : Date.parse(String(p.timestamp)),
      price: Number(p.price),
      volume: typeof p.volume === 'number' ? p.volume : null
    }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.price))
}

/** Limites de compra (a cada 4 h) de todos os itens do Mercado. */
export async function fetchLimits(): Promise<Record<string, number>> {
  const json = await getJson<Record<string, unknown>>(
    `${WIKI}/w/Module:GELimits/data.json?action=raw`,
    30_000
  )
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(json ?? {})) if (typeof v === 'number' && v > 0) out[k] = v
  return out
}

/** Sugestões de nomes de itens negociáveis. */
export async function searchItems(q: string): Promise<string[]> {
  const term = q.trim()
  if (term.length < 2) return []
  const cap = term.charAt(0).toUpperCase() + term.slice(1)
  const json = await getJson<{ query?: { prefixsearch?: { title: string }[] } }>(
    `${WIKI}/api.php?action=query&list=prefixsearch&psnamespace=112&pslimit=12&format=json&pssearch=${encodeURIComponent(cap)}`,
    8000
  )
  return (json.query?.prefixsearch ?? []).map((r) => r.title.replace(/^Exchange:/, ''))
}

export interface RawGuide {
  pageName: string
  version: string
  value: number | null
  recurring: boolean
  obsolete: boolean
  json: MmgJson
}

/** Todos os guias de dinheiro da wiki (sem os obsoletos). */
export async function fetchGuides(): Promise<RawGuide[]> {
  const out: RawGuide[] = []
  const pageSize = 2000
  for (let offset = 0; offset < 20_000; offset += pageSize) {
    const query = `bucket('money_making_guide').select('page_name','page_name_sub','value','recurring','obsolete','json').limit(${pageSize}).offset(${offset}).run()`
    const res = await getJson<{ bucket?: Record<string, unknown>[]; error?: string }>(
      `${WIKI}/api.php?action=bucket&format=json&query=${encodeURIComponent(query)}`,
      60_000
    )
    if (res.error)
      throw new NetError('A RuneScape Wiki não entregou os guias agora. Tente de novo mais tarde.')
    const rows = res.bucket ?? []
    for (const r of rows) {
      const one = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v)
      const pageName = String(one(r.page_name) ?? '')
      const sub = String(one(r.page_name_sub) ?? '')
      let json: MmgJson
      try {
        json = JSON.parse(String(one(r.json) ?? '{}')) as MmgJson
      } catch {
        continue
      }
      const bool = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true'
      const value = Number(one(r.value))
      out.push({
        pageName,
        version: sub.includes('#') ? sub.split('#').slice(1).join('#') : '',
        value: Number.isFinite(value) ? value : null,
        recurring: bool(one(r.recurring)),
        obsolete: bool(one(r.obsolete)),
        json
      })
    }
    if (rows.length < pageSize) break
  }
  return out.filter((g) => !g.obsolete && g.pageName)
}

/** Todas as receitas de produção da wiki (bucket 'recipe'). */
export async function fetchRecipes(): Promise<Recipe[]> {
  const out: Recipe[] = []
  const pageSize = 5000
  const seen = new Map<string, number>()
  for (let offset = 0; offset < 100_000; offset += pageSize) {
    const query = `bucket('recipe').select('page_name','page_name_sub','production_json').limit(${pageSize}).offset(${offset}).run()`
    const res = await getJson<{ bucket?: Record<string, unknown>[]; error?: string }>(
      `${WIKI}/api.php?action=bucket&format=json&query=${encodeURIComponent(query)}`,
      90_000
    )
    if (res.error)
      throw new NetError('A RuneScape Wiki não entregou as receitas agora. Tente de novo mais tarde.')
    const rows = res.bucket ?? []
    for (const r of rows) {
      const one = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v)
      const base = `${String(one(r.page_name) ?? '')}#${String(one(r.page_name_sub) ?? '')}`
      const n = (seen.get(base) ?? 0) + 1
      seen.set(base, n)
      let json: unknown
      try {
        json = JSON.parse(String(one(r.production_json) ?? '{}'))
      } catch {
        continue
      }
      const recipe = parseRecipe(`${base}#${n}`, json)
      if (recipe) out.push(recipe)
    }
    if (rows.length < pageSize) break
  }
  return out
}

// ---------------- preços em tempo real (prices.runescape.wiki) ----------------

export interface RtItem {
  id: number
  name: string
  limit: number | null
  members: boolean
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Lista de todos os itens negociáveis: id, nome, limite de compra e se é de membros. */
export async function fetchRtMapping(): Promise<RtItem[]> {
  const json = await getJson<unknown>(`${RT_API}/mapping`, 60_000)
  const list = Array.isArray(json) ? json : Array.isArray(obj(json).data) ? (obj(json).data as unknown[]) : []
  const out: RtItem[] = []
  for (const raw of list) {
    const o = obj(raw)
    const id = Number(o.id)
    if (!Number.isFinite(id) || typeof o.name !== 'string') continue
    out.push({ id, name: o.name, limit: numOrNull(o.limit), members: o.members === true })
  }
  return out
}

/**
 * Preços de agora de todos os itens: compra imediata (high), venda imediata (low)
 * e quantos foram negociados na última hora.
 */
export async function fetchRtPrices(mapping: RtItem[]): Promise<LatestPrice[]> {
  const latest = obj(obj(await getJson<unknown>(`${RT_API}/latest`, 60_000)).data)
  let hour: Record<string, unknown> = {}
  let hourOk = false
  try {
    hour = obj(obj(await getJson<unknown>(`${RT_API}/1h`, 60_000)).data)
    hourOk = Object.keys(hour).length > 0
  } catch {
    /* sem volume: os preços ainda servem */
  }
  const byId = new Map(mapping.map((m) => [String(m.id), m]))
  const out: LatestPrice[] = []
  for (const [id, raw] of Object.entries(latest)) {
    const m = byId.get(id)
    if (!m) continue
    const l = obj(raw)
    const h = obj(hour[id])
    const high = numOrNull(l.high)
    const low = numOrNull(l.low)
    if (high === null && low === null) continue
    const volH =
      (numOrNull(h.highPriceVolume) ?? numOrNull(h.highVolume) ?? 0) +
      (numOrNull(h.lowPriceVolume) ?? numOrNull(h.lowVolume) ?? 0)
    const t = Math.max(numOrNull(l.highTime) ?? 0, numOrNull(l.lowTime) ?? 0)
    const hi = high ?? low!
    const lo = low ?? high!
    out.push({
      name: m.name,
      itemId: id,
      price: Math.round((hi + lo) / 2),
      high: hi,
      low: lo,
      // a hora só traz os itens que tiveram negociação: ausente = 0 naquela hora
      volH: hourOk ? volH : null,
      volume: hourOk ? volH * 24 : null,
      priceTs: t ? new Date(t * 1000).toISOString() : new Date().toISOString()
    })
  }
  return out
}

// ---------------- nomes em português (tabela de traduções da wiki) ----------------

/**
 * A RuneScape Wiki mantém uma tabela com o nome em inglês e em português de cada item, por id
 * (Module:Translations/items, continua em items2…). É o par oficial: "Oak logs" ↔ o nome do jogo em português.
 * Formato de cada linha: `[1521] = { en="Oak logs", pt="Tora de carvalho" },`
 */
export function parseTranslations(lua: string): { id: number; en: string; pt: string }[] {
  const out: { id: number; en: string; pt: string }[] = []
  const str = '"((?:[^"\\\\]|\\\\.)*)"'
  const line = new RegExp(`\\[(\\d+)\\]\\s*=\\s*\\{([^\\n]*?)\\}\\s*,?\\s*$`, 'gm')
  const unq = (v: string) => v.replace(/\\(.)/g, '$1')
  for (const m of lua.matchAll(line)) {
    const body = m[2]
    const en = new RegExp(`\\ben\\s*=\\s*${str}`).exec(body)
    const pt = new RegExp(`\\bpt\\s*=\\s*${str}`).exec(body)
    if (!en || !pt) continue
    const e = unq(en[1]).trim()
    const p = unq(pt[1]).trim()
    if (e && p) out.push({ id: Number(m[1]), en: e, pt: p })
  }
  return out
}

/** Conteúdo de páginas da wiki pela API (a mesma usada para receitas e guias). */
async function pageContents(titles: string[]): Promise<Map<string, string>> {
  const url =
    `${WIKI}/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2` +
    `&titles=${titles.map(encodeURIComponent).join('|')}`
  const json = await getJson<{
    query?: {
      pages?: {
        title?: string
        missing?: boolean
        revisions?: { slots?: { main?: { content?: string } } }[]
      }[]
    }
  }>(url, 120_000)
  const out = new Map<string, string>()
  for (const p of json.query?.pages ?? []) {
    const content = p.revisions?.[0]?.slots?.main?.content
    if (p.title && typeof content === 'string') out.set(p.title, content)
  }
  return out
}

/** Baixa a tabela de traduções da wiki inteira (items, items2…). */
export async function fetchWikiPtNames(): Promise<{ id: number; en: string; pt: string }[]> {
  const out: { id: number; en: string; pt: string }[] = []
  const seen = new Set<string>()
  let queue = ['Module:Translations/items', 'Module:Translations/items2']
  for (let round = 0; round < 4 && queue.length; round++) {
    queue.forEach((t) => seen.add(t))
    let pages: Map<string, string>
    try {
      pages = await pageContents(queue)
    } catch (e) {
      // reserva: o texto puro de cada página
      pages = new Map()
      for (const t of queue) pages.set(t, await getText(`${WIKI}/w/${encodeURI(t)}?action=raw`, 120_000))
      if (!pages.size) throw e
    }
    const next: string[] = []
    for (const lua of pages.values()) {
      out.push(...parseTranslations(lua))
      for (const m of lua.matchAll(/require\s*\(?\s*['"](Module:Translations\/items\d*)['"]/g))
        if (!seen.has(m[1])) next.push(m[1])
    }
    queue = [...new Set(next)]
  }
  return out
}

/**
 * Quantos de cada item foram negociados numa hora (a hora que começa em `timestamp`, em segundos;
 * sem ele, a última hora completa). Somando 24 horas dá a liquidez por dia.
 */
export async function fetchRtHour(timestamp?: number): Promise<{ ts: number; vols: Map<number, number> }> {
  const json = obj(
    await getJson<unknown>(`${RT_API}/1h${timestamp ? `?timestamp=${timestamp}` : ''}`, 60_000)
  )
  const data = obj(json.data)
  const vols = new Map<number, number>()
  for (const [id, raw] of Object.entries(data)) {
    const h = obj(raw)
    const v =
      (numOrNull(h.highPriceVolume) ?? numOrNull(h.highVolume) ?? 0) +
      (numOrNull(h.lowPriceVolume) ?? numOrNull(h.lowVolume) ?? 0)
    const n = Number(id)
    if (Number.isFinite(n)) vols.set(n, v)
  }
  const ts = numOrNull(json.timestamp) ?? timestamp ?? Math.floor(Date.now() / 3_600_000) * 3600 - 3600
  return { ts, vols }
}
