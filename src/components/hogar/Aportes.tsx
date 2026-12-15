import { useApp } from '../../state/store'
import { sb } from '../../lib/supabase'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { clp, commitmentAmount, expectedContributions } from '../../lib/hogar'
import { fmtDate, todayISO } from '../../lib/helpers'
import { SharesForm } from './HogarForms'
import { useHogar } from './useHogar'

export default function Aportes({ period }: { period: string }) {
  const { family, openModal, toast } = useApp()
  const h = useHogar(period)
  if (h.loading) return <Spinner />
  const active = h.commitments.filter((c) => c.active)
  const exp = expectedContributions(h.commitments, h.shares, h.payments)
  // Lo que sale de la cuenta común: compromisos comunes (pagado o estimado) + topes de presupuesto
  const commonC = active.filter((c) => c.kind === 'compromiso' && !c.payer_member_id)
  const outKnown = commonC.reduce((a, c) => a + (commitmentAmount(c, h.payments) ?? 0), 0)
    + active.filter((c) => c.kind === 'presupuesto').reduce((a, c) => a + (c.amount ?? 0), 0)
  const undefinedN = commonC.filter((c) => commitmentAmount(c, h.payments) == null).length
  const toCommon = exp.reduce((a, m) => a + m.toCommon, 0)
  const margin = toCommon - outKnown
  const done = new Map(h.contributions.map((k) => [k.member_id, k]))

  const toggle = async (memberId: string, amount: number) => {
    const k = done.get(memberId)
    const res = k
      ? await sb.from('hogar_contributions').delete().eq('id', k.id)
      : await sb.from('hogar_contributions').insert({ family_id: family!.id, member_id: memberId, period, amount, transferred_on: todayISO() })
    if (res.error) { toast('Error: ' + res.error.message); return }
    // Lo que este miembro paga directo "junto con su aporte" (p. ej. el crédito del auto) sigue el mismo estado
    const linked = active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === memberId && c.paid_with_contribution)
    if (linked.length) {
      const ids = linked.map((c) => c.id)
      const r2 = k
        ? await sb.from('hogar_payments').delete().eq('period', period).in('commitment_id', ids)
        : await sb.from('hogar_payments').upsert(linked.filter((c) => c.amount != null).map((c) => ({
          family_id: family!.id, commitment_id: c.id, period, amount: c.amount!, paid_on: todayISO(),
        })), { onConflict: 'commitment_id,period', ignoreDuplicates: true })
      if (r2.error) toast('Aporte guardado, pero no se pudo marcar ' + linked.map((c) => c.name).join(', '))
    }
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
            Entra a la cuenta común {clp(toCommon)}. Sale {clp(outKnown)} entre compromisos comunes y topes de presupuesto
            {undefinedN ? ' (sin contar ' + undefinedN + (undefinedN === 1 ? ' monto por definir)' : ' montos por definir)') : ''}:{' '}
            {margin >= 0 ? <>quedan <b style={{ color: 'var(--done-fg)' }}>{clp(margin)}</b>.</> : <>faltan <b style={{ color: 'var(--rose)' }}>{clp(-margin)}</b>.</>}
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
                    Su parte {clp(m.part)}{m.direct ? ' − paga directo ' + clp(m.direct) : ''}{(() => { const l = active.filter((c) => c.payer_member_id === m.member_id && c.paid_with_contribution).map((c) => c.name); return l.length ? ' · al transferir queda pagado: ' + l.join(', ') : '' })()}{k ? ' · transferido el ' + fmtDate(k.transferred_on) : ''}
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
