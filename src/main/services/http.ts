// Acesso à internet: só o processo principal faz requisições, sempre identificando o app.
import { app } from 'electron'

const UA = (): string =>
  `RuneProjectLearn/${app.getVersion()} (app desktop pessoal para RS3; github.com/Talsview/Rune_Project_Learn)`

export class NetError extends Error {
  /** Código HTTP, quando a falha veio do site (ex.: 404). */
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

export async function getJson<T = unknown>(url: string, timeoutMs = 20_000): Promise<T> {
  const text = await getText(url, timeoutMs, 'application/json')
  try {
    return JSON.parse(text) as T
  } catch {
    throw new NetError('O site respondeu algo que o app não entendeu. Tente de novo mais tarde.')
  }
}

export async function getText(url: string, timeoutMs = 20_000, accept = 'text/plain, */*'): Promise<string> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA(), Accept: accept },
      signal: ctrl.signal
    })
    if (res.status === 429)
      throw new NetError(
        'A RuneScape Wiki pediu para esperar um pouco (muitas consultas). Tente de novo em alguns minutos.'
      )
    if (!res.ok)
      throw new NetError(
        res.status === 404
          ? 'Não encontrei essa informação no site.'
          : res.status >= 500
            ? 'O site está com problema agora. Tente de novo daqui a pouco.'
            : 'O site recusou o pedido. Tente de novo mais tarde.',
        res.status
      )
    return await res.text()
  } catch (e) {
    if (e instanceof NetError) throw e
    if ((e as Error).name === 'AbortError')
      throw new NetError('O site demorou demais para responder. Confira a internet e tente de novo.')
    throw new NetError('Sem internet agora, ou o site está fora do ar.')
  } finally {
    clearTimeout(timer)
  }
}
