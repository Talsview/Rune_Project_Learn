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
  },
  {
    version: 2,
    name: 'farms e ligação dos registros com farms',
    sql: `
      CREATE TABLE farms (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        data        TEXT NOT NULL,                 -- definição completa do farm (JSON)
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL,
        deleted_at  TEXT
      );
      CREATE INDEX idx_farms_name ON farms(name);
      ALTER TABLE runs ADD COLUMN farm_id TEXT;
      CREATE INDEX idx_runs_farm ON runs(farm_id);
    `
  },
  {
    version: 3,
    name: 'mercado geral e guias da wiki',
    sql: `
      CREATE TABLE watchlist (
        name      TEXT PRIMARY KEY COLLATE NOCASE,   -- nome exato do item na wiki (inglês)
        label     TEXT NOT NULL DEFAULT '',          -- nome em português
        added_at  TEXT NOT NULL
      );
      CREATE TABLE prices (
        name        TEXT PRIMARY KEY COLLATE NOCASE,
        item_id     TEXT,
        price       REAL NOT NULL,
        volume      REAL,
        price_ts    TEXT,                            -- quando a wiki registrou o preço
        fetched_at  TEXT NOT NULL,                   -- quando o app buscou
        prev_price  REAL                             -- último preço diferente (variação)
      );
      CREATE TABLE price_history (
        name    TEXT NOT NULL COLLATE NOCASE,
        ts      INTEGER NOT NULL,                    -- ms
        price   REAL NOT NULL,
        volume  REAL,
        PRIMARY KEY (name, ts)
      );
      CREATE TABLE ge_limits (
        name       TEXT PRIMARY KEY COLLATE NOCASE,
        buy_limit  INTEGER NOT NULL
      );
      CREATE TABLE wiki_guides (
        key         TEXT PRIMARY KEY,                -- página#versão
        page_name   TEXT NOT NULL,
        version     TEXT NOT NULL DEFAULT '',
        activity    TEXT NOT NULL,
        category    TEXT NOT NULL DEFAULT '',
        intensity   TEXT NOT NULL DEFAULT '',
        members     INTEGER NOT NULL DEFAULT 1,
        recurring   INTEGER NOT NULL DEFAULT 0,
        value       REAL,
        json        TEXT NOT NULL
      );
      CREATE TABLE sync_state (
        key         TEXT PRIMARY KEY,                -- prices | limits | guides
        updated_at  TEXT,
        error       TEXT
      );
    `
  },
  {
    version: 4,
    name: 'exemplos aprovados do assistente',
    sql: `
      CREATE TABLE ai_examples (
        id          TEXT PRIMARY KEY,
        question    TEXT NOT NULL,                 -- pedido do usuário
        answer      TEXT NOT NULL,                 -- farm aprovado (JSON, formato rplfarm sem ids)
        model       TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL
      );
    `
  }
]
