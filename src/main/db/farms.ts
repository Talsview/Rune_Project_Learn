// Repositório de farms. A definição completa fica em JSON (coluna data); nome e datas em colunas próprias.
import { getDb } from './index'
import { sanitizeFarm, validateFarm, type Farm } from '../../shared/farms'

interface Row {
  id: string
  data: string
}

const parse = (r: Row): Farm => sanitizeFarm({ ...JSON.parse(r.data), id: r.id })

export function listFarms(): Farm[] {
  const rows = getDb()
    .prepare('SELECT id, data FROM farms WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE')
    .all() as unknown as Row[]
  return rows.map(parse)
}

export function getFarm(id: string): Farm {
  const row = getDb()
    .prepare('SELECT id, data FROM farms WHERE id = ? AND deleted_at IS NULL')
    .get(String(id)) as Row | undefined
  if (!row) throw new Error('Farm não encontrado.')
  return parse(row)
}

/** Cria ou atualiza. Fórmulas com erro não impedem salvar (rascunho); nomes inválidos sim. */
export function saveFarm(input: unknown): Farm {
  const farm = sanitizeFarm(input)
  const problems = validateFarm(farm)
  if (problems.length) throw new Error(problems[0])
  const now = new Date().toISOString()
  const exists = getDb().prepare('SELECT created_at FROM farms WHERE id = ?').get(farm.id) as
    { created_at: string } | undefined
  farm.updatedAt = now
  farm.createdAt = exists?.created_at ?? now
  getDb()
    .prepare(
      `INSERT INTO farms (id, name, data, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = excluded.updated_at, deleted_at = NULL`
    )
    .run(farm.id, farm.name, JSON.stringify(farm), farm.createdAt, now)
  return farm
}

export function removeFarm(id: string): void {
  getDb().prepare('UPDATE farms SET deleted_at = ? WHERE id = ?').run(new Date().toISOString(), String(id))
}

export function restoreFarm(id: string): void {
  getDb().prepare('UPDATE farms SET deleted_at = NULL WHERE id = ?').run(String(id))
}
