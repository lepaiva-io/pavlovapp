import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { FullScreen, Field, Area, SelectF, Gap } from '../ui'
import { CATEGORIES, DOC_CATEGORIES, clp, periodLabel } from '../../lib/hogar'
import type { Account, Commitment, CommitmentKind, Doc, Payment, Share, Spend } from '../../lib/hogar'
import { fmtDate, todayISO } from '../../lib/helpers'
import { Ic } from '../../lib/icons'
import type { Member } from '../../lib/types'

const val = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const orNull = (s: string) => (s === '' ? null : s)
const toInt = (s: string) => Number(s.replace(/[^\d-]/g, '') || 0)

// ---------- COMPROMISO / PRESUPUESTO ----------
export function CommitmentForm({ c, shares, period, kind: kind0 }: { c?: Commitment; shares: Share[]; period?: string; kind?: CommitmentKind }) {
  const { family, closeModal, openModal, bumpData, toast } = useApp()
  const isNew = !c
  const x = c || ({} as Partial<Commitment>)
  const [kind, setKind] = useState<CommitmentKind>(x.kind || kind0 || 'compromiso')
  const [payer, setPayer] = useState(x.payer_member_id || '')
  const [pay, setPay] = useState<Payment | null | undefined>(undefined)
  useEffect(() => {
    if (!c || !period || c.kind !== 'compromiso') return
    sb.from('hogar_payments').select('*').eq('commitment_id', c.id).eq('period', period).maybeSingle()
      .then(({ data }) => setPay((data as Payment) || null))
  }, [c, period])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const name = val(fd, 'name')
    if (!name) { toast('Falta el nombre'); return }
    const dd = val(fd, 'due_day')
    const amt = val(fd, 'amount')
    const isC = kind === 'compromiso'
    const row = {
      family_id: family!.id, name, kind, category: val(fd, 'category'), amount: amt === '' ? null : toInt(amt),
      payer_member_id: isC ? orNull(payer) : null, payment_method: orNull(val(fd, 'payment_method')),
      due_day: isC && dd ? Number(dd) : null, notes: orNull(val(fd, 'notes')), active: val(fd, 'active') !== 'false',
      paid_with_contribution: isC && !!payer && val(fd, 'pwc') === 'si',
      parts: isC && val(fd, 'parts') ? val(fd, 'parts').split(',').map((z) => z.trim()).filter(Boolean) : null,
    }
    const res = isNew ? await sb.from('hogar_commitments').insert(row) : await sb.from('hogar_commitments').update(row).eq('id', c!.id)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  const del = async () => {
    if (!confirm('¿Eliminar "' + x.name + '" y su historial?')) return
    await sb.from('hogar_commitments').delete().eq('id', c!.id)
    closeModal(); bumpData(); toast('Eliminado')
  }
  const isC = kind === 'compromiso'
  return (
    <FullScreen title={isNew ? (isC ? 'Nuevo compromiso' : 'Nuevo presupuesto') : x.name || 'Editar'} onClose={closeModal}>
      {c && period && isC && pay !== undefined && (
        <div className="card">
          <div className="spread">
            <span><b>{periodLabel(period)}</b><br /><span className="muted" style={{ fontSize: 13 }}>
              {pay ? 'Pagado ' + clp(pay.amount) + ' el ' + fmtDate(pay.paid_on) + breakdownText(pay) : 'Aún no se marca como pagado'}</span></span>
            <button type="button" className={'btn sm' + (pay ? ' sec' : '')} onClick={() => openModal(<PaymentForm c={c} period={period} payment={pay} />)}>
              {pay ? 'Cambiar' : 'Marcar pagado'}
            </button>
          </div>
        </div>
      )}
      <form onSubmit={submit}>
        <label>Tipo</label>
        <div className="subtabs" style={{ marginBottom: 6 }}>
          <button type="button" className={isC ? 'on' : ''} onClick={() => setKind('compromiso')}>Compromiso</button>
          <button type="button" className={!isC ? 'on' : ''} onClick={() => setKind('presupuesto')}>Presupuesto</button>
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          {isC ? 'Una cuenta que hay que pagar cada mes. Si el monto varía, déjalo vacío y anótalo al pagar.'
            : 'Un tope de gasto mensual. Durante el mes vas anotando lo que se gasta y la app avisa si se pasa.'}
        </p>
        <Field label="Nombre" name="name" defaultValue={x.name} placeholder={isC ? 'Dividendo, gastos comunes…' : 'Supermercado, delivery…'} />
        <SelectF label="Categoría" name="category" defaultValue={x.category || 'Otros'} options={CATEGORIES.map((k) => [k, k])} />
        <Field label={isC ? 'Monto estimado (opcional, vacío = por definir)' : 'Tope mensual (CLP)'} name="amount" type="number" defaultValue={x.amount} />
        {isC && (
          <>
            <label>Quién paga</label>
            <select value={payer} onChange={(e) => setPayer(e.target.value)}>
              <option value="">Cuenta común</option>
              {shares.map((s) => <option key={s.member_id} value={s.member_id}>{s.display_name} directo</option>)}
            </select>
            {payer && <SelectF label="¿Se da por pagado al registrar su aporte del mes?" name="pwc" defaultValue={x.paid_with_contribution ? 'si' : 'no'}
              options={[['no', 'No, se marca aparte'], ['si', 'Sí, junto con su aporte']]} />}
          </>
        )}
        <Field label="Medio de pago" name="payment_method" defaultValue={x.payment_method} placeholder="PAC, tarjeta familiar, transferencia…" />
        {isC && <Field label="Día de pago (1 a 31)" name="due_day" type="number" defaultValue={x.due_day} />}
        {isC && <Field label="Desglose al pagar (opcional, separado por comas)" name="parts" defaultValue={x.parts?.join(', ')} placeholder="Nacional, Internacional" />}
        <SelectF label="Estado" name="active" defaultValue={x.active === false ? 'false' : 'true'} options={[['true', 'Activo'], ['false', 'Inactivo (no suma)']]} />
        <Area label="Notas" name="notes" defaultValue={x.notes} />
        <Gap h={14} />
        <button className="btn block">Guardar</button>
        {!isNew && <><Gap h={8} /><button type="button" className="btn danger block" onClick={del}>Eliminar</button></>}
      </form>
    </FullScreen>
  )
}

// ---------- PAGO DE UN COMPROMISO EN EL MES ----------
export const breakdownText = (p: Payment): string =>
  p.breakdown && Object.keys(p.breakdown).length ? ' (' + Object.entries(p.breakdown).map(([k, v]) => k + ' ' + clp(v)).join(' · ') + ')' : ''

export function PaymentForm({ c, period, payment }: { c: Commitment; period: string; payment?: Payment | null }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const parts = c.parts?.length ? c.parts : null
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries((parts || []).map((k) => [k, payment?.breakdown?.[k] != null ? String(payment.breakdown[k]) : ''])))
  const partSum = Object.values(vals).reduce((a, v) => a + toInt(v), 0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const breakdown = parts ? Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, toInt(v)])) : null
    const amount = parts && partSum ? partSum : toInt(val(fd, 'amount'))
    if (!amount) { toast('Anota el monto pagado'); return }
    const row = {
      family_id: family!.id, commitment_id: c.id, period, amount, paid_on: val(fd, 'paid_on') || todayISO(),
      breakdown: breakdown && Object.keys(breakdown).length ? breakdown : null,
    }
    const res = await sb.from('hogar_payments').upsert(row, { onConflict: 'commitment_id,period' })
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Pagado')
  }
  const unmark = async () => {
    await sb.from('hogar_payments').delete().eq('id', payment!.id)
    closeModal(); bumpData(); toast('Desmarcado')
  }
  return (
    <FullScreen title={'Pago · ' + c.name} onClose={closeModal}>
      <p className="muted">{periodLabel(period)}{c.amount != null ? ' · estimado ' + clp(c.amount) : ''}</p>
      <form onSubmit={submit}>
        {parts && parts.map((k) => (
          <div key={k}>
            <label>{k} (CLP)</label>
            <input type="number" value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />
          </div>
        ))}
        {parts && partSum > 0
          ? <p className="muted">Total pagado: <b style={{ color: 'var(--ink)' }}>{clp(partSum)}</b></p>
          : <Field label={parts ? 'Total pagado (si no tienes el desglose)' : 'Monto pagado (CLP)'} name="amount" type="number" defaultValue={payment?.amount ?? c.amount} />}
        <Field label="Fecha de pago" name="paid_on" type="date" defaultValue={payment?.paid_on || todayISO()} />
        <Gap h={14} />
        <button className="btn block">{payment ? 'Guardar' : 'Marcar pagado'}</button>
        {payment && <><Gap h={8} /><button type="button" className="btn danger block" onClick={unmark}>Desmarcar (no pagado)</button></>}
      </form>
    </FullScreen>
  )
}

// ---------- GASTOS DE UN PRESUPUESTO EN EL MES ----------
export function BudgetSheet({ c, period, shares }: { c: Commitment; period: string; shares: Share[] }) {
  const { family, closeModal, openModal, bumpData, toast } = useApp()
  const [list, setList] = useState<Spend[] | null>(null)
  const load = async () => {
    const { data } = await sb.from('hogar_budget_spends').select('*').eq('commitment_id', c.id).eq('period', period).order('spent_on', { ascending: false })
    setList((data || []) as Spend[])
  }
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const form = e.target as HTMLFormElement
    const fd = new FormData(form)
    const amount = toInt(val(fd, 'amount'))
    if (!amount) { toast('Anota el monto'); return }
    const { error } = await sb.from('hogar_budget_spends').insert({
      family_id: family!.id, commitment_id: c.id, period, amount, spent_on: val(fd, 'spent_on') || todayISO(), note: orNull(val(fd, 'note')),
    })
    if (error) { toast('Error: ' + error.message); return }
    form.reset(); await load(); bumpData(); toast('Gasto anotado')
  }
  const remove = async (id: string) => {
    if (!confirm('¿Borrar este gasto?')) return
    await sb.from('hogar_budget_spends').delete().eq('id', id)
    await load(); bumpData()
  }
  const [cap, setCap] = useState<number | null>(c.amount)
  const saveCap = async (e: FormEvent) => {
    e.preventDefault()
    const v = val(new FormData(e.target as HTMLFormElement), 'cap')
    const amount = v === '' ? null : toInt(v)
    const { error } = await sb.from('hogar_commitments').update({ amount }).eq('id', c.id)
    if (error) { toast('Error: ' + error.message); return }
    setCap(amount); bumpData(); toast('Tope guardado')
  }
  const spent = (list || []).reduce((a, s) => a + s.amount, 0)
  const over = cap != null && spent > cap
  return (
    <FullScreen title={c.name} onClose={closeModal}>
      <div className="card">
        <div className="spread"><span className="muted">{periodLabel(period)}</span><span className="muted">{cap != null ? 'Tope ' + clp(cap) : 'Sin tope definido'}</span></div>
        <div className="big" style={{ color: over ? 'var(--rose)' : undefined }}>{clp(spent)}</div>
        {cap != null && <>
          <div className="progbar"><span style={{ width: Math.min(100, spent / Math.max(1, cap) * 100).toFixed(0) + '%', background: over ? 'var(--rose)' : undefined }} /></div>
          <div className="muted" style={{ marginTop: 6 }}>{over ? <>Se pasó por <b style={{ color: 'var(--rose)' }}>{clp(spent - cap)}</b></> : <>Queda <b style={{ color: 'var(--ink)' }}>{clp(cap - spent)}</b></>}</div>
        </>}
      </div>
      <form onSubmit={saveCap} className="card">
        <div className="spread" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div className="grow"><Field label="Tope mensual (CLP, vacío = sin tope)" name="cap" type="number" defaultValue={cap} /></div>
          <button className="btn sm sec">Guardar tope</button>
        </div>
      </form>
      <form onSubmit={add} className="card">
        <h3 style={{ marginTop: 0 }}>Anotar gasto</h3>
        <Field label="Monto (CLP)" name="amount" type="number" />
        <Field label="Fecha" name="spent_on" type="date" defaultValue={todayISO()} />
        <Field label="Detalle (opcional)" name="note" placeholder="Compra semanal, pedido…" />
        <Gap h={10} />
        <button className="btn block">Anotar</button>
      </form>
      {list === null ? null : list.length === 0 ? <div className="empty">Aún no hay gastos este mes.</div> : (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Gastos del mes</h3>
          {list.map((s) => (
            <div className="spread" key={s.id} style={{ padding: '6px 0' }}>
              <span>{fmtDate(s.spent_on)}{s.note ? ' · ' + s.note : ''}</span>
              <span><b>{clp(s.amount)}</b> <button className="iconbtn" aria-label="Borrar gasto" onClick={() => remove(s.id)}><Ic name="trash" style={{ width: 15, height: 15 }} /></button></span>
            </div>
          ))}
        </div>
      )}
      <button className="btn sec block" onClick={() => openModal(<CommitmentForm c={c} shares={shares} period={period} />)}>Editar presupuesto</button>
    </FullScreen>
  )
}

// ---------- PARTES DE CADA MIEMBRO ----------
export function SharesForm({ shares }: { shares: Share[] }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const [members, setMembers] = useState<Member[]>([])
  useEffect(() => {
    sb.from('family_members').select('*').eq('family_id', family!.id).then(({ data }) => setMembers((data || []) as Member[]))
  }, [family])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const rows = members.filter((m) => val(fd, 'n_' + m.id)).map((m) => {
      const fixed = val(fd, 'f_' + m.id)
      return {
        member_id: m.id, family_id: family!.id, display_name: val(fd, 'n_' + m.id),
        share: Math.min(1, Math.max(0, Number(val(fd, 's_' + m.id) || 0) / 100)),
        fixed_amount: fixed === '' ? null : toInt(fixed),
      }
    })
    const sum = rows.reduce((a, r) => a + r.share, 0)
    if (rows.length && Math.abs(sum - 1) > 0.001) { toast('Los porcentajes deben sumar 100'); return }
    const { error } = await sb.from('hogar_shares').upsert(rows)
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  return (
    <FullScreen title="Quién aporta y cuánto" onClose={closeModal}>
      <p className="muted">Cada miembro pone su parte: un monto fijo o un porcentaje del gasto. Lo que paga directo se descuenta. Para sumar a alguien, invítalo primero en Ajustes › Miembros.</p>
      <form onSubmit={submit}>
        {members.map((m) => {
          const s = shares.find((z) => z.member_id === m.id)
          return (
            <div className="card" key={m.id}>
              <div className="muted" style={{ fontSize: 13 }}>{m.email}{m.joined_at ? '' : ' · invitado'}</div>
              <Field label="Nombre a mostrar" name={'n_' + m.id} defaultValue={s?.display_name} placeholder="Déjalo vacío si no aporta" />
              <Field label="Porcentaje del gasto" name={'s_' + m.id} type="number" defaultValue={s ? Math.round(s.share * 100) : 50} />
              <Field label="Aporte fijo mensual (opcional, reemplaza el porcentaje)" name={'f_' + m.id} type="number" defaultValue={s?.fixed_amount} placeholder="Vacío = usar porcentaje" />
            </div>
          )
        })}
        <button className="btn block">Guardar</button>
      </form>
    </FullScreen>
  )
}

// ---------- DOCUMENTO ----------
export function DocForm({ d }: { d?: Doc }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const isNew = !d
  const x = d || ({} as Partial<Doc>)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const title = val(fd, 'title')
    const url = val(fd, 'url')
    if (!title) { toast('Falta el nombre'); return }
    if (url && !/^https:\/\//i.test(url)) { toast('El enlace debe empezar con https://'); return }
    const row = {
      family_id: family!.id, title, category: val(fd, 'category'), url: orNull(url),
      holder: orNull(val(fd, 'holder')), expires_on: orNull(val(fd, 'expires_on')), notes: orNull(val(fd, 'notes')),
    }
    const res = isNew ? await sb.from('hogar_documents').insert(row) : await sb.from('hogar_documents').update(row).eq('id', d!.id)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  const del = async () => {
    if (!confirm('¿Quitar "' + x.title + '"? El archivo en OneDrive no se toca.')) return
    await sb.from('hogar_documents').delete().eq('id', d!.id)
    closeModal(); bumpData(); toast('Quitado')
  }
  return (
    <FullScreen title={isNew ? 'Nuevo documento' : 'Editar documento'} onClose={closeModal}>
      <form onSubmit={submit}>
        <Field label="Nombre" name="title" defaultValue={x.title} placeholder="Seguro del auto, pasaporte…" />
        <SelectF label="Categoría" name="category" defaultValue={x.category || 'Otros'} options={DOC_CATEGORIES.map((k) => [k, k])} />
        <Field label="Enlace de OneDrive" name="url" defaultValue={x.url} placeholder="https://…" />
        <Field label="De quién" name="holder" defaultValue={x.holder} placeholder="Ambos, o el nombre de quien corresponda" />
        <Field label="Vence el" name="expires_on" type="date" defaultValue={x.expires_on} />
        <Area label="Notas" name="notes" defaultValue={x.notes} />
        <Gap h={14} />
        <button className="btn block">Guardar</button>
        {!isNew && <><Gap h={8} /><button type="button" className="btn danger block" onClick={del}>Quitar</button></>}
      </form>
    </FullScreen>
  )
}

// ---------- CUENTA / TARJETA ----------
export function AccountForm({ a, onSaved }: { a?: Account; onSaved?: () => void }) {
  const { family, user, closeModal, toast } = useApp()
  const isNew = !a
  const x = a || ({} as Partial<Account>)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const name = val(fd, 'name')
    if (!name) { toast('Falta el nombre'); return }
    const row = {
      family_id: family!.id, name, kind: val(fd, 'kind'), bank: orNull(val(fd, 'bank')),
      number_hint: orNull(val(fd, 'number_hint')), owner_user_id: val(fd, 'personal') === 'si' ? user!.id : null,
    }
    const res = isNew ? await sb.from('hogar_accounts').insert(row) : await sb.from('hogar_accounts').update(row).eq('id', a!.id)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); onSaved?.(); toast('Guardado')
  }
  return (
    <FullScreen title={isNew ? 'Nueva cuenta' : 'Editar cuenta'} onClose={closeModal}>
      <form onSubmit={submit}>
        <Field label="Nombre" name="name" defaultValue={x.name} placeholder="Cuenta familiar" />
        <SelectF label="Tipo" name="kind" defaultValue={x.kind || 'cuenta'} options={[['cuenta', 'Cuenta corriente'], ['tarjeta', 'Tarjeta de crédito']]} />
        <Field label="Banco" name="bank" defaultValue={x.bank} placeholder="Banco de Chile" />
        <Field label="Número de cuenta (para reconocer la cartola)" name="number_hint" defaultValue={x.number_hint} placeholder="00-000-00000-00" />
        <SelectF label="¿Quién la ve?" name="personal" defaultValue={x.owner_user_id ? 'si' : 'no'}
          options={[['no', 'Toda la familia (cuenta común)'], ['si', 'Solo yo (cuenta personal)']]} />
        <Gap h={14} />
        <button className="btn block">Guardar</button>
      </form>
    </FullScreen>
  )
}
