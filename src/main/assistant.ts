// Assistente no processo principal: monta o contexto com os dados locais e conversa com o OpenRouter.
import {
  buildSystemPrompt,
  fallbackModels,
  pickDefaultModel,
  recommend,
  summarizeRuns,
  trimHistory,
  type AiModel,
  type ChatReply,
  type ChatRequest,
  type FarmBrief,
  type GuideCandidate,
  type KeyInfo,
  type Recommendation
} from '../shared/assistant'
import { evaluateFarm, RHYTHM_LABELS, type Farm, type MarketLookup } from '../shared/farms'
import { durationMinutes } from '../shared/runs'
import { loadSettings, saveSettings } from './settings'
import { readKey } from './secrets'
import * as openrouter from './services/openrouter'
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

// ---------- modelos ----------

let modelCache: { at: number; list: AiModel[] } | null = null

export async function models(force = false): Promise<AiModel[]> {
  if (!force && modelCache && Date.now() - modelCache.at < 3_600_000) return modelCache.list
  const list = await openrouter.listModels()
  modelCache = { at: Date.now(), list }
  return list
}

async function currentModel(): Promise<string> {
  const s = loadSettings()
  if (s.assistant.model) return s.assistant.model
  const chosen = pickDefaultModel(await models())
  if (!chosen) throw new Error('Não encontrei nenhum modelo gratuito no OpenRouter agora. Tente mais tarde.')
  saveSettings({ assistant: { ...s.assistant, model: chosen } })
  return chosen
}

// ---------- chave ----------

export async function keyInfo(): Promise<KeyInfo | null> {
  const key = readKey()
  return key ? openrouter.keyInfo(key) : null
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

function isoDay(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function chat(req: ChatRequest): Promise<ChatReply> {
  const settings = loadSettings()
  if (settings.assistant.provider === 'none')
    throw new Error('O assistente com IA está desligado. Ligue em Configurações → Assistente.')
  const key = readKey()
  if (!key) throw new Error('Cole a sua chave do OpenRouter para conversar com o assistente.')

  const history = trimHistory(req.messages ?? [])
  const question = [...history].reverse().find((m) => m.role === 'user')?.content ?? ''
  if (!question.trim()) throw new Error('Escreva uma pergunta.')

  // guias: primeiro os ligados à pergunta; se nada bater, os melhores para o perfil
  const all = guides()
  const picked = recommend(all, settings.profile, { query: question, limit: 12 })
  if (picked.length < 4)
    for (const r of recommend(all, settings.profile, { onlyEligible: true, limit: 12 }))
      if (picked.length < 12 && !picked.some((p) => p.guide.key === r.guide.key)) picked.push(r)

  const lookup = marketLookup()
  const farms = listFarms().slice(0, 30)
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
    runs
  })

  const model = await currentModel()
  const ctrl = new AbortController()
  const id = String(req.id || Math.random())
  inflight.set(id, ctrl)
  try {
    const backups = await models()
      .then((list) => fallbackModels(list, model))
      .catch(() => [] as string[])
    const r = await openrouter.chat(
      key,
      model,
      [{ role: 'system', content: system }, ...history],
      ctrl.signal,
      backups
    )
    return {
      content: r.content,
      model: r.model,
      guides: picked.map((p) => p.guide.activity + (p.guide.version ? ` (${p.guide.version})` : ''))
    }
  } finally {
    inflight.delete(id)
  }
}
