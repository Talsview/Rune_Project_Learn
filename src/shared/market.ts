// Tipos do Mercado Geral e dos guias da RuneScape Wiki.

export interface WatchItem {
  /** Nome exato do item na RuneScape Wiki (inglês). */
  name: string
  /** Nome em português (opcional). */
  label: string
  addedAt: string
}

export interface PriceInfo {
  name: string
  itemId: string
  price: number
  volume: number | null
  /** Quando a wiki registrou esse preço. */
  priceTs: string
  /** Quando o app buscou. */
  fetchedAt: string
  /** Preço anterior diferente do atual (para a variação). */
  prev: number | null
  /** Limite de compra a cada 4 horas (se conhecido). */
  limit: number | null
}

export interface PricePoint {
  t: number // ms
  price: number
  volume: number | null
}

export interface SyncStatus {
  updatedAt: string | null
  running: boolean
  error: string | null
}

export interface MarketState {
  prices: PriceInfo[]
  watch: WatchItem[]
  /** Itens usados nos farms (acompanhados automaticamente). */
  farmItems: string[]
  status: SyncStatus
}

export interface GuideSummary {
  key: string
  pageName: string
  version: string
  activity: string
  category: string
  intensity: string
  members: boolean
  recurring: boolean
  /** Lucro por hora (ou por execução, se recorrente) calculado pela wiki. */
  value: number | null
}

export interface GuideStatus extends SyncStatus {
  count: number
}

/** Variação percentual entre o preço atual e o anterior (null se não há anterior). */
export function priceChange(p: Pick<PriceInfo, 'price' | 'prev'> | undefined): number | null {
  if (!p || !p.prev) return null
  const d = ((p.price - p.prev) / p.prev) * 100
  return Number.isFinite(d) ? d : null
}

export const wikiExchangeUrl = (name: string): string =>
  'https://runescape.wiki/w/Exchange:' + encodeURIComponent(name.replace(/ /g, '_'))

export const wikiPageUrl = (page: string): string => {
  const [p, anchor] = page.split('#')
  return (
    'https://runescape.wiki/w/' +
    encodeURIComponent(p.replace(/ /g, '_')).replace(/%2F/g, '/') +
    (anchor ? '#' + encodeURIComponent(anchor.replace(/ /g, '_')) : '')
  )
}
