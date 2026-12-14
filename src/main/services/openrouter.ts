// Cliente do OpenRouter (API no formato da OpenAI). Cada usuário usa a própria chave.
// Nada aqui repete pedidos automaticamente: no plano grátis, tentativas que falham também contam no limite diário.
import { app } from 'electron'
import type { AiModel, ChatMessage, KeyInfo } from '../../shared/assistant'

const DEFAULT_BASE = 'https://openrouter.ai/api/v1'
/** Em desenvolvimento, RPL_OPENROUTER_URL aponta para um servidor de teste (nunca no app instalado). */
const base = (): string => (!app.isPackaged && process.env['RPL_OPENROUTER_URL']) || DEFAULT_BASE

export class AiError extends Error {}

function headers(key?: string): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': `RuneProjectLearn/${app.getVersion()}`,
    // identificação opcional do app no OpenRouter
    'HTTP-Referer': 'https://github.com/Talsview/Rune_Project_Learn',
    'X-Title': 'RuneProjectLearn'
  }
  if (key) h.Authorization = `Bearer ${key}`
  return h
}

/** Lê o motivo de um 429: limite do plano grátis (por minuto ou por dia) ou provedor do modelo sobrecarregado. */
export function rateLimitMessage(message: string, raw: string, limitSource: string): string {
  const all = `${message} ${raw} ${limitSource}`.toLowerCase()
  if (all.includes('per-day') || all.includes('per_day') || all.includes('daily'))
    return 'Você usou os pedidos grátis de hoje no OpenRouter. Eles voltam à meia-noite UTC (21h em Brasília).'
  if (all.includes('per-min') || all.includes('per_minute') || all.includes('free_tier_per_minute'))
    return 'Muitos pedidos grátis em 1 minuto (limite do OpenRouter: 20 por minuto). Espere um minuto e envie de novo.'
  return (
    'Os modelos grátis estão sobrecarregados no provedor agora (não é o seu limite: seus pedidos de hoje continuam). ' +
    'O app já tentou outros modelos grátis. Envie de novo em 1 minuto ou escolha outro modelo em Configurações → Assistente.'
  )
}

async function errorMessage(res: Response): Promise<string> {
  let detail = ''
  let raw = ''
  let source = ''
  try {
    const body = (await res.json()) as {
      error?: { message?: unknown; metadata?: { raw?: unknown; limit_source?: unknown } }
    }
    if (typeof body?.error?.message === 'string') detail = body.error.message.slice(0, 200)
    const md = body?.error?.metadata
    if (md) {
      raw =
        typeof md.raw === 'string' ? md.raw.slice(0, 300) : md.raw ? JSON.stringify(md.raw).slice(0, 300) : ''
      source = md.limit_source ? JSON.stringify(md.limit_source) : ''
    }
  } catch {
    /* corpo sem JSON */
  }
  switch (res.status) {
    case 401:
      return 'Chave do OpenRouter inválida ou apagada. Confira em Configurações → Assistente.'
    case 402:
      return 'Sem créditos para este modelo. Escolha um modelo gratuito (termina em “:free”) ou adicione créditos na sua conta do OpenRouter.'
    case 403:
      return 'O OpenRouter recusou o pedido' + (detail ? `: ${detail}` : '.')
    case 404:
      return 'Este modelo não está mais disponível. Escolha outro em Configurações → Assistente.'
    case 408:
      return 'O modelo demorou demais para responder. Tente de novo ou escolha outro modelo.'
    case 429:
      return rateLimitMessage(detail, raw, source)
    default:
      if (res.status >= 500)
        return 'O provedor do modelo está instável agora. Tente de novo em alguns minutos ou escolha outro modelo.'
      return `O OpenRouter respondeu com erro ${res.status}${detail ? `: ${detail}` : '.'}`
  }
}

async function request<T>(
  path: string,
  init: { method?: string; key?: string; body?: unknown; signal?: AbortSignal; timeoutMs?: number }
): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new Error('timeout')), init.timeoutMs ?? 20_000)
  const onAbort = () => ctrl.abort(new Error('cancelado'))
  init.signal?.addEventListener('abort', onAbort)
  try {
    const res = await fetch(base() + path, {
      method: init.method ?? 'GET',
      headers: headers(init.key),
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal
    })
    if (!res.ok) throw new AiError(await errorMessage(res))
    return (await res.json()) as T
  } catch (e) {
    if (e instanceof AiError) throw e
    if (init.signal?.aborted) throw new AiError('Pedido cancelado.')
    if (ctrl.signal.aborted) throw new AiError('O modelo demorou demais para responder. Tente de novo.')
    throw new AiError('Sem conexão com a internet ou o OpenRouter está fora do ar.')
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', onAbort)
  }
}

interface ChatResponse {
  model?: string
  choices?: { message?: { content?: unknown }; finish_reason?: string }[]
  error?: { message?: string }
}

export async function chat(
  key: string,
  model: string,
  messages: { role: 'system' | ChatMessage['role']; content: string }[],
  signal?: AbortSignal,
  fallbacks: string[] = []
): Promise<{ content: string; model: string }> {
  // com reservas, o próprio OpenRouter tenta o próximo modelo se o primeiro estiver sobrecarregado (um pedido só)
  const list = [model, ...fallbacks.filter((m) => m && m !== model)].slice(0, 3)
  const r = await request<ChatResponse>('/chat/completions', {
    method: 'POST',
    key,
    signal,
    timeoutMs: 120_000,
    body:
      list.length > 1
        ? { models: list, messages, temperature: 0.3, max_tokens: 3000 }
        : { model, messages, temperature: 0.3, max_tokens: 3000 }
  })
  if (r.error?.message) throw new AiError('O modelo respondeu com erro: ' + r.error.message.slice(0, 200))
  const content = r.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim())
    throw new AiError('O modelo devolveu uma resposta vazia. Tente de novo ou escolha outro modelo.')
  return { content, model: r.model ?? model }
}

interface KeyResponse {
  data?: {
    label?: unknown
    is_free_tier?: unknown
    free_model_daily_requests?: { used?: unknown; limit?: unknown; remaining?: unknown }
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Confere a chave e devolve o uso do plano grátis no dia (UTC). Não conta como pedido a modelo. */
export async function keyInfo(key: string): Promise<KeyInfo> {
  const r = await request<KeyResponse>('/key', { key })
  const d = r.data ?? {}
  const f = d.free_model_daily_requests ?? {}
  return {
    label: typeof d.label === 'string' ? d.label : '',
    freeTier: d.is_free_tier !== false,
    freeUsed: num(f.used),
    freeLimit: num(f.limit),
    freeRemaining: num(f.remaining)
  }
}

interface ModelsResponse {
  data?: { id?: unknown; name?: unknown; context_length?: unknown; pricing?: Record<string, unknown> }[]
}

/** Lista de modelos (pública). Gratuitos primeiro. */
export async function listModels(): Promise<AiModel[]> {
  const r = await request<ModelsResponse>('/models', {})
  const out: AiModel[] = []
  for (const m of r.data ?? []) {
    if (typeof m.id !== 'string') continue
    const p = m.pricing ?? {}
    const free = m.id.endsWith(':free') || (String(p.prompt) === '0' && String(p.completion) === '0')
    out.push({
      id: m.id,
      name: typeof m.name === 'string' ? m.name : m.id,
      contextLength: num(m.context_length),
      free
    })
  }
  return out.sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name))
}
