// Tipos compartilhados entre o processo principal, o preload e a interface.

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
}
