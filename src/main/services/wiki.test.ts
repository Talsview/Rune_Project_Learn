import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.4.0' } }))

const {
  fetchLatest,
  fetchGuides,
  fetchLimits,
  fetchHistory,
  fetchRecipes,
  fetchRtMapping,
  fetchRtPrices,
  fetchWikiPtNames
} = await import('./wiki')

const reply = (body: unknown, status = 200) =>
  vi.fn(async () => ({ ok: status < 400, status, json: async () => body }) as unknown as Response)

afterEach(() => vi.unstubAllGlobals())

/** Os mocks respondem com json(); o app lê o texto. */
function stubFetch(f: (...a: unknown[]) => unknown): void {
  vi.stubGlobal('fetch', async (...a: unknown[]) => {
    const r = (await f(...a)) as { json?: () => Promise<unknown>; text?: () => Promise<string> }
    return { ...r, text: r.text ?? (async () => JSON.stringify(await r.json!())) }
  })
}

describe('preços (api.weirdgloop.org)', () => {
  it('lê o formato da API e agrupa em lotes de 25', async () => {
    const f = reply({
      'Iron bar': { id: '2351', timestamp: '2026-12-12T12:25:52.000Z', price: 1694, volume: 58976 }
    })
    stubFetch(f)
    const names = Array.from({ length: 30 }, (_, i) => `Item ${i}`)
    const out = await fetchLatest(['Iron bar', ...names])
    expect(f).toHaveBeenCalledTimes(2)
    expect(out[0]).toEqual({
      name: 'Iron bar',
      itemId: '2351',
      price: 1694,
      volume: 58976,
      priceTs: '2026-12-12T12:25:52.000Z'
    })
    const url = String((f.mock.calls[0] as unknown[])[0])
    expect(url).toContain('/latest?name=Iron%20bar|')
    const init = (f.mock.calls[0] as unknown[])[1] as RequestInit
    expect(String((init.headers as Record<string, string>)['User-Agent'])).toContain('RuneProjectLearn/0.4.0')
  })

  it('histórico com timestamp em milissegundos', async () => {
    stubFetch(reply({ 'Iron bar': [{ id: '2351', timestamp: 1765497600000, price: 1700, volume: 10 }] }))
    expect(await fetchHistory('Iron bar')).toEqual([{ t: 1765497600000, price: 1700, volume: 10 }])
  })

  it('mensagem clara sem internet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed')))
    )
    await expect(fetchLatest(['Iron bar'])).rejects.toThrow(/internet/)
  })

  it('mensagem clara quando a wiki pede para esperar', async () => {
    stubFetch(reply({}, 429))
    await expect(fetchLatest(['Iron bar'])).rejects.toThrow(/esperar/)
  })
})

describe('limites de compra', () => {
  it('lê o mapa nome → limite', async () => {
    stubFetch(reply({ 'Iron bar': 10000, '%LAST_UPDATE%': 'x', Lixo: 0 }))
    expect(await fetchLimits()).toEqual({ 'Iron bar': 10000 })
  })
})

describe('guias (API Bucket)', () => {
  it('lê as linhas, ignora obsoletos e separa a versão', async () => {
    stubFetch(
      reply({
        bucket: [
          {
            page_name: 'Money making guide/Killing dragons',
            page_name_sub: 'Money making guide/Killing dragons#Task',
            value: 1000000,
            recurring: false,
            obsolete: false,
            json: JSON.stringify({ activity: 'Killing dragons', outputs: [] })
          },
          {
            page_name: 'Money making guide/Old',
            page_name_sub: '',
            value: 1,
            recurring: false,
            obsolete: true,
            json: '{}'
          }
        ]
      })
    )
    const out = await fetchGuides()
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({
      pageName: 'Money making guide/Killing dragons',
      version: 'Task',
      value: 1000000
    })
    expect(out[0].json.activity).toBe('Killing dragons')
  })

  it('erro da consulta vira mensagem em português', async () => {
    stubFetch(reply({ error: 'bad query' }))
    await expect(fetchGuides()).rejects.toThrow(/não entregou os guias/)
  })
})

describe('receitas (bucket recipe)', () => {
  it('lê o production_json e numera versões repetidas', async () => {
    const pj = JSON.stringify({
      ticks: '3',
      materials: [{ name: 'Yew logs', quantity: '1' }],
      outputs: [{ name: 'Arrow shaft', quantity: '50' }],
      skills: [{ name: 'Fletching', level: '70', experience: '17.5' }]
    })
    const f = reply({
      bucket: [
        { page_name: 'Arrow shaft', page_name_sub: 'Arrow shaft', production_json: pj },
        { page_name: 'Arrow shaft', page_name_sub: 'Arrow shaft', production_json: pj },
        { page_name: 'Broken', page_name_sub: '', production_json: '{not json' }
      ]
    })
    stubFetch(f)
    const r = await fetchRecipes()
    expect(r.map((x) => x.key)).toEqual(['Arrow shaft#Arrow shaft#1', 'Arrow shaft#Arrow shaft#2'])
    expect(r[0]).toMatchObject({ output: 'Arrow shaft', outputQty: 50, ticks: 3 })
    expect(decodeURIComponent(String((f.mock.calls[0] as unknown[])[0]))).toContain("bucket('recipe')")
  })
})

describe('preços em tempo real (prices.runescape.wiki)', () => {
  it('junta lista, preços e volume por hora', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => [
          { id: 15, name: 'Yew logs', limit: 25000, members: false },
          { id: 9, name: 'Never traded' }
        ]
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: { '15': { high: 460, highTime: 1797270000, low: 445, lowTime: 1797269000 } }
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: { '15': { avgHighPrice: 458, highPriceVolume: 3000, avgLowPrice: 446, lowPriceVolume: 2500 } }
        })
      })
    stubFetch(f)
    const map = await fetchRtMapping()
    expect(map[0]).toEqual({ id: 15, name: 'Yew logs', limit: 25000, members: false })
    const p = await fetchRtPrices(map)
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({
      name: 'Yew logs',
      itemId: '15',
      high: 460,
      low: 445,
      price: 453,
      volH: 5500
    })
    expect(String((f.mock.calls[1] as unknown[])[0])).toBe('https://prices.runescape.wiki/api/v2/rs/latest')
  })
})

describe('nomes em português (tabela de traduções da wiki)', () => {
  it('lê o módulo Lua, com aspas escapadas, e segue a continuação', async () => {
    const page1 = `require('Module:Translations/items2')
local p = {}
p.idTbl = {
	[1515] = { en="Yew logs", pt="Tora de teixo" },
	[446] = { en="Perfect gold ore", pt="Minério de ouro \\"perfeito\\"" },
	[999] = { en="Sem pt" },
}
return p`
    const page2 = `return {
	[1521] = { en="Oak logs", pt="Tora de carvalho" },
}`
    const f = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        query: {
          pages: [
            { title: 'Module:Translations/items', revisions: [{ slots: { main: { content: page1 } } }] },
            { title: 'Module:Translations/items2', revisions: [{ slots: { main: { content: page2 } } }] }
          ]
        }
      })
    }))
    stubFetch(f as never)
    const list = await fetchWikiPtNames()
    expect(list).toEqual([
      { id: 1515, en: 'Yew logs', pt: 'Tora de teixo' },
      { id: 446, en: 'Perfect gold ore', pt: 'Minério de ouro "perfeito"' },
      { id: 1521, en: 'Oak logs', pt: 'Tora de carvalho' }
    ])
    expect(f).toHaveBeenCalledTimes(1)
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain(
      'api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&titles=Module%3ATranslations%2Fitems|Module%3ATranslations%2Fitems2'
    )
  })
})

describe('busca nos dois idiomas', async () => {
  const { searchItems, normName } = await import('../../shared/recipes')
  const e = (en: string, pt: string | null, ge = true) => ({
    en,
    pt,
    ge,
    nEn: normName(en),
    nPt: pt ? normName(pt) : ''
  })
  const list = [
    e('Yew logs', 'Tora de teixo'),
    e('Wolf bones', 'Ossos de lobo'),
    e('Bones', 'Ossos'),
    e('Logs', 'Tora')
  ]
  it('acha pelo português, sem acento, e pelo inglês', () => {
    expect(searchItems(list, 'tora de teixo')[0].en).toBe('Yew logs')
    expect(searchItems(list, 'yew')[0].en).toBe('Yew logs')
    expect(searchItems(list, 'OSSOS')[0].en).toBe('Bones')
    expect(searchItems(list, 'lobo').map((h) => h.en)).toEqual(['Wolf bones'])
    expect(searchItems(list, 'x')).toEqual([])
  })
})
