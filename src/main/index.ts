// Processo principal: cria a janela e responde aos pedidos da interface.
import { app, BrowserWindow, ipcMain, shell, Menu } from 'electron'
import { join } from 'node:path'
import icon from '../../resources/icon.png?asset'
import { loadSettings, saveSettings } from './settings'
import type { IpcResult } from '../shared/types'

let win: BrowserWindow | null = null

/** Domínios que podem ser abertos no navegador do usuário. */
const SAFE_HOSTS = new Set([
  'runescape.wiki',
  'pt.runescape.wiki',
  'github.com',
  'platform.deepseek.com',
  'api-docs.deepseek.com'
])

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
    electron: process.versions.electron
  }))
  handle('settings:get', () => loadSettings())
  handle('settings:set', (patch: unknown) => saveSettings((patch ?? {}) as Record<string, unknown>))
  handle('app:openDataFolder', async () => {
    await shell.openPath(app.getPath('userData'))
  })
  handle('link:open', (url: unknown) => openSafe(String(url)))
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
    registerIpc()
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
