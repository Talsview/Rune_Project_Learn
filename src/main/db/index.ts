// Conexão com o SQLite embutido no Electron (node:sqlite) — sem módulos nativos para compilar.
import { DatabaseSync } from 'node:sqlite'
import { app } from 'electron'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { MIGRATIONS } from './migrations'

let db: DatabaseSync | null = null

export const dbPath = (): string => join(app.getPath('userData'), 'runeprojectlearn.db')

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Os dados do app ainda estão abrindo. Tente de novo em alguns segundos.')
  return db
}

export function openDb(): DatabaseSync {
  mkdirSync(app.getPath('userData'), { recursive: true })
  db = new DatabaseSync(dbPath())
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  migrate(db)
  // Registros excluídos só podem ser desfeitos durante a sessão; ao abrir, são apagados de vez.
  db.exec('DELETE FROM runs WHERE deleted_at IS NOT NULL; DELETE FROM farms WHERE deleted_at IS NOT NULL')
  return db
}

export function closeDb(): void {
  db?.close()
  db = null
}

function migrate(conn: DatabaseSync): void {
  const row = conn.prepare('PRAGMA user_version').get() as { user_version: number }
  const current = row.user_version
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue
    conn.exec('BEGIN')
    try {
      conn.exec(m.sql)
      conn.exec(`PRAGMA user_version = ${m.version}`)
      conn.exec('COMMIT')
    } catch (err) {
      conn.exec('ROLLBACK')
      throw new Error(`Falha na migration ${m.version} (${m.name}): ${(err as Error).message}`, {
        cause: err
      })
    }
  }
}
