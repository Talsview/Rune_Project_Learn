// Notificações com ação opcional (ex.: "Desfazer") — IHC: controle e liberdade do usuário.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from './ui'

type ToastType = 'info' | 'ok' | 'err'
interface ToastOptions {
  type?: ToastType
  action?: string
  onAction?: () => void
  timeout?: number
}
interface ToastItem extends ToastOptions {
  id: number
  message: string
}

const ToastContext = createContext<(message: string, options?: ToastOptions) => void>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const remove = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), [])
  const show = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = Date.now() + Math.random()
      setItems((list) => [...list.slice(-3), { id, message, ...options }])
      setTimeout(() => remove(id), options.timeout ?? 5000)
    },
    [remove]
  )
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="region" aria-label="Notificações" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={'toast ' + (t.type ?? 'info')}
            role={t.type === 'err' ? 'alert' : 'status'}
          >
            <span className="msg">{t.message}</span>
            {t.action && (
              <Button
                size="sm"
                onClick={() => {
                  t.onAction?.()
                  remove(t.id)
                }}
              >
                {t.action}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={X}
              label="Fechar notificação"
              onClick={() => remove(t.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
