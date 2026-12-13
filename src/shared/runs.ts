// Registros de atividades: tipos, rótulos e regras de validação.
// Usado pela interface (validar o formulário) e pelo processo principal (validar antes de gravar).

export const RUN_KINDS = ['farm', 'leveling', 'quest', 'drop', 'trade', 'other'] as const
export type RunKind = (typeof RUN_KINDS)[number]

export const KIND_LABELS: Record<RunKind, string> = {
  farm: 'Farm',
  leveling: 'Leveling / XP',
  quest: 'Missão',
  drop: 'Drop',
  trade: 'Compra / venda',
  other: 'Outro'
}

/** Dados que o usuário preenche. */
export interface RunInput {
  date: string // AAAA-MM-DD
  start: string | null // HH:MM
  end: string | null // HH:MM
  kind: RunKind
  title: string
  /** Farm de origem (opcional). */
  farmId: string | null
  qty: number | null
  value: number // GP bruto
  cost: number // GP gasto
  skill: string | null
  xp: number | null
  note: string | null
}

/** Registro gravado no banco. */
export interface Run extends RunInput {
  id: string
  createdAt: string
  updatedAt: string
}

export interface RunFilter {
  kind?: RunKind
  farmId?: string
  q?: string
  from?: string // AAAA-MM-DD
  to?: string // AAAA-MM-DD
}

export type RunErrors = Partial<Record<keyof RunInput, string>>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

const isValidDate = (s: string): boolean => {
  if (!DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/** Valida um registro. Devolve as mensagens por campo (vazio = válido). */
export function validateRun(r: RunInput): RunErrors {
  const e: RunErrors = {}
  if (!r.date || !isValidDate(r.date)) e.date = 'Informe uma data válida.'
  if (r.start && !TIME_RE.test(r.start)) e.start = 'Horário inválido.'
  if (r.end && !TIME_RE.test(r.end)) e.end = 'Horário inválido.'
  if (r.end && !r.start) e.start = 'Informe também o início.'
  if (!RUN_KINDS.includes(r.kind)) e.kind = 'Escolha um tipo.'
  if (!r.title || !r.title.trim()) e.title = 'Diga o que você fez (ex.: Farm de Lobos).'
  else if (r.title.length > 120) e.title = 'Use no máximo 120 caracteres.'
  const nonNeg = (v: number | null): boolean => v === null || (Number.isFinite(v) && v >= 0)
  if (!nonNeg(r.qty)) e.qty = 'A quantidade não pode ser negativa.'
  if (!Number.isFinite(r.value) || r.value < 0) e.value = 'O valor não pode ser negativo.'
  if (!Number.isFinite(r.cost) || r.cost < 0) e.cost = 'O custo não pode ser negativo.'
  if (!nonNeg(r.xp)) e.xp = 'O XP não pode ser negativo.'
  if (r.note && r.note.length > 1000) e.note = 'Use no máximo 1000 caracteres.'
  return e
}

/** Duração em minutos entre início e término (passou da meia-noite = soma 24 h). */
export function durationMinutes(start: string | null, end: string | null): number {
  if (!start || !end || !TIME_RE.test(start) || !TIME_RE.test(end)) return 0
  const [a, b] = start.split(':').map(Number)
  const [c, d] = end.split(':').map(Number)
  let m = c * 60 + d - (a * 60 + b)
  if (m < 0) m += 1440
  return m
}

export const profit = (r: Pick<RunInput, 'value' | 'cost'>): number => (r.value || 0) - (r.cost || 0)

/** Habilidades do RS3 (sugestões para o campo; o usuário pode digitar outra). */
export const SKILLS = [
  'Agilidade',
  'Agricultura',
  'Arco e flecha',
  'Arqueologia',
  'Arte do fogo',
  'Artesanato',
  'Ataque',
  'Caça',
  'Combate à distância',
  'Constituição',
  'Construção',
  'Corte de lenha',
  'Criação de runas',
  'Culinária',
  'Defesa',
  'Adivinhação',
  'Dungeon',
  'Evocação',
  'Extermínio',
  'Força',
  'Herbologia',
  'Invenção',
  'Magia',
  'Metalurgia',
  'Mineração',
  'Necromancia',
  'Oração',
  'Pesca',
  'Roubo'
].sort((a, b) => a.localeCompare(b, 'pt-BR'))
