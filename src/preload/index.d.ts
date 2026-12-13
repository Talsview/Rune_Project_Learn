import type { RplApi } from '../shared/types'

declare global {
  interface Window {
    rpl: RplApi
  }
}

export {}
