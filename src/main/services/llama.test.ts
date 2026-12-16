import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'rpl-llama-'))
vi.mock('electron', () => ({ app: { getPath: () => dir, isPackaged: false } }))

const calls: Record<string, unknown[]> = {}
const log = (k: string, v: unknown) => (calls[k] = [...(calls[k] ?? []), v])

vi.mock('node-llama-cpp', () => {
  class LlamaChatSession {
    constructor(o: unknown) {
      log('session', o)
    }
    setChatHistory(h: unknown) {
      log('history', h)
    }
    async prompt(text: string, o: unknown) {
      log('prompt', { text, o })
      return ' Resposta do modelo. '
    }
  }
  class Gemma4ChatWrapper {
    constructor(public o: unknown) {
      log('wrapper', o)
    }
  }
  const model = {
    fileInfo: { metadata: { general: { name: 'Gemma 4 E2B' } } },
    createContext: async (o: unknown) => {
      log('context', o)
      return { getSequence: () => ({}), dispose: async () => log('ctxDispose', true) }
    },
    tokenize: (t: string) => t.split(' '),
    dispose: async () => log('modelDispose', true)
  }
  return {
    LlamaChatSession,
    Gemma4ChatWrapper,
    getLlama: async (o: unknown) => {
      log('getLlama', o)
      return {
        gpu: (o as { gpu: unknown }).gpu === false ? false : 'cuda',
        loadModel: async (m: unknown) => {
          log('loadModel', m)
          return model
        },
        dispose: async () => {}
      }
    }
  }
})

const llama = await import('./llama')

beforeEach(() => {
  for (const k of Object.keys(calls)) delete calls[k]
})
afterEach(async () => {
  await llama.unload()
})

const file = join(dir, 'gemma-4-E2B-it-Q4_K_M.gguf')
writeFileSync(file, 'x')

describe('motor de IA do app', () => {
  it('conversa com o histórico, sem "pensar", e libera a memória logo depois', async () => {
    const r = await llama.chat(
      file,
      [
        { role: 'system', content: 'Você é o assistente.' },
        { role: 'user', content: 'oi' },
        { role: 'assistant', content: 'olá' },
        { role: 'user', content: 'Vale fazer barras?' }
      ],
      { numCtx: 6144, device: 'auto', keepLoaded: false }
    )
    expect(r.content).toBe('Resposta do modelo.')
    expect(calls.context).toEqual([{ contextSize: 6144 }])
    expect(calls.loadModel).toEqual([{ modelPath: file, gpuLayers: 'auto' }])
    expect(calls.wrapper).toEqual([{ reasoning: false }])
    expect(calls.history).toEqual([
      [
        { type: 'system', text: 'Você é o assistente.' },
        { type: 'user', text: 'oi' },
        { type: 'model', response: ['olá'] }
      ]
    ])
    expect((calls.prompt[0] as { text: string }).text).toBe('Vale fazer barras?')
    expect((calls.prompt[0] as { o: { budgets: unknown } }).o.budgets).toEqual({ thoughtTokens: 0 })
    expect(calls.modelDispose).toEqual([true])
    expect(llama.deviceUsed()).toBe('placa de vídeo (CUDA)')
  })

  it('"só processador" não usa a placa e mantém carregado quando pedido', async () => {
    await llama.chat(file, [{ role: 'user', content: 'oi' }], {
      numCtx: 4096,
      device: 'cpu',
      keepLoaded: true
    })
    expect(calls.getLlama?.at(-1)).toEqual({ gpu: false, build: 'never' })
    expect(calls.loadModel).toEqual([{ modelPath: file, gpuLayers: 0 }])
    expect(calls.modelDispose).toBeUndefined()
    expect(llama.deviceUsed()).toBe('processador')
  })

  it('aplica o treino do app (adaptador LoRA) no contexto', async () => {
    const lora = join(dir, 'rpl-lora-gemma4-e2b.gguf')
    writeFileSync(lora, 'x')
    await llama.chat(file, [{ role: 'user', content: 'oi' }], {
      numCtx: 4096,
      device: 'auto',
      keepLoaded: false,
      adapter: lora
    })
    expect(calls.context).toEqual([{ contextSize: 4096, lora: { adapters: [{ filePath: lora }] } }])
  })

  it('arquivo inexistente vira mensagem clara', async () => {
    await expect(
      llama.chat(join(dir, 'nao-existe.gguf'), [{ role: 'user', content: 'oi' }], {
        numCtx: 4096,
        device: 'auto',
        keepLoaded: false
      })
    ).rejects.toThrow(/não foi encontrado/)
  })
})
