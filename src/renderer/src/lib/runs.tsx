// Estado dos registros na interface: lista filtrada, sinal de mudança e o diálogo de edição.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Run, RunFilter, RunInput } from '@shared/runs'
import { useToast } from '@renderer/components/Toast'
import { RunDialog } from '@renderer/components/RunDialog'

const CHANGED = 'rpl:runs-changed'
export const notifyRunsChanged = (): void => {
  window.dispatchEvent(new Event(CHANGED))
}

/** Lista de registros com o filtro dado; recarrega sozinha quando algo muda. */
export function useRuns(filter: RunFilter) {
  const [runs, setRuns] = useState<Run[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const key = JSON.stringify(filter)

  const load = useCallback(async () => {
    if (!window.rpl) {
      setLoading(false)
      return
    }
    try {
      setRuns(await window.rpl.runs.list(JSON.parse(key) as RunFilter))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [key])

  useEffect(() => {
    void load()
    window.addEventListener(CHANGED, load)
    return () => window.removeEventListener(CHANGED, load)
  }, [load])

  return { runs, loading, error, reload: load }
}

// ---------- diálogo de novo registro / edição, disponível em qualquer tela ----------
interface DialogApi {
  openNew: (prefill?: Partial<RunInput>) => void
  openEdit: (run: Run) => void
  remove: (run: Run) => Promise<void>
}
const RunDialogContext = createContext<DialogApi>({
  openNew: () => {},
  openEdit: () => {},
  remove: async () => {}
})
export const useRunActions = () => useContext(RunDialogContext)

export function RunDialogProvider({ children }: { children: ReactNode }) {
  const toast = useToast()
  const [state, setState] = useState<{ open: boolean; run?: Run; prefill?: Partial<RunInput>; seq: number }>({
    open: false,
    seq: 0
  })

  const openNew = useCallback(
    (prefill?: Partial<RunInput>) => setState((s) => ({ open: true, prefill, seq: s.seq + 1 })),
    []
  )
  const openEdit = useCallback((run: Run) => setState((s) => ({ open: true, run, seq: s.seq + 1 })), [])

  // Excluir não pergunta "tem certeza?": exclui e oferece Desfazer (IHC: controle e liberdade).
  const remove = useCallback(
    async (run: Run) => {
      try {
        await window.rpl.runs.remove(run.id)
        notifyRunsChanged()
        toast(`“${run.title}” excluído.`, {
          action: 'Desfazer',
          timeout: 8000,
          onAction: async () => {
            await window.rpl.runs.restore(run.id)
            notifyRunsChanged()
            toast('Registro restaurado.', { type: 'ok' })
          }
        })
      } catch (e) {
        toast('Não foi possível excluir: ' + (e as Error).message, { type: 'err' })
      }
    },
    [toast]
  )

  return (
    <RunDialogContext.Provider value={{ openNew, openEdit, remove }}>
      {children}
      <RunDialog
        key={state.seq}
        open={state.open}
        run={state.run}
        prefill={state.prefill}
        onClose={() => setState((s) => ({ ...s, open: false }))}
      />
    </RunDialogContext.Provider>
  )
}
