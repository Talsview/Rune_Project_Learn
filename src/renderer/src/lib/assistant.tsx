// Estado da conversa com o assistente. Fica acima das telas, então a conversa
// continua lá quando o usuário vai ao editor de farms e volta (IHC: não perder trabalho).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSettings } from './settings'
import type { AiStatus, ChatMessage, PullProgress } from '@shared/assistant'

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
}

interface Ctx {
  messages: UiMessage[]
  busy: boolean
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
      const history: ChatMessage[] = [...messages, user]
        .filter((m) => !m.error)
        .map((m) => ({ role: m.role, content: m.content }))
      setMessages((list) => [...list, user])
      const id = uid()
      pending.current = id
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
            tokensPerSecond: r.tokensPerSecond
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
