import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { CAT_COLOR, clp, commitmentStatus, spentOn } from '../../lib/hogar'
import { BudgetSheet, CommitmentForm, PaymentForm, breakdownText } from './HogarForms'
import { useHogar } from './useHogar'

const LABEL = { pagado: 'Pagado', pendiente: 'Pendiente', atrasado: 'Atrasado' }
const CLS = { pagado: 'ok', pendiente: 'warn', atrasado: 'rose' }

export default function Pagos({ period }: { period: string }) {
  const { openModal } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  const paid = new Map(h.payments.map((p) => [p.commitment_id, p]))
  const payerName = (id: string | null) => id ? (h.shares.find((s) => s.member_id === id)?.display_name || 'Un miembro') + ' directo' : 'Cuenta común'
  const comps = h.commitments.filter((c) => c.kind === 'compromiso')
  const budgets = h.commitments.filter((c) => c.kind === 'presupuesto')
  const activeC = comps.filter((c) => c.active)
  const nPaid = activeC.filter((c) => paid.has(c.id)).length

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="checkcircle" /> Compromisos</h2>
        <button className="btn sm" onClick={() => openModal(<CommitmentForm shares={h.shares} period={period} kind="compromiso" />)}><Ic name="plus" /> Agregar</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>{nPaid} de {activeC.length} pagados. Toca el estado para anotar el pago con su monto real.</p>
      {comps.length === 0 && <div className="empty">Aún no hay compromisos.</div>}
      {comps.map((c, i) => {
        const p = paid.get(c.id)
        const head = i === 0 || comps[i - 1].category !== c.category
        const st = commitmentStatus(c, period, !!p)
        return (
          <div key={c.id}>
          {head && <div className="grouplbl" style={{ margin: '12px 2px 6px' }}>{c.category}</div>}
          <div className={'item payrow' + (c.active ? '' : ' off')}>
            <span className="catdot" style={{ background: CAT_COLOR[c.category] || CAT_COLOR.Otros }} />
            <button className="payinfo" onClick={() => openModal(<CommitmentForm c={c} shares={h.shares} period={period} />)}>
              <span className="t">{c.name}</span>
              <span className="d">{payerName(c.payer_member_id)}{c.due_day ? ' · día ' + c.due_day : ''}{c.active ? '' : ' · inactivo'}{p ? breakdownText(p) : ''}</span>
            </button>
            <div className="payright">
              {p ? <b>{clp(p.amount)}</b> : c.amount != null ? <span className="muted" title="Estimado">≈ {clp(c.amount)}</span> : <span className="muted">Por definir</span>}
              {c.active && <button className={'pill ' + CLS[st]} onClick={() => openModal(<PaymentForm c={c} period={period} payment={p} />)} aria-label={'Pago de ' + c.name}>{LABEL[st]}</button>}
            </div>
          </div>
          </div>
        )
      })}

      <div className="sect-title" style={{ marginTop: 22 }}>
        <h2><Ic name="target" /> Presupuestos</h2>
        <button className="btn sm sec" onClick={() => openModal(<CommitmentForm shares={h.shares} period={period} kind="presupuesto" />)}><Ic name="plus" /> Agregar</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Topes de gasto del mes. Toca uno para anotar un gasto.</p>
      {budgets.length === 0 && <div className="empty">Aún no hay presupuestos.</div>}
      {budgets.map((c) => {
        const spent = spentOn(c, h.spends)
        const over = c.amount != null && spent > c.amount
        return (
          <button className={'item budrow' + (c.active ? '' : ' off')} key={c.id} onClick={() => openModal(<BudgetSheet c={c} period={period} shares={h.shares} />)}>
            <div className="spread">
              <span className="t"><span className="catdot" style={{ background: CAT_COLOR[c.category] || CAT_COLOR.Otros }} /> {c.name}</span>
              <span><b style={{ color: over ? 'var(--rose)' : undefined }}>{clp(spent)}</b><span className="muted"> / {c.amount != null ? clp(c.amount) : 'sin tope'}</span></span>
            </div>
            {c.amount != null && <div className="progbar"><span style={{ width: Math.min(100, spent / Math.max(1, c.amount) * 100).toFixed(0) + '%', background: over ? 'var(--rose)' : undefined }} /></div>}
          </button>
        )
      })}
    </div>
  )
}
