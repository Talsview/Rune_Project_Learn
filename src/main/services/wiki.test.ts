import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.4.0' } }))

const { fetchLatest, fetchGuides, fetchLimits, fetchHistory } = await import('./wiki')

const reply = (body: unknown, status = 200) =>
  vi.fn(async () => ({ ok: status < 400, status, json: async () => body }) as unknown as Response)

afterEach(() => vi.unstubAllGlobals())

describe('preços (api.weirdgloop.org)', () => {
  it('lê o formato da API e agrupa em lotes de 25', async () => {
    const f = reply({
      'Iron bar': { id: '2351', timestamp: '2026-12-12T12:25:52.000Z', price: 1694, volume: 58976 }
    })
    vi.stubGlobal('fetch', f)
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
    vi.stubGlobal(
      'fetch',
      reply({ 'Iron bar': [{ id: '2351', timestamp: 1765497600000, price: 1700, volume: 10 }] })
    )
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
    vi.stubGlobal('fetch', reply({}, 429))
    await expect(fetchLatest(['Iron bar'])).rejects.toThrow(/esperar/)
  })
})

describe('limites de compra', () => {
  it('lê o mapa nome → limite', async () => {
    vi.stubGlobal('fetch', reply({ 'Iron bar': 10000, '%LAST_UPDATE%': 'x', Lixo: 0 }))
    expect(await fetchLimits()).toEqual({ 'Iron bar': 10000 })
  })
})

describe('guias (API Bucket)', () => {
  it('lê as linhas, ignora obsoletos e separa a versão', async () => {
    vi.stubGlobal(
      'fetch',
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
    vi.stubGlobal('fetch', reply({ error: 'bad query' }))
    await expect(fetchGuides()).rejects.toThrow(/recusou/)
  })
})
