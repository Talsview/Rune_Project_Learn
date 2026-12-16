// Cópia local dos guias de dinheiro da RuneScape Wiki (funciona sem internet depois da 1ª sincronização).
import { cleanWikiText } from '../../shared/wikitext'
import { getDb } from './index'
import type { GuideSummary } from '../../shared/market'
import { plainText, type GuideRow, type MmgJson } from '../../shared/mmg'
import { parseSkillReqs, type GuideCandidate } from '../../shared/assistant'
import type { RawGuide } from '../services/wiki'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function saveGuides(list: RawGuide[]): number {
  const db = getDb()
  const st = db.prepare(
    `INSERT OR REPLACE INTO wiki_guides (key, page_name, version, activity, category, intensity, members, recurring, value, json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
  db.exec('BEGIN')
  try {
    db.exec('DELETE FROM wiki_guides')
    for (const g of list) {
      const j = g.json
      const activity = cleanWikiText(str(j.activity) || g.pageName.replace(/^Money making guide\//, ''))
      const members = !(j.members === false || /^no$/i.test(str(j.members)))
      st.run(
        g.pageName + (g.version ? '#' + g.version : ''),
        g.pageName,
        g.version,
        activity,
        str(j.category),
        str(j.intensity),
        members ? 1 : 0,
        g.recurring ? 1 : 0,
        g.value,
        JSON.stringify(j)
      )
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return list.length
}

export function countGuides(): number {
  return (getDb().prepare('SELECT COUNT(*) AS n FROM wiki_guides').get() as { n: number }).n
}

interface Row {
  key: string
  page_name: string
  version: string
  activity: string
  category: string
  intensity: string
  members: number
  recurring: number
  value: number | null
}

export function listGuides(q = '', limit = 300): GuideSummary[] {
  const like = '%' + q.trim().replace(/[\\%_]/g, (c) => '\\' + c) + '%'
  const rows = getDb()
    .prepare(
      `SELECT key, page_name, version, activity, category, intensity, members, recurring, value FROM wiki_guides
       WHERE activity LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\'
       ORDER BY COALESCE(value, 0) DESC LIMIT ?`
    )
    .all(like, like, Math.min(Math.max(limit, 1), 2000)) as unknown as Row[]
  return rows.map((r) => ({
    key: r.key,
    pageName: r.page_name,
    version: r.version,
    activity: cleanWikiText(r.activity),
    category: r.category,
    intensity: r.intensity,
    members: !!r.members,
    recurring: !!r.recurring,
    value: r.value
  }))
}

export function getGuide(key: string): GuideRow {
  const r = getDb()
    .prepare('SELECT page_name, version, recurring, value, json FROM wiki_guides WHERE key = ?')
    .get(key) as
    { page_name: string; version: string; recurring: number; value: number | null; json: string } | undefined
  if (!r) throw new Error('Guia não encontrado. Atualize os guias da wiki.')
  return {
    pageName: r.page_name,
    version: r.version,
    recurring: !!r.recurring,
    value: r.value,
    json: JSON.parse(r.json) as MmgJson
  }
}

/** Todos os guias no formato do assistente (requisitos de habilidade já lidos). */
export function guideCandidates(): GuideCandidate[] {
  const rows = getDb()
    .prepare(
      'SELECT key, version, activity, category, intensity, members, recurring, value, json FROM wiki_guides'
    )
    .all() as unknown as (Row & { json: string })[]
  return rows.map((r) => {
    let j: MmgJson = {}
    try {
      j = JSON.parse(r.json) as MmgJson
    } catch {
      /* guia sem json válido: fica sem requisitos */
    }
    const other = [plainText(j.quest), plainText(j.item), plainText(j.other)]
      .filter((x) => x && !/^none$/i.test(x))
      .join(' · ')
      .replace(/\n/g, ' · ')
    return {
      key: r.key,
      activity: cleanWikiText(r.activity),
      version: r.version,
      category: r.category,
      intensity: r.intensity,
      members: !!r.members,
      recurring: !!r.recurring,
      value: r.value,
      reqs: parseSkillReqs(j.skill),
      otherReqs: other
    }
  })
}

/** Todos os guias com o json completo (para recalcular com os preços do app). */
export function guideRows(): import('../../shared/skillplan').GuideRowFull[] {
  const rows = getDb()
    .prepare(
      'SELECT key, page_name, version, activity, category, intensity, members, recurring, value, json FROM wiki_guides'
    )
    .all() as unknown as (Row & { json: string })[]
  return rows.map((r) => {
    let json: MmgJson = {}
    try {
      json = JSON.parse(r.json) as MmgJson
    } catch {
      /* sem json: fica sem entradas e saídas */
    }
    return {
      key: r.key,
      pageName: r.page_name,
      version: r.version,
      activity: cleanWikiText(r.activity),
      category: r.category,
      intensity: r.intensity,
      members: !!r.members,
      recurring: !!r.recurring,
      value: r.value,
      json
    }
  })
}
