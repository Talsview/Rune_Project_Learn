// Estado da conversa com o assistente. Fica acima das telas, então a conversa
// continua lá quando o usuário vai ao editor de farms e volta (IHC: não perder trabalho).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSettings } from './settings'
import type { AiStatus, ChatMessage, ChatStage, PullProgress } from '@shared/assistant'

export interface UiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** Resposta que é um aviso de erro (não vai no histórico enviado à IA). */
  error?: boolean
  model?: string
  guides?: string[]
  /** Quanto o modelo levou para responder (segundos). */
  seconds?: number | null
  tokensPerSecond?: number | null
  /** Pergunta que gerou esta resposta (para guardar exemplos aprovados). */
  question?: string
  /** Recusa por estar fora do RuneScape (não vai no histórico enviado à IA). */
  refused?: boolean
}

/** O que o assistente está fazendo agora (mostrado enquanto ele responde). */
export interface Working {
  startedAt: number
  steps: { stage: ChatStage; detail?: string }[]
  /** Texto da resposta enquanto é escrito. */
  text: string
}

interface Ctx {
  messages: UiMessage[]
  busy: boolean
  working: Working | null
  attachedId: string | null
  setAttachedId: (id: string | null) => void
  send: (text: string) => Promise<void>
  cancel: () => void
  reset: () => void
  /** A IA está pronta? Se não, o que falta. (null = ainda conferindo) */
  ai: AiStatus | null
  refreshAi: () => Promise<void>
  /** Download de modelo em andamento (ou o último, com erro). */
  pull: PullProgress | null
  startPull: (model: string) => Promise<void>
}

const AssistantContext = createContext<Ctx | null>(null)

export function useAssistant(): Ctx {
  const c = useContext(AssistantContext)
  if (!c) throw new Error('AssistantProvider ausente')
  return c
}

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<UiMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [attachedId, setAttachedId] = useState<string | null>(null)
  const { settings } = useSettings()
  const [ai, setAi] = useState<AiStatus | null>(null)
  const [pull, setPull] = useState<PullProgress | null>(null)
  const pending = useRef<string | null>(null)
  const [working, setWorking] = useState<Working | null>(null)

  // etapas e texto parcial da resposta em andamento
  useEffect(() => {
    if (!window.rpl) return
    return window.rpl.assistant.onChatProgress((p) => {
      if (p.id !== pending.current) return
      setWorking((w) => {
        if (!w) return w
        const steps = [...w.steps]
        const i = steps.findIndex((s) => s.stage === p.stage)
        if (i >= 0) steps[i] = { stage: p.stage, detail: p.detail ?? steps[i].detail }
        else steps.push({ stage: p.stage, detail: p.detail })
        return { ...w, steps, text: p.text ?? w.text }
      })
    })
  }, [])

  const refreshAi = useCallback(async () => {
    if (!window.rpl) return
    try {
      setAi(await window.rpl.assistant.status())
    } catch {
      /* fica o último status conhecido */
    }
  }, [])

  // trocou o provedor ou o modelo nas Configurações: confere de novo
  useEffect(() => {
    void refreshAi()
  }, [refreshAi, settings.assistant])

  useEffect(() => {
    if (!window.rpl) return
    // o usuário pode abrir o Ollama depois do app: confere de novo de tempos em tempos
    const t = setInterval(() => void refreshAi(), 20_000)
    const off = window.rpl.assistant.onPull((p) => {
      setPull(p)
      if (p.done) void refreshAi()
    })
    return () => {
      clearInterval(t)
      off()
    }
  }, [refreshAi])

  const startPull = useCallback(async (model: string) => {
    setPull({ model, status: 'começando', percent: null, done: false, error: null })
    try {
      await window.rpl.assistant.pull(model)
    } catch (e) {
      setPull({ model, status: 'error', percent: null, done: true, error: (e as Error).message })
    }
  }, [])

  const send = useCallback(
    async (text: string) => {
      const q = text.trim()
      if (!q || pending.current) return
      const user: UiMessage = { id: uid(), role: 'user', content: q }
      // pergunta recusada (ou que deu erro) sai do histórico junto com a resposta
      const all = [...messages, user]
      const history: ChatMessage[] = all
        .filter(
          (m, i) =>
            !m.error && !m.refused && !(m.role === 'user' && (all[i + 1]?.refused || all[i + 1]?.error))
        )
        .map((m) => ({ role: m.role, content: m.content }))
      setMessages((list) => [...list, user])
      const id = uid()
      pending.current = id
      setWorking({ startedAt: Date.now(), steps: [], text: '' })
      setBusy(true)
      try {
        const r = await window.rpl.assistant.chat({ id, messages: history, farmId: attachedId })
        setMessages((list) => [
          ...list,
          {
            id: uid(),
            role: 'assistant',
            content: r.content,
            model: r.model,
            guides: r.guides,
            question: q,
            seconds: r.seconds,
            tokensPerSecond: r.tokensPerSecond,
            refused: r.refused
          }
        ])
      } catch (e) {
        setMessages((list) => [
          ...list,
          { id: uid(), role: 'assistant', content: (e as Error).message, error: true }
        ])
        void refreshAi()
      } finally {
        pending.current = null
        setWorking(null)
        setBusy(false)
      }
    },
    [messages, attachedId, refreshAi]
  )

  const cancel = useCallback(() => {
    if (pending.current) void window.rpl.assistant.cancel(pending.current)
  }, [])

  const reset = useCallback(() => {
    if (pending.current) return
    setMessages([])
    setAttachedId(null)
  }, [])

  return (
    <AssistantContext.Provider
      value={{
        messages,
        busy,
        working,
        attachedId,
        setAttachedId,
        send,
        cancel,
        reset,
        ai,
        refreshAi,
        pull,
        startPull
      }}
    >
      {children}
    </AssistantContext.Provider>
  )
}
