// Fontes de dados da RuneScape Wiki (conteúdo sob licença Creative Commons, com atribuição).
//  - Preços: api.weirdgloop.org/exchange/history/rs (latest e last90d)
//  - Limites de compra: Module:GELimits/data.json
//  - Nomes de itens: MediaWiki API (páginas Exchange:)
//  - Guias de dinheiro: API Bucket (money_making_guide)
import { getJson, NetError } from './http'
import type { PricePoint } from '../../shared/market'
import type { MmgJson } from '../../shared/mmg'

const PRICE_API = 'https://api.weirdgloop.org/exchange/history/rs'
const WIKI = 'https://runescape.wiki'

export interface LatestPrice {
  name: string
  itemId: string
  price: number
  volume: number | null
  priceTs: string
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
      throw new NetError(String((json as { error?: string }).error ?? 'Erro na API de preços.'))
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
    if (res.error) throw new NetError('A wiki recusou a consulta dos guias: ' + res.error)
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
