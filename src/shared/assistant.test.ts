import { describe, expect, it } from 'vitest'
import {
  buildSystemPrompt,
  parseSkillReqs,
  queryTerms,
  recommend,
  sanitizeAssistant,
  sanitizeProfile,
  splitReply,
  summarizeRuns,
  trimHistory,
  scoreAnswer,
  wantsFarm,
  type GuideCandidate
} from './assistant'
import { evaluateFarm, sanitizeFarm, validateFarm } from './farms'

const guide = (over: Partial<GuideCandidate>): GuideCandidate => ({
  key: 'Money making guide/X',
  activity: 'X',
  version: '',
  category: 'Skilling',
  intensity: 'Low',
  members: true,
  recurring: false,
  value: 1000,
  reqs: [],
  otherReqs: '',
  ...over
})

describe('requisitos dos guias', () => {
  it('lê o HTML do módulo da wiki', () => {
    expect(parseSkillReqs('<span data-mmg-skill="herblore">48 [[Herblore]]</span>')).toEqual([
      { skill: 'herblore', level: 48 }
    ])
  })
  it('lê texto nos dois sentidos e fica com o maior nível', () => {
    const r = parseSkillReqs('70 [[Mining]], Smithing 80<br>Mining: 75')
    expect(r).toContainEqual({ skill: 'mining', level: 75 })
    expect(r).toContainEqual({ skill: 'smithing', level: 80 })
  })
  it('ignora lixo', () => {
    expect(parseSkillReqs(null)).toEqual([])
    expect(parseSkillReqs('None')).toEqual([])
  })
})

describe('recomendações', () => {
  const list = [
    guide({
      key: 'a',
      activity: 'Cleaning avantoe',
      value: 400_000,
      reqs: [{ skill: 'herblore', level: 48 }]
    }),
    guide({ key: 'b', activity: 'Killing dragons', value: 900_000, reqs: [{ skill: 'slayer', level: 90 }] }),
    guide({ key: 'c', activity: 'Picking flax', value: 100_000, members: false })
  ]
  const profile = sanitizeProfile({ members: true, levels: { herblore: 60, slayer: 50 } })

  it('separa o que dá para fazer e o que falta', () => {
    const r = recommend(list, profile)
    expect(r.map((x) => x.guide.key)).toEqual(['a', 'c', 'b'])
    expect(r[2].missing).toEqual([{ skill: 'slayer', level: 90, have: 50 }])
    expect(recommend(list, profile, { onlyEligible: true }).map((x) => x.guide.key)).toEqual(['a', 'c'])
  })
  it('conta grátis só vê métodos grátis', () => {
    expect(
      recommend(list, { members: false, levels: {}, name: '', importedAt: null }).map((x) => x.guide.key)
    ).toEqual(['c'])
  })
  it('entende a pergunta em português', () => {
    expect(queryTerms('farm de dragões')).toContain('dragon')
    expect(recommend(list, profile, { query: 'ervas' }).map((x) => x.guide.key)).toEqual(['a'])
    expect(recommend(list, profile, { query: 'herbologia' }).map((x) => x.guide.key)).toEqual(['a'])
  })
})

describe('resposta da IA', () => {
  const farmJson = {
    name: 'Lobos',
    rhythm: { mode: 'hour', minutes: '60', actionsPerHour: '', recurrence: '' },
    inputs: [{ name: 'kills', label: 'Kills por hora', value: '120' }],
    items: [
      {
        direction: 'out',
        wikiName: 'Wolf bones',
        label: 'Ossos',
        name: 'ossos',
        qty: 'kills',
        price: '300',
        sold: true,
        chance: ''
      }
    ],
    xp: [],
    formulas: []
  }
  it('separa texto e farm', () => {
    const parts = splitReply('Aqui está:\n```rplfarm\n' + JSON.stringify(farmJson) + '\n```\nBoa sorte!')
    expect(parts.map((p) => p.type)).toEqual(['text', 'farm', 'text'])
    const raw = (parts[1] as { raw: unknown }).raw
    const farm = sanitizeFarm({ ...(raw as object), origin: 'ai' }, { newId: true })
    expect(validateFarm(farm)).toEqual([])
    const ev = evaluateFarm(farm)
    expect(ev.errorCount).toBe(0)
    // 120 × 300 = 36.000, menos a taxa de 2% (6 gp por unidade)
    expect(ev.results?.profitPerHour).toBe(36_000 - 120 * 6)
  })
  it('aceita ```json com cara de farm e ignora outros blocos', () => {
    expect(splitReply('```json\n{"items": []}\n```').map((p) => p.type)).toEqual(['farm'])
    expect(splitReply('```\nSOMA(1; 2)\n```').map((p) => p.type)).toEqual(['text'])
  })
  it('avisa sobre JSON inválido', () => {
    const p = splitReply('```rplfarm\n{ name: x }\n```')[0]
    expect(p.type === 'farm' && p.error).toBeTruthy()
  })
})

describe('contexto', () => {
  it('monta o prompt com perfil, guias e regras de fórmula', () => {
    const p = buildSystemPrompt({
      today: '2026-12-13',
      profile: sanitizeProfile({ members: false, levels: { mining: 70 } }),
      guides: recommend([guide({ activity: 'Mining iron', reqs: [{ skill: 'mining', level: 15 }] })], {
        members: true,
        levels: { mining: 70 },
        name: '',
        importedAt: null
      }),
      farms: [{ name: 'Ferro', mode: 'Por run', profitPerHour: 1_000_000, xpPerHour: null, errors: 1 }],
      attached: null,
      runs: null,
      appData: '- Barra de aço (Steel bar): compra 1.590 gp',
      farmHelp: true
    })
    expect(p).toContain('## Dados do app')
    expect(p).toContain('Barra de aço (Steel bar)')
    expect(p).toContain('Conta grátis')
    expect(p).toContain('Mining 70')
    expect(p).toContain('Mining iron')
    expect(p).toContain('1 fórmula(s) com erro')
    expect(p).toContain('```rplfarm')
    expect(p).toContain('PRECO(')
  })
  it('resume registros', () => {
    const s = summarizeRuns(
      [
        { title: 'Lobos', value: 1000, cost: 100, start: '10:00', end: '11:00' },
        { title: 'lobos ', value: 500, cost: 0, start: null, end: null }
      ],
      30,
      (a, b) => (a && b ? 60 : 0)
    )
    expect(s.top).toEqual([{ title: 'Lobos', count: 2, profit: 1400, minutes: 60 }])
  })
  it('corta o histórico e começa por uma pergunta', () => {
    const msgs = Array.from({ length: 20 }, (_, i) => ({
      role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant',
      content: 'm' + i
    }))
    const t = trimHistory(msgs, 5)
    expect(t[0].role).toBe('user')
    expect(t.at(-1)?.content).toBe('m19')
    expect(t.length).toBeLessThanOrEqual(5)
  })
})

describe('configurações do modelo local', () => {
  it('saneia e leva quem usava o OpenRouter para o modelo do app', () => {
    expect(sanitizeAssistant({ provider: 'x', model: 'a b<script>' })).toMatchObject({
      provider: 'local',
      localModel: 'gemma4-e2b',
      device: 'auto',
      keepLoaded: false,
      model: 'gemma4:e2b'
    })
    expect(sanitizeAssistant({ provider: 'openrouter', model: 'deepseek/deepseek-chat:free' })).toMatchObject(
      {
        provider: 'local',
        model: 'gemma4:e2b'
      }
    )
    expect(sanitizeAssistant({ provider: 'ollama', model: 'qwen3:1.7b' })).toMatchObject({
      provider: 'ollama',
      model: 'qwen3:1.7b'
    })
    expect(sanitizeAssistant({ provider: 'none' }).provider).toBe('none')
    // arquivo .gguf escolhido pelo usuário (ex.: o modelo treinado)
    expect(
      sanitizeAssistant({ localModel: 'arquivo', localPath: 'C:\\IA\\rpl.gguf', device: 'cpu' })
    ).toMatchObject({ localModel: 'arquivo', localPath: 'C:\\IA\\rpl.gguf', device: 'cpu' })
    expect(sanitizeAssistant({ localModel: 'arquivo', localPath: 'virus.exe' })).toMatchObject({
      localModel: 'gemma4-e2b',
      localPath: ''
    })
    expect(sanitizeProfile({ levels: { mining: 500, attack: 0, foo: 10 } }).levels).toEqual({ mining: 110 })
  })
  it('só manda as instruções de farm quando a pergunta pede', () => {
    expect(wantsFarm('Monte um farm de lobos', false)).toBe(true)
    expect(wantsFarm('O que é o Mercado Geral?', false)).toBe(false)
    expect(wantsFarm('explique', true)).toBe(true)
  })
})

describe('habilidades', () => {
  it('são as 29 do jogo, com os nomes em português do jogo', async () => {
    const { RS3_SKILLS } = await import('./assistant')
    expect(RS3_SKILLS).toHaveLength(29)
    expect(new Set(RS3_SKILLS.map((s) => s.id)).size).toBe(29)
    const pt = RS3_SKILLS.map((s) => s.pt)
    expect(pt).toContain('Condição física')
    expect(pt).toContain('Divinação')
    expect(pt).not.toContain('Constituição')
    expect(RS3_SKILLS.filter((s) => s.members)).toHaveLength(12)
    expect(RS3_SKILLS.slice(0, 3).map((s) => s.pt)).toEqual(['Ataque', 'Condição física', 'Mineração'])
  })
})

describe('nota da comparação de modelos', () => {
  const exp =
    'Para fazer **Barra de aço (Steel bar)** você precisa de nível 20 em Metalurgia (Smithing) e de:\n- 1× Minério de ferro (Iron ore)\n- 1× Carvão mineral (Coal)\nFaz 1 por ação e dá 17,5 XP de Metalurgia por ação.'
  it('conta os números e o nome certos que apareceram', () => {
    expect(scoreAnswer(exp, exp, 'receita')).toBe(1)
    const errada =
      'Para fazer **Barra de aço (Steel bar)** precisa de nível 20 e 2× Minério de ferro. Dá 10 XP.'
    const nota = scoreAnswer(exp, errada, 'receita')
    expect(nota).toBeGreaterThan(0)
    expect(nota).toBeLessThan(0.8)
  })
  it('sem os dados, vale admitir que não sabe e não vale chutar', () => {
    expect(scoreAnswer('', 'Não tenho os dados de X aqui, então não vou chutar números.', 'incerto')).toBe(1)
    expect(scoreAnswer('', 'Você precisa de 2× Minério de ferro.', 'incerto')).toBe(0)
  })
})
