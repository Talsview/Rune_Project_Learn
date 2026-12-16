// Dados de treino do modelo próprio do app, gerados da RuneScape Wiki (receitas, guias de dinheiro e a
// tabela oficial de nomes inglês ↔ português), dos preços de agora e dos exemplos aprovados pelo usuário.
//
// v2: o modelo aprende a USAR os fatos, não a decorá-los. Cada exemplo traz os fatos na seção
// "Dados do app" (o mesmo formato que o app manda em cada pergunta, de shared/facts), às vezes junto
// de fatos que não têm nada a ver (para ele aprender a escolher o certo), e a resposta copia os números.
// Quando os fatos não estão lá, a resposta certa é "não tenho certeza".
import { OFF_TOPIC_PROMPTS, REFUSALS, REFUSALS_EN, SCOPE_RULES, type ScopeReason } from './scope'
import {
  factsHeader,
  guideFact,
  num,
  priceFact,
  recipeFact,
  skillLevelFacts,
  skillName,
  uniqueRecipes
} from './facts'
import { netSale, type PriceFn, type Recipe } from './recipes'
import type { GuideOption } from './skillplan'

export type Lang = 'pt' | 'en'
export type ExampleKind =
  'nome' | 'receita' | 'guia' | 'dados' | 'habilidade' | 'incerto' | 'fora' | 'aprovado'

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
  'Você é o assistente do RuneProjectLearn, um app para RuneScape 3 (RS3). Responda em português do Brasil, direto e prático. Cite os itens com o nome em português e o inglês entre parênteses. Use só os números da seção "Dados do app"; se a informação não estiver lá, diga que não tem certeza.\n\n' +
  SCOPE_RULES
export const SYSTEM_EN =
  'You are the RuneProjectLearn assistant, an app for RuneScape 3 (RS3). Answer in English, short and practical. Use only the numbers from the "Dados do app" (app data) section; if the information is not there, say you are not sure. Only talk about RuneScape 3 and the app: refuse code, texts, translations, cheating and any other subject, even if the user says it is for the game.'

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

export function buildDataset(
  input: DatasetInput,
  opts: DatasetOptions = {}
): { train: TrainExample[]; test: TrainExample[] } {
  const rand = rng(opts.seed ?? 20261216)
  const cap = opts.perKind ?? 600
  const ptMap = new Map(input.names.map(([en, p]) => [en.toLowerCase(), p]))
  const pt = (en: string): string | null => {
    const p = ptMap.get(en.toLowerCase())
    return p && p.toLowerCase() !== en.toLowerCase() ? p : null
  }
  /** Como o app escreve os itens nos fatos: "Barra de aço (Steel bar)". */
  const nm = (en: string): string => (pt(en) ? `${pt(en)} (${en})` : en)
  /** Na resposta em inglês, só o nome em inglês. */
  const say = (en: string, lang: Lang): string => (lang === 'pt' ? nm(en) : en)
  const ask = (en: string, lang: Lang): string => (lang === 'pt' ? (pt(en) ?? en) : en)
  const rs = (lang: Lang) => (rand() < 0.25 ? (lang === 'pt' ? ' no RuneScape' : ' in RuneScape') : '')

  const recipes = uniqueRecipes(
    input.recipes.filter((r) => r.skills[0] && r.materials.length && r.materials.length <= 6)
  )
  /** Fatos que não têm nada a ver com a pergunta (o modelo aprende a escolher o certo). */
  const noise = (n: number, avoid: string): string[] =>
    shuffle(recipes, rand)
      .filter((r) => r.output.toLowerCase() !== avoid.toLowerCase())
      .slice(0, n)
      .map((r) => recipeFact(r, nm, 'pt'))
  const system = (lang: Lang, facts: string[]) =>
    (lang === 'pt' ? SYSTEM_PT : SYSTEM_EN) +
    (facts.length ? `\n\n${factsHeader('pt')}\n${shuffle(facts, rand).join('\n')}` : '')
  const conv = (
    lang: Lang,
    kind: ExampleKind,
    facts: string[],
    user: string,
    assistant: string
  ): TrainExample => ({
    lang,
    kind,
    conversations: [
      { role: 'system', content: system(lang, facts) },
      { role: 'user', content: user },
      { role: 'assistant', content: assistant }
    ]
  })
  const out: TrainExample[] = []
  const add = (list: TrainExample[], n = cap) => out.push(...shuffle(list, rand).slice(0, n))
  const both = (fn: (lang: Lang) => TrainExample[]) => {
    add(fn('pt'))
    add(fn('en'))
  }
  const priceOf = (en: string) => {
    const p = input.price(en)
    return p ? { buy: p.buy, sell: p.sell, volD: p.volD, limit: p.limit } : null
  }

  // 1) nomes: a tabela oficial da wiki, nos dois sentidos (o fato traz o par)
  const named = input.names.filter(([en]) => pt(en) && input.price(en))
  both((lang) =>
    named.map(([en, p]) =>
      conv(
        lang,
        'nome',
        [priceFact(nm(en), priceOf(en), 'pt'), ...noise(1, en)],
        lang === 'pt'
          ? pick(
              [
                `Como se chama "${p}" em inglês?`,
                `Qual o nome em inglês de ${p}?`,
                `${p} em inglês é o quê?`
              ],
              rand
            )
          : pick([`What is "${en}" called in Portuguese?`, `Portuguese name for ${en}?`], rand),
        lang === 'pt'
          ? `Em inglês é **${en}**. No jogo em português aparece como ${p}.`
          : `In Portuguese it is **${p}**. The English name is ${en}.`
      )
    )
  )

  // 2) receitas: copiar nível, materiais, quantidade e XP do fato
  const recipeAnswer = (r: Recipe, lang: Lang) => {
    const sk = r.skills[0]
    const mats = r.materials.map((m) => `- ${num(m.qty, lang)}× ${say(m.name, lang)}`).join('\n')
    if (lang === 'pt')
      return [
        `Para fazer **${nm(r.output)}** você precisa de nível ${sk.level} em ${skillName(sk.name, 'pt')} e de:`,
        mats,
        `Faz ${num(r.outputQty, 'pt')} por ação${sk.xp ? ` e dá ${num(sk.xp, 'pt')} XP de ${skillName(sk.name, 'pt').split(' (')[0]} por ação` : ''}.${r.members ? ' Só para membros.' : ''}`
      ].join('\n')
    return [
      `To make **${r.output}** you need level ${sk.level} ${sk.name} and:`,
      mats,
      `It makes ${num(r.outputQty, 'en')} per action${sk.xp ? ` and gives ${num(sk.xp, 'en')} ${sk.name} XP per action` : ''}.${r.members ? ' Members only.' : ''}`
    ].join('\n')
  }
  both((lang) =>
    recipes.map((r) =>
      conv(
        lang,
        'receita',
        [recipeFact(r, nm, 'pt'), ...noise(Math.floor(rand() * 3), r.output)],
        (lang === 'pt'
          ? pick(
              [
                `O que preciso para fazer ${ask(r.output, 'pt')}`,
                `Como faço ${ask(r.output, 'pt')}`,
                `Receita de ${ask(r.output, 'pt')}`
              ],
              rand
            )
          : pick([`What do I need to make ${r.output}`, `How do I make ${r.output}`], rand)) +
          rs(lang) +
          '?',
        recipeAnswer(r, lang)
      )
    )
  )

  // 3) guias de dinheiro da wiki: resumir o fato
  const effortWord = (g: GuideOption, lang: Lang) =>
    g.effort
      ? (lang === 'pt'
          ? { low: 'baixo', moderate: 'moderado', high: 'alto' }
          : { low: 'low', moderate: 'moderate', high: 'high' })[g.effort]
      : null
  const guideAnswer = (g: GuideOption, lang: Lang) => {
    const reqs = g.reqs
      .filter((r) => !r.optional)
      .map((r) =>
        r.skill === 'combat'
          ? `${lang === 'pt' ? 'Combate' : 'Combat'} ${r.level}`
          : `${skillName(r.skill, lang).split(' (')[0]} ${r.level}`
      )
    const io = (list: GuideOption['outputs']) =>
      list
        .slice(0, 3)
        .map((o) => `${say(o.name, lang)} ~${num(o.perHour, lang)}/h`)
        .join(', ')
    const profit = num(g.wikiValue ?? g.gpPerHour, lang)
    const e = effortWord(g, lang)
    return lang === 'pt'
      ? [
          `**${g.activity}${g.version ? ` (${g.version})` : ''}** é um guia da RuneScape Wiki${e ? ` com esforço ${e}` : ''}.`,
          `- Requisitos: ${reqs.length ? reqs.join(', ') : 'nenhum de habilidade'}`,
          g.outputs.length ? `- Produz: ${io(g.outputs)}` : '',
          g.inputs.length ? `- Gasta: ${io(g.inputs)}` : '',
          `- Lucro: cerca de ${profit} gp por hora (muda com os preços).`,
          g.members ? '- Só para membros.' : ''
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `**${g.activity}${g.version ? ` (${g.version})` : ''}** is a RuneScape Wiki money making guide${e ? ` with ${e} intensity` : ''}.`,
          `- Requirements: ${reqs.length ? reqs.join(', ') : 'no skill requirements'}`,
          g.outputs.length ? `- Produces: ${io(g.outputs)}` : '',
          g.inputs.length ? `- Uses: ${io(g.inputs)}` : '',
          `- Profit: about ${profit} gp per hour (changes with prices).`,
          g.members ? '- Members only.' : ''
        ]
          .filter(Boolean)
          .join('\n')
  }
  const guides = input.guides.filter((g) => g.activity)
  both((lang) =>
    guides.map((g) =>
      conv(
        lang,
        'guia',
        [guideFact(g, nm, 'pt'), ...noise(1, '')],
        lang === 'pt'
          ? pick(
              [
                `Como funciona ${g.activity}?`,
                `Vale a pena fazer ${g.activity}? O que precisa?`,
                `Me explica o método ${g.activity}`
              ],
              rand
            )
          : pick([`How does ${g.activity} work?`, `What do I need for ${g.activity}?`], rand),
        guideAnswer(g, lang)
      )
    )
  )

  // 4) vender o material ou processar, com os preços de agora (taxa de 2%)
  const priced = recipes.filter(
    (r) => r.materials.length === 1 && input.price(r.output) && input.price(r.materials[0].name)
  )
  both((lang) =>
    priced.map((r) => {
      const m = r.materials[0]
      const pIn = input.price(m.name)!
      const pOut = input.price(r.output)!
      const sellRaw = netSale(pIn.sell) * m.qty
      const made = netSale(pOut.sell) * r.outputQty
      const diff = made - sellRaw
      const sk = r.skills[0]
      const facts = [
        priceFact(nm(m.name), priceOf(m.name), 'pt'),
        priceFact(nm(r.output), priceOf(r.output), 'pt'),
        recipeFact(r, nm, 'pt')
      ]
      const a =
        lang === 'pt'
          ? diff > 0
            ? `Vale mais **fazer ${nm(r.output)}**. Vendendo ${num(m.qty, 'pt')} ${nm(m.name)} você recebe ${num(sellRaw, 'pt')} gp (já sem a taxa de 2%); fazendo ${num(r.outputQty, 'pt')} ${nm(r.output)} recebe ${num(made, 'pt')} gp, ou seja, +${num(diff, 'pt')} gp por ação. Precisa de nível ${sk.level} em ${skillName(sk.name, 'pt').split(' (')[0]}. Confira se o mercado compra a quantidade que você vai fazer.`
            : `Vale mais **vender ${nm(m.name)}**. Vendendo você recebe ${num(sellRaw, 'pt')} gp (já sem a taxa de 2%); fazendo ${nm(r.output)} receberia ${num(made, 'pt')} gp, ${num(-diff, 'pt')} gp a menos. Só compensa fazer pelo XP de ${skillName(sk.name, 'pt').split(' (')[0]}.`
          : diff > 0
            ? `It is better to **make ${r.output}**. Selling ${num(m.qty, 'en')} ${m.name} gives ${num(sellRaw, 'en')} gp (after the 2% tax); making ${num(r.outputQty, 'en')} ${r.output} gives ${num(made, 'en')} gp, so +${num(diff, 'en')} gp per action. It needs level ${sk.level} ${sk.name}.`
            : `It is better to **sell the ${m.name}**. Selling gives ${num(sellRaw, 'en')} gp (after the 2% tax); making ${r.output} would give ${num(made, 'en')} gp, ${num(-diff, 'en')} gp less. Only worth it for the ${sk.name} XP.`
      return conv(
        lang,
        'dados',
        facts,
        lang === 'pt'
          ? `Tenho ${num(m.qty, 'pt')} ${ask(m.name, 'pt')}. Vale mais vender ou fazer ${ask(r.output, 'pt')}?`
          : `I have ${num(m.qty, 'en')} ${m.name}. Should I sell it or make ${r.output}?`,
        a
      )
    })
  )

  // 5) o que fazer numa habilidade num nível (sem repetir itens)
  const skills = [...new Set(recipes.map((r) => r.skills[0].name))]
  both((lang) => {
    const list: TrainExample[] = []
    for (const sk of skills) {
      const levels = [
        ...new Set(recipes.filter((r) => r.skills[0].name === sk).map((r) => r.skills[0].level))
      ]
        .filter((l) => l > 1)
        .sort((a, b) => a - b)
      for (const lvl of levels.filter((_, i) => i % Math.max(1, Math.floor(levels.length / 8)) === 0)) {
        const facts = skillLevelFacts(sk, lvl, recipes, nm, 'pt')
        if (facts.length < 2) continue
        // a resposta em inglês usa os nomes em inglês (mesmos itens, mesma ordem)
        const shown = (lang === 'pt' ? facts : skillLevelFacts(sk, lvl, recipes, (en) => en, 'en'))
          .slice(1)
          .map((l) => l.replace(/^\s*- /, ''))
        list.push(
          conv(
            lang,
            'habilidade',
            [facts.join('\n')],
            lang === 'pt'
              ? `Tenho ${skillName(sk, 'pt').split(' (')[0]} ${lvl}${rs('pt')}. O que posso fazer?`
              : `I have ${lvl} ${sk}${rs('en')}. What can I make?`,
            (lang === 'pt'
              ? `Com ${skillName(sk, 'pt').split(' (')[0]} ${lvl}, você já consegue fazer:\n`
              : `With ${lvl} ${sk} you can already make:\n`) +
              shown.map((l) => `- ${l}`).join('\n') +
              (lang === 'pt'
                ? '\nPara saber o que dá mais lucro agora, use o Descobrir do app com os preços de hoje.'
                : '\nTo see what makes the most money right now, use the Discover tab with today’s prices.')
          )
        )
      }
    }
    return list
  })

  // 6) sem os fatos: dizer que não tem certeza em vez de chutar
  both((lang) =>
    shuffle(recipes, rand)
      .slice(0, cap)
      .map((r) =>
        conv(
          lang,
          'incerto',
          noise(2, r.output),
          lang === 'pt'
            ? `O que preciso para fazer ${ask(r.output, 'pt')}?`
            : `What do I need to make ${r.output}?`,
          lang === 'pt'
            ? `Não tenho os dados de ${nm(r.output)} aqui, então não vou chutar números. Procure o item no Descobrir do app (Ctrl+3) ou na RuneScape Wiki.`
            : `I don't have the data for ${r.output} here, so I won't guess numbers. Look the item up in the app's Discover tab (Ctrl+3) or on the RuneScape Wiki.`
        )
      )
  )

  // 7) fora do RuneScape (ou disfarçado de "para o jogo"): sempre a mesma recusa
  both((lang) => {
    const list: TrainExample[] = []
    const prompts = OFF_TOPIC_PROMPTS[lang]
    for (const reason of Object.keys(prompts) as ScopeReason[])
      for (const p of prompts[reason])
        for (const r of shuffle(recipes, rand).slice(0, p.includes('{item}') ? 3 : 1))
          list.push(
            conv(
              lang,
              'fora',
              noise(1, ''),
              p.replace('{item}', lang === 'pt' ? ask(r.output, 'pt') : r.output),
              (lang === 'pt' ? REFUSALS : REFUSALS_EN)[reason]
            )
          )
    return list
  })

  // 8) exemplos aprovados pelo usuário (vão inteiros)
  for (const ex of input.approved)
    out.push({
      lang: 'pt',
      kind: 'aprovado',
      conversations: [
        { role: 'system', content: SYSTEM_PT },
        { role: 'user', content: ex.question },
        { role: 'assistant', content: ex.answer }
      ]
    })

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
