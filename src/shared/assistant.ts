// Assistente: tipos, perfil do jogador, ranking de guias da wiki, montagem do contexto
// enviado à IA e leitura dos farms que a IA devolve. Tudo aqui é puro (sem rede, sem banco).
import { FUNCTION_DOCS } from './formulas/functions'
import { plainText } from './mmg'

// ---------------- configurações ----------------

export const AI_PROVIDERS = ['none', 'openrouter'] as const
export type AiProvider = (typeof AI_PROVIDERS)[number]

export interface AssistantSettings {
  /** 'none' = só recomendações calculadas pelo app, sem IA. */
  provider: AiProvider
  /** Modelo do OpenRouter (vazio = escolher automaticamente um gratuito). */
  model: string
  /** Enviar o resumo dos registros dos últimos 30 dias junto com a pergunta. */
  includeRuns: boolean
  /** Guardar no computador os farms da IA que o usuário aprovou (base para treinar um modelo próprio). */
  saveExamples: boolean
}

export const DEFAULT_ASSISTANT: AssistantSettings = {
  provider: 'openrouter',
  model: '',
  includeRuns: true,
  saveExamples: false
}

export function sanitizeAssistant(raw: unknown): AssistantSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    provider: AI_PROVIDERS.includes(o.provider as AiProvider)
      ? (o.provider as AiProvider)
      : DEFAULT_ASSISTANT.provider,
    model: typeof o.model === 'string' && /^[\w.:/@-]{0,120}$/.test(o.model) ? o.model : '',
    includeRuns: o.includeRuns !== false,
    saveExamples: o.saveExamples === true
  }
}

// ---------------- perfil do jogador ----------------

/**
 * As 29 habilidades do RS3, na ordem do painel de habilidades do jogo:
 * id (nome em inglês, como na wiki), nome em português (como no jogo), nível máximo e se é só para membros.
 */
export const RS3_SKILLS: { id: string; en: string; pt: string; max: number; members: boolean }[] = (
  [
    ['attack', 'Attack', 'Ataque', 99, false],
    ['constitution', 'Constitution', 'Condição física', 99, false],
    ['mining', 'Mining', 'Mineração', 110, false],
    ['strength', 'Strength', 'Força', 99, false],
    ['agility', 'Agility', 'Agilidade', 99, true],
    ['smithing', 'Smithing', 'Metalurgia', 110, false],
    ['defence', 'Defence', 'Defesa', 99, false],
    ['herblore', 'Herblore', 'Herbologia', 120, true],
    ['fishing', 'Fishing', 'Pesca', 99, false],
    ['ranged', 'Ranged', 'Combate à Distância', 99, false],
    ['thieving', 'Thieving', 'Roubo', 99, true],
    ['cooking', 'Cooking', 'Culinária', 99, false],
    ['prayer', 'Prayer', 'Oração', 99, false],
    ['crafting', 'Crafting', 'Artesanato', 99, false],
    ['firemaking', 'Firemaking', 'Arte do fogo', 99, false],
    ['magic', 'Magic', 'Magia', 99, false],
    ['fletching', 'Fletching', 'Arco e flecha', 99, false],
    ['woodcutting', 'Woodcutting', 'Corte de lenha', 110, false],
    ['runecrafting', 'Runecrafting', 'Criação de runas', 99, false],
    ['slayer', 'Slayer', 'Extermínio', 120, true],
    ['farming', 'Farming', 'Agricultura', 120, true],
    ['construction', 'Construction', 'Construção', 99, true],
    ['hunter', 'Hunter', 'Caça', 99, true],
    ['summoning', 'Summoning', 'Evocação', 99, true],
    ['dungeoneering', 'Dungeoneering', 'Dungeon', 120, false],
    ['divination', 'Divination', 'Divinação', 99, true],
    ['invention', 'Invention', 'Invenção', 120, true],
    ['archaeology', 'Archaeology', 'Arqueologia', 120, true],
    ['necromancy', 'Necromancy', 'Necromancia', 120, true]
  ] as [string, string, string, number, boolean][]
).map(([id, en, pt, max, members]) => ({ id, en, pt, max, members }))

const SKILL_BY_ID = new Map(RS3_SKILLS.map((s) => [s.id, s]))

export interface PlayerProfile {
  members: boolean
  /** Nível por habilidade (id em inglês). Habilidade ausente = não informada. */
  levels: Record<string, number>
  /** Nome do personagem no jogo (para importar os níveis dos recordes). */
  name: string
  /** Quando os níveis foram importados do jogo pela última vez. */
  importedAt: string | null
}

export const DEFAULT_PROFILE: PlayerProfile = { members: true, levels: {}, name: '', importedAt: null }

/** Nome de personagem válido no RuneScape: até 12 letras, números, espaço, - ou _. */
export const RSN_RE = /^[A-Za-z0-9 _-]{1,12}$/

export function sanitizeProfile(raw: unknown): PlayerProfile {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const lv = (o.levels && typeof o.levels === 'object' ? o.levels : {}) as Record<string, unknown>
  const levels: Record<string, number> = {}
  for (const s of RS3_SKILLS) {
    const v = Math.floor(Number(lv[s.id]))
    if (Number.isFinite(v) && v >= 1) levels[s.id] = Math.min(v, s.max)
  }
  const name = typeof o.name === 'string' ? o.name.trim().slice(0, 12) : ''
  const at = typeof o.importedAt === 'string' && !Number.isNaN(Date.parse(o.importedAt)) ? o.importedAt : null
  return { members: o.members !== false, levels, name: RSN_RE.test(name) ? name : '', importedAt: at }
}

export const filledLevels = (p: PlayerProfile): number => Object.keys(p.levels).length

// ---------------- requisitos dos guias ----------------

export interface SkillReq {
  skill: string // id
  level: number
}

/**
 * Lê os requisitos de habilidade de um guia da wiki. Aceita o HTML do módulo da wiki
 * (`<span data-mmg-skill="herblore">48 [[Herblore]]</span>`) ou texto ("48 Herblore", "Herblore 48").
 */
export function parseSkillReqs(raw: unknown): SkillReq[] {
  const text = typeof raw === 'string' ? raw : ''
  const out = new Map<string, number>()
  const add = (id: string, level: number) => {
    if (!SKILL_BY_ID.has(id) || !(level >= 1 && level <= 120)) return
    out.set(id, Math.max(out.get(id) ?? 0, level))
  }
  for (const m of text.matchAll(/data-mmg-skill="([a-z]+)"[^>]*>\s*(\d{1,3})/gi))
    add(m[1].toLowerCase(), Number(m[2]))
  const plain = plainText(text)
  const names = RS3_SKILLS.map((s) => s.en).join('|')
  for (const m of plain.matchAll(new RegExp(`(\\d{1,3})[ \\t]+(${names})\\b`, 'gi')))
    add(m[2].toLowerCase(), Number(m[1]))
  for (const m of plain.matchAll(new RegExp(`\\b(${names})[ \\t]*:?[ \\t]*(\\d{1,3})\\b`, 'gi')))
    add(m[1].toLowerCase(), Number(m[2]))
  return [...out].map(([skill, level]) => ({ skill, level }))
}

export const skillPt = (id: string): string => SKILL_BY_ID.get(id)?.pt ?? id

// ---------------- recomendações (sem IA) ----------------

/** Guia da wiki no formato usado pelo assistente. */
export interface GuideCandidate {
  key: string
  activity: string
  version: string
  category: string
  intensity: string
  members: boolean
  recurring: boolean
  /** Lucro calculado pela wiki (por hora; por execução se recorrente). */
  value: number | null
  reqs: SkillReq[]
  /** Requisitos em texto (missões, itens, outros). */
  otherReqs: string
}

export interface Recommendation {
  guide: GuideCandidate
  /** Habilidades abaixo do nível exigido. */
  missing: (SkillReq & { have: number })[]
  /** Exige habilidade cujo nível o usuário não informou. */
  unknown: string[]
  eligible: boolean
  score: number
}

const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Palavras comuns em português → termos usados nos guias da wiki (em inglês). */
const PT_TERMS: Record<string, string[]> = {
  lobo: ['wolf', 'wolves'],
  lobos: ['wolf', 'wolves'],
  ferro: ['iron'],
  bronze: ['bronze'],
  minerio: ['ore', 'mining'],
  mineracao: ['mining', 'ore'],
  erva: ['herb'],
  ervas: ['herb'],
  pocao: ['potion'],
  pocoes: ['potion'],
  peixe: ['fish'],
  pesca: ['fishing', 'fish'],
  dragao: ['dragon'],
  dragoes: ['dragon'],
  chefe: ['boss'],
  chefes: ['boss'],
  madeira: ['log', 'woodcutting'],
  lenha: ['log', 'woodcutting'],
  runa: ['rune', 'runecrafting'],
  runas: ['rune', 'runecrafting'],
  couro: ['hide', 'leather'],
  ossos: ['bones', 'prayer'],
  osso: ['bones', 'prayer'],
  semente: ['seed', 'farming'],
  sementes: ['seed', 'farming'],
  flecha: ['arrow', 'fletching'],
  flechas: ['arrow', 'fletching'],
  arco: ['bow', 'fletching'],
  combate: ['combat'],
  coleta: ['gathering', 'collecting'],
  processamento: ['processing'],
  diario: ['daily'],
  diaria: ['daily'],
  afk: ['afk', 'low']
}

/** Palavras da pergunta, já traduzidas para os termos da wiki. */
export function queryTerms(q: string): string[] {
  const words = norm(q)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3)
  const terms = new Set<string>()
  for (const w of words) {
    terms.add(w)
    for (const t of PT_TERMS[w] ?? []) terms.add(t)
    const skill = RS3_SKILLS.find((s) => norm(s.pt) === w || s.id === w)
    if (skill) terms.add(skill.id)
  }
  return [...terms]
}

export function recommend(
  guides: GuideCandidate[],
  profile: PlayerProfile,
  opts: { query?: string; onlyEligible?: boolean; limit?: number } = {}
): Recommendation[] {
  const terms = opts.query ? queryTerms(opts.query) : []
  const out: Recommendation[] = []
  for (const g of guides) {
    if (g.members && !profile.members) continue
    const missing: Recommendation['missing'] = []
    const unknown: string[] = []
    for (const r of g.reqs) {
      const have = profile.levels[r.skill]
      if (have === undefined) unknown.push(r.skill)
      else if (have < r.level) missing.push({ ...r, have })
    }
    const eligible = missing.length === 0
    if (opts.onlyEligible && !eligible) continue
    let match = 0
    if (terms.length) {
      const hay = norm(`${g.activity} ${g.version} ${g.category} ${g.reqs.map((r) => r.skill).join(' ')}`)
      match = terms.filter((t) => hay.includes(t)).length
      if (!match) continue
    }
    // lucro da wiki como base; recorrentes são comparados pelo valor por execução
    const value = Math.max(g.value ?? 0, 0)
    const score = match * 1e12 + (eligible ? 1e11 : 0) + value - unknown.length
    out.push({ guide: g, missing, unknown, eligible, score })
  }
  out.sort((a, b) => b.score - a.score)
  return out.slice(0, opts.limit ?? 50)
}

// ---------------- registros (resumo para a IA) ----------------

export interface RunsSummary {
  days: number
  count: number
  profit: number
  minutes: number
  top: { title: string; count: number; profit: number; minutes: number }[]
}

export function summarizeRuns(
  runs: { title: string; value: number; cost: number; start: string | null; end: string | null }[],
  days: number,
  minutesOf: (start: string | null, end: string | null) => number
): RunsSummary {
  const by = new Map<string, { title: string; count: number; profit: number; minutes: number }>()
  let profit = 0
  let minutes = 0
  for (const r of runs) {
    const p = (r.value || 0) - (r.cost || 0)
    const m = minutesOf(r.start, r.end)
    profit += p
    minutes += m
    const k = r.title.trim().toLowerCase()
    const cur = by.get(k) ?? { title: r.title.trim(), count: 0, profit: 0, minutes: 0 }
    cur.count++
    cur.profit += p
    cur.minutes += m
    by.set(k, cur)
  }
  const top = [...by.values()].sort((a, b) => b.profit - a.profit).slice(0, 8)
  return { days, count: runs.length, profit, minutes, top }
}

// ---------------- contexto enviado à IA ----------------

export interface FarmBrief {
  name: string
  mode: string
  profitPerHour: number | null
  xpPerHour: number | null
  errors: number
}

export interface PromptContext {
  today: string
  profile: PlayerProfile
  guides: Recommendation[]
  farms: FarmBrief[]
  /** Farm anexado pelo usuário (JSON compacto), para explicar ou corrigir. */
  attached: { json: string; prices: { name: string; price: number }[] } | null
  runs: RunsSummary | null
}

const k = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(n) ? '?' : Math.round(n).toLocaleString('pt-BR')

/** Esquema do farm que a IA deve devolver (mesmo formato do arquivo .rplfarm, sem ids). */
export const FARM_SCHEMA = `{
  "name": "texto curto",
  "description": "texto",
  "category": "combat|gathering|processing|collecting|skilling|other",
  "intensity": "low|moderate|high",
  "members": true,
  "requirements": "texto",
  "rhythm": { "mode": "run|hour|action|recurring", "minutes": "fórmula", "actionsPerHour": "fórmula", "recurrence": "fórmula" },
  "inputs":  [{ "name": "variavel", "label": "rótulo", "value": "fórmula" }],
  "items":   [{ "direction": "out|in", "wikiName": "Nome exato na wiki em inglês", "label": "nome em português", "name": "variavel_opcional", "qty": "fórmula", "price": "", "sold": true, "chance": "" }],
  "xp":      [{ "skill": "Nome da habilidade", "amount": "fórmula" }],
  "formulas":[{ "name": "variavel", "label": "rótulo", "expr": "fórmula" }]
}`

export function buildSystemPrompt(ctx: PromptContext): string {
  const fns = FUNCTION_DOCS.map((f) => `- ${f.signature}: ${f.description}`).join('\n')
  const levels = RS3_SKILLS.filter((s) => ctx.profile.levels[s.id] !== undefined)
    .map((s) => `${s.en} ${ctx.profile.levels[s.id]}`)
    .join(', ')

  const guides = ctx.guides.length
    ? ctx.guides
        .map((r) => {
          const g = r.guide
          const reqs = g.reqs.map((x) => `${x.level} ${SKILL_BY_ID.get(x.skill)?.en ?? x.skill}`).join(', ')
          const status = r.eligible
            ? r.unknown.length
              ? 'níveis não informados'
              : 'pode fazer'
            : 'faltam níveis'
          return `- ${g.activity}${g.version ? ' (' + g.version + ')' : ''} · ${k(g.value)} gp${g.recurring ? '/execução' : '/h'} · ${g.category || 'sem categoria'} · intensidade ${g.intensity || '?'} · ${g.members ? 'membros' : 'grátis'} · req: ${reqs || 'nenhum de habilidade'}${g.otherReqs ? '; ' + g.otherReqs.slice(0, 160) : ''} · ${status}`
        })
        .join('\n')
    : '(nenhum guia relevante encontrado na cópia local da wiki)'

  const farms = ctx.farms.length
    ? ctx.farms
        .map(
          (f) =>
            `- ${f.name} · ${f.mode} · lucro/h ${k(f.profitPerHour)} gp · XP/h ${k(f.xpPerHour)}${f.errors ? ` · ${f.errors} fórmula(s) com erro` : ''}`
        )
        .join('\n')
    : '(o usuário ainda não tem farms)'

  const runs = ctx.runs
    ? ctx.runs.count
      ? `Últimos ${ctx.runs.days} dias: ${ctx.runs.count} registros, lucro ${k(ctx.runs.profit)} gp em ${k(ctx.runs.minutes / 60)} h.\n` +
        ctx.runs.top
          .map(
            (t) =>
              `- ${t.title}: ${t.count}x, lucro ${k(t.profit)} gp${t.minutes ? `, ${k((t.profit / t.minutes) * 60)} gp/h` : ''}`
          )
          .join('\n')
      : 'Nenhum registro nos últimos 30 dias.'
    : '(o usuário preferiu não compartilhar os registros)'

  const attached = ctx.attached
    ? `\n## Farm anexado pelo usuário\n${ctx.attached.json}\nPreços atuais dos itens: ${
        ctx.attached.prices.map((p) => `${p.name} = ${k(p.price)} gp`).join('; ') || 'sem preços'
      }\n`
    : ''

  return `Você é o assistente do RuneProjectLearn, um app desktop para RuneScape 3 (RS3).
Responda sempre em português do Brasil, de forma direta e prática. Hoje é ${ctx.today}.
Ajude com: formas de ganhar dinheiro, leveling (subir de nível) e criação, explicação ou correção de farms do app.

Regras:
- Baseie-se nos guias da RuneScape Wiki listados abaixo e nos dados do usuário. Se não souber algo ou não estiver nos dados, diga que não tem certeza; não invente números de lucro, XP ou preços.
- Valores de lucro dos guias vêm da wiki e mudam com o Mercado Geral; recomende conferir no app.
- Use os nomes oficiais em inglês dos itens e locais quando citar (o jogo do usuário pode estar em inglês), com a tradução entre parênteses quando ajudar.
- Respostas curtas: no máximo uns 3 parágrafos ou uma lista, salvo se o usuário pedir detalhes.

## Perfil do jogador
${ctx.profile.members ? 'Membro (assinante).' : 'Conta grátis (sem assinatura): só recomende métodos para não membros.'}
Níveis: ${levels || 'não informados (pergunte se for importante)'}

## Guias de dinheiro da wiki mais relevantes para esta pergunta
${guides}

## Farms do usuário no app
${farms}

## Registros do usuário
${runs}
${attached}
## Como montar um farm no app
O app calcula farms como uma planilha. Quando o usuário pedir para criar, corrigir ou ajustar um farm, explique em poucas linhas e devolva o farm completo em UM bloco de código marcado como rplfarm:
\`\`\`rplfarm
{ ... }
\`\`\`
Formato (JSON válido, sem comentários):
${FARM_SCHEMA}
Regras do farm:
- rhythm.mode: "run" (quantidades de uma run; minutes = duração da run), "hour" (quantidades de 1 hora), "action" (quantidades de uma ação × actionsPerHour), "recurring" (minutes = duração, recurrence = minutos até poder repetir).
- items: direction "out" = o que você ganha, "in" = o que você gasta. Deixe "price" vazio ("") para usar o preço do Mercado Geral pelo wikiName (nome exato da página do item na RuneScape Wiki, em inglês). Só preencha price para itens sem preço de mercado. "sold": true aplica a taxa de 2% do Mercado. "chance" vazio = sempre; para drop raro use CHANCE(1; 500).
- Fórmulas no padrão do Excel em português: vírgula decimal (2,5), ponto e vírgula entre argumentos, ex.: ARRED(minutos / 3; 0). Use só as funções abaixo e as variáveis criadas em inputs, formulas e no "name" dos itens (o preço do item vira preco_<name>).
- Variáveis prontas: minutos, acoes_por_hora, recorrencia, receita, taxa, custo, drops, lucro, lucro_garantido, lucro_hora, xp_hora, roi. Não crie variáveis com esses nomes.
- Nomes de variáveis: minúsculas, números e _ (ex.: kills_por_run).
Funções disponíveis:
${fns}`
}

// ---------------- resposta da IA ----------------

export type ReplyPart = { type: 'text'; text: string } | { type: 'farm'; raw: unknown; error: string | null }

/** Separa a resposta em texto e blocos de farm (```rplfarm ou ```json com cara de farm). */
export function splitReply(content: string): ReplyPart[] {
  const parts: ReplyPart[] = []
  const re = /```[ \t]*(rplfarm|json)?[ \t]*\r?\n([\s\S]*?)```/gi
  let last = 0
  for (const m of content.matchAll(re)) {
    const lang = (m[1] ?? '').toLowerCase()
    const body = m[2].trim()
    const looksFarm = lang === 'rplfarm' || (lang === 'json' && /"items"\s*:/.test(body))
    if (!looksFarm) continue
    const before = content.slice(last, m.index).trim()
    if (before) parts.push({ type: 'text', text: before })
    try {
      const raw = JSON.parse(body) as unknown
      const farm = raw && typeof raw === 'object' && 'farm' in raw ? (raw as { farm: unknown }).farm : raw
      parts.push({ type: 'farm', raw: farm, error: null })
    } catch {
      parts.push({
        type: 'farm',
        raw: null,
        error: 'A IA devolveu um farm com JSON inválido. Peça para ela corrigir.'
      })
    }
    last = (m.index ?? 0) + m[0].length
  }
  const rest = content.slice(last).trim()
  if (rest) parts.push({ type: 'text', text: rest })
  return parts
}

// ---------------- OpenRouter ----------------

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatRequest {
  /** Identificador do pedido (para cancelar). */
  id: string
  messages: ChatMessage[]
  /** Farm anexado à pergunta. */
  farmId?: string | null
}

export interface ChatReply {
  content: string
  model: string
  /** Guias da wiki usados como contexto. */
  guides: string[]
}

export interface KeyStatus {
  hasKey: boolean
  /** Chave mascarada para exibição (ex.: sk-or-v1-…a1b2). */
  masked: string
  /** O Windows consegue criptografar a chave neste computador. */
  canEncrypt: boolean
}

export interface KeyInfo {
  label: string
  freeTier: boolean
  freeUsed: number | null
  freeLimit: number | null
  freeRemaining: number | null
}

export interface AiModel {
  id: string
  name: string
  contextLength: number | null
  free: boolean
}

/** Mantém só as últimas mensagens para caber no limite do modelo. */
export function trimHistory(msgs: ChatMessage[], maxMessages = 12, maxChars = 24_000): ChatMessage[] {
  const out: ChatMessage[] = []
  let chars = 0
  for (let i = msgs.length - 1; i >= 0 && out.length < maxMessages; i--) {
    const m = msgs[i]
    const content = m.content.slice(0, 8000)
    if (out.length && chars + content.length > maxChars) break
    chars += content.length
    out.unshift({ role: m.role, content })
  }
  while (out.length && out[0].role !== 'user') out.shift()
  return out
}

const PREFERRED = [/deepseek/i, /qwen/i, /llama-3\.3|llama-4/i, /gemma/i, /mistral/i]

/** Escolhe um modelo gratuito razoável quando o usuário não escolheu nenhum. */
export function pickDefaultModel(models: AiModel[]): string {
  const free = models.filter((m) => m.free)
  for (const re of PREFERRED) {
    const hit = free
      .filter((m) => re.test(m.id))
      .sort((a, b) => (b.contextLength ?? 0) - (a.contextLength ?? 0))[0]
    if (hit) return hit.id
  }
  return free.sort((a, b) => (b.contextLength ?? 0) - (a.contextLength ?? 0))[0]?.id ?? ''
}

/** Modelos grátis de reserva (outros provedores), para quando o escolhido estiver sobrecarregado. */
export function fallbackModels(models: AiModel[], chosen: string, n = 2): string[] {
  const free = models.filter((m) => m.free && m.id !== chosen)
  const out: string[] = []
  const vendor = (id: string) => id.split('/')[0]
  for (const re of PREFERRED) {
    const hit = free
      .filter((m) => re.test(m.id) && !out.includes(m.id) && vendor(m.id) !== vendor(chosen))
      .sort(
        (a, b) =>
          Number(b.id.endsWith(':free')) - Number(a.id.endsWith(':free')) ||
          (b.contextLength ?? 0) - (a.contextLength ?? 0)
      )[0]
    if (hit) out.push(hit.id)
    if (out.length >= n) break
  }
  return out
}

export const maskKey = (k: string): string => (k.length > 14 ? `${k.slice(0, 9)}…${k.slice(-4)}` : '••••')

export const KEY_RE = /^sk-or-[A-Za-z0-9_-]{16,200}$/
