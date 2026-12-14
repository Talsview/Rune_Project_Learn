import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.6.0' } }))
import { chat, keyInfo, listModels } from './openrouter'

const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body })

afterEach(() => vi.unstubAllGlobals())

describe('OpenRouter', () => {
  it('envia a conversa com a chave e devolve o texto', async () => {
    const f = reply(200, { model: 'qwen/qwen3-8b:free', choices: [{ message: { content: 'Olá!' } }] })
    vi.stubGlobal('fetch', f)
    const r = await chat('sk-or-v1-x', 'qwen/qwen3-8b:free', [{ role: 'user', content: 'oi' }])
    expect(r).toEqual({ content: 'Olá!', model: 'qwen/qwen3-8b:free' })
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(init.headers.Authorization).toBe('Bearer sk-or-v1-x')
    expect(JSON.parse(init.body).model).toBe('qwen/qwen3-8b:free')
  })
  it('separa o limite diário, o por minuto e o provedor sobrecarregado, sem repetir o pedido', async () => {
    let f = reply(429, { error: { message: 'Rate limit exceeded: free-models-per-day. ' } })
    vi.stubGlobal('fetch', f)
    await expect(chat('k', 'm', [])).rejects.toThrow(/pedidos grátis de hoje/)
    expect(f).toHaveBeenCalledTimes(1)
    vi.stubGlobal('fetch', reply(429, { error: { message: 'Rate limit exceeded: free-models-per-min. ' } }))
    await expect(chat('k', 'm', [])).rejects.toThrow(/20 por minuto/)
    f = reply(429, {
      error: {
        message: 'Provider returned error',
        metadata: { raw: 'google/gemma-4-26b-a4b-it:free is temporarily rate-limited upstream.' }
      }
    })
    vi.stubGlobal('fetch', f)
    await expect(chat('k', 'm', [])).rejects.toThrow(/sobrecarregados no provedor/)
  })
  it('manda modelos de reserva para o OpenRouter tentar no mesmo pedido', async () => {
    const f = reply(200, { model: 'b', choices: [{ message: { content: 'ok' } }] })
    vi.stubGlobal('fetch', f)
    const r = await chat('k', 'a', [{ role: 'user', content: 'oi' }], undefined, ['b', 'c', 'd'])
    expect(r.model).toBe('b')
    const body = JSON.parse(f.mock.calls[0][1].body)
    expect(body.models).toEqual(['a', 'b', 'c'])
    expect(body.model).toBeUndefined()
  })
  it('chave inválida e sem créditos', async () => {
    vi.stubGlobal('fetch', reply(401, {}))
    await expect(keyInfo('k')).rejects.toThrow(/inválida/)
    vi.stubGlobal('fetch', reply(402, {}))
    await expect(chat('k', 'm', [])).rejects.toThrow(/Sem créditos/)
  })
  it('sem internet', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    await expect(keyInfo('k')).rejects.toThrow(/Sem conexão/)
  })
  it('resposta vazia vira erro claro', async () => {
    vi.stubGlobal('fetch', reply(200, { choices: [{ message: { content: '' } }] }))
    await expect(chat('k', 'm', [])).rejects.toThrow(/vazia/)
  })
  it('lê o uso do plano grátis', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, {
        data: {
          label: 'app',
          is_free_tier: true,
          free_model_daily_requests: { used: 12, limit: 50, remaining: 38 }
        }
      })
    )
    expect(await keyInfo('k')).toEqual({
      label: 'app',
      freeTier: true,
      freeUsed: 12,
      freeLimit: 50,
      freeRemaining: 38
    })
  })
  it('lista modelos com os gratuitos primeiro', async () => {
    vi.stubGlobal(
      'fetch',
      reply(200, {
        data: [
          { id: 'openai/gpt-x', name: 'GPT X', pricing: { prompt: '0.000001', completion: '0.000002' } },
          {
            id: 'qwen/qwen3-8b:free',
            name: 'Qwen3 8B (free)',
            context_length: 32000,
            pricing: { prompt: '0', completion: '0' }
          }
        ]
      })
    )
    const m = await listModels()
    expect(m[0]).toEqual({
      id: 'qwen/qwen3-8b:free',
      name: 'Qwen3 8B (free)',
      contextLength: 32000,
      free: true
    })
    expect(m[1].free).toBe(false)
  })
})
