// Processo principal: cria a janela e responde aos pedidos da interface.
import { app, BrowserWindow, ipcMain, shell, Menu, dialog, screen } from 'electron'
import { join } from 'node:path'
import { friendlyError } from './friendly'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { backup } from 'node:sqlite'
import iconPng from '../../resources/icon.png?asset'
import iconIco from '../../resources/icon.ico?asset'

// Windows usa o .ico (vários tamanhos, nítido na barra de tarefas); os outros sistemas, o .png
const icon = process.platform === 'win32' ? iconIco : iconPng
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
import { fetchHiscores } from './services/hiscores'
import { checkUpdate } from './services/updates'
import { buildDataset, datasetSummary, toJsonl } from '../shared/dataset'
import notebook from '../../training/treinar_rpl_colab.ipynb?raw'
import notebookKaggle from '../../training/treinar_rpl_kaggle.ipynb?raw'
import { RSN_RE } from '../shared/assistant'
import { approvedExamples, saveExample, countExamples, examplesJsonl, clearExamples } from './db/examples'
import { sanitizeFarm } from '../shared/farms'
import type { ChatRequest, EvalProgress } from '../shared/assistant'

let win: BrowserWindow | null = null

/** Domínios que podem ser abertos no navegador do usuário. */
const SAFE_HOSTS = new Set(['runescape.wiki', 'pt.runescape.wiki', 'github.com', 'ollama.com'])

function openSafe(url: string): void {
  try {
    const u = new URL(url)
    if (u.protocol === 'https:' && SAFE_HOSTS.has(u.hostname)) void shell.openExternal(u.toString())
  } catch {
    /* url inválida: ignora */
  }
}

function createWindow(): void {
  // cabe em qualquer tela: até 1320×840, sem passar de 92% da área livre (notebook com zoom de 150% incluso)
  const area = screen.getPrimaryDisplay().workAreaSize
  win = new BrowserWindow({
    width: Math.min(1320, Math.round(area.width * 0.92)),
    height: Math.min(840, Math.round(area.height * 0.92)),
    minWidth: Math.min(720, area.width),
    minHeight: Math.min(520, area.height),
    show: false,
    title: 'RuneProjectLearn',
    backgroundColor: '#0e1120',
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
  win.on('enter-full-screen', () => win?.webContents.send('app:fullscreen', true))
  win.on('leave-full-screen', () => win?.webContents.send('app:fullscreen', false))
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
      return { ok: false, error: friendlyError(err) }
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
  handle('app:toggleFullscreen', (on: unknown) => {
    if (!win) return false
    win.setFullScreen(typeof on === 'boolean' ? on : !win.isFullScreen())
    return win.isFullScreen()
  })
  handle('app:isFullscreen', () => win?.isFullScreen() ?? false)
  handle('app:checkUpdate', () => checkUpdate(app.getVersion()))
  handle('settings:set', (patch: unknown) => {
    const p = (patch ?? {}) as Record<string, unknown>
    // trocou de modelo, de placa/processador ou desligou a IA: libera a memória do modelo carregado
    if (p.assistant !== undefined) void assistant.unloadLocal()
    return saveSettings(p)
  })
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
  handle('ai:status', () => assistant.status())
  handle('ai:pull', (model: unknown) => {
    const name = String(model ?? '').trim()
    if (name && !/^[\w.-]+(\/[\w.-]+)*(:[\w.-]+)?$/.test(name)) throw new Error('Nome de modelo inválido.')
    // o download continua em segundo plano; o progresso chega pelo canal ai:pullProgress
    void assistant.pullModel(name, (p) => win?.webContents.send('ai:pullProgress', p)).catch(() => {})
    return true
  })
  handle('ai:cancelPull', () => assistant.cancelPull())
  handle('ai:pickModelFile', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Escolher modelo (.gguf)',
      properties: ['openFile'],
      filters: [{ name: 'Modelo GGUF', extensions: ['gguf'] }]
    })
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0]
  })
  handle('ai:unload', () => assistant.unloadLocal())
  handle('ai:compare', (count: unknown) => {
    const n = Math.min(60, Math.max(4, Math.floor(Number(count) || 20)))
    // roda em segundo plano; o progresso chega pelo canal ai:compareProgress
    const send = (p: EvalProgress): void => win?.webContents.send('ai:compareProgress', p)
    void assistant.compareModels(n, send).catch((e: unknown) =>
      // erros antes de começar (nenhum modelo baixado, catálogo vazio) também aparecem na tela
      send({
        model: '',
        done: 0,
        total: 0,
        finished: true,
        error: e instanceof Error ? e.message : String(e),
        results: []
      })
    )
    return true
  })
  handle('ai:cancelCompare', () => assistant.cancelCompare())
  handle('ai:chat', (req: unknown) =>
    assistant.chat((req ?? {}) as ChatRequest, (p) => win?.webContents.send('ai:chatProgress', p))
  )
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
  handle('ai:exportDataset', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Escolha a pasta para salvar os dados de treino',
      properties: ['openDirectory', 'createDirectory']
    })
    if (r.canceled || !r.filePaths[0]) return null
    const dir = r.filePaths[0]
    const { train, test } = buildDataset({ ...catalog.datasetSource(), approved: approvedExamples() })
    if (train.length < 100)
      throw new Error(
        'Poucos dados para treinar. Baixe as receitas, os guias e os nomes da wiki (Configurações) e atualize os preços.'
      )
    writeFileSync(join(dir, 'rpl-treino.jsonl'), toJsonl(train), 'utf8')
    writeFileSync(join(dir, 'rpl-prova.jsonl'), toJsonl(test), 'utf8')
    writeFileSync(join(dir, 'treinar_rpl_colab.ipynb'), notebook, 'utf8')
    writeFileSync(join(dir, 'treinar_rpl_kaggle.ipynb'), notebookKaggle, 'utf8')
    writeFileSync(
      join(dir, 'LEIA-ME.txt'),
      [
        'Dados de treino do RuneProjectLearn',
        '',
        `rpl-treino.jsonl: ${train.length} conversas para treinar`,
        `rpl-prova.jsonl: ${test.length} conversas separadas para conferir o modelo depois`,
        'treinar_rpl_colab.ipynb: caderno do Google Colab que treina o Gemma 4 E2B e gera o adaptador (recomendado)',
        'treinar_rpl_kaggle.ipynb: o mesmo no Kaggle (conta com placa de vídeo liberada)',
        '',
        'Como usar (Colab):',
        '1. colab.research.google.com > Arquivo > Fazer upload de notebook > treinar_rpl_colab.ipynb',
        '2. Ambiente de execução > Alterar o tipo de ambiente de execução > GPU T4',
        '3. Rode as células na ordem; na etapa 2, envie os dois arquivos .jsonl',
        '4. A célula 9 guarda o adaptador (rpl-lora-gemma4-e2b.gguf) no seu Hugging Face e no Google Drive',
        '5. No app: Configurações > Assistente > Modelo > Gemma 4 E2B + treino do app',
        '',
        'Conteúdo da RuneScape Wiki sob licença Creative Commons (atribuição).'
      ].join('\r\n'),
      'utf8'
    )
    return { dir, train: train.length, test: test.length, summary: datasetSummary([...train, ...test]) }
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

  // LGPD: apagar tudo que o app guardou neste computador e recomeçar do zero
  handle('data:wipe', async (opts: unknown) => {
    const withModels = !!(opts as { models?: unknown } | null)?.models
    await assistant.unloadLocal().catch(() => {})
    if (catalogTimer) clearInterval(catalogTimer)
    closeDb()
    const dir = app.getPath('userData')
    const files = [
      'runeprojectlearn.db',
      'runeprojectlearn.db-wal',
      'runeprojectlearn.db-shm',
      'preferencias.json'
    ]
    for (const f of files) rmSync(join(dir, f), { force: true })
    if (withModels) rmSync(join(dir, 'modelos'), { recursive: true, force: true })
    app.relaunch()
    setTimeout(() => app.exit(0), 300)
    return true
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
    // ID próprio no modo de desenvolvimento: senão o Windows mostra na barra o ícone do app instalado
    app.setAppUserModelId(
      app.isPackaged ? 'com.talsview.runeprojectlearn' : 'com.talsview.runeprojectlearn.dev'
    )
    Menu.setApplicationMenu(null)
    try {
      openDb()
    } catch (err) {
      console.error('[dados] não abriu', err)
      dialog.showErrorBox(
        'Não consegui abrir os seus dados',
        'O RuneProjectLearn não conseguiu abrir o arquivo onde guarda seus registros. Nada foi apagado.\n\n' +
          'O que fazer: feche outras janelas do app (inclusive na bandeja do Windows) e abra de novo. ' +
          'Se continuar, envie uma mensagem pela página do projeto no GitHub.\n\n' +
          `Seus dados estão em: ${dbPath()}`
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
    // versão nova no GitHub: avisa uma vez por abertura (sem internet ou repositório privado: fica quieto)
    setTimeout(() => {
      checkUpdate(app.getVersion())
        .then((u) => {
          if (u.newer) win?.webContents.send('app:update', u)
        })
        .catch(() => {})
    }, 15_000)
    catalogTimer = setInterval(() => catalog.scheduledSync(), 3_600_000)
  })

  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    market.stopScheduler()
    if (catalogTimer) clearInterval(catalogTimer)
    closeDb()
  })
}
