// Receitas da RuneScape Wiki e nomes dos itens em português.
import { getDb } from './index'
import type { Recipe } from '../../shared/recipes'

export function saveRecipes(list: Recipe[]): void {
  const db = getDb()
  const ins = db.prepare('INSERT OR REPLACE INTO recipes (key, output, json) VALUES (?, ?, ?)')
  db.exec('BEGIN')
  try {
    db.exec('DELETE FROM recipes')
    for (const r of list) ins.run(r.key, r.output, JSON.stringify(r))
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function loadRecipes(): Recipe[] {
  const rows = getDb().prepare('SELECT json FROM recipes').all() as unknown as { json: string }[]
  const out: Recipe[] = []
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.json) as Recipe)
    } catch {
      /* linha corrompida: ignora */
    }
  }
  return out
}

export function countRecipes(): number {
  return (getDb().prepare('SELECT COUNT(*) AS n FROM recipes').get() as { n: number }).n
}

export function saveNames(pairs: [string, string][]): void {
  const db = getDb()
  const ins = db.prepare('INSERT OR REPLACE INTO item_names (en, pt) VALUES (?, ?)')
  db.exec('BEGIN')
  try {
    db.exec('DELETE FROM item_names')
    for (const [en, pt] of pairs) ins.run(en, pt)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function loadNames(): [string, string][] {
  return (
    getDb().prepare('SELECT en, pt FROM item_names').all() as unknown as { en: string; pt: string }[]
  ).map((r) => [r.en, r.pt])
}
