// Repositório do Mercado: itens acompanhados, preços, histórico, limites e estado das sincronizações.
import { getDb } from './index'
import { listFarms } from './farms'
import type { PriceInfo, PricePoint, WatchItem } from '../../shared/market'
import type { LatestPrice } from '../services/wiki'

// ---------- itens acompanhados ----------
export function listWatch(): WatchItem[] {
  return (
    getDb().prepare('SELECT name, label, added_at FROM watchlist ORDER BY added_at').all() as unknown as {
      name: string
      label: string
      added_at: string
    }[]
  ).map((r) => ({ name: r.name, label: r.label, addedAt: r.added_at }))
}

export function addWatch(name: string, label: string): void {
  const n = name.trim().slice(0, 120)
  if (!n) throw new Error('Informe o nome do item.')
  getDb()
    .prepare(
      'INSERT INTO watchlist (name, label, added_at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET label = excluded.label'
    )
    .run(n, label.trim().slice(0, 120), new Date().toISOString())
}

export function removeWatch(name: string): void {
  getDb().prepare('DELETE FROM watchlist WHERE name = ?').run(name)
}

/** Itens usados nos farms (nomes da wiki), acompanhados automaticamente. */
export function farmItemNames(): string[] {
  const set = new Map<string, string>()
  for (const f of listFarms())
    for (const i of f.items)
      if (i.wikiName.trim()) set.set(i.wikiName.trim().toLowerCase(), i.wikiName.trim())
  return [...set.values()]
}

/** Todos os itens cujo preço o app mantém atualizado. */
export function trackedNames(): string[] {
  const map = new Map<string, string>()
  for (const n of [...listWatch().map((w) => w.name), ...farmItemNames()]) map.set(n.toLowerCase(), n)
  return [...map.values()]
}

// ---------- preços ----------
interface PriceRow {
  name: string
  item_id: string | null
  price: number
  volume: number | null
  price_ts: string | null
  fetched_at: string
  prev_price: number | null
  buy_limit: number | null
}

export function listPrices(): PriceInfo[] {
  const rows = getDb()
    .prepare('SELECT p.*, l.buy_limit FROM prices p LEFT JOIN ge_limits l ON l.name = p.name')
    .all() as unknown as PriceRow[]
  return rows.map((r) => ({
    name: r.name,
    itemId: r.item_id ?? '',
    price: r.price,
    volume: r.volume,
    priceTs: r.price_ts ?? r.fetched_at,
    fetchedAt: r.fetched_at,
    prev: r.prev_price,
    limit: r.buy_limit
  }))
}

export function savePrices(list: LatestPrice[]): void {
  const db = getDb()
  const now = new Date().toISOString()
  const get = db.prepare('SELECT price, prev_price FROM prices WHERE name = ?')
  const up = db.prepare(
    `INSERT INTO prices (name, item_id, price, volume, price_ts, fetched_at, prev_price) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET item_id = excluded.item_id, price = excluded.price, volume = excluded.volume,
       price_ts = excluded.price_ts, fetched_at = excluded.fetched_at, prev_price = excluded.prev_price`
  )
  const hist = db.prepare(
    'INSERT OR REPLACE INTO price_history (name, ts, price, volume) VALUES (?, ?, ?, ?)'
  )
  db.exec('BEGIN')
  try {
    for (const p of list) {
      const old = get.get(p.name) as { price: number; prev_price: number | null } | undefined
      const prev = old ? (old.price !== p.price ? old.price : old.prev_price) : null
      up.run(p.name, p.itemId, p.price, p.volume, p.priceTs, now, prev)
      const ts = Date.parse(p.priceTs)
      if (Number.isFinite(ts)) hist.run(p.name, ts, p.price, p.volume)
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

// ---------- histórico ----------
export function getHistory(name: string): PricePoint[] {
  const since = Date.now() - 90 * 86_400_000
  return (
    getDb()
      .prepare('SELECT ts, price, volume FROM price_history WHERE name = ? AND ts >= ? ORDER BY ts')
      .all(name, since) as unknown as {
      ts: number
      price: number
      volume: number | null
    }[]
  ).map((r) => ({ t: r.ts, price: r.price, volume: r.volume }))
}

export function saveHistory(name: string, points: PricePoint[]): void {
  const db = getDb()
  const st = db.prepare('INSERT OR REPLACE INTO price_history (name, ts, price, volume) VALUES (?, ?, ?, ?)')
  db.exec('BEGIN')
  try {
    for (const p of points) st.run(name, p.t, p.price, p.volume)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

// ---------- limites ----------
export function saveLimits(limits: Record<string, number>): void {
  const db = getDb()
  const st = db.prepare('INSERT OR REPLACE INTO ge_limits (name, buy_limit) VALUES (?, ?)')
  db.exec('BEGIN')
  try {
    db.exec('DELETE FROM ge_limits')
    for (const [k, v] of Object.entries(limits)) st.run(k, Math.round(v))
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

// ---------- estado das sincronizações ----------
export type SyncKey = 'prices' | 'limits' | 'guides' | `history:${string}`

export function getSync(key: SyncKey): { updatedAt: string | null; error: string | null } {
  const r = getDb().prepare('SELECT updated_at, error FROM sync_state WHERE key = ?').get(key) as
    { updated_at: string | null; error: string | null } | undefined
  return { updatedAt: r?.updated_at ?? null, error: r?.error ?? null }
}

export function setSync(key: SyncKey, ok: boolean, error: string | null = null): void {
  const prev = getSync(key)
  getDb()
    .prepare('INSERT OR REPLACE INTO sync_state (key, updated_at, error) VALUES (?, ?, ?)')
    .run(key, ok ? new Date().toISOString() : prev.updatedAt, ok ? null : error)
}
