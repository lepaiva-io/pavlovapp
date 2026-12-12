import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Spinner } from '../ui'
import { CAT_COLOR, clp, clpShort, commitmentStatus, expectedContributions } from '../../lib/hogar'
import type { Doc } from '../../lib/hogar'
import { daysFromToday, fmtDate } from '../../lib/helpers'
import { useHogar } from './useHogar'

export default function Resumen({ period }: { period: string }) {
  const { family, dataVersion } = useApp()
  const h = useHogar(period)
  const [saldo, setSaldo] = useState<{ name: string; balance: number; date: string } | null>(null)
  const [soon, setSoon] = useState<Doc[]>([])

  useEffect(() => {
    if (!family) return
    // Último saldo conocido de la cuenta común (de la última cartola importada)
    sb.from('hogar_accounts').select('id,name').eq('family_id', family.id).is('owner_user_id', null).eq('kind', 'cuenta').limit(1)
      .then(async ({ data }) => {
        const acc = data?.[0]
        if (!acc) { setSaldo(null); return }
        const { data: t } = await sb.from('hogar_transactions').select('balance,txn_date').eq('account_id', acc.id)
          .not('balance', 'is', null).order('txn_date', { ascending: false }).order('created_at', { ascending: false }).limit(1)
        setSaldo(t?.[0] ? { name: acc.name, balance: t[0].balance, date: t[0].txn_date } : null)
      })
    sb.from('hogar_documents').select('*').eq('family_id', family.id).not('expires_on', 'is', null).order('expires_on').limit(20)
      .then(({ data }) => setSoon(((data || []) as Doc[]).filter((d) => (daysFromToday(d.expires_on) ?? 999) <= 60)))
  }, [family, dataVersion])

  if (h.loading) return <Spinner />
  const active = h.commitments.filter((c) => c.active)
  if (!active.length) return (
    <div className="card"><h2>Empecemos</h2><p className="muted">Agrega los compromisos del hogar en la pestaña Pagos, y en Aportes define cuánto pone cada uno.</p></div>
  )
  const paidIds = new Set(h.payments.map((p) => p.commitment_id))
  const total = active.reduce((a, c) => a + c.amount, 0)
  const pend = active.filter((c) => !paidIds.has(c.id)).reduce((a, c) => a + c.amount, 0)
  const late = active.filter((c) => commitmentStatus(c, period, paidIds.has(c.id)) === 'atrasado')
  const byCat = new Map<string, number>()
  active.forEach((c) => byCat.set(c.category, (byCat.get(c.category) || 0) + c.amount))
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const exp = expectedContributions(h.commitments, h.shares)
  const done = new Map(h.contributions.map((k) => [k.member_id, k]))

  return (
    <div>
      {saldo && (
        <div className="hero-dark">
          <div className="lbl">Saldo {saldo.name}</div>
          <div className="big">{clp(saldo.balance)}</div>
          <div className="lbl">Según la última cartola ({fmtDate(saldo.date)})</div>
        </div>
      )}
      {late.length > 0 && (
        <div className="alert-row over"><b>{late.length === 1 ? '1 pago atrasado' : late.length + ' pagos atrasados'}:</b>&nbsp;{late.map((c) => c.name).join(', ')}</div>
      )}
      <div className="card">
        <div className="spread"><span className="muted">Gasto del mes</span><span className="muted">{active.length - active.filter((c) => !paidIds.has(c.id)).length} de {active.length} pagados</span></div>
        <div className="big">{clp(total)}</div>
        <div className="progbar"><span style={{ width: ((total - pend) / total * 100).toFixed(0) + '%' }} /></div>
        <div className="muted" style={{ marginTop: 6 }}>Pendiente: <b style={{ color: 'var(--ink)' }}>{clp(pend)}</b></div>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>En qué se va</h3>
        <div className="stackbar" role="img" aria-label="Gasto por categoría">
          {cats.map(([k, v]) => <span key={k} style={{ width: (v / total * 100) + '%', background: CAT_COLOR[k] || CAT_COLOR.Otros }} />)}
        </div>
        <div className="legend">
          {cats.map(([k, v]) => (
            <div key={k}><i style={{ background: CAT_COLOR[k] || CAT_COLOR.Otros }} /><span className="grow">{k}</span><span className="muted">{clpShort(v)}</span></div>
          ))}
        </div>
      </div>
      {exp.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Aportes a la cuenta común</h3>
          {exp.map((m) => (
            <div className="spread" key={m.member_id} style={{ padding: '6px 0' }}>
              <span><b>{m.display_name}</b> · {clp(m.toCommon)}</span>
              <span className={'pill ' + (done.has(m.member_id) ? 'ok' : 'warn')}>{done.has(m.member_id) ? 'Transferido' : 'Pendiente'}</span>
            </div>
          ))}
        </div>
      )}
      {soon.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Documentos por vencer</h3>
          {soon.map((d) => {
            const n = daysFromToday(d.expires_on)!
            return <div className="spread" key={d.id} style={{ padding: '4px 0' }}><span>{d.title}</span><span className={'pill ' + (n < 0 ? 'rose' : 'warn')}>{n < 0 ? 'Vencido' : 'En ' + n + ' días'}</span></div>
          })}
        </div>
      )}
    </div>
  )
}
