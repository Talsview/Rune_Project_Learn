// Formatação de números, datas e durações no padrão brasileiro.

const dec = (n: number, d: number): string => n.toFixed(d).replace('.', ',')

/** GP abreviado: 1,25M · 12,5K · 950 */
export function gp(n: number): string {
  const a = Math.abs(n)
  if (a >= 1e9) return dec(n / 1e9, 2) + 'B'
  if (a >= 1e6) return dec(n / 1e6, 2) + 'M'
  if (a >= 1e4) return dec(n / 1e3, 1) + 'K'
  return Math.round(n).toLocaleString('pt-BR')
}

/** Número inteiro completo: 1.250.000 */
export const full = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : Math.round(n).toLocaleString('pt-BR')

/** AAAA-MM-DD → DD/MM/AAAA */
export const brDate = (iso: string): string => (iso ? iso.split('-').reverse().join('/') : '')

/** Minutos → "1h 08min" */
export function duration(min: number): string {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m} min`
}

/** Data de hoje (fuso local) em AAAA-MM-DD */
export function today(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Primeiro dia do mês atual em AAAA-MM-DD */
export function monthStart(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
