// Coordena as atualizações do Mercado e dos guias: agenda, evita duas ao mesmo tempo e avisa a interface.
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
    const names = repo.trackedNames()
    if (names.length) {
      const got = await wiki.fetchLatest(names)
      repo.savePrices(got)
    }
    repo.setSync('prices', true)
    // limites de compra mudam pouco: uma vez por semana
    if (olderThan(repo.getSync('limits').updatedAt, 7 * DAY)) {
      try {
        repo.saveLimits(await wiki.fetchLimits())
        repo.setSync('limits', true)
      } catch (e) {
        repo.setSync('limits', false, (e as Error).message)
      }
    }
  } catch (e) {
    repo.setSync('prices', false, (e as Error).message)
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
    repo.setSync('guides', false, (e as Error).message)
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
