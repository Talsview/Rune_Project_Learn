// Modelo de IA rodando no próprio PC pelo Ollama (https://ollama.com). Nada sai do computador:
// o app conversa com o servidor local do Ollama (localhost:11434).
import { app } from 'electron'
import type { LocalModel, LocalStatus } from '../../shared/assistant'

const DEFAULT_BASE = 'http://127.0.0.1:11434'
/** Em desenvolvimento, RPL_OLLAMA_URL aponta para um servidor de teste (nunca no app instalado). */
const base = (): string => (!app.isPackaged && process.env['RPL_OLLAMA_URL']) || DEFAULT_BASE

export class AiError extends Error {}

export const NOT_RUNNING =
  'O Ollama não está aberto. Abra o app Ollama (ícone perto do relógio do Windows) e tente de novo. Se ainda não instalou, baixe em ollama.com/download.'

const missingModel = (model: string) =>
  `O modelo “${model}” não está instalado no Ollama. Em Configurações → Assistente, clique em “Baixar modelo” (ou rode no PowerShell: ollama pull ${model}).`

async function errorText(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown }
    return typeof body?.error === 'string' ? body.error : ''
  } catch {
    return ''
  }
}

function explain(status: number, detail: string, model: string): string {
  const d = detail.toLowerCase()
  if (status === 404 || (d.includes('model') && d.includes('not found'))) return missingModel(model)
  if (d.includes('out of memory') || d.includes('cuda') || d.includes('memory'))
    return 'Faltou memória na placa de vídeo para este modelo. Feche jogos e programas pesados, ou escolha um modelo menor em Configurações → Assistente.'
  console.error('[ollama]', status, detail)
  return 'O Ollama não conseguiu responder agora. Confira se ele está aberto e tente de novo.'
}

async function request(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal; timeoutMs?: number }
): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new Error('timeout')), init.timeoutMs ?? 10_000)
  const onAbort = () => ctrl.abort(new Error('cancelado'))
  init.signal?.addEventListener('abort', onAbort)
  try {
    return await fetch(base() + path, {
      method: init.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal
    })
  } catch {
    if (init.signal?.aborted) throw new AiError('Pedido cancelado.')
    if (ctrl.signal.aborted)
      throw new AiError(
        'O modelo demorou demais para responder. Na primeira pergunta ele ainda está carregando: tente de novo.'
      )
    throw new AiError(NOT_RUNNING)
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', onAbort)
  }
}

/** O Ollama está aberto? Quais modelos estão instalados? */
export async function status(): Promise<LocalStatus> {
  let version: string | null
  try {
    const r = await request('/api/version', { timeoutMs: 3000 })
    if (!r.ok) return { running: false, version: null, models: [] }
    version = String(((await r.json()) as { version?: unknown }).version ?? '') || null
  } catch {
    return { running: false, version: null, models: [] }
  }
  const r = await request('/api/tags', { timeoutMs: 5000 })
  const json = (r.ok ? await r.json() : {}) as {
    models?: { name?: unknown; model?: unknown; size?: unknown; details?: Record<string, unknown> }[]
  }
  const models: LocalModel[] = (json.models ?? [])
    .map((m) => ({
      name: String(m.name ?? m.model ?? ''),
      sizeBytes: typeof m.size === 'number' ? m.size : null,
      params: String(m.details?.parameter_size ?? ''),
      quant: String(m.details?.quantization_level ?? '')
    }))
    .filter((m) => m.name)
    .sort((a, b) => a.name.localeCompare(b.name))
  return { running: true, version, models }
}

/** O nome instalado bate com o escolhido? ("gemma4:e2b" = "gemma4:e2b"; "meu-modelo" = "meu-modelo:latest"). */
export const sameModel = (a: string, b: string): boolean => {
  const n = (x: string) => (x.includes(':') ? x : x + ':latest').toLowerCase()
  return n(a) === n(b)
}

interface ChatResponse {
  model?: string
  message?: { content?: unknown }
  error?: unknown
  total_duration?: number
  eval_count?: number
  eval_duration?: number
}

export async function chat(
  model: string,
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  opts: {
    numCtx: number
    signal?: AbortSignal
    /** Recebe o texto da resposta enquanto ela é escrita (liga o modo de streaming). */
    onText?: (soFar: string) => void
  }
): Promise<{ content: string; model: string; seconds: number | null; tokensPerSecond: number | null }> {
  const stream = !!opts.onText
  const send = (noThink: boolean) =>
    request('/api/chat', {
      method: 'POST',
      signal: opts.signal,
      // a primeira pergunta carrega o modelo na placa de vídeo: pode demorar
      timeoutMs: 300_000,
      body: {
        model,
        messages,
        stream,
        ...(noThink ? { think: false } : {}),
        options: { num_ctx: opts.numCtx, temperature: 0.3 }
      }
    })
  // "pensar" desligado: respostas diretas e mais rápidas. Modelos sem esse recurso recusam o campo.
  let res = await send(true)
  if (!res.ok) {
    const detail = await errorText(res)
    if (res.status === 400 && /think/i.test(detail)) res = await send(false)
    else throw new AiError(explain(res.status, detail, model))
  }
  if (!res.ok) throw new AiError(explain(res.status, await errorText(res), model))
  const r =
    stream && res.body ? await readStream(res.body, opts.onText!) : ((await res.json()) as ChatResponse)
  if (typeof r.error === 'string') throw new AiError(explain(500, r.error, model))
  const content = typeof r.message?.content === 'string' ? r.message.content.trim() : ''
  if (!content) throw new AiError('O modelo devolveu uma resposta vazia. Tente de novo.')
  const ns = (x: unknown) => (typeof x === 'number' && x > 0 ? x / 1e9 : null)
  const evalS = ns(r.eval_duration)
  return {
    content,
    model: r.model ?? model,
    seconds: ns(r.total_duration),
    tokensPerSecond: evalS && r.eval_count ? r.eval_count / evalS : null
  }
}

/** Junta as linhas JSON do streaming do /api/chat numa resposta só, avisando o texto parcial. */
async function readStream(
  body: ReadableStream<Uint8Array>,
  onText: (soFar: string) => void
): Promise<ChatResponse> {
  const reader = body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let text = ''
  let last: ChatResponse = {}
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line) continue
      let j: ChatResponse & { done?: boolean }
      try {
        j = JSON.parse(line)
      } catch {
        continue
      }
      if (typeof j.error === 'string') return j
      if (typeof j.message?.content === 'string' && j.message.content) {
        text += j.message.content
        onText(text)
      }
      last = j
    }
  }
  return { ...last, message: { content: text } }
}

/** Baixa um modelo, avisando o progresso. Lê as linhas JSON que o Ollama manda enquanto baixa. */
export async function pull(
  model: string,
  onProgress: (status: string, percent: number | null) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await request('/api/pull', {
    method: 'POST',
    body: { model, stream: true },
    signal,
    timeoutMs: 6 * 3_600_000
  })
  if (!res.ok || !res.body) throw new AiError(explain(res.status, await errorText(res), model))
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let ok = false
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (!line) continue
      let j: { status?: unknown; total?: unknown; completed?: unknown; error?: unknown }
      try {
        j = JSON.parse(line)
      } catch {
        continue
      }
      if (typeof j.error === 'string') throw new AiError(explain(500, j.error, model))
      const st = String(j.status ?? '')
      const total = typeof j.total === 'number' ? j.total : 0
      const comp = typeof j.completed === 'number' ? j.completed : 0
      onProgress(st, total > 0 ? Math.min(100, Math.round((comp / total) * 100)) : null)
      if (st === 'success') ok = true
    }
  }
  if (!ok) throw new AiError('O download do modelo parou no meio. Tente de novo.')
}
