// Chave do OpenRouter guardada criptografada pelo Windows (safeStorage / DPAPI), ligada ao usuário do Windows.
// A chave nunca volta para a interface: ela só recebe a versão mascarada.
import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { KEY_RE, maskKey, type KeyStatus } from '../shared/assistant'

const file = (): string => join(app.getPath('userData'), 'openrouter.key')

const canEncrypt = (): boolean => {
  try {
    // só para testes automáticos no Linux (o app é para Windows, onde a criptografia sempre existe)
    if (process.platform === 'linux' && !app.isPackaged && process.env['RPL_TEST_PLAINTEXT_KEY'] === '1')
      safeStorage.setUsePlainTextEncryption(true)
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function readKey(): string | null {
  try {
    if (!existsSync(file()) || !canEncrypt()) return null
    const key = safeStorage.decryptString(readFileSync(file()))
    return KEY_RE.test(key) ? key : null
  } catch {
    return null // arquivo corrompido ou de outro usuário do Windows
  }
}

export function keyStatus(): KeyStatus {
  const key = readKey()
  return { hasKey: !!key, masked: key ? maskKey(key) : '', canEncrypt: canEncrypt() }
}

export function normalizeKey(input: unknown): string {
  const key = String(input ?? '').trim()
  if (!KEY_RE.test(key))
    throw new Error(
      'Isso não parece uma chave do OpenRouter. Ela começa com “sk-or-” — copie de novo na página Keys.'
    )
  return key
}

export function writeKey(key: string): void {
  if (!canEncrypt())
    throw new Error(
      'O Windows não liberou a criptografia neste computador, então a chave não pode ser guardada com segurança.'
    )
  mkdirSync(app.getPath('userData'), { recursive: true })
  const tmp = file() + '.tmp'
  writeFileSync(tmp, safeStorage.encryptString(key))
  renameSync(tmp, file())
}

export function clearKey(): void {
  rmSync(file(), { force: true })
}
