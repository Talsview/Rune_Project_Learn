// Lista de farms na interface, com recarga automática quando algo muda.
import { useCallback, useEffect, useState } from 'react'
import type { Farm } from '@shared/farms'

const CHANGED = 'rpl:farms-changed'
export const notifyFarmsChanged = (): void => {
  window.dispatchEvent(new Event(CHANGED))
}

export function useFarms() {
  const [farms, setFarms] = useState<Farm[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!window.rpl) {
      setLoading(false)
      return
    }
    try {
      setFarms(await window.rpl.farms.list())
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    window.addEventListener(CHANGED, load)
    return () => window.removeEventListener(CHANGED, load)
  }, [load])

  return { farms, loading, error, reload: load }
}
