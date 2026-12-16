import { describe, expect, it } from 'vitest'
import { friendlyError } from './friendly'

describe('mensagens para o usuário', () => {
  it('troca erros técnicos por frases simples', () => {
    expect(friendlyError(new Error("EACCES: permission denied, open 'C:\\x.db'"))).toMatch(
      /Windows não deixou/
    )
    expect(friendlyError(new Error("Cannot read properties of undefined (reading 'id')"))).toMatch(
      /Algo deu errado/
    )
    expect(friendlyError(new Error('SQLITE_BUSY: database is locked'))).toMatch(/seus dados/)
    expect(friendlyError(new TypeError('fetch failed'))).toMatch(/Sem internet/)
  })
  it('mantém as mensagens já escritas para o usuário', () => {
    expect(friendlyError(new Error('Escolha um item.'))).toBe('Escolha um item.')
    expect(friendlyError('')).toBe('Algo deu errado. Tente de novo.')
  })
})
