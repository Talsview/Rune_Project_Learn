// Boss sazonal de evento: aparece a cada N horas, no minuto M (UTC), a partir da hora H (UTC).

export interface BossConfig {
  name: string
  everyHours: number
  minuteUtc: number
  firstHourUtc: number
  active: boolean
  /** Avisar alguns minutos antes (notificação do Windows). */
  notify: boolean
  notifyMinutes: number
}

export const DEFAULT_BOSS: BossConfig = {
  name: 'Boss do evento',
  everyHours: 1,
  minuteUtc: 45,
  firstHourUtc: 0,
  active: false,
  notify: false,
  notifyMinutes: 5
}

const clampInt = (v: unknown, min: number, max: number, def: number): number => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

export function sanitizeBoss(raw: unknown): BossConfig {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    name: typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 60) : DEFAULT_BOSS.name,
    everyHours: clampInt(o.everyHours, 1, 24, DEFAULT_BOSS.everyHours),
    minuteUtc: clampInt(o.minuteUtc, 0, 59, DEFAULT_BOSS.minuteUtc),
    firstHourUtc: clampInt(o.firstHourUtc, 0, 23, DEFAULT_BOSS.firstHourUtc),
    active: o.active === true,
    notify: o.notify === true,
    notifyMinutes: clampInt(o.notifyMinutes, 1, 60, DEFAULT_BOSS.notifyMinutes)
  }
}

/** Próximos aparecimentos depois de `now`. */
export function nextSpawns(cfg: BossConfig, now: Date, count = 4): Date[] {
  const out: Date[] = []
  const base = new Date(now)
  base.setUTCMinutes(cfg.minuteUtc, 0, 0)
  for (let k = -1; k < 24 * 7 && out.length < count; k++) {
    const t = new Date(base.getTime() + k * 3_600_000)
    const h = t.getUTCHours()
    if (t > now && (((h - cfg.firstHourUtc) % cfg.everyHours) + cfg.everyHours) % cfg.everyHours === 0)
      out.push(t)
  }
  return out
}
