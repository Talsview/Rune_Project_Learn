// Preferências do usuário salvas num arquivo JSON na pasta de dados do app.
// (A partir da v0.2 o restante dos dados vai para o SQLite.)
import { app } from 'electron'
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { sanitizeBoss } from '../shared/boss'
import { PRICE_MODES, type PriceMode } from '../shared/market'
import { sanitizeAssistant, sanitizeProfile } from '../shared/assistant'
import {
  DEFAULT_SETTINGS,
  ITEM_NAME_MODES,
  REFRESH_OPTIONS,
  type ItemNameMode,
  type RefreshMinutes,
  type Settings
} from '../shared/types'

const file = (): string => join(app.getPath('userData'), 'preferencias.json')

function sanitize(input: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {}
  if (input.theme === 'system' || input.theme === 'dark' || input.theme === 'light') out.theme = input.theme
  if (input.fontSize === 'normal' || input.fontSize === 'large') out.fontSize = input.fontSize
  if (REFRESH_OPTIONS.includes(input.priceRefreshMin as RefreshMinutes))
    out.priceRefreshMin = input.priceRefreshMin
  if (input.boss !== undefined) out.boss = sanitizeBoss(input.boss)
  if (input.assistant !== undefined) out.assistant = sanitizeAssistant(input.assistant)
  if (input.profile !== undefined) out.profile = sanitizeProfile(input.profile)
  if (ITEM_NAME_MODES.includes(input.itemNames as ItemNameMode))
    out.itemNames = input.itemNames as ItemNameMode
  if (PRICE_MODES.includes(input.priceMode as PriceMode)) out.priceMode = input.priceMode as PriceMode
  return out
}

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...sanitize(JSON.parse(readFileSync(file(), 'utf8'))) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...loadSettings(), ...sanitize(patch) }
  mkdirSync(app.getPath('userData'), { recursive: true })
  const tmp = file() + '.tmp'
  writeFileSync(tmp, JSON.stringify(next, null, 2))
  renameSync(tmp, file()) // gravação atômica
  return next
}
