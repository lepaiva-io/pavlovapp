// Mes: pagos, gastos y aportes del mes, en una sola pestaña con selector.
import { useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { CAT_COLOR, clp, commitmentAmount, cuentaInfo, expectedContributions, monthName, nextMonth, suggestedAmount } from '../../lib/hogar'
import { fmtDate, timeHM } from '../../lib/helpers'
import type { CuentaState } from '../../lib/hogar'
import { CommitmentForm, SharesForm } from './HogarForms'
import { cuentaText } from './cuentaText'
import { PaidSheet, PaySheet, SpendSheet, toggleContribution, usePay } from './Quick'
import { useHogar } from './useHogar'
import { CierreCard, okToWrite } from './Cierre'

type View = 'pagos' | 'gastos' | 'aportes'
// Rojo = hay que pagar, verde = resuelto, neutro = todavía no hay nada que hacer
const LABEL: Record<CuentaState, string> = { pagado: 'Pagado', por_pagar: 'Pagar', aun_no_llega: 'Aún no llega', sin_deuda: 'Sin deuda' }
const CLS: Record<CuentaState, string> = { pagado: 'ok', por_pagar: 'rose', aun_no_llega: 'wait', sin_deuda: 'ok' }

export default function Mes({ period }: { period: string }) {
  const [view, setView] = useState<View>('pagos')
  return (
    <div>
      <div className="seg3">
        <button className={view === 'pagos' ? 'on' : ''} onClick={() => setView('pagos')}>Pagos</button>
        <button className={view === 'gastos' ? 'on' : ''} onClick={() => setView('gastos')}>Gastos</button>
        <button className={view === 'aportes' ? 'on' : ''} onClick={() => setView('aportes')}>Aportes</button>
      </div>
      {view === 'pagos' && <Pagos period={period} />}
      {view === 'gastos' && <Gastos period={period} />}
      {view === 'aportes' && <Aportes period={period} />}
    </div>
  )
}

function Pagos({ period }: { period: string }) {
  const { openModal } = useApp()
  const h = useHogar(period)
  const pay = usePay()
  if (h.loading) return <Spinner />
  const paid = new Map(h.payments.map((p) => [p.commitment_id, p]))
  const payer = (id: string | null) => id ? (h.shares.find((s) => s.member_id === id)?.display_name || 'Un miembro') + ' directo' : 'Cuenta común'
  const comps = h.commitments.filter((c) => c.kind === 'compromiso')
  const active = comps.filter((c) => c.active)
  const later = h.offMonth.filter((c) => c.kind === 'compromiso' && c.active)
  const info = new Map(comps.map((c) => [c.id, cuentaInfo(c, period, paid.has(c.id), h.bills.get(c.id))]))
  const inState = (s: CuentaState) => active.filter((c) => info.get(c.id)!.state === s)
  const nDone = inState('pagado').length + inState('sin_deuda').length
  const nPay = inState('por_pagar').length, nWait = inState('aun_no_llega').length, nFree = inState('sin_deuda').length
  const paidTotal = active.reduce((a, c) => a + (paid.get(c.id)?.amount ?? 0), 0)
  const pendingTotal = inState('por_pagar').reduce((a, c) => a + (suggestedAmount(c, h.lastPaid, h.bills.get(c.id)) ?? 0), 0)

  return (
    <div>
      <CierreCard period={period} h={h} />
      <div className="card">
        <div className="spread"><span className="muted">{nDone} de {active.length} resueltas</span><span className="muted">Por pagar ≈ {clp(pendingTotal)}</span></div>
        <div className="big">{clp(paidTotal)}</div>
        <div className="progbar"><span style={{ width: (active.length ? nDone / active.length * 100 : 0).toFixed(0) + '%' }} /></div>
        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          {[nPay + ' por pagar', nWait ? nWait + (nWait === 1 ? ' aún no llega' : ' aún no llegan') : '', nFree ? nFree + ' sin deuda' : ''].filter(Boolean).join(' · ')}
        </div>
      </div>
      {comps.map((c, i) => {
        const p = paid.get(c.id)
        const head = i === 0 || comps[i - 1].category !== c.category
        const bill = h.bills.get(c.id)
        const inf = info.get(c.id)!
        const st = inf.state
        const sug = suggestedAmount(c, h.lastPaid, bill)
        const openPay = () => openModal(<PaySheet c={c} period={period} suggested={sug} shares={h.shares} bill={bill} />)
        return (
          <div key={c.id}>
            {head && <div className="grouplbl" style={{ margin: '14px 2px 6px' }}>{c.category}</div>}
            <div className={'item payrow' + (c.active ? '' : ' off')}>
              <span className="catdot" style={{ background: CAT_COLOR[c.category] || CAT_COLOR.Otros }} />
              <button className="payinfo" onClick={() => !c.active ? openModal(<CommitmentForm c={c} shares={h.shares} />) : p ? openModal(<PaidSheet c={c} p={p} />) : openPay()}>
                <span className="t">{c.name}</span>
                <span className="d">{payer(c.payer_member_id)}{c.active ? p ? '' : ' · ' + cuentaText(inf) : ' · inactivo'}{p && !p.confirmed ? ' · por conciliar' : ''}</span>
              </button>
              <div className="payright">
                {p ? <b>{clp(p.amount)}</b> : st === 'sin_deuda' ? <span className="muted">{clp(0)}</span> : bill?.amount != null ? <b>{clp(bill.amount)}</b> : sug != null ? <span className="muted">≈ {clp(sug)}</span> : <span className="muted">Por definir</span>}
                {c.active && <button className={'pill ' + CLS[st]} onClick={() => p ? openModal(<PaidSheet c={c} p={p} />) : st === 'por_pagar' ? pay(c, period, sug, h.shares, bill) : openPay()}>{LABEL[st]}</button>}
              </div>
            </div>
          </div>
        )
      })}
      {later.length > 0 && <div className="grouplbl" style={{ margin: '14px 2px 6px' }}>No tocan este mes</div>}
      {later.map((c) => (
        <button className="todo quiet" key={c.id} onClick={() => openModal(<CommitmentForm c={c} shares={h.shares} />)}>
          <span className="grow">
            <span className="t ellipsis">{c.name}</span>
            <span className="d">Próximo pago: {monthName(nextMonth(c, period))}</span>
          </span>
        </button>
      ))}
      <button className="btn sec block" style={{ marginTop: 14 }} onClick={() => openModal(<CommitmentForm shares={h.shares} kind="compromiso" />)}><Ic name="plus" /> Agregar cuenta a pagar</button>
    </div>
  )
}

function Gastos({ period }: { period: string }) {
  const { openModal, bumpData, toast } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  const cats = h.commitments.filter((c) => c.kind === 'presupuesto' && c.active)
  const total = h.spends.reduce((a, s) => a + s.amount, 0)
  const byCat = cats.map((c) => ({ c, v: h.spends.filter((s) => s.commitment_id === c.id).reduce((a, s) => a + s.amount, 0) }))
  const name = (id: string) => h.commitments.find((c) => c.id === id)?.name.split(' (')[0] || 'Otro'
  const openReceipt = async (path: string) => {
    const { data, error } = await sb.storage.from('boletas').createSignedUrl(path, 300)
    if (error || !data) { toast('No se pudo abrir la boleta'); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  const remove = async (id: string) => {
    if (!confirm('¿Borrar este gasto?')) return
    const { error } = await sb.from('hogar_budget_spends').delete().eq('id', id)
    if (error) toast('Error: ' + error.message); else bumpData()
  }
  return (
    <div>
      <div className="card">
        <div className="muted">Gastos anotados este mes</div>
        <div className="big">{clp(total)}</div>
        <div className="catsum">
          {byCat.map(({ c, v }) => (
            <button key={c.id} onClick={() => openModal(<SpendSheet cats={cats} defaultCat={c.id} />)}>
              <i style={{ background: CAT_COLOR[c.category] || CAT_COLOR.Otros }} /><span className="grow ellipsis">{c.name.split(' (')[0]}</span><b>{clp(v)}</b>
            </button>
          ))}
        </div>
      </div>
      <button className="btn block big-btn" onClick={() => openModal(<SpendSheet cats={cats} />)} disabled={!cats.length}><Ic name="plus" /> Anotar gasto</button>
      <p className="muted" style={{ fontSize: 13 }}>Para seguir en qué se va la plata y contrastarlo después con la tarjeta. Sin topes.</p>
      {h.spends.length === 0 ? <div className="empty">Aún no hay gastos este mes.</div> : (
        <div className="card">
          {h.spends.map((s) => (
            <div className="txrow" key={s.id}>
              <div className="grow">
                <div className="ellipsis"><b>{name(s.commitment_id)}</b>{s.note ? ' · ' + s.note : ''}</div>
                <div className="muted" style={{ fontSize: 12 }}>{fmtDate(s.spent_on)} {timeHM(s.created_at)}{s.created_by && h.whoByUser.get(s.created_by) ? ' · ' + h.whoByUser.get(s.created_by) : ''}</div>
              </div>
              <b>{clp(s.amount)}</b>
              {s.receipt_path && <button className="iconbtn dark" aria-label="Ver boleta" onClick={() => openReceipt(s.receipt_path!)}><Ic name="note" style={{ width: 15, height: 15 }} /></button>}
              <button className="iconbtn dark" aria-label="Borrar gasto" onClick={() => remove(s.id)}><Ic name="trash" style={{ width: 15, height: 15 }} /></button>
            </div>
          ))}
        </div>
      )}
      <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => openModal(<CommitmentForm shares={h.shares} kind="presupuesto" />)}>Agregar tipo de gasto</button>
    </div>
  )
}

function Aportes({ period }: { period: string }) {
  const { family, openModal, toast } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  // sin las cuentas personales: no son parte de la cuenta común
  const active = h.commitments.filter((c) => c.active && !c.owner_user_id)
  const exp = expectedContributions(h.commitments, h.shares, h.payments, h.bills)
  const commonC = active.filter((c) => c.kind === 'compromiso' && !c.payer_member_id)
  const outKnown = commonC.reduce((a, c) => a + (commitmentAmount(c, h.payments, h.bills) ?? suggestedAmount(c, h.lastPaid) ?? 0), 0)
  const spent = h.spends.reduce((a, s) => a + s.amount, 0)
  const done = new Map(h.contributions.map((k) => [k.member_id, k]))
  const inReal = h.contributions.reduce((a, k) => a + k.amount, 0)
  const left = inReal - outKnown

  const toggle = async (memberId: string, amount: number) => {
    const k = done.get(memberId)
    // Al volver a marcarlo se guarda el monto calculado, no el que estaba: se avisa antes de borrar
    if (k && !confirm('¿Borrar el aporte de ' + clp(k.amount) + ' registrado el ' + fmtDate(k.transferred_on) + '?')) return
    if (!(await okToWrite(family!.id, period))) return
    const linked = active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === memberId && c.paid_with_contribution)
    const err = await toggleContribution(family!.id, period, memberId, amount, k?.id ?? null, linked)
    if (err) toast(err)
    await h.reload()
  }

  return (
    <div>
      <div className="card">
        <div className="muted">Cuenta común este mes</div>
        <div className="kv3">
          <span>Entró (aportes registrados)</span><b>{clp(inReal)}</b>
          <span>Cuentas comunes</span><b>− {clp(outKnown)}</b>
          <span><b>Queda</b></span><b style={{ color: left < 0 ? 'var(--rose)' : 'var(--done-fg)' }}>{clp(left)}</b>
        </div>
        <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>El aporte de un mes entra a fin de ese mes o a comienzos del siguiente; mientras falte, lo que queda se ve más bajo. Los gastos anotados ({clp(spent)}) no se restan aquí: la mayoría llega en la tarjeta familiar.</p>
      </div>
      {exp.map((m) => {
        const k = done.get(m.member_id)
        const linked = active.filter((c) => c.payer_member_id === m.member_id && c.kind === 'compromiso').map((c) => c.name.split(' (')[0])
        return (
          <div className="card member" key={m.member_id}>
            <div className="avatar" style={{ background: m.color || 'var(--brand-d)' }}>{m.display_name.slice(0, 1).toUpperCase()}</div>
            <div className="grow">
              <div style={{ fontWeight: 700 }}>{m.display_name}</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{clp(k ? k.amount : m.toCommon)}</div>
              <div className="muted" style={{ fontSize: 12 }}>{linked.length ? 'Además paga directo: ' + linked.join(', ') : ''}{k ? (linked.length ? ' · ' : '') + 'transferido el ' + fmtDate(k.transferred_on) + (k.amount !== m.toCommon ? ' · según el cálculo eran ' + clp(m.toCommon) : '') : ''}</div>
            </div>
            <button className={'pill ' + (k ? 'ok' : 'warn')} onClick={() => toggle(m.member_id, m.toCommon)}>{k ? 'Transferido' : 'Pendiente'}</button>
          </div>
        )
      })}
      <button className="btn ghost block" onClick={() => openModal(<SharesForm shares={h.shares} />)}>Ajustar cuánto aporta cada uno</button>
    </div>
  )
}
