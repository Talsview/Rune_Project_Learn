// Conversão de um guia de dinheiro da RuneScape Wiki (bucket money_making_guide) em farm do app.
// Formato do campo json, conforme o Module:Mmgtable da wiki:
//   activity, version, category, intensity, members, skill, quest, item, other, isperkill,
//   inputs/outputs: [{ name, qty, value, isph, pricetype: 'gemw' | 'value' | 'calcvalue' }],
//   xp: [{ skill, xp, isph }],
//   prices: { input, output, value } ou, por kill, { default_kph, … },
//   recorrentes: time (min), recurrence.
import { cleanWikiText } from './wikitext'
import { blankFarm, newId, type Farm, type FarmCategory, type FarmItem, type Intensity } from './farms'

export interface MmgEntry {
  name?: unknown
  qty?: unknown
  value?: unknown
  isph?: unknown
  pricetype?: unknown
}

export interface MmgJson {
  activity?: unknown
  version?: unknown
  category?: unknown
  intensity?: unknown
  members?: unknown
  skill?: unknown
  quest?: unknown
  item?: unknown
  other?: unknown
  isperkill?: unknown
  inputs?: unknown
  outputs?: unknown
  xp?: unknown
  prices?: unknown
  time?: unknown
  recurrence?: unknown
}

export interface GuideRow {
  pageName: string
  version: string
  recurring: boolean
  value: number | null
  json: MmgJson
}

const s = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const n = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/,/g, '')) : NaN
  return Number.isFinite(x) ? x : null
}
const truthy = (v: unknown): boolean => v === true || v === 'true' || v === 'yes' || v === 1

/** Número no formato das fórmulas (vírgula decimal, sem separador de milhar). */
export const formulaNumber = (x: number): string => String(Math.round(x * 1e6) / 1e6).replace('.', ',')

/** Remove HTML e marcação de wiki, deixando texto legível. */
export function plainText(v: unknown): string {
  return s(v)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(li|p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

export function mapCategory(raw: unknown): FarmCategory {
  const c = s(raw).toLowerCase()
  if (c.includes('combat') || c.includes('boss')) return 'combat'
  if (c.includes('processing')) return 'processing'
  if (c.includes('collecting')) return 'collecting'
  if (c.includes('gathering')) return 'gathering'
  if (c.includes('skilling')) return 'skilling'
  return 'other'
}

export function mapIntensity(raw: unknown): Intensity {
  const c = s(raw).toLowerCase()
  if (c.startsWith('high')) return 'high'
  if (c.startsWith('low')) return 'low'
  return 'moderate'
}

/** Converte "1440 minutes", "24 hours", "7 days" ou um número (minutos) em minutos. */
export function parseMinutes(raw: unknown): number | null {
  if (typeof raw === 'number') return raw > 0 ? raw : null
  const m = /([\d.,]+)\s*([a-z]*)/i.exec(s(raw))
  if (!m) return null
  const v = Number(m[1].replace(/,/g, ''))
  if (!Number.isFinite(v) || v <= 0) return null
  const u = m[2].toLowerCase()
  if (u.startsWith('h')) return v * 60
  if (u.startsWith('d')) return v * 1440
  if (u.startsWith('w')) return v * 10080
  return v
}

const entries = (v: unknown): MmgEntry[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []

/** Cria um farm (rascunho, não salvo) a partir de um guia da wiki. */
export function mmgToFarm(g: GuideRow): Farm {
  const j = g.json ?? {}
  const prices = (j.prices && typeof j.prices === 'object' ? j.prices : {}) as Record<string, unknown>
  const perKill = truthy(j.isperkill)
  const kph = n(prices.default_kph)
  const mode = g.recurring ? 'recurring' : perKill && kph && kph > 0 ? 'action' : 'hour'

  /** Quantidade na unidade do ritmo escolhido. */
  const qtyExpr = (qty: number, isph: boolean): string => {
    if (mode === 'action' && isph) return `${formulaNumber(qty)} / acoes_por_hora`
    return formulaNumber(qty)
  }

  const items: FarmItem[] = []
  for (const [dir, list] of [
    ['in', entries(j.inputs)],
    ['out', entries(j.outputs)]
  ] as const) {
    for (const e of list) {
      const name = s(e.name).trim()
      const qty = n(e.qty) ?? 0
      if (!name) continue
      const isCoins = /^coins?$/i.test(name)
      const market = s(e.pricetype) === 'gemw' && !isCoins
      const value = n(e.value)
      items.push({
        id: newId(),
        direction: dir,
        wikiName: isCoins ? '' : name,
        label: isCoins ? 'Moedas' : '',
        name: '',
        qty: qtyExpr(qty, e.isph !== false),
        price: market ? '' : formulaNumber(isCoins ? 1 : (value ?? 0)),
        sold: dir === 'out' && market,
        chance: '',
        note: market ? '' : 'Valor fixo do guia (item sem preço de Mercado).'
      })
    }
  }

  const xp = entries(j.xp)
    .map((x) => x as Record<string, unknown>)
    .filter((x) => s(x.skill))
    .map((x) => ({ id: newId(), skill: s(x.skill), amount: qtyExpr(n(x.xp) ?? 0, x.isph !== false) }))

  const reqParts = [
    ['Habilidades', plainText(j.skill)],
    ['Missões', plainText(j.quest)],
    ['Itens', plainText(j.item)],
    ['Outros', plainText(j.other)]
  ].filter(([, v]) => v && !/^none$/i.test(v))

  const activity = cleanWikiText(s(j.activity) || g.pageName.replace(/^Money making guide\//, ''))
  const version = s(j.version) || g.version
  const base = blankFarm()
  return {
    ...base,
    name: (version ? `${activity} (${version})` : activity).slice(0, 80),
    category: mapCategory(j.category),
    intensity: mapIntensity(j.intensity),
    members: !(j.members === false || /^no$/i.test(s(j.members))),
    requirements: reqParts.map(([k, v]) => `${k}: ${v.replace(/\n/g, ' · ')}`).join('\n'),
    notes:
      `Importado do guia da RuneScape Wiki “${g.pageName}${version ? ' #' + version : ''}”.` +
      (g.value !== null
        ? ` Lucro calculado pela wiki: ${Math.round(g.value).toLocaleString('pt-BR')} gp${g.recurring ? ' por execução' : ' por hora'}.`
        : '') +
      ' Conteúdo da wiki sob licença Creative Commons (atribuição).',
    rhythm: {
      mode,
      minutes: mode === 'recurring' ? formulaNumber(n(j.time) ?? parseMinutes(j.time) ?? 10) : '60',
      actionsPerHour: mode === 'action' ? formulaNumber(kph!) : '',
      recurrence: mode === 'recurring' ? formulaNumber(parseMinutes(j.recurrence) ?? 1440) : ''
    },
    items: items.length ? items : base.items,
    xp,
    origin: 'wiki',
    wikiPage: g.pageName + (version ? '#' + version : '')
  }
}
