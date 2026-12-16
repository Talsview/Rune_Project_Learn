// Níveis do personagem pelos Recordes (Hiscores) oficiais do RuneScape 3: só o nome, sem senha nem login.
// Formato (index_lite.ws): uma linha por habilidade "posição,nível,experiência", começando pelo Total.
import { getText, NetError } from './http'

const URL = 'https://secure.runescape.com/m=hiscore/index_lite.ws?player='

/** Ordem das habilidades nos Recordes (depois da linha do Total). */
export const HISCORE_ORDER = [
  'attack',
  'defence',
  'strength',
  'constitution',
  'ranged',
  'prayer',
  'magic',
  'cooking',
  'woodcutting',
  'fletching',
  'fishing',
  'firemaking',
  'crafting',
  'smithing',
  'mining',
  'herblore',
  'agility',
  'thieving',
  'slayer',
  'farming',
  'runecrafting',
  'hunter',
  'construction',
  'summoning',
  'dungeoneering',
  'divination',
  'invention',
  'archaeology',
  'necromancy'
] as const

export interface HiscoreResult {
  /** Nível por habilidade (id); habilidade sem posição nos Recordes fica de fora. */
  levels: Record<string, number>
  totalLevel: number | null
  totalXp: number | null
}

export function parseHiscores(csv: string): HiscoreResult {
  const lines = csv
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(',').map((x) => Number(x)))
  if (lines.length < HISCORE_ORDER.length + 1 || lines.some((l) => l.some((x) => !Number.isFinite(x))))
    throw new NetError(
      'Os Recordes do RuneScape responderam algo que o app não entendeu. Tente de novo mais tarde.'
    )
  const levels: Record<string, number> = {}
  HISCORE_ORDER.forEach((id, i) => {
    const lv = lines[i + 1][1]
    if (lv >= 1) levels[id] = lv
  })
  const total = lines[0]
  return { levels, totalLevel: total[1] > 0 ? total[1] : null, totalXp: total[2] > 0 ? total[2] : null }
}

export async function fetchHiscores(name: string): Promise<HiscoreResult> {
  try {
    return parseHiscores(await getText(URL + encodeURIComponent(name.trim()), 20_000))
  } catch (e) {
    if (e instanceof NetError && e.status === 404)
      throw new NetError(
        `“${name}” não aparece nos Recordes do RuneScape 3. Confira o nome (como aparece no jogo). Contas muito novas ou sem posição nos Recordes não aparecem.`
      )
    throw e
  }
}
