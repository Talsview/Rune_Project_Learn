// Motor de IA embutido no app (llama.cpp pelo node-llama-cpp): roda o modelo .gguf no próprio PC,
// sem instalar nada além do app. O modelo é baixado uma vez (quando o usuário decide usar a IA)
// e fica na pasta de dados do app.
import { app } from 'electron'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { AiDevice, LocalModelSpec } from '../../shared/assistant'

export class AiError extends Error {}

type Lib = typeof import('node-llama-cpp')
type Llama = Awaited<ReturnType<Lib['getLlama']>>
type Model = Awaited<ReturnType<Llama['loadModel']>>

let lib: Lib | null = null
/** O motor só é carregado quando a IA é usada (não pesa na abertura do app). */
async function load(): Promise<Lib> {
  if (!lib) lib = await import('node-llama-cpp')
  return lib
}

export const modelsDir = (): string => join(app.getPath('userData'), 'modelos')

export function modelFile(spec: LocalModelSpec): string {
  return join(modelsDir(), spec.fileName)
}

/** Arquivo do treino do app (adaptador), quando o modelo tem um. */
export function adapterFile(spec: LocalModelSpec): string | null {
  return spec.adapter ? join(modelsDir(), spec.adapter.fileName) : null
}

export function fileSize(path: string): number | null {
  try {
    return existsSync(path) ? statSync(path).size : null
  } catch {
    return null
  }
}

// ---------------- motor e modelo carregados ----------------

let engine: { device: AiDevice; llama: Llama } | null = null
let loaded: { path: string; device: AiDevice; model: Model } | null = null
let idle: ReturnType<typeof setTimeout> | null = null
/** Onde o modelo rodou da última vez (para mostrar na tela). */
let lastDevice: string | null = null

export const deviceUsed = (): string | null => lastDevice

async function getEngine(device: AiDevice): Promise<Llama> {
  if (engine && engine.device === device) return engine.llama
  await unload()
  await engine?.llama.dispose().catch(() => {})
  const { getLlama } = await load()
  try {
    // build 'never': usa só os binários prontos (o app instalado não tem compilador)
    const llama = await getLlama({ gpu: device === 'cpu' ? false : 'auto', build: 'never' })
    engine = { device, llama }
    return llama
  } catch (e) {
    if (device !== 'cpu') {
      // placa de vídeo sem suporte: cai para o processador
      const llama = await getLlama({ gpu: false, build: 'never' })
      engine = { device, llama }
      return llama
    }
    console.error('[ia] motor não iniciou', e)
    throw new AiError(
      'A IA não conseguiu iniciar neste computador. Tente “Só processador” em Configurações → Assistente.'
    )
  }
}

async function getModel(path: string, device: AiDevice): Promise<Model> {
  if (loaded && loaded.path === path && loaded.device === device) return loaded.model
  await unload()
  if (!existsSync(path)) throw new AiError('O arquivo do modelo não foi encontrado. Baixe o modelo de novo.')
  const llama = await getEngine(device)
  try {
    const model = await llama.loadModel({ modelPath: path, gpuLayers: device === 'cpu' ? 0 : 'auto' })
    loaded = { path, device, model }
    const gpu = llama.gpu
    lastDevice =
      device === 'cpu' || !gpu
        ? 'processador'
        : gpu === 'cuda'
          ? 'placa de vídeo (CUDA)'
          : `placa de vídeo (${gpu})`
    return model
  } catch (e) {
    console.error('[ia] modelo não abriu', e)
    throw new AiError(
      memoryMessage(e) ??
        'Não consegui abrir o modelo. O arquivo pode estar incompleto: baixe o modelo de novo.'
    )
  }
}

function memoryMessage(e: unknown): string | null {
  const m = String((e as Error)?.message ?? e).toLowerCase()
  if ((e as Error)?.name === 'InsufficientMemoryError' || m.includes('memory') || m.includes('vram'))
    return 'Faltou memória para o modelo. Feche o jogo ou programas pesados, ou mude para “Só processador” em Configurações → Assistente.'
  return null
}

/** Libera a memória (placa de vídeo e RAM) usada pelo modelo. */
export async function unload(): Promise<void> {
  if (idle) clearTimeout(idle)
  idle = null
  const m = loaded
  loaded = null
  await m?.model.dispose().catch(() => {})
}

// ---------------- conversa ----------------

export interface LlamaReply {
  content: string
  seconds: number
  tokensPerSecond: number | null
}

export async function chat(
  path: string,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts: {
    numCtx: number
    device: AiDevice
    keepLoaded: boolean
    signal?: AbortSignal
    /** Treino do app (adaptador LoRA) aplicado por cima do modelo. */
    adapter?: string | null
    maxTokens?: number
    /** Etapas para a tela: carregando o modelo, lendo a pergunta. */
    onStage?: (stage: 'carregando' | 'lendo') => void
    /** Texto da resposta enquanto é escrito. */
    onText?: (soFar: string) => void
  }
): Promise<LlamaReply> {
  if (idle) clearTimeout(idle)
  const { LlamaChatSession, Gemma4ChatWrapper } = await load()
  const started = Date.now()
  if (!(loaded && loaded.path === path && loaded.device === opts.device)) opts.onStage?.('carregando')
  const model = await getModel(path, opts.device)
  let context: Awaited<ReturnType<Model['createContext']>> | null = null
  try {
    try {
      if (opts.adapter && !existsSync(opts.adapter))
        throw new AiError('O arquivo do treino do app não foi encontrado. Baixe o modelo de novo.')
      context = await model.createContext({
        contextSize: opts.numCtx,
        ...(opts.adapter ? { lora: { adapters: [{ filePath: opts.adapter }] } } : {})
      })
    } catch (e) {
      console.error('[ia] contexto não abriu', e)
      throw new AiError(
        memoryMessage(e) ?? 'Não consegui preparar a IA. Feche o app, abra de novo e tente outra vez.'
      )
    }
    const system = messages.find((m) => m.role === 'system')?.content ?? ''
    const turns = messages.filter((m) => m.role !== 'system')
    const last = turns[turns.length - 1]
    if (!last || last.role !== 'user') throw new AiError('Escreva uma pergunta.')
    // Gemma 4: sem o modo de "pensar" (respostas diretas e mais rápidas num modelo pequeno)
    const isGemma4 =
      /gemma[-_ ]?4/i.test(path) || /gemma4/i.test(String(model.fileInfo?.metadata?.general?.name ?? ''))
    const session = new LlamaChatSession({
      contextSequence: context.getSequence(),
      systemPrompt: system,
      ...(isGemma4 ? { chatWrapper: new Gemma4ChatWrapper({ reasoning: false }) } : {})
    })
    session.setChatHistory([
      { type: 'system', text: system },
      ...turns
        .slice(0, -1)
        .map((m) =>
          m.role === 'user'
            ? { type: 'user' as const, text: m.content }
            : { type: 'model' as const, response: [m.content] }
        )
    ])
    opts.onStage?.('lendo')
    const genStart = Date.now()
    let soFar = ''
    const text = await session.prompt(last.content, {
      onTextChunk: opts.onText
        ? (chunk: string) => {
            soFar += chunk
            opts.onText!(soFar)
          }
        : undefined,
      maxTokens: opts.maxTokens ?? 1500,
      temperature: 0.3,
      budgets: { thoughtTokens: 0 },
      signal: opts.signal,
      stopOnAbortSignal: false
    })
    const genS = (Date.now() - genStart) / 1000
    const tokens = model.tokenize(text).length
    const content = text.trim()
    if (!content) throw new AiError('O modelo devolveu uma resposta vazia. Tente de novo.')
    return {
      content,
      seconds: (Date.now() - started) / 1000,
      tokensPerSecond: genS > 0 && tokens ? tokens / genS : null
    }
  } catch (e) {
    if (opts.signal?.aborted) throw new AiError('Pedido cancelado.')
    if (e instanceof AiError) throw e
    console.error('[ia] erro na resposta', e)
    throw new AiError(memoryMessage(e) ?? 'A IA se perdeu nessa resposta. Tente perguntar de novo.')
  } finally {
    await context?.dispose().catch(() => {})
    // por padrão a memória é liberada logo depois da resposta (não disputa a placa com o jogo);
    // com "manter carregado", libera depois de 5 minutos sem perguntas
    if (!opts.keepLoaded) await unload()
    else idle = setTimeout(() => void unload(), 5 * 60_000)
  }
}

// ---------------- download do modelo ----------------

let downloading: AbortController | null = null

export async function download(
  spec: LocalModelSpec,
  onProgress: (percent: number | null, status: string) => void
): Promise<string> {
  if (downloading) throw new AiError('O modelo já está baixando.')
  const { createModelDownloader } = await load()
  mkdirSync(modelsDir(), { recursive: true })
  downloading = new AbortController()
  try {
    const files = [
      { uri: spec.uri, fileName: spec.fileName, label: 'modelo' },
      ...(spec.adapter
        ? [{ uri: spec.adapter.uri, fileName: spec.adapter.fileName, label: 'treino do app' }]
        : [])
    ]
    let first = ''
    for (const f of files) {
      const dl = await createModelDownloader({
        modelUri: f.uri,
        dirPath: modelsDir(),
        fileName: f.fileName,
        skipExisting: true,
        deleteTempFileOnCancel: false, // permite continuar de onde parou
        onProgress: ({ totalSize, downloadedSize, averageSpeed }) => {
          const pct = totalSize > 0 ? Math.min(100, Math.floor((downloadedSize / totalSize) * 100)) : null
          const mb = (n: number) => (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
          onProgress(
            pct,
            `${files.length > 1 ? f.label + ': ' : ''}${mb(downloadedSize)} de ${mb(totalSize)} MB${averageSpeed > 0 ? ` · ${mb(averageSpeed)} MB/s` : ''}`
          )
        }
      })
      try {
        const path = await dl.download({ signal: downloading.signal })
        first ||= path
      } catch (e) {
        const m = String((e as Error).message)
        if (f.label !== 'modelo' && /401|403|404|not found|unauthori/i.test(m))
          throw new AiError(
            'Não consegui baixar o treino do app: o repositório no Hugging Face está privado ou o arquivo ainda não foi enviado.'
          )
        throw e
      }
    }
    return first
  } catch (e) {
    if (e instanceof AiError) throw e
    if (downloading?.signal.aborted)
      throw new AiError('Download cancelado. Clique em baixar de novo para continuar de onde parou.')
    throw new AiError(
      'O download do modelo falhou (' +
        (e as Error).message +
        '). Confira a internet e tente de novo: ele continua de onde parou.'
    )
  } finally {
    downloading = null
  }
}

export function cancelDownload(): void {
  downloading?.abort()
}

export const isDownloading = (): boolean => downloading !== null
