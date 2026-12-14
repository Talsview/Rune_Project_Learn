// Repositório do Mercado: itens acompanhados, preços, histórico, limites e estado das sincronizações.
import { getDb } from './index'
import { listFarms } from './farms'
import { chainNames } from '../../shared/chain'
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
    for (const n of [...f.items.map((i) => i.wikiName), ...chainNames(f.chain)])
      if (n.trim()) set.set(n.trim().toLowerCase(), n.trim())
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
  high: number | null
  low: number | null
  vol_h: number | null
  vol_d: number | null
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
    limit: r.buy_limit,
    high: r.high ?? null,
    low: r.low ?? null,
    volH: r.vol_h ?? null,
    // sem as 24 horas guardadas ainda: projeta a última hora para o dia
    volD: r.vol_d ?? (r.vol_h !== null && r.vol_h !== undefined ? r.vol_h * 24 : null)
  }))
}

/** Guarda os preços. O histórico local só é gravado para os itens de `history` (acompanhados); sem ele, para todos. */
export function savePrices(list: LatestPrice[], history?: Set<string>): void {
  const db = getDb()
  const now = new Date().toISOString()
  const get = db.prepare('SELECT price, prev_price FROM prices WHERE name = ?')
  const up = db.prepare(
    `INSERT INTO prices (name, item_id, price, volume, price_ts, fetched_at, prev_price, high, low, vol_h)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET item_id = excluded.item_id, price = excluded.price, volume = excluded.volume,
       price_ts = excluded.price_ts, fetched_at = excluded.fetched_at, prev_price = excluded.prev_price,
       high = excluded.high, low = excluded.low, vol_h = excluded.vol_h`
  )
  const hist = db.prepare(
    'INSERT OR REPLACE INTO price_history (name, ts, price, volume) VALUES (?, ?, ?, ?)'
  )
  db.exec('BEGIN')
  try {
    for (const p of list) {
      const old = get.get(p.name) as { price: number; prev_price: number | null } | undefined
      const prev = old ? (old.price !== p.price ? old.price : old.prev_price) : null
      up.run(
        p.name,
        p.itemId,
        p.price,
        p.volume,
        p.priceTs,
        now,
        prev,
        p.high ?? null,
        p.low ?? null,
        p.volH ?? null
      )
      const ts = Date.parse(p.priceTs)
      if (Number.isFinite(ts) && (!history || history.has(p.name.toLowerCase())))
        hist.run(p.name, ts, p.price, p.volume)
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
export type SyncKey = 'prices' | 'limits' | 'guides' | 'recipes' | 'names' | 'mapping' | `history:${string}`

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

/** Nomes de todos os itens negociáveis no Mercado (da lista de limites de compra). */
export function geItemNames(): string[] {
  return (getDb().prepare('SELECT name FROM ge_limits').all() as unknown as { name: string }[]).map(
    (r) => r.name
  )
}

export function geCount(): number {
  return (getDb().prepare('SELECT COUNT(*) AS n FROM ge_limits').get() as { n: number }).n
}

/** Quando o preço de cada item foi buscado (para buscar só o que está velho). */
export function priceAges(): Map<string, number> {
  const rows = getDb().prepare('SELECT name, fetched_at FROM prices').all() as unknown as {
    name: string
    fetched_at: string
  }[]
  return new Map(rows.map((r) => [r.name.toLowerCase(), Date.parse(r.fetched_at)]))
}

// ---------------- lista oficial de itens (id, nome, limite) ----------------

export interface ItemRow {
  id: number
  name: string
  limit: number | null
  members: boolean
}

/** Guarda a lista de itens negociáveis e atualiza os limites de compra a partir dela. */
export function saveItems(list: ItemRow[]): void {
  const db = getDb()
  const ins = db.prepare('INSERT OR REPLACE INTO items (id, name, buy_limit, members) VALUES (?, ?, ?, ?)')
  const lim = db.prepare('INSERT OR REPLACE INTO ge_limits (name, buy_limit) VALUES (?, ?)')
  db.exec('BEGIN')
  try {
    db.exec('DELETE FROM items')
    for (const it of list) {
      ins.run(it.id, it.name, it.limit, it.members ? 1 : 0)
      if (it.limit && it.limit > 0) lim.run(it.name, Math.round(it.limit))
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function loadItems(): ItemRow[] {
  return (
    getDb().prepare('SELECT id, name, buy_limit, members FROM items').all() as unknown as {
      id: number
      name: string
      buy_limit: number | null
      members: number
    }[]
  ).map((r) => ({ id: r.id, name: r.name, limit: r.buy_limit, members: !!r.members }))
}

// ---------------- liquidez por dia ----------------

/** Horas (início, em segundos) que já temos guardadas. */
export function storedHours(): Set<number> {
  return new Set(
    (getDb().prepare('SELECT DISTINCT ts FROM vol_hourly').all() as unknown as { ts: number }[]).map(
      (r) => r.ts
    )
  )
}

export function saveHour(ts: number, vols: Map<number, number>): void {
  const db = getDb()
  const ins = db.prepare('INSERT OR REPLACE INTO vol_hourly (item_id, ts, vol) VALUES (?, ?, ?)')
  db.exec('BEGIN')
  try {
    // hora sem nenhuma negociação de um item também conta (vol 0): marca a hora como baixada
    ins.run(-1, ts, 0)
    for (const [id, v] of vols) ins.run(id, ts, v)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

/**
 * Atualiza `prices.vol_d` com a soma das últimas 24 horas guardadas.
 * Com menos de 24 horas guardadas (primeiro uso), projeta para o dia.
 */
export function updateDailyVolumes(nowSec: number): number {
  const db = getDb()
  const since = nowSec - 25 * 3600
  db.prepare('DELETE FROM vol_hourly WHERE ts < ?').run(nowSec - 48 * 3600)
  const hours = (
    db.prepare('SELECT COUNT(DISTINCT ts) AS n FROM vol_hourly WHERE ts >= ?').get(since) as { n: number }
  ).n
  if (!hours) return 0
  const scale = 24 / Math.min(hours, 24)
  db.prepare(
    `UPDATE prices SET vol_d = (
       SELECT SUM(v.vol) * ? FROM vol_hourly v WHERE v.item_id = CAST(prices.item_id AS INTEGER) AND v.ts >= ?
     ) WHERE item_id IS NOT NULL AND item_id != ''`
  ).run(scale, since)
  // itens com preço mas sem nenhuma negociação nas horas guardadas: 0 por dia
  db.prepare(
    "UPDATE prices SET vol_d = 0 WHERE vol_d IS NULL AND item_id IS NOT NULL AND item_id != '' AND high IS NOT NULL"
  ).run()
  return hours
}
