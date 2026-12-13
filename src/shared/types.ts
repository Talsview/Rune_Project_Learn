// Tipos compartilhados entre o processo principal, o preload e a interface.
import type { Run, RunFilter, RunInput } from './runs'

export type ThemeChoice = 'system' | 'dark' | 'light'
export type FontSize = 'normal' | 'large'

export interface Settings {
  theme: ThemeChoice
  fontSize: FontSize
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  fontSize: 'normal'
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

  data: {
    /** Salva uma cópia do banco onde o usuário escolher. Devolve o caminho ou null se cancelou. */
    backup(): Promise<string | null>
  }
}
