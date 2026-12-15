import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.8.0', isPackaged: true } }))
const { chat, pull, sameModel, status } = await import('./ollama')

afterEach(() => vi.unstubAllGlobals())

const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })

describe('Ollama (modelo local)', () => {
  it('status: aberto, com os modelos instalados', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json(200, { version: '0.40.22' }))
      .mockResolvedValueOnce(
        json(200, {
          models: [
            {
              name: 'gemma4:e2b',
              size: 4_600_000_000,
              details: { parameter_size: '5.1B', quantization_level: 'Q4_K_M' }
            }
          ]
        })
      )
    vi.stubGlobal('fetch', f)
    expect(await status()).toEqual({
      running: true,
      version: '0.40.22',
      models: [{ name: 'gemma4:e2b', sizeBytes: 4_600_000_000, params: '5.1B', quant: 'Q4_K_M' }]
    })
    expect(String(f.mock.calls[0][0])).toBe('http://127.0.0.1:11434/api/version')
  })

  it('status: fechado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect(await status()).toEqual({ running: false, version: null, models: [] })
  })

  it('conversa sem "pensar", com o contexto pedido, e mede a velocidade', async () => {
    const f = vi.fn().mockResolvedValue(
      json(200, {
        model: 'gemma4:e2b',
        message: { role: 'assistant', content: ' Olá! ' },
        total_duration: 2_500_000_000,
        eval_count: 100,
        eval_duration: 2_000_000_000
      })
    )
    vi.stubGlobal('fetch', f)
    const r = await chat('gemma4:e2b', [{ role: 'user', content: 'oi' }], { numCtx: 6144 })
    expect(r).toEqual({ content: 'Olá!', model: 'gemma4:e2b', seconds: 2.5, tokensPerSecond: 50 })
    const body = JSON.parse(f.mock.calls[0][1].body)
    expect(body).toMatchObject({
      model: 'gemma4:e2b',
      stream: false,
      think: false,
      options: { num_ctx: 6144 }
    })
  })

  it('modelo sem o recurso de "pensar": manda de novo sem o campo', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json(400, { error: '"qwen2" does not support thinking' }))
      .mockResolvedValueOnce(json(200, { message: { content: 'ok' } }))
    vi.stubGlobal('fetch', f)
    expect((await chat('qwen2', [], { numCtx: 4096 })).content).toBe('ok')
    expect(JSON.parse(f.mock.calls[1][1].body).think).toBeUndefined()
  })

  it('mensagens claras: Ollama fechado e modelo não instalado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    await expect(chat('gemma4:e2b', [], { numCtx: 4096 })).rejects.toThrow(/Ollama não está aberto/)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, { error: "model 'x' not found" })))
    await expect(chat('x', [], { numCtx: 4096 })).rejects.toThrow(/não está instalado.*ollama pull x/)
  })

  it('baixa o modelo avisando o progresso', async () => {
    const lines = [
      { status: 'pulling manifest' },
      { status: 'pulling abc', total: 200, completed: 50 },
      { status: 'pulling abc', total: 200, completed: 200 },
      { status: 'success' }
    ]
    const enc = new TextEncoder()
    const chunks = [
      enc.encode(
        lines
          .slice(0, 2)
          .map((l) => JSON.stringify(l))
          .join('\n') + '\n'
      ),
      enc.encode(
        lines
          .slice(2)
          .map((l) => JSON.stringify(l))
          .join('\n') + '\n'
      )
    ]
    let i = 0
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        body: {
          getReader: () => ({
            read: async () =>
              i < chunks.length ? { value: chunks[i++], done: false } : { value: undefined, done: true }
          })
        }
      })
    )
    const seen: (number | null)[] = []
    await pull('gemma4:e2b', (_s, p) => seen.push(p))
    expect(seen).toEqual([null, 25, 100, null])
  })

  it('compara nomes com e sem :latest', () => {
    expect(sameModel('meu-modelo', 'meu-modelo:latest')).toBe(true)
    expect(sameModel('gemma4:e2b', 'gemma4:e4b')).toBe(false)
  })
})
