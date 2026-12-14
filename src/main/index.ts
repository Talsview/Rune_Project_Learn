// Processo principal: cria a janela e responde aos pedidos da interface.
import { app, BrowserWindow, ipcMain, shell, Menu, dialog } from 'electron'
import { join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { backup } from 'node:sqlite'
import icon from '../../resources/icon.png?asset'
import { loadSettings, saveSettings } from './settings'
import { openDb, closeDb, getDb, dbPath } from './db'
import { listRuns, createRun, updateRun, removeRun, restoreRun, runTitles, runsCsv } from './db/runs'
import type { RunFilter, RunInput } from '../shared/runs'
import { listFarms, getFarm, saveFarm, removeFarm, restoreFarm } from './db/farms'
import { fromRplFarm, toRplFarm } from '../shared/farms'
import * as market from './market'
import { addWatch, removeWatch } from './db/market'
import { listGuides, getGuide } from './db/guides'
import { searchItems } from './services/wiki'
import type { IpcResult } from '../shared/types'
import * as assistant from './assistant'
import * as catalog from './catalog'
import * as secrets from './secrets'
import * as openrouter from './services/openrouter'
import { fetchHiscores } from './services/hiscores'
import { RSN_RE } from '../shared/assistant'
import { saveExample, countExamples, examplesJsonl, clearExamples } from './db/examples'
import { sanitizeFarm } from '../shared/farms'
import type { ChatRequest } from '../shared/assistant'

let win: BrowserWindow | null = null

/** Domínios que podem ser abertos no navegador do usuário. */
const SAFE_HOSTS = new Set(['runescape.wiki', 'pt.runescape.wiki', 'github.com', 'openrouter.ai'])

function openSafe(url: string): void {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' && SAFE_HOSTS.has(u.hostname)) void shell.openExternal(u.toString())
  } catch {
    /* url inválida: ignora */
  }
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    show: false,
    title: 'RuneProjectLearn',
    backgroundColor: '#16181c',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    openSafe(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl && url.startsWith(devUrl)) return
    if (!url.startsWith('file://')) {
      event.preventDefault()
      openSafe(url)
    }
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** Registra um canal IPC que sempre devolve { ok, value } ou { ok, error }. */
function handle<A extends unknown[], R>(channel: string, fn: (...args: A) => R | Promise<R>): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<IpcResult<R>> => {
    try {
      return { ok: true, value: await fn(...(args as A)) }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}

function registerIpc(): void {
  handle('app:info', () => ({
    version: app.getVersion(),
    dataPath: app.getPath('userData'),
    dbPath: dbPath(),
    electron: process.versions.electron
  }))
  handle('settings:get', () => loadSettings())
  handle('settings:set', (patch: unknown) => saveSettings((patch ?? {}) as Record<string, unknown>))
  handle('profile:import', (name: unknown) => {
    const n = String(name ?? '').trim()
    if (!RSN_RE.test(n)) throw new Error('Nome inválido: até 12 letras, números, espaço, - ou _.')
    return fetchHiscores(n)
  })
  handle('app:openDataFolder', async () => {
    await shell.openPath(app.getPath('userData'))
  })
  handle('link:open', (url: unknown) => openSafe(String(url)))

  // registros
  handle('runs:list', (filter: unknown) => listRuns((filter ?? {}) as RunFilter))
  handle('runs:create', (input: unknown) => createRun(input as RunInput))
  handle('runs:update', (id: unknown, input: unknown) => updateRun(String(id), input as RunInput))
  handle('runs:remove', (id: unknown) => removeRun(String(id)))
  handle('runs:restore', (id: unknown) => restoreRun(String(id)))
  handle('runs:titles', () => runTitles())
  handle('runs:exportCsv', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exportar registros',
      defaultPath: `RuneProjectLearn-registros-${today()}.csv`,
      filters: [{ name: 'Planilha CSV', extensions: ['csv'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, runsCsv(), 'utf8')
    return r.filePath
  })

  // farms
  handle('farms:list', () => listFarms())
  handle('farms:save', (farm: unknown) => {
    const saved = saveFarm(farm)
    void market.refreshPrices() // itens novos do farm passam a ser acompanhados
    return saved
  })
  handle('farms:remove', (id: unknown) => removeFarm(String(id)))
  handle('farms:restore', (id: unknown) => restoreFarm(String(id)))
  handle('farms:export', async (id: unknown) => {
    const farm = getFarm(String(id))
    const safe = farm.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'farm'
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exportar farm',
      defaultPath: `${safe}.rplfarm`,
      filters: [{ name: 'Farm do RuneProjectLearn', extensions: ['rplfarm'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, toRplFarm(farm, app.getVersion()), 'utf8')
    return r.filePath
  })
  handle('farms:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Importar farm',
      properties: ['openFile'],
      filters: [{ name: 'Farm do RuneProjectLearn', extensions: ['rplfarm', 'json'] }]
    })
    if (r.canceled || !r.filePaths[0]) return null
    const text = readFileSync(r.filePaths[0], 'utf8')
    if (text.length > 2_000_000) throw new Error('Arquivo grande demais para ser um farm.')
    return saveFarm(fromRplFarm(text))
  })

  // mercado
  handle('market:state', () => market.marketState())
  handle('market:refresh', () => market.refreshPrices())
  handle('market:addWatch', async (name: unknown, label: unknown) => {
    addWatch(String(name ?? ''), String(label ?? ''))
    return market.refreshPrices()
  })
  handle('market:removeWatch', (name: unknown) => {
    removeWatch(String(name ?? ''))
    return market.marketState()
  })
  handle('market:history', (name: unknown) => market.priceHistory(String(name ?? '')))
  handle('market:search', (q: unknown) => searchItems(String(q ?? '')))

  // guias da wiki
  handle('guides:status', () => market.guidesStatus())
  handle('guides:sync', async () => {
    const st = await market.syncGuides()
    assistant.invalidateGuides()
    return st
  })
  handle('catalog:status', () => catalog.status())
  handle('catalog:syncRecipes', () => catalog.syncRecipes())
  handle('catalog:syncNames', () => catalog.syncNames())
  handle('catalog:search', (q: unknown) => catalog.search(String(q ?? '')))
  handle('catalog:names', () => catalog.names())
  handle('catalog:discover', (start: unknown, buy: unknown, opts: unknown) =>
    catalog.runDiscovery(
      String(start ?? ''),
      buy === true,
      (opts ?? {}) as { showLocked?: boolean; gatherRate?: number; skill?: string }
    )
  )
  handle('catalog:skills', () => catalog.skills())
  handle('catalog:bySkill', (skill: unknown, buy: unknown) =>
    catalog.bySkill(String(skill ?? ''), buy === true)
  )
  handle('guides:list', (q: unknown) => listGuides(String(q ?? '')))
  handle('guides:get', (key: unknown) => getGuide(String(key ?? '')))

  // assistente
  handle('ai:keyStatus', () => secrets.keyStatus())
  handle('ai:saveKey', async (input: unknown) => {
    const key = secrets.normalizeKey(input)
    const info = await openrouter.keyInfo(key) // só guarda se o OpenRouter aceitar
    secrets.writeKey(key)
    return info
  })
  handle('ai:clearKey', () => {
    secrets.clearKey()
    return secrets.keyStatus()
  })
  handle('ai:keyInfo', () => assistant.keyInfo())
  handle('ai:models', (force: unknown) => assistant.models(force === true))
  handle('ai:chat', (req: unknown) => assistant.chat((req ?? {}) as ChatRequest))
  handle('ai:cancel', (id: unknown) => assistant.cancel(String(id ?? '')))
  handle('ai:recommend', (opts: unknown) => {
    const o = (opts ?? {}) as { query?: unknown; onlyEligible?: unknown }
    return assistant.recommendations({
      query: typeof o.query === 'string' ? o.query.slice(0, 200) : '',
      onlyEligible: o.onlyEligible === true
    })
  })
  handle('ai:saveExample', (question: unknown, farmJson: unknown, model: unknown) => {
    if (!loadSettings().assistant.saveExamples) return countExamples()
    // só guarda farms bem formados, no formato enviado à IA (sem ids)
    const farm = sanitizeFarm(JSON.parse(String(farmJson ?? '{}')), { newId: true })
    saveExample(
      String(question ?? ''),
      JSON.stringify(assistant.farmForAi(farm), null, 2),
      String(model ?? '')
    )
    return countExamples()
  })
  handle('ai:examplesCount', () => countExamples())
  handle('ai:exportExamples', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Exportar exemplos do assistente',
      defaultPath: `RuneProjectLearn-exemplos-${today()}.jsonl`,
      filters: [{ name: 'JSON Lines', extensions: ['jsonl'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, examplesJsonl() + '\n', 'utf8')
    return r.filePath
  })
  handle('ai:clearExamples', () => {
    clearExamples()
    return 0
  })

  // backup do banco (cópia consistente, mesmo com o app aberto)
  handle('data:backup', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Salvar backup',
      defaultPath: `RuneProjectLearn-backup-${today()}.db`,
      filters: [{ name: 'Banco de dados', extensions: ['db'] }]
    })
    if (r.canceled || !r.filePath) return null
    await backup(getDb(), r.filePath)
    return r.filePath
  })
}

let catalogTimer: NodeJS.Timeout | null = null

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.talsview.runeprojectlearn')
    Menu.setApplicationMenu(null)
    try {
      openDb()
    } catch (err) {
      dialog.showErrorBox(
        'Não foi possível abrir os dados',
        `${(err as Error).message}\n\nSeus dados estão em: ${dbPath()}\nFeche outras cópias do app e tente de novo.`
      )
      app.quit()
      return
    }
    registerIpc()
    createWindow()
    market.startScheduler(
      () => loadSettings().priceRefreshMin,
      (channel) => win?.webContents.send(channel)
    )
    catalog.setNotify((channel) => win?.webContents.send(channel))
    setTimeout(() => catalog.scheduledSync(), 5000)
    catalogTimer = setInterval(() => catalog.scheduledSync(), 3_600_000)
  })

  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    market.stopScheduler()
    if (catalogTimer) clearInterval(catalogTimer)
    closeDb()
  })
}
