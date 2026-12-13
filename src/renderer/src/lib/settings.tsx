// Preferências do usuário (tema e tamanho da fonte), salvas pelo processo principal.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, type Settings } from '@shared/types'

interface Ctx {
  settings: Settings
  update: (patch: Partial<Settings>) => Promise<void>
}
const SettingsContext = createContext<Ctx>({ settings: DEFAULT_SETTINGS, update: async () => {} })
export const useSettings = () => useContext(SettingsContext)

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [dark, setDark] = useState(systemDark)

  useEffect(() => {
    window.rpl
      ?.getSettings()
      .then(setSettings)
      .catch(() => {})
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // aplica o tema e o tamanho da fonte na raiz do documento
  useEffect(() => {
    const theme = settings.theme === 'system' ? (dark ? 'dark' : 'light') : settings.theme
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.size = settings.fontSize
  }, [settings, dark])

  const update = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch })) // resposta imediata na tela
    if (window.rpl) setSettings(await window.rpl.setSettings(patch))
  }, [])

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>
}
