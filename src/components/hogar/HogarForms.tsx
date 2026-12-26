import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { FullScreen, Field, Area, SelectF, Gap } from '../ui'
import { CATEGORIES, CUOTAS_ANUALES, MESES_CORTOS, DEFAULT_BILL_TERM, DEFAULT_DUE_DAY, DOC_CATEGORIES } from '../../lib/hogar'
import type { Account, Commitment, CommitmentKind, Doc, Share } from '../../lib/hogar'
import type { Member } from '../../lib/types'

const val = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const orNull = (s: string) => (s === '' ? null : s)
const toInt = (s: string) => Number(s.replace(/[^\d-]/g, '') || 0)

// Gastos comunes y tarjetas de un mes suelen cobrarse el mes siguiente
const NEXT_OPTS: [string, string][] = [['no', 'El mismo mes que cubre'], ['si', 'El mes siguiente']]

// ---------- COMPROMISO / PRESUPUESTO ----------
export function CommitmentForm({ c, shares, kind: kind0 }: { c?: Commitment; shares: Share[]; kind?: CommitmentKind }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const isNew = !c
  const x = c || ({} as Partial<Commitment>)
  const kind: CommitmentKind = x.kind || kind0 || 'compromiso'
  const [payer, setPayer] = useState(x.payer_member_id || '')
  const [months, setMonths] = useState<number[] | null>(x.months?.length ? x.months : null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const fd = new FormData(e.target as HTMLFormElement)
    const name = val(fd, 'name')
    if (!name) { toast('Falta el nombre'); return }
    if (months && !months.length) { toast('Elige en qué meses se paga'); return }
    const dd = val(fd, 'due_day')
    const amt = val(fd, 'amount')
    const isC = kind === 'compromiso'
    const row = {
      family_id: family!.id, name, kind, category: val(fd, 'category'), amount: !isC ? x.amount ?? null : amt === '' ? null : toInt(amt),
      payer_member_id: isC ? orNull(payer) : null, payment_method: orNull(val(fd, 'payment_method')),
      due_day: isC && dd ? Number(dd) : null, notes: orNull(val(fd, 'notes')), active: val(fd, 'active') !== 'false',
      bill_day: isC && val(fd, 'bill_day') ? Number(val(fd, 'bill_day')) : null,
      bill_next_month: isC && val(fd, 'bill_next') === 'si', due_next_month: isC && val(fd, 'due_next') === 'si',
      paid_with_contribution: isC && !!payer && val(fd, 'pwc') === 'si',
      months: isC && months && months.length < 12 ? months : null,
      parts: isC && val(fd, 'parts') ? val(fd, 'parts').split(',').map((z) => z.trim()).filter(Boolean) : null,
    }
    const res = isNew ? await sb.from('hogar_commitments').insert(row) : await sb.from('hogar_commitments').update(row).eq('id', c!.id)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  const del = async () => {
    // Con historial no se borra: se desactiva, para no perder lo ya pagado o anotado
    const [p, g] = await Promise.all([
      sb.from('hogar_payments').select('id', { count: 'exact', head: true }).eq('commitment_id', c!.id),
      sb.from('hogar_budget_spends').select('id', { count: 'exact', head: true }).eq('commitment_id', c!.id),
    ])
    if ((p.count || 0) + (g.count || 0) > 0) {
      if (!confirm('"' + x.name + '" tiene historial. ¿Desactivarlo? (el historial se conserva)')) return
      await sb.from('hogar_commitments').update({ active: false }).eq('id', c!.id)
      closeModal(); bumpData(); toast('Desactivado'); return
    }
    if (!confirm('¿Eliminar "' + x.name + '"?')) return
    await sb.from('hogar_commitments').delete().eq('id', c!.id)
    closeModal(); bumpData(); toast('Eliminado')
  }
  const isC = kind === 'compromiso'
  return (
    <FullScreen title={isNew ? (isC ? 'Nueva cuenta a pagar' : 'Nuevo tipo de gasto') : x.name || 'Editar'} onClose={closeModal}>
      <form onSubmit={submit}>
        <Field label="Nombre" name="name" defaultValue={x.name} placeholder={isC ? 'Dividendo, gastos comunes…' : 'Supermercado, Rappi…'} />
        <SelectF label="Categoría" name="category" defaultValue={x.category || 'Otros'} options={CATEGORIES.map((k) => [k, k])} />
        {isC && <Field label="Monto habitual (vacío si varía; se usa el último pagado)" name="amount" type="number" defaultValue={x.amount} />}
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
        {isC && <Field label="Medio de pago" name="payment_method" defaultValue={x.payment_method} placeholder="PAC, tarjeta familiar, transferencia…" />}
        {isC && (
          <>
            <label>¿Cada cuánto se paga?</label>
            <select value={months ? 'si' : 'no'} onChange={(e) => setMonths(e.target.value === 'si' ? CUOTAS_ANUALES : null)}>
              <option value="no">Todos los meses</option>
              <option value="si">Solo algunos meses (contribuciones, permiso…)</option>
            </select>
            {months && (
              <div className="chips wrapchips" style={{ marginTop: 8 }}>
                {MESES_CORTOS.map((m, i) => (
                  <button type="button" key={m} aria-pressed={months.includes(i + 1)} className={'chip' + (months.includes(i + 1) ? ' on' : '')}
                    onClick={() => setMonths(months.includes(i + 1) ? months.filter((z) => z !== i + 1) : [...months, i + 1].sort((a, b) => a - b))}>{m}</button>
                ))}
              </div>
            )}
            <Field label="Día en que suele llegar la boleta (vacío = no hay que esperarla)" name="bill_day" type="number" defaultValue={x.bill_day} />
            <SelectF label="¿En qué mes llega?" name="bill_next" defaultValue={x.bill_next_month ? 'si' : 'no'} options={NEXT_OPTS} />
            <Field label={'Día de vencimiento (vacío = ' + DEFAULT_BILL_TERM + ' días después de la boleta, o día ' + DEFAULT_DUE_DAY + ')'} name="due_day" type="number" defaultValue={x.due_day} />
            <SelectF label="¿En qué mes vence?" name="due_next" defaultValue={x.due_next_month ? 'si' : 'no'} options={NEXT_OPTS} />
          </>
        )}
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
      <p className="muted">Cada miembro pone su parte: un monto fijo o un porcentaje del gasto. Lo que paga directo se descuenta. Para sumar a alguien, invítalo primero en Ajustes › Familia.</p>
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
