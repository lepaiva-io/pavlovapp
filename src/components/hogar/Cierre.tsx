// Cierre de mes: estado visible de cada mes y avisos al anotar en un mes cerrado o en un mes nuevo.
import { useCallback, useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { closeDeadline, cuentaInfo, monthName, monthState, periodLabel, periodOf, shiftPeriod, MIN_PERIOD } from '../../lib/hogar'
import type { MonthState, PeriodClose } from '../../lib/hogar'
import { fmtDate } from '../../lib/helpers'
import type { HogarData } from './useHogar'

// Meses cerrados de la familia. Si la tabla aún no existe, todo se ve abierto (sin romper la app).
export function usePeriodCloses() {
  const { family, dataVersion } = useApp()
  const [closes, setCloses] = useState<Map<string, PeriodClose>>(new Map())
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    if (!family) return
    const { data } = await sb.from('hogar_period_closes').select('*').eq('family_id', family.id)
    setCloses(new Map(((data || []) as PeriodClose[]).map((c) => [c.period, c])))
    setLoading(false)
  }, [family])
  useEffect(() => { reload() }, [reload, dataVersion])
  return { closes, loading, reload }
}

async function fetchClose(familyId: string, period: string): Promise<PeriodClose | null> {
  const { data } = await sb.from('hogar_period_closes').select('*').eq('family_id', familyId).eq('period', period).maybeSingle()
  return (data as PeriodClose | null) ?? null
}

// Antes de anotar algo en un mes: si está cerrado, pedir confirmación. true = seguir.
export async function okToWrite(familyId: string, period: string): Promise<boolean> {
  const c = await fetchClose(familyId, period)
  if (!c) return true
  return confirm(periodLabel(period) + ' está cerrado (desde el ' + fmtDate(c.closed_at.slice(0, 10)) + ').\n\n'
    + '¿Anotar igual en ' + monthName(period) + '? Si es de otro mes, cancela y elige el mes correcto.')
}

// ¿El mes anterior al actual sigue abierto? (para ofrecer "¿es de noviembre o diciembre?")
export async function openPrevPeriod(familyId: string, now = new Date()): Promise<string | null> {
  const prev = shiftPeriod(periodOf(now), -1)
  if (prev < MIN_PERIOD) return null
  return (await fetchClose(familyId, prev)) ? null : prev
}

const STATE_TXT: Record<MonthState, (p: string, c?: PeriodClose) => string> = {
  futuro: () => 'Mes futuro',
  en_curso: (p) => 'En curso · se cierra el ' + fmtDate(closeDeadline(p)),
  por_cerrar: (p) => 'Por cerrar · plazo ' + fmtDate(closeDeadline(p)),
  cierre_atrasado: (p) => 'Sin cerrar · plazo era el ' + fmtDate(closeDeadline(p)),
  cerrado: (_p, c) => 'Cerrado' + (c ? ' el ' + fmtDate(c.closed_at.slice(0, 10)) : ''),
}
const STATE_CLS: Record<MonthState, string> = { futuro: '', en_curso: '', por_cerrar: 'warn', cierre_atrasado: 'rose', cerrado: 'ok' }

// Etiqueta bajo el nombre del mes, en la barra de meses
export function MonthBadge({ period }: { period: string }) {
  const { closes, loading } = usePeriodCloses()
  if (loading) return null
  const c = closes.get(period)
  const st = monthState(period, !!c)
  return <span className={'pill monthstate ' + STATE_CLS[st]}>{st === 'cerrado' && <Ic name="lock" style={{ width: 12, height: 12 }} />} {STATE_TXT[st](period, c)}</span>
}

// Tarjeta de cierre en la pestaña Mes: qué falta y botón para cerrar (o reabrir)
export function CierreCard({ period, h }: { period: string; h: HogarData }) {
  const { family, bumpData, toast } = useApp()
  const { closes, loading } = usePeriodCloses()
  const [busy, setBusy] = useState(false)
  if (loading || h.loading) return null
  const c = closes.get(period)
  const st = monthState(period, !!c)
  if (st === 'futuro' || st === 'en_curso') return null
  const name = monthName(period)
  const comps = h.commitments.filter((x) => x.kind === 'compromiso' && x.active)
  const paid = new Set(h.payments.map((p) => p.commitment_id))
  const states = comps.map((x) => cuentaInfo(x, period, paid.has(x.id), h.bills.get(x.id)).state)
  // "Sin deuda" cuenta como resuelta: no frena el cierre
  const toPay = states.filter((s) => s === 'por_pagar').length
  const waiting = states.filter((s) => s === 'aun_no_llega').length
  const debts = comps.filter((x) => !paid.has(x.id) && h.bills.get(x.id)?.status === 'por_pagar').length
  const unconfirmed = h.payments.filter((p) => !p.confirmed).length
  const missingAportes = h.shares.filter((s) => !h.contributions.some((k) => k.member_id === s.member_id)).length
  const pend = [
    toPay ? toPay + (toPay === 1 ? ' cuenta por pagar' : ' cuentas por pagar') : '',
    waiting ? waiting + (waiting === 1 ? ' boleta que aún no llega' : ' boletas que aún no llegan') : '',
    unconfirmed ? unconfirmed + ' por conciliar con la cartola' : '',
    missingAportes ? missingAportes + (missingAportes === 1 ? ' aporte sin registrar' : ' aportes sin registrar') : '',
  ].filter(Boolean)

  const close = async () => {
    const msg = '¿Cerrar ' + name + '?' + (pend.length ? '\n\nQueda pendiente: ' + pend.join(', ') + '.' : '')
      + (debts ? '\n\nLo que tiene boleta anotada seguirá en Hoy hasta que se pague.' : '')
      + '\n\nDespués, si anotas algo en ' + name + ', TYBO te va a preguntar antes.'
    if (!confirm(msg)) return
    setBusy(true)
    const { error } = await sb.from('hogar_period_closes').insert({ family_id: family!.id, period })
    setBusy(false)
    if (error) { toast('Error: ' + error.message); return }
    bumpData(); toast(periodLabel(period) + ' cerrado')
  }
  const reopen = async () => {
    if (!confirm('¿Reabrir ' + name + '?')) return
    const { error } = await sb.from('hogar_period_closes').delete().eq('family_id', family!.id).eq('period', period)
    if (error) { toast('Error: ' + error.message); return }
    bumpData(); toast(periodLabel(period) + ' reabierto')
  }

  if (c) return (
    <div className="card cierre ok">
      <Ic name="lock" />
      <div className="grow">
        <b>{periodLabel(period)} está cerrado</b>
        <div className="muted" style={{ fontSize: 13 }}>Lo cerró {(c.closed_by && h.whoByUser.get(c.closed_by)) || 'alguien de la familia'} el {fmtDate(c.closed_at.slice(0, 10))}. Si anotas algo aquí, TYBO pregunta antes.</div>
      </div>
      <button className="linkbtn" onClick={reopen}>Reabrir</button>
    </div>
  )
  return (
    <div className={'card cierre ' + (st === 'cierre_atrasado' ? 'late' : 'due')}>
      <div className="grow">
        <b>{st === 'cierre_atrasado' ? periodLabel(period) + ' sigue abierto' : 'Toca cerrar ' + name}</b>
        <div className="muted" style={{ fontSize: 13 }}>
          {st === 'cierre_atrasado' ? 'El plazo era el ' : 'Plazo: '}{fmtDate(closeDeadline(period))}.{' '}
          {pend.length ? 'Falta: ' + pend.join(', ') + '.' : 'No queda nada pendiente.'}
        </div>
      </div>
      <button className="btn sm" disabled={busy} onClick={close}><Ic name="lock" /> Cerrar {name}</button>
    </div>
  )
}

// Aviso en Hoy: empezó un mes nuevo y el anterior sigue abierto
export function PrevMonthBanner({ onOpen }: { onOpen: (period: string) => void }) {
  const { closes, loading } = usePeriodCloses()
  if (loading) return null
  const prev = shiftPeriod(periodOf(), -1)
  if (prev < MIN_PERIOD || closes.has(prev)) return null
  const st = monthState(prev, false)
  const cur = monthName(periodOf())
  return (
    <button className={'monthhint ' + (st === 'cierre_atrasado' ? 'late' : '')} onClick={() => onOpen(prev)}>
      <Ic name="calendar" />
      <span className="grow">
        <b>{periodLabel(prev)} sigue abierto</b><br />
        {st === 'cierre_atrasado'
          ? 'Debía cerrarse el ' + fmtDate(closeDeadline(prev)) + '. Lo que anotes ahora va a ' + cur + ', salvo que elijas ' + monthName(prev) + '.'
          : 'Ya empezó ' + cur + '. Se cierra el ' + fmtDate(closeDeadline(prev)) + '; los pagos de ' + monthName(prev) + ' anótalos en ' + monthName(prev) + '.'}
        {' '}Toca para revisar y cerrar.
      </span>
    </button>
  )
}
