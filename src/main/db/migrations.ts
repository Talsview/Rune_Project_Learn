// Migrations do banco. Cada item roda uma única vez, em ordem.
// Regra: nunca altere uma migration já publicada; crie uma nova no fim da lista.
// A versão aplicada fica em PRAGMA user_version.

export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'registros de atividades',
    sql: `
      CREATE TABLE runs (
        id          TEXT PRIMARY KEY,
        date        TEXT NOT NULL,                 -- AAAA-MM-DD
        start_time  TEXT,                          -- HH:MM
        end_time    TEXT,                          -- HH:MM
        kind        TEXT NOT NULL CHECK (kind IN ('farm','leveling','quest','drop','trade','other')),
        title       TEXT NOT NULL,
        qty         INTEGER,
        value       INTEGER NOT NULL DEFAULT 0,    -- GP bruto
        cost        INTEGER NOT NULL DEFAULT 0,    -- GP gasto
        skill       TEXT,
        xp          INTEGER,
        note        TEXT,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL,
        deleted_at  TEXT                           -- exclusão reversível (Desfazer)
      );
      CREATE INDEX idx_runs_date ON runs(date);
      CREATE INDEX idx_runs_kind ON runs(kind);
    `
  }
]
