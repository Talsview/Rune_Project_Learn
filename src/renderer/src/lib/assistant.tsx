// Estado da conversa com o assistente. Fica acima das telas, então a conversa
// continua lá quando o usuário vai ao editor de farms e volta (IHC: não perder trabalho).
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { ChatMessage, KeyInfo, KeyStatus } from '@shared/assistant'

export interface UiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** Resposta que é um aviso de erro (não vai no histórico enviado à IA). */
  error?: boolean
  model?: string
  guides?: string[]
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
  key: KeyStatus | null
  usage: KeyInfo | null
  refreshKey: () => Promise<void>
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
  const [key, setKey] = useState<KeyStatus | null>(null)
  const [usage, setUsage] = useState<KeyInfo | null>(null)
  const pending = useRef<string | null>(null)

  const refreshKey = useCallback(async () => {
    if (!window.rpl) return
    const st = await window.rpl.assistant.keyStatus()
    setKey(st)
    if (!st.hasKey) {
      setUsage(null)
      return
    }
    try {
      setUsage(await window.rpl.assistant.keyInfo())
    } catch {
      /* sem internet: o uso fica desconhecido */
    }
  }, [])

  useEffect(() => {
    void refreshKey()
  }, [refreshKey])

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
          { id: uid(), role: 'assistant', content: r.content, model: r.model, guides: r.guides, question: q }
        ])
        window.rpl.assistant
          .keyInfo()
          .then(setUsage)
          .catch(() => {})
      } catch (e) {
        setMessages((list) => [
          ...list,
          { id: uid(), role: 'assistant', content: (e as Error).message, error: true }
        ])
      } finally {
        pending.current = null
        setBusy(false)
      }
    },
    [messages, attachedId]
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
      value={{ messages, busy, attachedId, setAttachedId, send, cancel, reset, key, usage, refreshKey }}
    >
      {children}
    </AssistantContext.Provider>
  )
}
