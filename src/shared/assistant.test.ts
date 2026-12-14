import { describe, expect, it } from 'vitest'
import {
  buildSystemPrompt,
  parseSkillReqs,
  fallbackModels,
  pickDefaultModel,
  queryTerms,
  recommend,
  sanitizeAssistant,
  sanitizeProfile,
  splitReply,
  summarizeRuns,
  trimHistory,
  KEY_RE,
  maskKey,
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
      runs: null
    })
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

describe('configurações e chave', () => {
  it('saneia configurações', () => {
    expect(sanitizeAssistant({ provider: 'x', model: 'a b<script>' })).toMatchObject({
      provider: 'openrouter',
      model: ''
    })
    expect(sanitizeAssistant({ provider: 'none', model: 'deepseek/deepseek-chat:free' })).toMatchObject({
      provider: 'none',
      model: 'deepseek/deepseek-chat:free'
    })
    expect(sanitizeProfile({ levels: { mining: 500, attack: 0, foo: 10 } }).levels).toEqual({ mining: 110 })
  })
  it('escolhe um modelo gratuito', () => {
    expect(
      pickDefaultModel([
        { id: 'openai/gpt-x', name: '', contextLength: 1e6, free: false },
        { id: 'meta-llama/llama-3.3-70b-instruct:free', name: '', contextLength: 128_000, free: true },
        { id: 'qwen/qwen3-8b:free', name: '', contextLength: 32_000, free: true }
      ])
    ).toBe('qwen/qwen3-8b:free')
    expect(pickDefaultModel([])).toBe('')
  })
  it('reservas grátis de outros provedores', () => {
    const list = [
      { id: 'google/gemma-4-26b-a4b-it:free', name: '', contextLength: 128_000, free: true },
      { id: 'google/gemma-4-31b-it:free', name: '', contextLength: 128_000, free: true },
      { id: 'deepseek/deepseek-chat:free', name: '', contextLength: 64_000, free: true },
      { id: 'qwen/qwen3-8b:free', name: '', contextLength: 32_000, free: true },
      { id: 'openai/gpt-x', name: '', contextLength: 1e6, free: false }
    ]
    expect(fallbackModels(list, 'google/gemma-4-26b-a4b-it:free')).toEqual([
      'deepseek/deepseek-chat:free',
      'qwen/qwen3-8b:free'
    ])
  })
  it('reconhece e mascara chaves', () => {
    const k = 'sk-or-v1-0123456789abcdef0123'
    expect(KEY_RE.test(k)).toBe(true)
    expect(KEY_RE.test('sk-123')).toBe(false)
    expect(maskKey(k)).toBe('sk-or-v1-…0123')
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
