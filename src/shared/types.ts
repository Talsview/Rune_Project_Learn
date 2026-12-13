// Tipos compartilhados entre o processo principal, o preload e a interface.
import type { Run, RunFilter, RunInput } from './runs'
import type { Farm } from './farms'
import type { GuideStatus, GuideSummary, MarketState, PricePoint } from './market'
import type { GuideRow } from './mmg'
import { DEFAULT_BOSS, type BossConfig } from './boss'

export type ThemeChoice = 'system' | 'dark' | 'light'
export type FontSize = 'normal' | 'large'

export const REFRESH_OPTIONS = [0, 5, 10, 30, 60] as const
export type RefreshMinutes = (typeof REFRESH_OPTIONS)[number]

export interface Settings {
  theme: ThemeChoice
  fontSize: FontSize
  /** Intervalo de atualização automática dos preços (0 = desligado). */
  priceRefreshMin: RefreshMinutes
  /** Boss sazonal do evento. */
  boss: BossConfig
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  fontSize: 'normal',
  priceRefreshMin: 10,
  boss: DEFAULT_BOSS
}

export interface AppInfo {
  version: string
  dataPath: string
  dbPath: string
  electron: string
}

/** Resposta padrão de toda chamada IPC: nunca lança erro do outro lado da ponte. */
export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** API exposta para a interface em `window.rpl`. */
export interface RplApi {
  info(): Promise<AppInfo>
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  openDataFolder(): Promise<void>
  openLink(url: string): Promise<void>

  runs: {
    list(filter?: RunFilter): Promise<Run[]>
    create(input: RunInput): Promise<Run>
    update(id: string, input: RunInput): Promise<Run>
    /** Exclusão reversível: pode ser desfeita com restore() até o app fechar. */
    remove(id: string): Promise<void>
    restore(id: string): Promise<void>
    titles(): Promise<string[]>
    exportCsv(): Promise<string | null>
  }

  farms: {
    list(): Promise<Farm[]>
    save(farm: Farm): Promise<Farm>
    remove(id: string): Promise<void>
    restore(id: string): Promise<void>
    /** Salva o farm como arquivo .rplfarm. Devolve o caminho ou null se cancelou. */
    exportFile(id: string): Promise<string | null>
    /** Abre um .rplfarm e cria um farm novo com ele. Devolve o farm ou null se cancelou. */
    importFile(): Promise<Farm | null>
  }

  market: {
    state(): Promise<MarketState>
    refresh(): Promise<MarketState>
    addWatch(name: string, label: string): Promise<MarketState>
    removeWatch(name: string): Promise<MarketState>
    history(name: string): Promise<PricePoint[]>
    search(q: string): Promise<string[]>
    /** Avisa quando os preços mudam ou começam/terminam de atualizar. Devolve a função para parar de ouvir. */
    onUpdated(cb: () => void): () => void
  }

  guides: {
    status(): Promise<GuideStatus>
    sync(): Promise<GuideStatus>
    list(q?: string): Promise<GuideSummary[]>
    get(key: string): Promise<GuideRow>
    onUpdated(cb: () => void): () => void
  }

  data: {
    /** Salva uma cópia do banco onde o usuário escolher. Devolve o caminho ou null se cancelou. */
    backup(): Promise<string | null>
  }
}
