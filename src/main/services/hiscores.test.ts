import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.7.0' } }))
const { fetchHiscores, parseHiscores, HISCORE_ORDER } = await import('./hiscores')

afterEach(() => vi.unstubAllGlobals())

const csv = (levels: number[]) =>
  ['5000,1304,25000000', ...levels.map((lv, i) => `${1000 + i},${lv},${lv * 1000}`), '-1,-1', '-1,-1'].join(
    '\n'
  )

describe('Recordes do RS3', () => {
  it('lê os níveis na ordem dos Recordes; sem posição fica de fora', () => {
    const lv = HISCORE_ORDER.map((_, i) => (i === 2 ? -1 : 10 + i))
    const r = parseHiscores(csv(lv))
    expect(r.levels.attack).toBe(10)
    expect(r.levels.defence).toBe(11)
    expect(r.levels.strength).toBeUndefined()
    expect(r.levels.necromancy).toBe(10 + 28)
    expect(r.totalLevel).toBe(1304)
  })

  it('nome não encontrado vira mensagem clara', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404, text: async () => '' }))
    )
    await expect(fetchHiscores('Ninguem')).rejects.toThrow(/não aparece nos Recordes/)
  })

  it('consulta pelo nome, codificado', async () => {
    const f = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => csv(HISCORE_ORDER.map(() => 50))
    }))
    vi.stubGlobal('fetch', f)
    await fetchHiscores('Talsview')
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(
      'https://secure.runescape.com/m=hiscore/index_lite.ws?player=Talsview'
    )
  })
})
