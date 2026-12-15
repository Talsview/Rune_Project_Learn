// Dados de treino do modelo próprio do app, gerados da RuneScape Wiki (receitas, guias de dinheiro e a
// tabela oficial de nomes inglês ↔ português), dos preços de agora e dos exemplos aprovados pelo usuário.
// Cada exemplo é uma conversa (system, user, assistant) em português ou inglês, no formato que o Unsloth lê.
import { RS3_SKILLS } from './assistant'
import { netSale, type PriceFn, type Recipe } from './recipes'
import type { GuideOption } from './skillplan'

export type Lang = 'pt' | 'en'
export type ExampleKind = 'nome' | 'receita' | 'guia' | 'dados' | 'habilidade' | 'aprovado'

export interface TrainExample {
  conversations: { role: 'system' | 'user' | 'assistant'; content: string }[]
  lang: Lang
  kind: ExampleKind
}

export interface DatasetInput {
  /** Pares [inglês, português] da tabela de traduções da wiki. */
  names: [string, string][]
  recipes: Recipe[]
  guides: GuideOption[]
  price: PriceFn
  /** Exemplos aprovados (pergunta → resposta já no formato final). */
  approved: { question: string; answer: string }[]
}

export interface DatasetOptions {
  /** Teto de exemplos de cada tipo e idioma (mantém o treino num tempo razoável no Colab). */
  perKind?: number
  /** Parte separada para a prova (0 a 0,5). */
  testShare?: number
  /** Semente do sorteio (mesmo resultado a cada exportação com os mesmos dados). */
  seed?: number
}

export const SYSTEM_PT =
  'Você é o assistente do RuneProjectLearn, um app para RuneScape 3 (RS3). Responda em português do Brasil, direto e prático. Cite os itens com o nome em português e o inglês entre parênteses. Use só os números da seção "Dados do app" e dos guias; se não souber, diga que não tem certeza.'
export const SYSTEM_EN =
  'You are the RuneProjectLearn assistant, an app for RuneScape 3 (RS3). Answer in English, short and practical. Use only the numbers from the "App data" section and the guides; if you do not know, say you are not sure.'

const fmt = (n: number, lang: Lang): string => Math.round(n).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US')

/** Sorteio determinístico (mesma semente = mesma ordem). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const pick = <T>(list: T[], rand: () => number): T => list[Math.floor(rand() * list.length)]

function conv(lang: Lang, kind: ExampleKind, user: string, assistant: string, system?: string): TrainExample {
  return {
    lang,
    kind,
    conversations: [
      { role: 'system', content: system ?? (lang === 'pt' ? SYSTEM_PT : SYSTEM_EN) },
      { role: 'user', content: user },
      { role: 'assistant', content: assistant }
    ]
  }
}

const skillPt = (en: string): string =>
  RS3_SKILLS.find((s) => s.en.toLowerCase() === en.toLowerCase())?.pt ?? en

export function buildDataset(
  input: DatasetInput,
  opts: DatasetOptions = {}
): { train: TrainExample[]; test: TrainExample[] } {
  const rand = rng(opts.seed ?? 20261214)
  const cap = opts.perKind ?? 600
  const ptMap = new Map(input.names.map(([en, p]) => [en.toLowerCase(), p]))
  const pt = (en: string): string | null => ptMap.get(en.toLowerCase()) ?? null
  const both = (en: string): string => {
    const p = pt(en)
    return p && p.toLowerCase() !== en.toLowerCase() ? `${p} (${en})` : en
  }
  const out: TrainExample[] = []
  const add = (list: TrainExample[]) => out.push(...shuffle(list, rand).slice(0, cap))

  // 1) nomes: a tabela oficial da wiki, nos dois sentidos
  // só itens negociáveis (os que o jogador encontra no Mercado), sem repetir
  const named = shuffle(
    input.names.filter(([en, p]) => p && p.toLowerCase() !== en.toLowerCase() && input.price(en)),
    rand
  )
  add(
    named.map(([en, p]) => {
      return conv(
        'pt',
        'nome',
        pick(
          [`Como se chama "${p}" em inglês?`, `Qual o nome em inglês de ${p}?`, `${p} em inglês é o quê?`],
          rand
        ),
        `Em inglês é **${en}**. No jogo em português aparece como ${p}.`
      )
    })
  )
  add(
    named.map(([en, p]) => {
      return conv(
        'en',
        'nome',
        pick([`What is "${en}" called in Portuguese?`, `Portuguese name for ${en}?`], rand),
        `In Portuguese it is **${p}**. The English name is ${en}.`
      )
    })
  )

  // 2) receitas: o que precisa, nível e XP
  const recipes = input.recipes.filter((r) => r.skills[0] && r.materials.length && r.materials.length <= 6)
  const recipeAnswer = (r: Recipe, lang: Lang) => {
    const sk = r.skills[0]
    const mats = r.materials
      .map((m) => `- ${fmt(m.qty, lang)}× ${lang === 'pt' ? both(m.name) : m.name}`)
      .join('\n')
    const out = lang === 'pt' ? both(r.output) : r.output
    const qty = r.outputQty > 1 ? ` (${fmt(r.outputQty, lang)} por vez)` : ''
    return lang === 'pt'
      ? `Para fazer **${out}**${qty} você precisa de nível ${sk.level} em ${skillPt(sk.name)} (${sk.name}) e de:\n${mats}${sk.xp ? `\nCada ação dá ${sk.xp.toLocaleString('pt-BR')} XP de ${skillPt(sk.name)}.` : ''}${r.members ? '\nSó para membros.' : ''}`
      : `To make **${out}**${qty} you need level ${sk.level} ${sk.name} and:\n${mats}${sk.xp ? `\nEach action gives ${sk.xp.toLocaleString('en-US')} ${sk.name} XP.` : ''}${r.members ? '\nMembers only.' : ''}`
  }
  add(
    recipes.map((r) =>
      conv(
        'pt',
        'receita',
        pick(
          [
            `O que preciso para fazer ${both(r.output)}?`,
            `Como faço ${pt(r.output) ?? r.output}?`,
            `Receita de ${pt(r.output) ?? r.output}`
          ],
          rand
        ),
        recipeAnswer(r, 'pt')
      )
    )
  )
  add(
    recipes.map((r) =>
      conv(
        'en',
        'receita',
        pick([`What do I need to make ${r.output}?`, `How do I make ${r.output}?`], rand),
        recipeAnswer(r, 'en')
      )
    )
  )

  // 3) guias de dinheiro da wiki: requisitos, esforço e o que entra e sai por hora
  const effort = {
    low: ['baixo', 'low'],
    moderate: ['moderado', 'moderate'],
    high: ['alto', 'high']
  } as const
  const guideAnswer = (g: GuideOption, lang: Lang) => {
    const reqs = g.reqs
      .filter((r) => !r.optional)
      .map((r) => {
        const s = RS3_SKILLS.find((x) => x.id === r.skill)
        return r.skill === 'combat'
          ? `${lang === 'pt' ? 'Combate' : 'Combat'} ${r.level}`
          : `${lang === 'pt' ? (s?.pt ?? r.skill) : (s?.en ?? r.skill)} ${r.level}`
      })
    const outs = g.outputs
      .slice(0, 4)
      .map((o) => `${lang === 'pt' ? both(o.name) : o.name} ~${fmt(o.perHour, lang)}/h`)
    const ins = g.inputs
      .slice(0, 4)
      .map((o) => `${lang === 'pt' ? both(o.name) : o.name} ~${fmt(o.perHour, lang)}/h`)
    const e = g.effort ? effort[g.effort][lang === 'pt' ? 0 : 1] : null
    const profit = g.wikiValue ?? g.gpPerHour
    return lang === 'pt'
      ? [
          `**${g.activity}${g.version ? ` (${g.version})` : ''}** é um método da RuneScape Wiki (${g.category || 'sem categoria'}${e ? `, esforço ${e}` : ''}).`,
          `- Requisitos: ${reqs.length ? reqs.join(', ') : 'nenhum de habilidade'}${g.otherReqs ? `; ${g.otherReqs.slice(0, 200)}` : ''}`,
          outs.length ? `- Produz: ${outs.join(', ')}` : '',
          ins.length ? `- Gasta: ${ins.join(', ')}` : '',
          `- Lucro calculado pela wiki: cerca de ${fmt(profit, 'pt')} gp por hora (muda com os preços; confira no app).`,
          g.members ? '- Só para membros.' : '- Funciona em conta grátis.'
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `**${g.activity}${g.version ? ` (${g.version})` : ''}** is a RuneScape Wiki money making method (${g.category || 'no category'}${e ? `, ${e} intensity` : ''}).`,
          `- Requirements: ${reqs.length ? reqs.join(', ') : 'no skill requirements'}${g.otherReqs ? `; ${g.otherReqs.slice(0, 200)}` : ''}`,
          outs.length ? `- Produces: ${outs.join(', ')}` : '',
          ins.length ? `- Uses: ${ins.join(', ')}` : '',
          `- Profit calculated by the wiki: about ${fmt(profit, 'en')} gp per hour (prices change; check the app).`,
          g.members ? '- Members only.' : '- Works on free accounts.'
        ]
          .filter(Boolean)
          .join('\n')
  }
  const guides = input.guides.filter((g) => g.activity)
  add(
    guides.map((g) =>
      conv(
        'pt',
        'guia',
        pick(
          [
            `Como funciona ${g.activity}?`,
            `Vale a pena fazer ${g.activity}? O que precisa?`,
            `Me explica o método ${g.activity}`
          ],
          rand
        ),
        guideAnswer(g, 'pt')
      )
    )
  )
  add(
    guides.map((g) =>
      conv(
        'en',
        'guia',
        pick([`How does ${g.activity} work?`, `What do I need for ${g.activity}?`], rand),
        guideAnswer(g, 'en')
      )
    )
  )

  // 4) usar os "Dados do app": comparar vender o material com processar, com os preços de agora
  const priced = recipes.filter(
    (r) => r.materials.length === 1 && input.price(r.output) && input.price(r.materials[0].name)
  )
  const dataExample = (r: Recipe, lang: Lang): TrainExample => {
    const m = r.materials[0]
    const pIn = input.price(m.name)!
    const pOut = input.price(r.output)!
    const sellRaw = netSale(pIn.sell) * m.qty
    const made = netSale(pOut.sell) * r.outputQty
    const diff = made - sellRaw
    const nameIn = lang === 'pt' ? both(m.name) : m.name
    const nameOut = lang === 'pt' ? both(r.output) : r.output
    const lines = [pIn, pOut].map((p, i) => {
      const n = i === 0 ? nameIn : nameOut
      return lang === 'pt'
        ? `- ${n}: compra ${fmt(p.buy, 'pt')} gp, venda ${fmt(p.sell, 'pt')} gp, negociados por dia ${p.volD === null ? '?' : fmt(p.volD, 'pt')}`
        : `- ${n}: buy ${fmt(p.buy, 'en')} gp, sell ${fmt(p.sell, 'en')} gp, traded per day ${p.volD === null ? '?' : fmt(p.volD, 'en')}`
    })
    const sk = r.skills[0]
    const system =
      (lang === 'pt' ? SYSTEM_PT : SYSTEM_EN) +
      (lang === 'pt'
        ? `\n\n## Dados do app (use estes números)\nPreços de agora no Mercado Geral:\n${lines.join('\n')}`
        : `\n\n## App data (use these numbers)\nGrand Exchange prices right now:\n${lines.join('\n')}`)
    const q =
      lang === 'pt'
        ? `Tenho ${fmt(m.qty, 'pt')} ${pt(m.name) ?? m.name}. Vale mais vender ou fazer ${pt(r.output) ?? r.output}?`
        : `I have ${fmt(m.qty, 'en')} ${m.name}. Should I sell it or make ${r.output}?`
    const a =
      lang === 'pt'
        ? diff > 0
          ? `Vale mais **fazer ${nameOut}**. Vendendo ${fmt(m.qty, 'pt')} ${nameIn} você recebe ${fmt(sellRaw, 'pt')} gp (já sem a taxa de 2%); fazendo ${fmt(r.outputQty, 'pt')} ${nameOut} recebe ${fmt(made, 'pt')} gp, ou seja, +${fmt(diff, 'pt')} gp por ação. Precisa de nível ${sk.level} em ${skillPt(sk.name)}. Confira se o mercado compra a quantidade que você vai fazer.`
          : `Vale mais **vender ${nameIn}**. Vendendo você recebe ${fmt(sellRaw, 'pt')} gp (já sem a taxa de 2%); fazendo ${nameOut} receberia ${fmt(made, 'pt')} gp, ${fmt(-diff, 'pt')} gp a menos. Só compensa fazer pelo XP de ${skillPt(sk.name)}.`
        : diff > 0
          ? `It is better to **make ${nameOut}**. Selling ${fmt(m.qty, 'en')} ${nameIn} gives ${fmt(sellRaw, 'en')} gp (after the 2% tax); making ${fmt(r.outputQty, 'en')} ${nameOut} gives ${fmt(made, 'en')} gp, so +${fmt(diff, 'en')} gp per action. It needs level ${sk.level} ${sk.name}.`
          : `It is better to **sell the ${nameIn}**. Selling gives ${fmt(sellRaw, 'en')} gp (after the 2% tax); making ${nameOut} would give ${fmt(made, 'en')} gp, ${fmt(-diff, 'en')} gp less. Only worth it for the ${sk.name} XP.`
    return conv(lang, 'dados', q, a, system)
  }
  add(priced.map((r) => dataExample(r, 'pt')))
  add(priced.map((r) => dataExample(r, 'en')))

  // 5) por habilidade e nível: o que dá para fazer
  const bySkill = new Map<string, Recipe[]>()
  for (const r of recipes) {
    const k = r.skills[0].name
    bySkill.set(k, [...(bySkill.get(k) ?? []), r])
  }
  const skillExamples: TrainExample[] = []
  for (const [sk, list] of bySkill) {
    const levels = [...new Set(list.map((r) => r.skills[0].level))].filter((l) => l > 1).sort((a, b) => a - b)
    for (const lvl of levels.filter((_, i) => i % Math.max(1, Math.floor(levels.length / 6)) === 0)) {
      const can = list
        .filter((r) => r.skills[0].level <= lvl && r.skills[0].level > lvl - 15)
        .sort((a, b) => b.skills[0].level - a.skills[0].level)
        .slice(0, 5)
      if (!can.length) continue
      for (const lang of ['pt', 'en'] as const)
        skillExamples.push(
          conv(
            lang,
            'habilidade',
            lang === 'pt'
              ? `Tenho ${skillPt(sk)} ${lvl}. O que posso fazer?`
              : `I have ${lvl} ${sk}. What can I make?`,
            (lang === 'pt'
              ? `Com ${skillPt(sk)} ${lvl}, alguns itens que você já consegue fazer:\n`
              : `With ${lvl} ${sk}, some items you can already make:\n`) +
              can
                .map(
                  (r) =>
                    `- ${lang === 'pt' ? both(r.output) : r.output} (${lang === 'pt' ? 'nível' : 'level'} ${r.skills[0].level})`
                )
                .join('\n') +
              (lang === 'pt'
                ? '\nPara saber o que dá mais lucro agora, use o Descobrir do app com os preços de hoje.'
                : '\nTo see what makes the most money right now, use the app’s Discover with today’s prices.')
          )
        )
    }
  }
  add(skillExamples)

  // 6) exemplos aprovados pelo usuário (vão inteiros)
  for (const ex of input.approved) out.push(conv('pt', 'aprovado', ex.question, ex.answer))

  const all = shuffle(out, rand)
  const share = Math.min(0.5, Math.max(0, opts.testShare ?? 0.05))
  const nTest = Math.round(all.length * share)
  return { test: all.slice(0, nTest), train: all.slice(nTest) }
}

export const toJsonl = (list: TrainExample[]): string => list.map((e) => JSON.stringify(e)).join('\n') + '\n'

/** Resumo para mostrar ao usuário: quantos de cada tipo e idioma. */
export function datasetSummary(list: TrainExample[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const e of list) out[`${e.kind}-${e.lang}`] = (out[`${e.kind}-${e.lang}`] ?? 0) + 1
  return out
}
