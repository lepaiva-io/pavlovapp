import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Spinner } from '../ui'
import { CAT_COLOR, clp, clpShort, commitmentAmount, commitmentStatus, expectedContributions, spentOn } from '../../lib/hogar'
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
  const comps = active.filter((c) => c.kind === 'compromiso')
  const budgets = active.filter((c) => c.kind === 'presupuesto')
  const nPaid = comps.filter((c) => paidIds.has(c.id)).length
  const paidTotal = h.payments.filter((p) => comps.some((c) => c.id === p.commitment_id)).reduce((a, p) => a + p.amount, 0)
  const late = comps.filter((c) => commitmentStatus(c, period, paidIds.has(c.id)) === 'atrasado')
  const spentTotal = budgets.reduce((a, c) => a + spentOn(c, h.spends), 0)
  const capTotal = budgets.reduce((a, c) => a + (c.amount ?? 0), 0)
  const overB = budgets.filter((c) => c.amount != null && spentOn(c, h.spends) > c.amount)
  // En qué se va: lo real del mes (pagos + gastos de presupuesto)
  const byCat = new Map<string, number>()
  comps.forEach((c) => { const v = paidIds.has(c.id) ? commitmentAmount(c, h.payments) ?? 0 : 0; if (v) byCat.set(c.category, (byCat.get(c.category) || 0) + v) })
  budgets.forEach((c) => { const v = spentOn(c, h.spends); if (v) byCat.set(c.category, (byCat.get(c.category) || 0) + v) })
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const catTotal = cats.reduce((a, [, v]) => a + v, 0)
  const exp = expectedContributions(h.commitments, h.shares, h.payments)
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
      {overB.length > 0 && (
        <div className="alert-row over"><b>Sobre el tope:</b>&nbsp;{overB.map((c) => c.name).join(', ')}</div>
      )}
      {comps.length > 0 && (
        <div className="card">
          <div className="spread"><span className="muted">Compromisos del mes</span><span className="muted">{nPaid} de {comps.length} pagados</span></div>
          <div className="big">{clp(paidTotal)}</div>
          <div className="progbar"><span style={{ width: (nPaid / comps.length * 100).toFixed(0) + '%' }} /></div>
          <div className="muted" style={{ marginTop: 6 }}>Pagado hasta ahora. Falta: {comps.filter((c) => !paidIds.has(c.id)).map((c) => c.name.split(' (')[0]).join(', ') || 'nada'}</div>
        </div>
      )}
      {budgets.length > 0 && (
        <div className="card">
          <div className="spread"><span className="muted">Presupuestos del mes</span><span className="muted">{capTotal ? 'Tope ' + clp(capTotal) : ''}</span></div>
          <div className="big">{clp(spentTotal)}</div>
          {capTotal > 0 && <div className="progbar"><span style={{ width: Math.min(100, spentTotal / capTotal * 100).toFixed(0) + '%', background: spentTotal > capTotal ? 'var(--rose)' : undefined }} /></div>}
          <div className="muted" style={{ marginTop: 6 }}>Gastado contra los topes{capTotal ? '. Queda ' + clp(Math.max(0, capTotal - spentTotal)) : ''}</div>
        </div>
      )}
      {catTotal > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>En qué se va (real del mes)</h3>
          <div className="stackbar" role="img" aria-label="Gasto por categoría">
            {cats.map(([k, v]) => <span key={k} style={{ width: (v / catTotal * 100) + '%', background: CAT_COLOR[k] || CAT_COLOR.Otros }} />)}
          </div>
          <div className="legend">
            {cats.map(([k, v]) => (
              <div key={k}><i style={{ background: CAT_COLOR[k] || CAT_COLOR.Otros }} /><span className="grow">{k}</span><span className="muted">{clpShort(v)}</span></div>
            ))}
          </div>
        </div>
      )}
      {exp.length > 0 && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Aportes a la cuenta común</h3>
          {exp.map((m) => (
            <div className="spread" key={m.member_id} style={{ padding: '6px 0' }}>
              <span><b>{m.display_name}</b> · {clp(m.toCommon)}{(() => { const l = active.filter((c) => c.kind === 'compromiso' && c.payer_member_id === m.member_id).map((c) => c.name.split(' (')[0]); return l.length ? <span className="muted"> + {l.join(' + ')}</span> : null })()}</span>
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
