import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.9.0' } }))
const { checkUpdate, isNewer } = await import('./updates')

afterEach(() => vi.unstubAllGlobals())

describe('aviso de versão nova', () => {
  it('compara versões', () => {
    expect(isNewer('v0.10.0', '0.9.0')).toBe(true)
    expect(isNewer('0.9.0', '0.9.0')).toBe(false)
    expect(isNewer('0.8.5', '0.9.0')).toBe(false)
    expect(isNewer('1.0.0-beta', '0.9.9')).toBe(true)
  })

  it('lê o último Release e acha o instalador', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            tag_name: 'v1.0.0',
            html_url: 'https://github.com/Talsview/Rune_Project_Learn/releases/tag/v1.0.0',
            body: 'Novidades',
            assets: [
              { name: 'RuneProjectLearn-1.0.0-portatil.exe', browser_download_url: 'p' },
              { name: 'RuneProjectLearn-1.0.0-instalador.exe', browser_download_url: 'i' }
            ]
          })
      }))
    )
    const r = await checkUpdate('0.9.0')
    expect(r).toMatchObject({ latest: '1.0.0', newer: true, installer: 'i', notes: 'Novidades' })
  })

  it('repositório privado vira mensagem clara', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404, text: async () => '{}' }))
    )
    await expect(checkUpdate('0.9.0')).rejects.toThrow(/privado/)
  })
})
