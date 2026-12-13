import { useApp } from '../../state/store'
import { sb } from '../../lib/supabase'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { clp, expectedContributions } from '../../lib/hogar'
import { fmtDate, todayISO } from '../../lib/helpers'
import { SharesForm } from './HogarForms'
import { useHogar } from './useHogar'

export default function Aportes({ period }: { period: string }) {
  const { family, openModal, toast } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  const total = h.commitments.filter((c) => c.active).reduce((a, c) => a + c.amount, 0)
  const exp = expectedContributions(h.commitments, h.shares)
  const directTotal = h.commitments.filter((c) => c.active && c.payer_member_id).reduce((a, c) => a + c.amount, 0)
  const toCommon = exp.reduce((a, m) => a + m.toCommon, 0)
  const margin = toCommon - (total - directTotal)
  const done = new Map(h.contributions.map((k) => [k.member_id, k]))

  const toggle = async (memberId: string, amount: number) => {
    const k = done.get(memberId)
    const res = k
      ? await sb.from('hogar_contributions').delete().eq('id', k.id)
      : await sb.from('hogar_contributions').insert({ family_id: family!.id, member_id: memberId, period, amount, transferred_on: todayISO() })
    if (res.error) { toast('Error: ' + res.error.message); return }
    await h.reload()
  }

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="users" /> Aportes</h2>
        <button className="btn sm sec" onClick={() => openModal(<SharesForm shares={h.shares} />)}>Ajustar partes</button>
      </div>
      {exp.length === 0 ? (
        <div className="empty">Define quién aporta y en qué porcentaje con “Ajustar partes”.</div>
      ) : (
        <>
          <div className="card muted" style={{ fontSize: 14 }}>
            Gasto del mes {clp(total)}. Entra a la cuenta común {clp(toCommon)} y sale {clp(total - directTotal)}:{' '}
            {margin >= 0 ? <>sobran <b style={{ color: 'var(--done-fg)' }}>{clp(margin)}</b> al mes.</> : <>faltan <b style={{ color: 'var(--rose)' }}>{clp(-margin)}</b> al mes.</>}
          </div>
          {exp.map((m) => {
            const k = done.get(m.member_id)
            return (
              <div className="card member" key={m.member_id}>
                <div className="avatar" style={{ background: m.color || 'var(--brand-d)' }}>{m.display_name.slice(0, 1).toUpperCase()}</div>
                <div className="grow">
                  <div style={{ fontWeight: 700 }}>{m.display_name} · {m.fixed_amount != null ? 'aporte fijo' : Math.round(m.share * 100) + '%'}</div>
                  <div className="big" style={{ fontSize: 22 }}>{clp(m.toCommon)}</div>
                  <div className="muted" style={{ fontSize: 13 }}>
                    Su parte {clp(m.part)}{m.direct ? ' − paga directo ' + clp(m.direct) : ''}{k ? ' · transferido el ' + fmtDate(k.transferred_on) : ''}
                  </div>
                </div>
                <button className={'pill ' + (k ? 'ok' : 'warn')} onClick={() => toggle(m.member_id, m.toCommon)}>{k ? 'Transferido' : 'Pendiente'}</button>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
