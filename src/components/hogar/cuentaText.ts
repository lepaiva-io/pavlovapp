import type { CuentaInfo } from '../../lib/hogar'
import { daysFromToday } from '../../lib/helpers'

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const shortDate = (iso: string) => { const [, m, d] = iso.split('-').map(Number); return d + ' ' + MES[m - 1] }
// "hoy", "mañana", "en 3 días", "hace 2 días"
export const when = (iso: string): string => {
  const n = daysFromToday(iso) ?? 0
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return n > 0 ? (n <= 7 ? 'en ' + n + ' días' : 'el ' + shortDate(iso)) : 'hace ' + (-n) + ' días'
}

// Frase corta del estado de una cuenta sin pago. Distingue lo que se sabe de lo que se estima.
export function cuentaText(i: CuentaInfo): string {
  if (i.state === 'sin_deuda') return 'nada que pagar este mes'
  const due = (daysFromToday(i.due) ?? 0) < 0 ? 'venció ' + when(i.due) : 'vence ' + when(i.due)
  if (i.state === 'aun_no_llega') return i.arrives ? 'llega cerca del ' + shortDate(i.arrives) : due
  if (i.unseen) return 'revisa si ya llegó' + (i.dueKnown ? ' · ' + due : '')
  return i.dueKnown ? due : 'sin fecha de vencimiento'
}
