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
  notes: string | null; active: boolean; sort: number; parts: string[] | null; created_at: string;
  owner_user_id: string | null // con dueño = cuenta personal: no es gasto del hogar
  // cuándo suele llegar la boleta, y si llega o vence en el mes siguiente al que cubre
  bill_day: number | null; bill_next_month: boolean; due_next_month: boolean
  months: number[] | null // meses en que se paga (1-12); null = todos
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

// ---------- Cuentas que no son de todos los meses ----------
// Contribuciones y derecho de aseo se cobran en cuatro cuotas, que no están a la misma distancia entre sí
export const CUOTAS_ANUALES = [4, 6, 9, 11]
export const MESES_CORTOS = MESES.map((m) => m.slice(0, 3))
export const inMonth = (c: Pick<Commitment, 'months'>, period: string): boolean =>
  !c.months?.length || c.months.includes(Number(period.slice(5, 7)))
// Próximo mes en que toca pagar, después de este período
export function nextMonth(c: Pick<Commitment, 'months'>, period: string): string {
  let p = shiftPeriod(period, 1)
  for (let i = 0; i < 11 && !inMonth(c, p); i++) p = shiftPeriod(p, 1)
  return p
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
// Si se sabe cuándo llega la boleta pero no cuándo vence, se estima este plazo
export const DEFAULT_BILL_TERM = 10
const isoOf = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// Un día dentro del período (o del mes siguiente), ajustado a meses cortos
function dayIn(period: string, day: number, next: boolean): string {
  const [y, m] = (next ? shiftPeriod(period, 1) : period).split('-').map(Number)
  return isoOf(new Date(y, m - 1, Math.min(day, new Date(y, m, 0).getDate())))
}
// Cuándo suele llegar la boleta de un período (null = no hay boleta que esperar: dividendo, crédito)
export const billDate = (c: Commitment, period: string): string | null =>
  c.bill_day == null ? null : dayIn(period, c.bill_day, c.bill_next_month)
// Fecha de vencimiento de un compromiso en un período (YYYY-MM-DD)
export function dueDate(c: Commitment, period: string): string {
  const arrives = billDate(c, period)
  if (c.due_day == null && arrives) {
    const [y, m, d] = arrives.split('-').map(Number)
    return isoOf(new Date(y, m - 1, d + DEFAULT_BILL_TERM))
  }
  return dayIn(period, c.due_day ?? DEFAULT_DUE_DAY, c.due_next_month)
}

// ---------- Estado de una cuenta en el mes ----------
// Lo anotado de la boleta de un mes. Sin registro, el estado se estima por las fechas habituales.
export interface Bill { id: string; commitment_id: string; period: string; status: 'por_pagar' | 'sin_deuda'; amount: number | null; due_on: string | null }
export type CuentaState = 'pagado' | 'por_pagar' | 'aun_no_llega' | 'sin_deuda'
export interface CuentaInfo {
  state: CuentaState; due: string
  arrives: string | null // fecha habitual de la boleta
  // la boleta ya debería haber llegado, pero nadie la ha anotado: no se afirma que haya deuda
  unseen: boolean
  dueKnown: boolean // el vencimiento viene de la boleta o de la ficha, no de una estimación
}
export function cuentaInfo(c: Commitment, period: string, paid: boolean, bill?: Bill, now = new Date()): CuentaInfo {
  const arrives = billDate(c, period)
  const base = {
    due: bill?.due_on ?? dueDate(c, period), arrives, unseen: false,
    dueKnown: !!bill?.due_on || c.due_day != null || arrives == null,
  }
  if (paid) return { ...base, state: 'pagado' }
  if (bill) return { ...base, state: bill.status }
  // Sin boleta que esperar, se debe desde que empieza el mes en que vence
  const from = arrives ?? base.due.slice(0, 8) + '01'
  if (isoOf(now) < from) return { ...base, state: 'aun_no_llega' }
  return { ...base, state: 'por_pagar', unseen: arrives != null }
}

// Monto sugerido para marcar pagado: el de la boleta, el estimado o, si es variable, lo pagado la última vez
export const suggestedAmount = (c: Commitment, last: Map<string, number>, bill?: Bill): number | null =>
  bill?.amount ?? c.amount ?? last.get(c.id) ?? null

// Monto de un compromiso en el mes: lo pagado; si no, lo que dice la boleta; si no, el estimado (null = por definir)
export const commitmentAmount = (c: Commitment, payments: Payment[], bills?: Map<string, Bill>): number | null => {
  const paid = payments.find((p) => p.commitment_id === c.id)
  if (paid) return paid.amount
  const b = bills?.get(c.id)
  return b?.status === 'sin_deuda' ? 0 : b?.amount ?? c.amount
}

// Gastado en un presupuesto durante el mes
export const spentOn = (c: Commitment, spends: Spend[]): number =>
  spends.filter((s) => s.commitment_id === c.id).reduce((a, s) => a + s.amount, 0)

// El aporte de un mes se transfiere a fin de ese mes o a comienzos del siguiente: antes de este día no se pide
export const APORTE_DAY = 25

// Aporte esperado de cada miembro a la cuenta común:
// su parte (monto fijo si lo tiene; si no, porcentaje del gasto conocido) menos lo que paga directo
export function expectedContributions(commitments: Commitment[], shares: Share[], payments: Payment[] = [], bills?: Map<string, Bill>) {
  // Las cuentas personales (p. ej. la tarjeta propia de alguien) no suman al gasto común ni se descuentan del aporte
  const shared = commitments.filter((c) => c.active && c.kind === 'compromiso' && !c.owner_user_id)
  const total = shared.reduce((a, c) => a + (commitmentAmount(c, payments, bills) ?? 0), 0)
  return shares.map((s) => {
    const direct = shared.filter((c) => c.payer_member_id === s.member_id)
      .reduce((a, c) => a + (commitmentAmount(c, payments, bills) ?? 0), 0)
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
