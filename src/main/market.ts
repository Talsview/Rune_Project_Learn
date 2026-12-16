// Coordena as atualizações do Mercado e dos guias: agenda, evita duas ao mesmo tempo e avisa a interface.
import { friendlyError } from './friendly'
import * as wiki from './services/wiki'
import * as repo from './db/market'
import * as guides from './db/guides'
import type { GuideStatus, MarketState, PricePoint } from '../shared/market'

let pricesRunning = false
let guidesRunning = false
let timer: NodeJS.Timeout | null = null
let notify: (channel: 'market:updated' | 'guides:updated') => void = () => {}

const DAY = 86_400_000
const olderThan = (iso: string | null, ms: number): boolean => !iso || Date.now() - Date.parse(iso) > ms

export function marketState(): MarketState {
  const s = repo.getSync('prices')
  return {
    prices: repo.listPrices(),
    watch: repo.listWatch(),
    farmItems: repo.farmItemNames(),
    status: { updatedAt: s.updatedAt, error: s.error, running: pricesRunning }
  }
}

/** Atualiza os preços de todos os itens acompanhados (lista + farms). */
export async function refreshPrices(): Promise<MarketState> {
  if (pricesRunning) return marketState()
  pricesRunning = true
  notify('market:updated')
  try {
    // lista oficial de itens (id, nome, limite): uma vez por dia
    let items = repo.loadItems()
    if (!items.length || olderThan(repo.getSync('mapping').updatedAt, DAY)) {
      try {
        items = await wiki.fetchRtMapping()
        if (items.length > 100) {
          repo.saveItems(items)
          repo.setSync('mapping', true)
        }
      } catch (e) {
        repo.setSync('mapping', false, friendlyError(e))
        if (!items.length) items = repo.loadItems()
      }
    }
    // preços reais de todos os itens (3 consultas, não importa quantos itens)
    const tracked = repo.trackedNames()
    const trackedSet = new Set(tracked.map((n) => n.toLowerCase()))
    const got = items.length ? await wiki.fetchRtPrices(items) : []
    repo.savePrices(got, trackedSet)
    // itens acompanhados sem negociação recente: preço guia da Jagex como reserva
    const have = new Set(got.map((p) => p.name.toLowerCase()))
    const missing = tracked.filter((n) => !have.has(n.toLowerCase()))
    if (missing.length)
      try {
        repo.savePrices(await wiki.fetchLatest(missing))
      } catch {
        /* alguns nomes podem não existir no Mercado */
      }
    await refreshDailyVolumes()
    repo.setSync('prices', true)
  } catch (e) {
    repo.setSync('prices', false, friendlyError(e))
  } finally {
    pricesRunning = false
    notify('market:updated')
  }
  return marketState()
}

/** Histórico de 90 dias (busca na wiki no máximo a cada 6 horas por item). */
export async function priceHistory(name: string): Promise<PricePoint[]> {
  const key = `history:${name.toLowerCase()}` as const
  if (olderThan(repo.getSync(key).updatedAt, 6 * 3_600_000)) {
    try {
      repo.saveHistory(name, await wiki.fetchHistory(name))
      repo.setSync(key, true)
    } catch (e) {
      // sem internet: mostra o que já temos guardado
      if (!repo.getHistory(name).length) throw e
    }
  }
  return repo.getHistory(name)
}

export function guidesStatus(): GuideStatus {
  const s = repo.getSync('guides')
  return { updatedAt: s.updatedAt, error: s.error, running: guidesRunning, count: guides.countGuides() }
}

export async function syncGuides(): Promise<GuideStatus> {
  if (guidesRunning) return guidesStatus()
  guidesRunning = true
  notify('guides:updated')
  try {
    const list = await wiki.fetchGuides()
    if (!list.length) throw new Error('A wiki não devolveu nenhum guia.')
    guides.saveGuides(list)
    repo.setSync('guides', true)
  } catch (e) {
    repo.setSync('guides', false, friendlyError(e))
  } finally {
    guidesRunning = false
    notify('guides:updated')
  }
  return guidesStatus()
}

/**
 * Agenda as atualizações automáticas.
 * @param getMinutes intervalo de preços em minutos (0 = desligado), lido das preferências a cada verificação
 */
export function startScheduler(getMinutes: () => number, onNotify: typeof notify): void {
  notify = onNotify
  const tick = (): void => {
    const min = getMinutes()
    if (min > 0 && olderThan(repo.getSync('prices').updatedAt, min * 60_000)) void refreshPrices()
    // guias: uma vez por semana, se já foram baixados alguma vez
    const g = repo.getSync('guides')
    if (g.updatedAt && olderThan(g.updatedAt, 7 * DAY)) void syncGuides()
  }
  setTimeout(tick, 3000) // logo depois de abrir
  timer = setInterval(tick, 60_000)
}

export function stopScheduler(): void {
  if (timer) clearInterval(timer)
  timer = null
}

/**
 * Liquidez por dia: guarda o volume de cada hora (todas as horas das últimas 24 que faltam,
 * no máximo 24 consultas na primeira vez; depois 1 por hora) e soma.
 */
async function refreshDailyVolumes(): Promise<void> {
  const now = Math.floor(Date.now() / 1000)
  const lastFull = Math.floor(now / 3600) * 3600 - 3600
  const have = repo.storedHours()
  for (let i = 0; i < 24; i++) {
    const ts = lastFull - i * 3600
    if (have.has(ts)) continue
    try {
      const h = await wiki.fetchRtHour(ts)
      repo.saveHour(ts, h.vols)
    } catch {
      break // sem internet ou hora indisponível: tenta de novo na próxima atualização
    }
  }
  repo.updateDailyVolumes(now)
}
