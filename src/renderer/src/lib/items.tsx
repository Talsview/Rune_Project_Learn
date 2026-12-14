// Nomes dos itens em português e inglês. O app guarda sempre o nome da wiki (inglês);
// aqui ele vira o nome exibido conforme a preferência (português, inglês ou os dois).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useSettings } from './settings'

interface Ctx {
  /** Nome em português, se conhecido. */
  pt: (en: string) => string | null
  /** Nome principal para exibir (conforme a preferência). */
  name: (en: string) => string
  /** Nome secundário (o outro idioma) para mostrar menor, ou null. */
  alt: (en: string) => string | null
  count: number
}

const ItemNamesContext = createContext<Ctx | null>(null)

export function ItemNamesProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const [map, setMap] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    if (!window.rpl) return
    const load = () =>
      window.rpl.catalog
        .names()
        .then((pairs) => setMap(new Map(pairs.map(([en, pt]) => [en.toLowerCase(), pt]))))
        .catch(() => {})
    void load()
    return window.rpl.catalog.onUpdated(() => void load())
  }, [])

  const pt = useCallback((en: string) => map.get(en.trim().toLowerCase()) ?? null, [map])
  const value = useMemo<Ctx>(() => {
    const mode = settings.itemNames
    return {
      pt,
      count: map.size,
      name: (en) => (mode === 'en' ? en : (pt(en) ?? en)),
      alt: (en) => {
        if (mode !== 'both') return null
        const p = pt(en)
        return p && p.toLowerCase() !== en.toLowerCase() ? en : null
      }
    }
  }, [map, pt, settings.itemNames])

  return <ItemNamesContext.Provider value={value}>{children}</ItemNamesContext.Provider>
}

export function useItemNames(): Ctx {
  const c = useContext(ItemNamesContext)
  if (!c) throw new Error('ItemNamesProvider ausente')
  return c
}

/** Nome do item com o outro idioma menor ao lado (quando a preferência é "os dois"). */
export function ItemName({ en, fallback }: { en: string; fallback?: string }) {
  const { name, alt } = useItemNames()
  if (!en) return <>{fallback ?? '—'}</>
  const a = alt(en)
  return (
    <>
      {name(en)}
      {a && <span className="item-alt"> · {a}</span>}
    </>
  )
}
