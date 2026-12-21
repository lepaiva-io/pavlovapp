// Tipos y utilidades de la sección Hogar (finanzas familiares)
export interface Share { member_id: string; family_id: string; display_name: string; share: number; color: string | null; fixed_amount: number | null }
export interface Account {
  id: string; family_id: string; name: string; kind: 'cuenta' | 'tarjeta'; bank: string | null;
  number_hint: string | null; owner_user_id: string | null
}
export type CommitmentKind = 'compromiso' | 'presupuesto'
export interface Commitment {
  id: string; family_id: string; name: string; category: string;
  // compromiso: monto estimado (null = por definir). presupuesto: tope mensual (null = sin tope)
  amount: number | null; kind: CommitmentKind; paid_with_contribution: boolean;
  payer_member_id: string | null; payment_method: string | null; due_day: number | null;
  notes: string | null; active: boolean; sort: number; parts: string[] | null
}
export interface Payment { id: string; commitment_id: string; period: string; amount: number; paid_on: string; breakdown: Record<string, number> | null; confirmed: boolean }
export interface Spend { id: string; commitment_id: string; period: string; amount: number; spent_on: string; note: string | null; created_by: string | null; created_at: string; receipt_path?: string | null }
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
export interface Task {
  id: string; family_id: string; title: string; notes: string | null; assignee_member_id: string | null;
  due_on: string | null; repeat: Repeat; done_at: string | null; last_done_on: string | null
}
export const REPEAT_LABEL: Record<Repeat, string> = {
  none: 'Una vez', daily: 'Todos los días', weekly: 'Cada semana', monthly: 'Cada mes', quarterly: 'Cada 3 meses', yearly: 'Cada año',
}
// Próxima fecha de una tarea periódica a partir de la fecha que tocaba (YYYY-MM-DD)
export function nextDue(from: string, r: Repeat): string {
  const [y, m, d] = from.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  if (r === 'daily') dt.setDate(dt.getDate() + 1)
  else if (r === 'weekly') dt.setDate(dt.getDate() + 7)
  else if (r === 'monthly') dt.setMonth(dt.getMonth() + 1)
  else if (r === 'quarterly') dt.setMonth(dt.getMonth() + 3)
  else if (r === 'yearly') dt.setFullYear(dt.getFullYear() + 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}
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
// Mismo orden que las carpetas de "Documentos Familiares" en OneDrive (01_Identidad … 07_Viajes)
export const DOC_CATEGORIES = ['Identidad', 'Vivienda', 'Auto', 'Seguros y salud', 'Créditos', 'Mascotas', 'Viajes', 'Otros']

// Colores por categoría (distinguibles también por luminosidad)
export const CAT_COLOR: Record<string, string> = {
  'Vivienda': '#0B4F6C', 'Servicios': '#3A86FF', 'Tarjeta familiar': '#8FB8FF',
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
// Primer mes con registros en TYBO (el historial parte en noviembre 2026): no se navega hacia atrás de aquí
export const MIN_PERIOD = '2026-11-01'
export const shiftPeriod = (p: string, months: number): string => {
  const [y, m] = p.split('-').map(Number)
  return periodOf(new Date(y, m - 1 + months, 1))
}
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const periodLabel = (p: string): string => {
  const [y, m] = p.split('-').map(Number)
  return `${MESES[m - 1]} ${y}`
}

// ---------- Cierre de mes ----------
// Regla: cada pago va al mes que cubre; el mes se cierra el día 10 del mes siguiente (plazo).
// El cierre real lo marca una persona con el botón "Cerrar mes" (tabla hogar_period_closes).
export const CLOSE_DAY = 10
export interface PeriodClose { family_id: string; period: string; closed_at: string; closed_by: string | null }
export type MonthState = 'futuro' | 'en_curso' | 'por_cerrar' | 'cierre_atrasado' | 'cerrado'
// Plazo de cierre de un mes: día 10 del mes siguiente (YYYY-MM-DD)
export const closeDeadline = (period: string): string => shiftPeriod(period, 1).slice(0, 8) + String(CLOSE_DAY).padStart(2, '0')
export function monthState(period: string, closed: boolean, now = new Date()): MonthState {
  if (closed) return 'cerrado'
  const cur = periodOf(now)
  if (period > cur) return 'futuro'
  if (period === cur) return 'en_curso'
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return today <= closeDeadline(period) ? 'por_cerrar' : 'cierre_atrasado'
}
export const monthName = (p: string): string => periodLabel(p).split(' ')[0].toLowerCase()

// Día de pago por defecto cuando el compromiso no tiene uno propio
export const DEFAULT_DUE_DAY = 10
export const dueDay = (c: Commitment): number => c.due_day ?? DEFAULT_DUE_DAY
// Fecha de vencimiento de un compromiso en un período (YYYY-MM-DD), ajustada a meses cortos
export function dueDate(c: Commitment, period: string): string {
  const [y, m] = period.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(dueDay(c), last)).padStart(2, '0')}`
}

// Estado de un compromiso en el período: pagado, atrasado (pasó el día de pago) o pendiente
export function commitmentStatus(c: Commitment, period: string, paid: boolean): 'pagado' | 'atrasado' | 'pendiente' {
  if (paid) return 'pagado'
  const now = new Date()
  const cur = periodOf(now)
  if (period < cur) return 'atrasado'
  if (period === cur && now.getDate() > dueDay(c)) return 'atrasado'
  return 'pendiente'
}

// Monto sugerido para marcar pagado en un toque: el estimado o, si es variable, lo pagado la última vez
export const suggestedAmount = (c: Commitment, last: Map<string, number>): number | null => c.amount ?? last.get(c.id) ?? null

// Monto de un compromiso en el mes: lo pagado si ya se pagó; si no, el estimado (o null = por definir)
export const commitmentAmount = (c: Commitment, payments: Payment[]): number | null =>
  payments.find((p) => p.commitment_id === c.id)?.amount ?? c.amount

// Gastado en un presupuesto durante el mes
export const spentOn = (c: Commitment, spends: Spend[]): number =>
  spends.filter((s) => s.commitment_id === c.id).reduce((a, s) => a + s.amount, 0)

// Aporte esperado de cada miembro a la cuenta común:
// su parte (monto fijo si lo tiene; si no, porcentaje del gasto conocido) menos lo que paga directo
export function expectedContributions(commitments: Commitment[], shares: Share[], payments: Payment[] = []) {
  const active = commitments.filter((c) => c.active)
  const total = active.filter((c) => c.kind === 'compromiso').reduce((a, c) => a + (commitmentAmount(c, payments) ?? 0), 0)
  return shares.map((s) => {
    const direct = active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === s.member_id)
      .reduce((a, c) => a + (commitmentAmount(c, payments) ?? 0), 0)
    const part = s.fixed_amount != null ? s.fixed_amount : Math.round(total * s.share)
    return { ...s, part, direct, toCommon: Math.max(0, part - direct) }
  })
}

// Metas de ahorro
export interface Goal { id: string; family_id: string; name: string; target: number; due_on: string | null; archived: boolean }
export interface GoalMove { id: string; goal_id: string; amount: number; moved_on: string; note: string | null; created_by: string | null }
// Cuánto habría que juntar por mes para llegar a tiempo (null si no hay fecha o ya se llegó)
export function monthlyNeeded(g: Goal, saved: number, today = new Date()): number | null {
  if (!g.due_on || saved >= g.target) return null
  const [y, m] = g.due_on.split('-').map(Number)
  const months = Math.max(1, (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()))
  return Math.ceil((g.target - saved) / months)
}
