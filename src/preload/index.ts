// Ponte segura: a interface só enxerga as funções listadas aqui, em window.rpl.
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcResult, RplApi, Settings } from '../shared/types'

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
  openLink: (url: string) => call('link:open', url)
}

contextBridge.exposeInMainWorld('rpl', api)
