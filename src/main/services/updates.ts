// Aviso de versão nova: confere o último Release do projeto no GitHub. Só lê; não baixa nem instala nada
// sozinho (o usuário decide e baixa o instalador pela página do Release).
import { getJson, NetError } from './http'
import type { UpdateInfo } from '../../shared/types'

export const RELEASES_API = 'https://api.github.com/repos/Talsview/Rune_Project_Learn/releases/latest'

/** Compara versões "0.9.0" × "0.10.1" (ignora o "v" e sufixos como "-beta"). */
export function isNewer(latest: string, current: string): boolean {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number(n) || 0)
  const a = parse(latest)
  const b = parse(current)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  }
  return false
}

export async function checkUpdate(current: string): Promise<UpdateInfo> {
  let rel: {
    tag_name?: string
    html_url?: string
    body?: string
    assets?: { name?: string; browser_download_url?: string }[]
  }
  try {
    rel = await getJson(RELEASES_API, 15_000)
  } catch (e) {
    if (e instanceof NetError && /404/.test(e.message))
      throw new NetError(
        'Não encontrei Releases públicos do projeto no GitHub (o repositório está privado ou ainda não tem Release).'
      )
    throw e
  }
  const latest = rel.tag_name?.replace(/^v/i, '') ?? null
  const exe =
    rel.assets?.find((a) => /instalador.*\.exe$/i.test(a.name ?? '')) ??
    rel.assets?.find((a) => /\.exe$/i.test(a.name ?? ''))
  return {
    current,
    latest,
    newer: !!latest && isNewer(latest, current),
    url: rel.html_url ?? null,
    notes: (rel.body ?? '').slice(0, 2000),
    installer: exe?.browser_download_url ?? null
  }
}
