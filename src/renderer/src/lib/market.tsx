// Estado do Mercado compartilhado por todas as telas (preços, itens acompanhados, status).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { sidePrices, type MarketState, type PriceInfo } from '@shared/market'
import { useSettings } from './settings'
import type { MarketLookup } from '@shared/farms'

interface Ctx {
  state: MarketState | null
  /** Preço e limite por nome da wiki (sem diferenciar maiúsculas). */
  lookup: MarketLookup
  byName: (name: string) => PriceInfo | undefined
  refresh: () => Promise<void>
  addWatch: (name: string, label: string) => Promise<void>
  removeWatch: (name: string) => Promise<void>
}

const empty: MarketLookup = () => undefined
const MarketContext = createContext<Ctx>({
  state: null,
  lookup: empty,
  byName: () => undefined,
  refresh: async () => {},
  addWatch: async () => {},
  removeWatch: async () => {}
})
export const useMarket = () => useContext(MarketContext)

export function MarketProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<MarketState | null>(null)

  const load = useCallback(async () => {
    if (!window.rpl) return
    try {
      setState(await window.rpl.market.state())
    } catch {
      /* mantém o último estado */
    }
  }, [])

  useEffect(() => {
    void load()
    if (!window.rpl) return
    return window.rpl.market.onUpdated(() => void load())
  }, [load])

  const map = useMemo(() => new Map((state?.prices ?? []).map((p) => [p.name.toLowerCase(), p])), [state])
  const { settings } = useSettings()
  const mode = settings.priceMode
  const byName = useCallback((name: string) => map.get(name.trim().toLowerCase()), [map])
  const lookup = useCallback<MarketLookup>(
    (name) => {
      const p = map.get(name.trim().toLowerCase())
      if (!p) return undefined
      const { buy, sell } = sidePrices(p, mode)
      return { price: sell, limit: p.limit, buy, sell, volD: p.volD }
    },
    [map, mode]
  )

  const refresh = useCallback(async () => {
    setState(await window.rpl.market.refresh())
  }, [])
  const addWatch = useCallback(async (name: string, label: string) => {
    setState(await window.rpl.market.addWatch(name, label))
  }, [])
  const removeWatch = useCallback(async (name: string) => {
    setState(await window.rpl.market.removeWatch(name))
  }, [])

  return (
    <MarketContext.Provider value={{ state, lookup, byName, refresh, addWatch, removeWatch }}>
      {children}
    </MarketContext.Provider>
  )
}

/** "há 3 min", "há 2 h", "em 12/12 às 14:03" */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return 'nunca'
  const diff = (Date.now() - Date.parse(iso)) / 1000
  if (diff < 60) return 'agora mesmo'
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`
  return (
    'em ' +
    new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  )
}
