import { useApp } from '../../state/store'
import { sb } from '../../lib/supabase'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { CAT_COLOR, clp, commitmentStatus } from '../../lib/hogar'
import { todayISO } from '../../lib/helpers'
import { CommitmentForm } from './HogarForms'
import { useHogar } from './useHogar'

const LABEL = { pagado: 'Pagado', pendiente: 'Pendiente', atrasado: 'Atrasado' }
const CLS = { pagado: 'ok', pendiente: 'warn', atrasado: 'rose' }

export default function Pagos({ period }: { period: string }) {
  const { family, openModal, toast } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  const paid = new Map(h.payments.map((p) => [p.commitment_id, p]))
  const payerName = (id: string | null) => id ? (h.shares.find((s) => s.member_id === id)?.display_name || 'Un miembro') + ' directo' : 'Cuenta común'
  const pend = h.commitments.filter((c) => c.active && !paid.has(c.id)).reduce((a, c) => a + c.amount, 0)

  const toggle = async (id: string, amount: number) => {
    const p = paid.get(id)
    const res = p
      ? await sb.from('hogar_payments').delete().eq('id', p.id)
      : await sb.from('hogar_payments').insert({ family_id: family!.id, commitment_id: id, period, amount, paid_on: todayISO() })
    if (res.error) { toast('Error: ' + res.error.message); return }
    await h.reload()
  }

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="checkcircle" /> Compromisos</h2>
        <button className="btn sm" onClick={() => openModal(<CommitmentForm shares={h.shares} />)}><Ic name="plus" /> Agregar</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Toca el estado para marcar pagado. Pendiente del mes: <b style={{ color: 'var(--ink)' }}>{clp(pend)}</b></p>
      {h.commitments.length === 0 && <div className="empty">Aún no hay compromisos.</div>}
      {h.commitments.map((c) => {
        const st = commitmentStatus(c, period, paid.has(c.id))
        return (
          <div className={'item payrow' + (c.active ? '' : ' off')} key={c.id}>
            <span className="catdot" style={{ background: CAT_COLOR[c.category] || CAT_COLOR.Otros }} />
            <button className="payinfo" onClick={() => openModal(<CommitmentForm c={c} shares={h.shares} />)}>
              <span className="t">{c.name}</span>
              <span className="d">{c.category} · {payerName(c.payer_member_id)}{c.due_day ? ' · día ' + c.due_day : ''}{c.active ? '' : ' · inactivo'}</span>
            </button>
            <div className="payright">
              <b>{clp(c.amount)}</b>
              {c.active && <button className={'pill ' + CLS[st]} onClick={() => toggle(c.id, c.amount)} aria-label={'Cambiar estado de ' + c.name}>{LABEL[st]}</button>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
