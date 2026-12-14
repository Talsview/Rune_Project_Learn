// Repositório de registros: todas as consultas SQL da tabela runs ficam aqui.
import { randomUUID } from 'node:crypto'
import { getDb } from './index'
import {
  KIND_LABELS,
  RUN_KINDS,
  validateRun,
  sanitizeRunItems,
  type Run,
  type RunFilter,
  type RunInput
} from '../../shared/runs'

interface Row {
  id: string
  date: string
  start_time: string | null
  end_time: string | null
  kind: Run['kind']
  title: string
  farm_id: string | null
  qty: number | null
  value: number
  cost: number
  skill: string | null
  xp: number | null
  note: string | null
  items_json: string | null
  created_at: string
  updated_at: string
}

const toRun = (r: Row): Run => ({
  id: r.id,
  date: r.date,
  start: r.start_time,
  end: r.end_time,
  kind: r.kind,
  title: r.title,
  farmId: r.farm_id,
  qty: r.qty,
  value: r.value,
  cost: r.cost,
  skill: r.skill,
  xp: r.xp,
  note: r.note,
  items: r.items_json ? sanitizeRunItems(safeJson(r.items_json)) : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at
})

const safeJson = (s: string): unknown => {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}

const emptyToNull = (s: unknown): string | null => {
  const t = typeof s === 'string' ? s.trim() : ''
  return t ? t : null
}
const intOrNull = (n: unknown): number | null =>
  n === null || n === undefined || n === '' ? null : Math.round(Number(n))

/** Normaliza o que veio da interface (nunca confiar no outro lado da ponte). */
function normalize(input: RunInput): RunInput {
  const r: RunInput = {
    date: String(input?.date ?? ''),
    start: emptyToNull(input?.start),
    end: emptyToNull(input?.end),
    kind: input?.kind,
    title: String(input?.title ?? '').trim(),
    farmId: typeof input?.farmId === 'string' && input.farmId ? input.farmId.slice(0, 64) : null,
    qty: intOrNull(input?.qty),
    value: Math.round(Number(input?.value) || 0),
    cost: Math.round(Number(input?.cost) || 0),
    skill: emptyToNull(input?.skill),
    xp: intOrNull(input?.xp),
    note: emptyToNull(input?.note),
    items: sanitizeRunItems(input?.items)
  }
  const errors = validateRun(r)
  const first = Object.values(errors)[0]
  if (first) throw new Error(first)
  return r
}

export function listRuns(filter: RunFilter = {}): Run[] {
  const where = ['deleted_at IS NULL']
  const params: (string | number)[] = []
  if (filter.kind && RUN_KINDS.includes(filter.kind)) {
    where.push('kind = ?')
    params.push(filter.kind)
  }
  if (filter.farmId) {
    where.push('farm_id = ?')
    params.push(filter.farmId)
  }
  if (filter.from) {
    where.push('date >= ?')
    params.push(filter.from)
  }
  if (filter.to) {
    where.push('date <= ?')
    params.push(filter.to)
  }
  if (filter.q && filter.q.trim()) {
    where.push("(title LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\' OR skill LIKE ? ESCAPE '\\')")
    const like = '%' + filter.q.trim().replace(/[\\%_]/g, (c) => '\\' + c) + '%'
    params.push(like, like, like)
  }
  const sql = `SELECT * FROM runs WHERE ${where.join(' AND ')}
               ORDER BY date DESC, COALESCE(start_time, '') DESC, created_at DESC`
  return (
    getDb()
      .prepare(sql)
      .all(...params) as unknown as Row[]
  ).map(toRun)
}

function getRun(id: string): Run {
  const row = getDb().prepare('SELECT * FROM runs WHERE id = ? AND deleted_at IS NULL').get(id) as
    Row | undefined
  if (!row) throw new Error('Registro não encontrado.')
  return toRun(row)
}

export function createRun(input: RunInput): Run {
  const r = normalize(input)
  const id = randomUUID()
  const now = new Date().toISOString()
  getDb()
    .prepare(
      `INSERT INTO runs (id, date, start_time, end_time, kind, title, farm_id, qty, value, cost, skill, xp, note, items_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      r.date,
      r.start,
      r.end,
      r.kind,
      r.title,
      r.farmId,
      r.qty,
      r.value,
      r.cost,
      r.skill,
      r.xp,
      r.note,
      r.items ? JSON.stringify(r.items) : null,
      now,
      now
    )
  return getRun(id)
}

export function updateRun(id: string, input: RunInput): Run {
  const r = normalize(input)
  const res = getDb()
    .prepare(
      `UPDATE runs SET date = ?, start_time = ?, end_time = ?, kind = ?, title = ?, qty = ?, value = ?, cost = ?,
         skill = ?, xp = ?, note = ?, items_json = COALESCE(?, items_json), updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`
    )
    .run(
      r.date,
      r.start,
      r.end,
      r.kind,
      r.title,
      r.qty,
      r.value,
      r.cost,
      r.skill,
      r.xp,
      r.note,
      r.items ? JSON.stringify(r.items) : null,
      new Date().toISOString(),
      String(id)
    )
  if (res.changes === 0) throw new Error('Registro não encontrado.')
  return getRun(String(id))
}

export function removeRun(id: string): void {
  getDb().prepare('UPDATE runs SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), String(id))
}

export function restoreRun(id: string): void {
  getDb().prepare('UPDATE runs SET deleted_at = NULL WHERE id = ?').run(String(id))
}

/** Títulos já usados, do mais frequente ao menos (sugestões no formulário). */
export function runTitles(): string[] {
  const rows = getDb()
    .prepare(
      'SELECT title FROM runs WHERE deleted_at IS NULL GROUP BY title ORDER BY COUNT(*) DESC, MAX(date) DESC LIMIT 50'
    )
    .all() as { title: string }[]
  return rows.map((r) => r.title)
}

/** Todos os registros em CSV (separador ;, para abrir direto no Excel em português). */
export function runsCsv(): string {
  const cell = (v: unknown): string => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const head = [
    'Data',
    'Início',
    'Término',
    'Tipo',
    'Atividade',
    'Quantidade',
    'Valor',
    'Custo',
    'Lucro',
    'Habilidade',
    'XP',
    'Anotação'
  ]
  const lines = listRuns().map((r) =>
    [
      r.date,
      r.start,
      r.end,
      KIND_LABELS[r.kind],
      r.title,
      r.qty,
      r.value,
      r.cost,
      r.value - r.cost,
      r.skill,
      r.xp,
      r.note
    ]
      .map(cell)
      .join(';')
  )
  return '﻿' + [head.join(';'), ...lines].join('\r\n') // BOM: acentos corretos no Excel
}
