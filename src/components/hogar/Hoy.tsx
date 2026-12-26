// Hoy: lo que hay que hacer, con su botón. Lo resuelto desaparece.
import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { APORTE_DAY, MIN_PERIOD, clp, cuentaInfo, expectedContributions, monthName, periodOf, shiftPeriod, suggestedAmount } from '../../lib/hogar'
import type { Commitment, Doc, Task } from '../../lib/hogar'
import type { Reminder } from '../../lib/types'
import { daysFromToday, fmtDate, longDate, todayISO } from '../../lib/helpers'
import { useHogar } from './useHogar'
import type { HogarData } from './useHogar'
import { cuentaText, when } from './cuentaText'
import { PaidSheet, PaySheet, TaskSheet, completeTask, toggleContribution, usePay } from './Quick'
import { MetasCard } from './Metas'
import { PrevMonthBanner, okToWrite, usePeriodCloses } from './Cierre'
import { currentSub, enablePush, isIOS, pushSupported } from '../../lib/push'

const SHOW_AURORA = false
const cap = (t: string) => t.replace(/^./, (x) => x.toUpperCase())
export default function Hoy({ goMes }: { goMes: (period?: string) => void }) {
  const { family, openModal, dataVersion, bumpData, toast } = useApp()
  const period = periodOf()
  const h = useHogar(period)
  // Mes anterior: lo que falta pagar también se muestra (desde el primer mes con registros)
  const prevPeriod = shiftPeriod(period, -1)
  // Si el mes anterior ya se cerró, de ahí solo se siguen mostrando las boletas anotadas que no se han pagado
  const { closes } = usePeriodCloses()
  const hasPrev = prevPeriod >= MIN_PERIOD
  const prevClosed = closes.has(prevPeriod)
  const hp = useHogar(hasPrev ? prevPeriod : period)
  const pay = usePay()
  const [tasks, setTasks] = useState<Task[]>([])
  const [docs, setDocs] = useState<Doc[]>([])
  const [rems, setRems] = useState<Reminder[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  // Sugerir activar avisos si este celular aún no los tiene (se puede descartar)
  const [askPush, setAskPush] = useState(false)
  useEffect(() => {
    if (localStorage.getItem('tybo_push_hint') === 'no') return
    if (!pushSupported()) { setAskPush(isIOS()); return }
    currentSub().then((s) => setAskPush(!s))
  }, [])

  useEffect(() => {
    if (!family) return
    const d7 = new Date(); d7.setDate(d7.getDate() + 7)
    const in7 = `${d7.getFullYear()}-${String(d7.getMonth() + 1).padStart(2, '0')}-${String(d7.getDate()).padStart(2, '0')}`
    sb.from('hogar_tasks').select('*').eq('family_id', family.id).is('done_at', null).not('due_on', 'is', null).lte('due_on', in7).order('due_on')
      .then(({ data }) => setTasks((data || []) as Task[]))
    sb.from('hogar_documents').select('*').eq('family_id', family.id).not('expires_on', 'is', null).order('expires_on').limit(20)
      .then(({ data }) => setDocs(((data || []) as Doc[]).filter((d) => (daysFromToday(d.expires_on) ?? 999) <= 60)))
    // recordatorios de Aurora: ocultos mientras la sección esté oculta
    if (SHOW_AURORA) sb.from('reminders').select('*').eq('done', false).not('due_date', 'is', null).lte('due_date', in7).order('due_date')
      .then(({ data }) => setRems((data || []) as Reminder[]))
  }, [family, dataVersion])

  if (h.loading || hp.loading) return <Spinner />

  const active = h.commitments.filter((c) => c.active)
  const comps = active.filter((c) => c.kind === 'compromiso')
  const paidIds = new Set(h.payments.map((p) => p.commitment_id))
  // Estado de cada cuenta. Lo que se da por pagado con el aporte (p. ej. crédito del auto) no se repite aquí
  const ownOf = (d: HogarData) => d.commitments.filter((c) => c.active && c.kind === 'compromiso' && !c.paid_with_contribution)
  const row = (c: Commitment, per: string, d: HogarData) => {
    const bill = d.bills.get(c.id)
    return { c, per, bill, sug: suggestedAmount(c, d.lastPaid, bill), info: cuentaInfo(c, per, d.payments.some((p) => p.commitment_id === c.id), bill) }
  }
  const cur = ownOf(h).map((c) => row(c, period, h))
  // del mes pasado: cuentas que ya existían entonces, o con boleta anotada
  const prev = hasPrev ? ownOf(hp).map((c) => row(c, prevPeriod, hp)).filter((r) => r.bill || (!prevClosed && r.c.created_at < period)) : []
  const all = [...prev, ...cur]
  const porPagar = all.filter((r) => r.info.state === 'por_pagar').sort((a, b) => a.info.due.localeCompare(b.info.due))
  const noLlega = all.filter((r) => r.info.state === 'aun_no_llega').sort((a, b) => (a.info.arrives ?? a.info.due).localeCompare(b.info.arrives ?? b.info.due))
  const sinDeuda = cur.filter((r) => r.info.state === 'sin_deuda')
  const nOpen = cur.filter((r) => r.info.state === 'por_pagar' || r.info.state === 'aun_no_llega').length
  const aportesDe = (per: string, d: HogarData) => expectedContributions(d.commitments, d.shares, d.payments, d.bills)
    .filter((m) => m.toCommon > 0 && !d.contributions.some((k) => k.member_id === m.member_id)).map((m) => ({ ...m, per }))
  // Primero lo que falta del mes pasado; el de este mes recién se pide a fin de mes
  const pendingAportes = [
    ...(hasPrev && !prevClosed ? aportesDe(prevPeriod, hp) : []),
    ...(new Date().getDate() >= APORTE_DAY ? aportesDe(period, h) : []),
  ]
  const linkedTo = (id: string) => active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === id && c.paid_with_contribution).map((c) => c.name.split(' (')[0])
  const spent = h.spends.reduce((a, s) => a + s.amount, 0)
  const paidNow = comps.filter((c) => paidIds.has(c.id) && !c.paid_with_contribution)
  const paidMap = new Map(h.payments.map((p) => [p.commitment_id, p]))
  const today = todayISO()
  const total = porPagar.length + pendingAportes.length + tasks.length + docs.length + rems.length

  const doPay = async (id: string, f: () => Promise<void>) => { setBusy(id); await f(); setBusy(null) }

  return (
    <div>
      <div className="today-hero">
        <div className="th-date">{longDate().replace(/^./, (x) => x.toUpperCase())}</div>
        <div className="th-name">{total === 0 ? 'Todo al día' : total === 1 ? '1 pendiente' : total + ' pendientes'}</div>
        <div className="hoy-stats">
          <button onClick={() => goMes()}><b>{comps.length - nOpen}/{comps.length}</b><span>cuentas resueltas</span></button>
          <button onClick={() => goMes()}><b>{clp(spent)}</b><span>gastos del mes</span></button>
        </div>
      </div>

      <PrevMonthBanner onOpen={goMes} />

      {askPush && (
        <div className="pushhint">
          <Ic name="bell" />
          <button className="grow txtbtn" style={{ color: 'inherit', minHeight: 44 }} onClick={async () => {
            const err = await enablePush(family!.id)
            if (err) toast(err); else { toast('Avisos activados en este celular'); setAskPush(false) }
          }}><b>Activar avisos</b><br />Para que el celular te recuerde lo que vence. Toca aquí.</button>
          <button className="fs-x" aria-label="Ocultar" onClick={() => { localStorage.setItem('tybo_push_hint', 'no'); setAskPush(false) }}>×</button>
        </div>
      )}

      {(porPagar.length > 0 || paidNow.length > 0) && (
        <section className="hoy-sec">
          <h3>{porPagar.length > 0 ? 'Por pagar' : 'Cuentas de este mes'}</h3>
          {porPagar.map(({ c, per, info, sug, bill }) => {
            const key = per + c.id
            return (
              <div className="todo" key={key}>
                <span className="stdot" aria-label="Por pagar" />
                <button className="grow txtbtn" onClick={() => openModal(<PaySheet c={c} period={per} suggested={sug} shares={h.shares} bill={bill} />)}>
                  <div className="t ellipsis">{c.name}</div>
                  <div className="d">
                    {cap(cuentaText(info))}
                    {sug != null ? ' · ' + ((c.amount != null && !info.unseen) || bill?.amount != null ? '' : '≈ ') + clp(sug) : ''}
                    {per !== period ? ' · de ' + monthName(per) : ''}
                  </div>
                </button>
                <button className="act" disabled={busy === key} onClick={() => doPay(key, () => pay(c, per, sug, h.shares, bill))}>
                  <Ic name="check" /> Pagar
                </button>
              </div>
            )
          })}
          {paidNow.map((c) => {
            const p = paidMap.get(c.id)!
            return (
              <div className="todo paid" key={c.id}>
                <span className="stdot" aria-label="Pagado" />
                <div className="grow">
                  <div className="t ellipsis">{c.name}</div>
                  <div className="d">Pagado el {fmtDate(p.paid_on)} · {clp(p.amount)}</div>
                </div>
                <button className="act ok" onClick={() => openModal(<PaidSheet c={c} p={p} />)}><Ic name="check" /> Pagado</button>
              </div>
            )
          })}
        </section>
      )}

      {(noLlega.length > 0 || sinDeuda.length > 0) && (
        <section className="hoy-sec">
          <h3>Nada que hacer por ahora</h3>
          {[...noLlega, ...sinDeuda].map(({ c, per, info, sug, bill }) => (
            <button className="todo quiet" key={per + c.id} onClick={() => openModal(<PaySheet c={c} period={per} suggested={sug} shares={h.shares} bill={bill} />)}>
              <span className="grow">
                <span className="t ellipsis">{c.name}</span>
                <span className="d">{cap(cuentaText(info))}{per !== period ? ' · de ' + monthName(per) : ''}</span>
              </span>
              <span className={'pill ' + (info.state === 'sin_deuda' ? 'ok' : 'wait')}>{info.state === 'sin_deuda' ? 'Sin deuda' : 'Aún no llega'}</span>
            </button>
          ))}
        </section>
      )}

      {pendingAportes.length > 0 && (
        <section className="hoy-sec">
          <h3>Aportes a la cuenta común</h3>
          {pendingAportes.map((m) => (
            <div className="todo" key={m.per + m.member_id}>
              <div className="grow">
                <div className="t">{m.display_name}</div>
                <div className="d">Aporte de {monthName(m.per)} · {clp(m.toCommon)}{linkedTo(m.member_id).length ? ' (+ ' + linkedTo(m.member_id).join(', ') + ')' : ''}</div>
              </div>
              <button className="act" disabled={busy === m.per + m.member_id} onClick={() => doPay(m.per + m.member_id, async () => {
                if (!(await okToWrite(family!.id, m.per))) return
                const linked = active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === m.member_id && c.paid_with_contribution)
                const err = await toggleContribution(family!.id, m.per, m.member_id, m.toCommon, null, linked)
                if (err) toast(err); else toast('Aporte de ' + m.display_name + ' registrado · ' + monthName(m.per))
                bumpData()
              })}><Ic name="check" /> Transferido</button>
            </div>
          ))}
        </section>
      )}

      {tasks.length > 0 && (
        <section className="hoy-sec">
          <h3>Pizarra</h3>
          {tasks.map((t) => {
            const late = (daysFromToday(t.due_on) ?? 0) < 0
            const who = h.shares.find((s) => s.member_id === t.assignee_member_id)?.display_name
            return (
              <div className="todo" key={t.id}>
                <button className="grow txtbtn" onClick={() => openModal(<TaskSheet t={t} shares={h.shares} />)}>
                  <div className="t ellipsis">{t.title}</div>
                  <div className="d">{late ? 'Tocaba ' : ''}{when(t.due_on!)}{who ? ' · ' + who : ''}</div>
                </button>
                {t.last_done_on === today
                  ? <span className="act done"><Ic name="check" /> Hecho hoy</span>
                  : <button className="act" disabled={busy === t.id} onClick={() => doPay(t.id, async () => {
                    const { error } = await completeTask(t); if (error) toast('Error: ' + error.message); else toast('Hecho'); bumpData()
                  })}><Ic name="check" /> Hecho</button>}
              </div>
            )
          })}
        </section>
      )}

      {rems.length > 0 && (
        <section className="hoy-sec">
          <h3>Aurora</h3>
          {rems.map((r) => (
            <div className="todo" key={r.id}>
              <div className="grow"><div className="t ellipsis">{r.title}</div><div className={'d' + ((daysFromToday(r.due_date) ?? 0) < 0 ? ' late' : '')}>{when(r.due_date!)}</div></div>
              <button className="act" disabled={busy === r.id} onClick={() => doPay(r.id, async () => {
                await sb.from('reminders').update({ done: true }).eq('id', r.id); toast('Hecho'); bumpData()
              })}><Ic name="check" /> Hecho</button>
            </div>
          ))}
        </section>
      )}

      {docs.length > 0 && (
        <section className="hoy-sec">
          <h3>Documentos por vencer</h3>
          {docs.map((d) => {
            const n = daysFromToday(d.expires_on)!
            return (
              <div className="todo" key={d.id}>
                <div className="grow"><div className="t ellipsis">{d.title}</div><div className={'d' + (n < 0 ? ' late' : '')}>{n < 0 ? 'Venció el ' : 'Vence el '}{fmtDate(d.expires_on)}</div></div>
                {d.url && <a className="act sec" href={d.url} target="_blank" rel="noopener noreferrer">Ver</a>}
              </div>
            )
          })}
        </section>
      )}

      <MetasCard />

      {total === 0 && <div className="empty">No hay nada pendiente. Usa el botón + para anotar un gasto, un pago, una meta o un recordatorio.</div>}
    </div>
  )
}
