// Ponte segura: a interface só enxerga as funções listadas aqui, em window.rpl.
import { contextBridge, ipcRenderer } from 'electron'
import type { IpcResult, RplApi, Settings } from '../shared/types'
import type { RunFilter, RunInput } from '../shared/runs'
import type { Farm } from '../shared/farms'
import type { ChatProgress, ChatRequest, EvalProgress, PullProgress } from '../shared/assistant'
import type { UpdateInfo } from '../shared/types'

async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const res = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  if (!res.ok) throw new Error(res.error)
  return res.value
}

/** Ouve um aviso do processo principal; devolve a função para parar de ouvir. */
function listen(channel: string, cb: () => void): () => void {
  const handler = (): void => cb()
  ipcRenderer.on(channel, handler)
  return () => {
    ipcRenderer.removeListener(channel, handler)
  }
}

const api: RplApi = {
  info: () => call('app:info'),
  checkUpdate: () => call('app:checkUpdate'),
  toggleFullscreen: (on?: boolean) => call('app:toggleFullscreen', on),
  isFullscreen: () => call('app:isFullscreen'),
  onFullscreen: (cb: (on: boolean) => void) => {
    const handler = (_e: unknown, on: boolean): void => cb(on)
    ipcRenderer.on('app:fullscreen', handler)
    return () => {
      ipcRenderer.removeListener('app:fullscreen', handler)
    }
  },
  onUpdate: (cb: (u: UpdateInfo) => void) => {
    const handler = (_e: unknown, u: UpdateInfo): void => cb(u)
    ipcRenderer.on('app:update', handler)
    return () => {
      ipcRenderer.removeListener('app:update', handler)
    }
  },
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

  market: {
    state: () => call('market:state'),
    refresh: () => call('market:refresh'),
    addWatch: (name: string, label: string) => call('market:addWatch', name, label),
    removeWatch: (name: string) => call('market:removeWatch', name),
    history: (name: string) => call('market:history', name),
    search: (q: string) => call('market:search', q),
    onUpdated: (cb: () => void) => listen('market:updated', cb)
  },

  profile: {
    importFromGame: (name: string) => call('profile:import', name)
  },
  catalog: {
    status: () => call('catalog:status'),
    syncRecipes: () => call('catalog:syncRecipes'),
    syncNames: () => call('catalog:syncNames'),
    search: (q: string) => call('catalog:search', q),
    names: () => call('catalog:names'),
    discover: (
      start: string,
      buy: boolean,
      opts?: { showLocked?: boolean; gatherRate?: number; skill?: string }
    ) => call('catalog:discover', start, buy, opts ?? {}),
    skills: () => call('catalog:skills'),
    bySkill: (skill: string, buy: boolean) => call('catalog:bySkill', skill, buy),
    onUpdated: (cb: () => void) => listen('catalog:updated', cb)
  },
  guides: {
    status: () => call('guides:status'),
    sync: () => call('guides:sync'),
    list: (q?: string) => call('guides:list', q ?? ''),
    get: (key: string) => call('guides:get', key),
    onUpdated: (cb: () => void) => listen('guides:updated', cb)
  },

  assistant: {
    status: () => call('ai:status'),
    pull: (model: string) => call('ai:pull', model),
    cancelPull: () => call('ai:cancelPull'),
    pickModelFile: () => call('ai:pickModelFile'),
    unload: () => call('ai:unload'),
    compare: (count: number) => call('ai:compare', count),
    cancelCompare: () => call('ai:cancelCompare'),
    onCompare: (cb: (p: EvalProgress) => void) => {
      const handler = (_e: unknown, p: EvalProgress): void => cb(p)
      ipcRenderer.on('ai:compareProgress', handler)
      return () => {
        ipcRenderer.removeListener('ai:compareProgress', handler)
      }
    },
    onPull: (cb: (p: PullProgress) => void) => {
      const handler = (_e: unknown, p: PullProgress): void => cb(p)
      ipcRenderer.on('ai:pullProgress', handler)
      return () => {
        ipcRenderer.removeListener('ai:pullProgress', handler)
      }
    },
    chat: (req: ChatRequest) => call('ai:chat', req),
    onChatProgress: (cb: (p: ChatProgress) => void) => {
      const handler = (_e: unknown, p: ChatProgress): void => cb(p)
      ipcRenderer.on('ai:chatProgress', handler)
      return () => {
        ipcRenderer.removeListener('ai:chatProgress', handler)
      }
    },
    cancel: (id: string) => call('ai:cancel', id),
    recommend: (opts: { query?: string; onlyEligible?: boolean }) => call('ai:recommend', opts),
    saveExample: (question: string, farmJson: string, model: string) =>
      call('ai:saveExample', question, farmJson, model),
    examplesCount: () => call('ai:examplesCount'),
    exportExamples: () => call('ai:exportExamples'),
    clearExamples: () => call('ai:clearExamples'),
    exportDataset: () => call('ai:exportDataset')
  },

  data: {
    backup: () => call('data:backup'),
    wipe: (opts: { models: boolean }) => call('data:wipe', opts)
  }
}

contextBridge.exposeInMainWorld('rpl', api)
