// Fatos da wiki em texto, no mesmo formato para o app (seção "Dados do app" de cada pergunta) e para os
// dados de treino. O modelo aprende a COPIAR estes números, não a decorar: por isso o formato precisa ser
// exatamente o mesmo nos dois lugares.
import { RS3_SKILLS } from './assistant'
import { normName, type Recipe } from './recipes'
import type { GuideOption } from './skillplan'

export type FactLang = 'pt' | 'en'

/** Dá o nome para mostrar: "Barra de aço (Steel bar)" em português, "Steel bar" em inglês. */
export type Namer = (en: string) => string

export const num = (n: number, lang: FactLang): string =>
  (Math.round(n * 10) / 10).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US')

export const skillName = (en: string, lang: FactLang): string => {
  const s = RS3_SKILLS.find((x) => x.en.toLowerCase() === en.toLowerCase() || x.id === en.toLowerCase())
  if (!s) return en
  return lang === 'pt' ? `${s.pt} (${s.en})` : s.en
}

/** Cabeçalho da seção de dados. */
export const factsHeader = (lang: FactLang): string =>
  lang === 'pt' ? '## Dados do app (use estes números)' : '## App data (use these numbers)'

/** A mesma receita aparece várias vezes na wiki (variações): fica uma de cada. */
export function uniqueRecipes(list: Recipe[]): Recipe[] {
  const seen = new Set<string>()
  const out: Recipe[] = []
  for (const r of list) {
    const sk = r.skills[0]
    const k = [
      r.output.toLowerCase(),
      r.outputQty,
      sk?.name,
      sk?.level,
      r.materials.map((m) => `${m.qty}×${m.name.toLowerCase()}`).join('+')
    ].join('|')
    if (seen.has(k)) continue
    seen.add(k)
    out.push(r)
  }
  return out
}

/** Uma linha com a receita: nível, materiais, quantas faz e XP. */
export function recipeFact(r: Recipe, name: Namer, lang: FactLang): string {
  const sk = r.skills[0]
  const mats = r.materials.map((m) => `${num(m.qty, lang)}× ${name(m.name)}`).join(', ')
  if (lang === 'pt')
    return [
      `- Receita de ${name(r.output)}:`,
      sk ? ` nível ${sk.level} em ${skillName(sk.name, 'pt')};` : '',
      ` materiais: ${mats};`,
      ` faz ${num(r.outputQty, 'pt')} por ação`,
      sk?.xp ? `; ${num(sk.xp, 'pt')} XP por ação` : '',
      r.members ? '; só para membros' : ''
    ].join('')
  return [
    `- Recipe for ${name(r.output)}:`,
    sk ? ` level ${sk.level} ${skillName(sk.name, 'en')};` : '',
    ` materials: ${mats};`,
    ` makes ${num(r.outputQty, 'en')} per action`,
    sk?.xp ? `; ${num(sk.xp, 'en')} XP per action` : '',
    r.members ? '; members only' : ''
  ].join('')
}

/** Uma linha com o guia de dinheiro da wiki. */
export function guideFact(g: GuideOption, name: Namer, lang: FactLang): string {
  const reqs = g.reqs
    .filter((r) => !r.optional)
    .map((r) =>
      r.skill === 'combat'
        ? `${lang === 'pt' ? 'Combate' : 'Combat'} ${r.level}`
        : `${skillName(r.skill, lang)} ${r.level}`
    )
  const io = (list: GuideOption['outputs']) =>
    list
      .slice(0, 3)
      .map((o) => `${name(o.name)} ~${num(o.perHour, lang)}/h`)
      .join(', ')
  const effort = g.effort
    ? lang === 'pt'
      ? { low: 'baixo', moderate: 'moderado', high: 'alto' }[g.effort]
      : { low: 'low', moderate: 'moderate', high: 'high' }[g.effort]
    : null
  const title = `"${g.activity}${g.version ? ` (${g.version})` : ''}"`
  const profit = g.wikiValue ?? g.gpPerHour
  if (lang === 'pt')
    return [
      `- Guia da wiki ${title}:`,
      ` requisitos ${reqs.length ? reqs.join(', ') : 'nenhum de habilidade'};`,
      effort ? ` esforço ${effort};` : '',
      g.outputs.length ? ` produz ${io(g.outputs)};` : '',
      g.inputs.length ? ` gasta ${io(g.inputs)};` : '',
      ` lucro ~${num(profit, 'pt')} gp/h`,
      g.members ? '; só para membros' : ''
    ].join('')
  return [
    `- Wiki guide ${title}:`,
    ` requirements ${reqs.length ? reqs.join(', ') : 'no skill requirements'};`,
    effort ? ` ${effort} intensity;` : '',
    g.outputs.length ? ` produces ${io(g.outputs)};` : '',
    g.inputs.length ? ` uses ${io(g.inputs)};` : '',
    ` profit ~${num(profit, 'en')} gp/h`,
    g.members ? '; members only' : ''
  ].join('')
}

export interface PriceFact {
  buy: number
  sell: number
  volD: number | null
  limit: number | null
}

/** Uma linha com o preço de agora. */
export function priceFact(label: string, p: PriceFact | null, lang: FactLang): string {
  const n = (x: number | null) => (x === null ? '?' : num(x, lang))
  if (lang === 'pt')
    return p
      ? `- Preço de ${label}: compra ${n(p.buy)} gp, venda ${n(p.sell)} gp, negociados por dia ${n(p.volD)}, limite de compra ${n(p.limit)} a cada 4 h`
      : `- Preço de ${label}: sem preço no Mercado agora`
  return p
    ? `- Price of ${label}: buy ${n(p.buy)} gp, sell ${n(p.sell)} gp, traded per day ${n(p.volD)}, buy limit ${n(p.limit)} every 4 h`
    : `- Price of ${label}: no Grand Exchange price right now`
}

/** Itens que dá para fazer numa habilidade perto de um nível (sem repetir). */
export function skillLevelFacts(
  skill: string,
  level: number,
  recipes: Recipe[],
  name: Namer,
  lang: FactLang,
  max = 6
): string[] {
  const seen = new Set<string>()
  const list = uniqueRecipes(recipes)
    .filter((r) => r.skills[0]?.name.toLowerCase() === skill.toLowerCase())
    .filter((r) => r.skills[0].level <= level && r.skills[0].level > level - 20)
    .sort((a, b) => b.skills[0].level - a.skills[0].level)
    .filter((r) => {
      const k = r.output.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, max)
  const head =
    lang === 'pt'
      ? `- Itens de ${skillName(skill, 'pt')} até o nível ${level}:`
      : `- ${skillName(skill, 'en')} items up to level ${level}:`
  return list.length
    ? [
        head,
        ...list.map(
          (r) => `  - ${name(r.output)} (${lang === 'pt' ? 'nível' : 'level'} ${r.skills[0].level})`
        )
      ]
    : []
}

/** Nível citado junto da habilidade na pergunta ("Metalurgia 30", "nível 30 de metalurgia"). */
export function levelInQuestion(question: string, skill: { pt: string; en: string }): number | null {
  const q = normName(question)
  for (const n of [normName(skill.pt), normName(skill.en)]) {
    const after = new RegExp(`${n}\\s+(?:nivel\\s+|level\\s+)?(\\d{1,3})\\b`).exec(q)
    const before = new RegExp(`\\b(\\d{1,3})\\s+(?:de\\s+|em\\s+)?${n}`).exec(q)
    const v = Number(after?.[1] ?? before?.[1])
    if (v >= 1 && v <= 120) return v
  }
  return null
}
