// Ponte segura: a interface só enxerga as funções listadas aqui, em window.rpl.
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcResult, RplApi, Settings } from '../shared/types'
import type { RunFilter, RunInput } from '../shared/runs'
import type { Farm } from '../shared/farms'

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  if (!res.ok) throw new Error(res.error)
  return res.value
}

const api: RplApi = {
  info: () => call('app:info'),
  getSettings: () => call('settings:get'),
  setSettings: (patch: Partial<Settings>) => call('settings:set', patch),
  openDataFolder: () => call('app:openDataFolder'),
  openLink: (url: string) => call('link:open', url),

  runs: {
    list: (filter?: RunFilter) => call('runs:list', filter ?? {}),
    create: (input: RunInput) => call('runs:create', input),
    update: (id: string, input: RunInput) => call('runs:update', id, input),
    remove: (id: string) => call('runs:remove', id),
    restore: (id: string) => call('runs:restore', id),
    titles: () => call('runs:titles'),
    exportCsv: () => call('runs:exportCsv')
  },

  farms: {
    list: () => call('farms:list'),
    save: (farm: Farm) => call('farms:save', farm),
    remove: (id: string) => call('farms:remove', id),
    restore: (id: string) => call('farms:restore', id),
    exportFile: (id: string) => call('farms:export', id),
    importFile: () => call('farms:import')
  },

  data: {
    backup: () => call('data:backup')
  }
}

contextBridge.exposeInMainWorld('rpl', api)
