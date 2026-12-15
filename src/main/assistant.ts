// Assistente no processo principal: monta o contexto com os dados locais e conversa com o modelo
// que roda no próprio PC (motor embutido do app ou Ollama). Nada da conversa sai do computador.
import {
  DEFAULT_LOCAL_MODEL,
  LOCAL_MODELS,
  type AiStatus,
  type AssistantSettings,
  buildSystemPrompt,
  recommend,
  summarizeRuns,
  trimHistory,
  wantsFarm,
  type ChatReply,
  type ChatRequest,
  type FarmBrief,
  type GuideCandidate,
  type PullProgress,
  type Recommendation
} from '../shared/assistant'
import { evaluateFarm, RHYTHM_LABELS, type Farm, type MarketLookup } from '../shared/farms'
import { durationMinutes } from '../shared/runs'
import { loadSettings } from './settings'
import * as ollama from './services/ollama'
import * as llama from './services/llama'
import { contextForQuestion } from './catalog'
import { countGuides, guideCandidates } from './db/guides'
import { listFarms, getFarm } from './db/farms'
import { listPrices } from './db/market'
import { listRuns } from './db/runs'

// ---------- guias (em memória enquanto não mudarem) ----------

let guideCache: { count: number; list: GuideCandidate[] } | null = null

function guides(): GuideCandidate[] {
  const count = countGuides()
  if (!guideCache || guideCache.count !== count) guideCache = { count, list: guideCandidates() }
  return guideCache.list
}

export function invalidateGuides(): void {
  guideCache = null
}

export function recommendations(opts: { query?: string; onlyEligible?: boolean }): Recommendation[] {
  return recommend(guides(), loadSettings().profile, { ...opts, limit: 60 })
}

// ---------- modelo local ----------

/** Arquivo do modelo do app (baixado ou escolhido pelo usuário). */
function localFile(a: AssistantSettings): {
  path: string
  name: string
  spec: (typeof LOCAL_MODELS)[number] | null
} {
  if (a.localModel === 'arquivo' && a.localPath)
    return { path: a.localPath, name: a.localPath.split(/[\\/]/).pop() ?? a.localPath, spec: null }
  const spec = LOCAL_MODELS.find((m) => m.id === a.localModel) ?? LOCAL_MODELS[0]
  return { path: llama.modelFile(spec), name: spec.name, spec }
}

export async function status(): Promise<AiStatus> {
  const a = loadSettings().assistant
  if (a.provider === 'ollama') {
    const o = await ollama.status()
    const installed = o.models.some((m) => ollama.sameModel(m.name, a.model))
    const size = o.models.find((m) => ollama.sameModel(m.name, a.model))?.sizeBytes ?? null
    return {
      provider: a.provider,
      ready: o.running && installed,
      modelName: a.model,
      installed,
      sizeBytes: size,
      downloadGb: null,
      device: null,
      ollama: o
    }
  }
  const f = localFile(a)
  const size = llama.fileSize(f.path)
  // arquivo pela metade (download parado) não conta como instalado
  const complete = size !== null && (!f.spec || size > f.spec.sizeGb * 0.8e9) && !llama.isDownloading()
  return {
    provider: a.provider,
    ready: a.provider === 'local' && complete,
    modelName: f.name,
    installed: complete,
    sizeBytes: size,
    downloadGb: f.spec?.sizeGb ?? null,
    device: llama.deviceUsed(),
    ollama: null
  }
}

let pulling: AbortController | null = null

/** Baixa o modelo escolhido (do app ou no Ollama), avisando o progresso por `notify`. */
export async function pullModel(model: string, notify: (p: PullProgress) => void): Promise<void> {
  const a = loadSettings().assistant
  if (a.provider !== 'ollama') {
    const f = localFile(a)
    if (!f.spec) throw new Error('Este modelo é um arquivo do seu computador: não há o que baixar.')
    const spec = f.spec
    try {
      notify({ model: spec.name, status: 'começando', percent: 0, done: false, error: null })
      await llama.download(spec, (percent, st) =>
        notify({ model: spec.name, status: st, percent, done: false, error: null })
      )
      notify({ model: spec.name, status: 'pronto', percent: 100, done: true, error: null })
    } catch (e) {
      notify({ model: spec.name, status: 'erro', percent: null, done: true, error: (e as Error).message })
      throw e
    }
    return
  }
  if (pulling) throw new Error('Já tem um modelo baixando.')
  const name = model.trim() || DEFAULT_LOCAL_MODEL
  pulling = new AbortController()
  try {
    await ollama.pull(
      name,
      (st, percent) => notify({ model: name, status: st, percent, done: false, error: null }),
      pulling.signal
    )
    notify({ model: name, status: 'success', percent: 100, done: true, error: null })
  } catch (e) {
    notify({ model: name, status: 'error', percent: null, done: true, error: (e as Error).message })
    throw e
  } finally {
    pulling = null
  }
}

export function cancelPull(): void {
  pulling?.abort()
  llama.cancelDownload()
}

/** Libera a memória do modelo do app (ao trocar de modelo ou desligar a IA). */
export function unloadLocal(): Promise<void> {
  return llama.unload()
}

// ---------- conversa ----------

const inflight = new Map<string, AbortController>()

export function cancel(id: string): void {
  inflight.get(id)?.abort()
}

function marketLookup(): MarketLookup {
  const map = new Map(listPrices().map((p) => [p.name.toLowerCase(), { price: p.price, limit: p.limit }]))
  return (name) => map.get(name.trim().toLowerCase())
}

function farmBrief(f: Farm, lookup: MarketLookup): FarmBrief {
  const ev = evaluateFarm(f, lookup)
  return {
    name: f.name,
    mode: RHYTHM_LABELS[f.rhythm.mode],
    profitPerHour: ev.results?.profitPerHour ?? null,
    xpPerHour: ev.results?.xpPerHour ?? null,
    errors: ev.errorCount
  }
}

/** Versão do farm para a IA: sem ids e datas (economiza texto e evita confusão). */
export function farmForAi(f: Farm): Record<string, unknown> {
  const strip = (list: object[], drop: string[] = []) =>
    list.map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'id' && !drop.includes(k))))
  return {
    name: f.name,
    description: f.description,
    category: f.category,
    intensity: f.intensity,
    members: f.members,
    requirements: f.requirements,
    rhythm: f.rhythm,
    inputs: strip(f.inputs),
    items: strip(f.items, ['note']),
    xp: strip(f.xp),
    formulas: strip(f.formulas)
  }
}

function safe(fn: () => string): string {
  try {
    return fn()
  } catch {
    return ''
  }
}

function isoDay(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function chat(req: ChatRequest): Promise<ChatReply> {
  const settings = loadSettings()
  if (settings.assistant.provider === 'none')
    throw new Error('O assistente com IA está desligado. Ligue em Configurações → Assistente.')

  // modelo pequeno, contexto enxuto: menos histórico e menos guias que um modelo grande na nuvem
  const history = trimHistory(req.messages ?? [], 8, 10_000)
  const question = [...history].reverse().find((m) => m.role === 'user')?.content ?? ''
  if (!question.trim()) throw new Error('Escreva uma pergunta.')

  // guias: primeiro os ligados à pergunta; se nada bater, os melhores para o perfil
  const all = guides()
  const picked = recommend(all, settings.profile, { query: question, limit: 8 })
  if (picked.length < 4)
    for (const r of recommend(all, settings.profile, { onlyEligible: true, limit: 8 }))
      if (picked.length < 8 && !picked.some((p) => p.guide.key === r.guide.key)) picked.push(r)

  const lookup = marketLookup()
  const farms = listFarms().slice(0, 20)
  let attached = null
  if (req.farmId) {
    const f = getFarm(req.farmId)
    const prices = f.items
      .filter((it) => it.wikiName)
      .map((it) => ({ name: it.wikiName, price: lookup(it.wikiName)?.price }))
      .filter((p): p is { name: string; price: number } => typeof p.price === 'number')
    attached = { json: JSON.stringify(farmForAi(f)), prices }
  }
  const runs = settings.assistant.includeRuns
    ? summarizeRuns(listRuns({ from: isoDay(-30) }), 30, durationMinutes)
    : null

  const system = buildSystemPrompt({
    today: isoDay(),
    profile: settings.profile,
    guides: picked,
    farms: farms.map((f) => farmBrief(f, lookup)),
    attached,
    runs,
    appData: safe(() => contextForQuestion(question)),
    farmHelp: wantsFarm(question, !!attached)
  })

  const a = settings.assistant
  // contexto do tamanho da conversa (cerca de 3 letras por token), entre 4 mil e 8 mil tokens:
  // mais que isso deixa um modelo pequeno lento numa placa de 4 GB
  const chars = system.length + history.reduce((n, m) => n + m.content.length, 0)
  const numCtx = Math.min(8192, Math.max(4096, Math.ceil((chars / 3 + 1500) / 1024) * 1024))
  const ctrl = new AbortController()
  const id = String(req.id || Math.random())
  inflight.set(id, ctrl)
  try {
    const msgs = [{ role: 'system' as const, content: system }, ...history]
    let r: { content: string; model: string; seconds: number | null; tokensPerSecond: number | null }
    if (a.provider === 'ollama') {
      r = await ollama.chat(a.model || DEFAULT_LOCAL_MODEL, msgs, { numCtx, signal: ctrl.signal })
    } else {
      const f = localFile(a)
      if (!llama.fileSize(f.path))
        throw new Error('O modelo ainda não foi baixado. Abra o Assistente e clique em “Ativar assistente”.')
      const out = await llama.chat(f.path, msgs, {
        numCtx,
        device: a.device,
        keepLoaded: a.keepLoaded,
        signal: ctrl.signal
      })
      r = { ...out, model: f.name }
    }
    return {
      content: r.content,
      model: r.model,
      guides: picked.map((p) => p.guide.activity + (p.guide.version ? ` (${p.guide.version})` : '')),
      seconds: r.seconds,
      tokensPerSecond: r.tokensPerSecond
    }
  } finally {
    inflight.delete(id)
  }
}
