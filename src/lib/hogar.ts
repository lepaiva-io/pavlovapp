// Tipos y utilidades de la sección Hogar (finanzas familiares)
export interface Share { member_id: string; family_id: string; display_name: string; share: number; color: string | null; fixed_amount: number | null }
export interface Account {
  id: string; family_id: string; name: string; kind: 'cuenta' | 'tarjeta'; bank: string | null;
  number_hint: string | null; owner_user_id: string | null
}
export interface Commitment {
  id: string; family_id: string; name: string; category: string; amount: number;
  payer_member_id: string | null; payment_method: string | null; due_day: number | null;
  notes: string | null; active: boolean; sort: number
}
export interface Payment { id: string; commitment_id: string; period: string; amount: number; paid_on: string }
export interface Contribution { id: string; member_id: string; period: string; amount: number; transferred_on: string }
export interface Doc {
  id: string; family_id: string; title: string; category: string; url: string | null;
  holder: string | null; expires_on: string | null; notes: string | null
}
export interface Txn {
  id: string; account_id: string; txn_date: string; description: string; channel: string | null;
  amount: number; balance: number | null; category: string | null; commitment_id: string | null
}

export const CATEGORIES = ['Vivienda', 'Servicios', 'Tarjeta familiar', 'Alimentación', 'Mascota', 'Transporte', 'Salud', 'Educación', 'Otros']
export const DOC_CATEGORIES = ['Vivienda', 'Auto', 'Identidad', 'Seguros', 'Salud', 'Otros']

// Colores por categoría (distinguibles también por luminosidad)
export const CAT_COLOR: Record<string, string> = {
  'Vivienda': '#0E3A53', 'Servicios': '#2374AB', 'Tarjeta familiar': '#7FB2D9',
  'Alimentación': '#E07A2E', 'Mascota': '#FF8484', 'Transporte': '#946200',
  'Salud': '#4DCCBD', 'Educación': '#8A6BB8', 'Otros': '#9AA0A6',
}

export const clp = (n: number | null | undefined): string => {
  if (n == null) return '—'
  const s = String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (n < 0 ? '−$' : '$') + s
}
export const clpShort = (n: number): string =>
  n >= 1_000_000 ? '$' + (n / 1_000_000).toFixed(2).replace('.', ',') + ' MM' : '$' + Math.round(n / 1000) + ' mil'

// Primer día del mes local, YYYY-MM-01
export const periodOf = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
export const shiftPeriod = (p: string, months: number): string => {
  const [y, m] = p.split('-').map(Number)
  return periodOf(new Date(y, m - 1 + months, 1))
}
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const periodLabel = (p: string): string => {
  const [y, m] = p.split('-').map(Number)
  return `${MESES[m - 1]} ${y}`
}

// Estado de un compromiso en el período: pagado, atrasado (pasó el día de pago) o pendiente
export function commitmentStatus(c: Commitment, period: string, paid: boolean): 'pagado' | 'atrasado' | 'pendiente' {
  if (paid) return 'pagado'
  if (!c.due_day) return 'pendiente'
  const now = new Date()
  const cur = periodOf(now)
  if (period < cur) return 'atrasado'
  if (period === cur && now.getDate() > c.due_day) return 'atrasado'
  return 'pendiente'
}

// Aporte esperado de cada miembro a la cuenta común:
// su parte (monto fijo si lo tiene; si no, porcentaje del gasto) menos lo que paga directo
export function expectedContributions(commitments: Commitment[], shares: Share[]) {
  const active = commitments.filter((c) => c.active)
  const total = active.reduce((a, c) => a + c.amount, 0)
  return shares.map((s) => {
    const direct = active.filter((c) => c.payer_member_id === s.member_id).reduce((a, c) => a + c.amount, 0)
    const part = s.fixed_amount != null ? s.fixed_amount : Math.round(total * s.share)
    return { ...s, part, direct, toCommon: Math.max(0, part - direct) }
  })
}
