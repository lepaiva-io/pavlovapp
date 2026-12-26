// Registro rápido (mobile first): marcar pagado en un toque, anotar un gasto, crear una tarea.
// Todo en hojas que suben desde abajo, con el mínimo de datos.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { ModalShell, Gap } from '../ui'
import { Ic } from '../../lib/icons'
import { REPEAT_LABEL, clp, cuentaInfo, dueDate, inMonth, monthName, nextDue, periodLabel, periodOf, shiftPeriod, suggestedAmount } from '../../lib/hogar'
import { useHogar } from './useHogar'
import { CommitmentForm } from './HogarForms'
import { GoalForm } from './Metas'
import { okToWrite, openPrevPeriod } from './Cierre'
import { cuentaText } from './cuentaText'
import type { Bill, Commitment, Payment, Repeat, Share, Task } from '../../lib/hogar'
import { daysFromToday, fmtDate, todayISO } from '../../lib/helpers'

const toInt = (s: string) => Number(String(s).replace(/[^\d]/g, '') || 0)

// Campo de monto grande, con teclado numérico y foco automático
function AmountInput({ value, onChange, label = 'Monto' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const shown = value ? '$' + toInt(value).toLocaleString('es-CL') : ''
  return (
    <>
      <label>{label}</label>
      <input ref={ref} className="amount" inputMode="numeric" placeholder="$0" value={shown}
        onChange={(e) => onChange(String(toInt(e.target.value) || ''))} />
    </>
  )
}

// ---------- PAGO ----------
export async function savePayment(familyId: string, c: Commitment, period: string, amount: number, breakdown: Record<string, number> | null = null) {
  return sb.from('hogar_payments').upsert({
    family_id: familyId, commitment_id: c.id, period, amount, paid_on: todayISO(), breakdown, confirmed: false,
  }, { onConflict: 'commitment_id,period' })
}

// Anota lo que se sabe de la boleta de un mes: llegó (monto y vencimiento) o no hay deuda
async function saveBill(familyId: string, c: Commitment, period: string, b: Pick<Bill, 'status' | 'amount' | 'due_on'>) {
  return sb.from('hogar_bills').upsert({ family_id: familyId, commitment_id: c.id, period, ...b }, { onConflict: 'commitment_id,period' })
}

// Llegó la boleta y aún no se paga: queda "por pagar" con su monto y vencimiento reales
function BillSheet({ c, period, bill }: { c: Commitment; period: string; bill?: Bill }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const [amount, setAmount] = useState(bill?.amount != null ? String(bill.amount) : '')
  const [due, setDue] = useState(bill?.due_on ?? dueDate(c, period))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!toInt(amount)) { toast('Anota el monto'); return }
    if (!(await okToWrite(family!.id, period))) return
    const { error } = await saveBill(family!.id, c, period, { status: 'por_pagar', amount: toInt(amount), due_on: due || null })
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast(c.name + ' por pagar · ' + clp(toInt(amount)))
  }
  return (
    <ModalShell title={c.name} onClose={closeModal}>
      <p className="muted" style={{ marginTop: 0 }}>Boleta de {periodLabel(period).toLowerCase()}</p>
      <form onSubmit={submit}>
        <AmountInput value={amount} onChange={setAmount} label="¿Cuánto hay que pagar?" />
        <label>¿Cuándo vence?</label>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Gap h={12} />
        <button className="btn block big-btn">Dejar por pagar</button>
      </form>
    </ModalShell>
  )
}

// Botones para decir en qué está una cuenta que no se ha pagado
function BillActions({ c, period, bill }: { c: Commitment; period: string; bill?: Bill }) {
  const { family, closeModal, openModal, bumpData, toast } = useApp()
  const free = async () => {
    if (!(await okToWrite(family!.id, period))) return
    const { error } = await saveBill(family!.id, c, period, { status: 'sin_deuda', amount: null, due_on: null })
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast(c.name + ' sin deuda · ' + monthName(period))
  }
  const clear = async () => {
    if (!(await okToWrite(family!.id, period))) return
    const { error } = await sb.from('hogar_bills').delete().eq('id', bill!.id)
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast('Borrado')
  }
  return (
    <div className="billacts">
      <div className="muted">¿Todavía no se paga?</div>
      <div className="row2">
        <button type="button" className="btn sec" onClick={() => openModal(<BillSheet c={c} period={period} bill={bill} />)}>{bill?.status === 'por_pagar' ? 'Editar boleta' : 'Llegó la boleta'}</button>
        {bill?.status !== 'sin_deuda' && <button type="button" className="btn sec" onClick={free}>Sin deuda este mes</button>}
        {bill?.status === 'sin_deuda' && <button type="button" className="btn sec" onClick={clear}>Quitar “sin deuda”</button>}
      </div>
      {bill?.status === 'por_pagar' && <button type="button" className="linkbtn" onClick={clear}>Borrar la boleta anotada</button>}
    </div>
  )
}

// Pide solo el monto (o el desglose si el compromiso lo tiene). Se abre cuando no hay monto sugerido.
// choices: si el mes anterior sigue abierto y esta cuenta no se pagó ahí, se pregunta de qué mes es el pago
export function PaySheet({ c, period, suggested, shares, choices, bill }: { c: Commitment; period: string; suggested: number | null; shares?: Share[]; choices?: string[]; bill?: Bill }) {
  const { family, closeModal, openModal, bumpData, toast } = useApp()
  const [per, setPer] = useState<string | null>(choices?.length ? null : period)
  const parts = c.parts?.length ? c.parts : null
  const [amount, setAmount] = useState(suggested ? String(suggested) : '')
  const [vals, setVals] = useState<Record<string, string>>({})
  const partSum = Object.values(vals).reduce((a, v) => a + toInt(v), 0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const total = parts && partSum ? partSum : toInt(amount)
    if (!total) { toast('Anota el monto'); return }
    if (!per) { toast('Elige de qué mes es el pago'); return }
    if (!(await okToWrite(family!.id, per))) return
    const bd = parts && partSum ? Object.fromEntries(Object.entries(vals).filter(([, v]) => toInt(v)).map(([k, v]) => [k, toInt(v)])) : null
    const { error } = await savePayment(family!.id, c, per, total, bd)
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast(c.name + ' pagado · ' + monthName(per))
  }
  return (
    <ModalShell title={c.name} onClose={closeModal}>
      {choices?.length ? (
        <>
          <label style={{ marginTop: 0 }}>¿De qué mes es este pago?</label>
          <div className="chips wrapchips">
            {choices.map((p) => <button type="button" key={p} className={'chip' + (per === p ? ' on' : '')} onClick={() => setPer(p)}>{periodLabel(p)}</button>)}
          </div>
          <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>Va al mes que cubre (en luz, agua, internet y autopistas: el mes de la boleta), no al día en que se pagó. {periodLabel(choices[0])} aún no está cerrado y esta cuenta no tiene pago ahí.</p>
        </>
      ) : <p className="muted" style={{ marginTop: 0 }}>{periodLabel(period)} · {cuentaText(cuentaInfo(c, period, false, bill))}</p>}
      <form onSubmit={submit}>
        {parts ? (
          <>
            {parts.map((k, i) => (
              <div key={k}>
                <label>{k}</label>
                <input className="amount" inputMode="numeric" placeholder="$0" autoFocus={i === 0}
                  value={vals[k] ? '$' + toInt(vals[k]).toLocaleString('es-CL') : ''}
                  onChange={(e) => setVals({ ...vals, [k]: String(toInt(e.target.value) || '') })} />
              </div>
            ))}
            <p className="muted">Total: <b style={{ color: 'var(--ink)' }}>{clp(partSum)}</b></p>
          </>
        ) : <AmountInput value={amount} onChange={setAmount} label="¿Cuánto se pagó?" />}
        <Gap h={12} />
        <button className="btn block big-btn"><Ic name="check" /> Marcar pagado</button>
      </form>
      {!choices?.length && <BillActions c={c} period={period} bill={bill} />}
      <div className="spread" style={{ marginTop: 6 }}>
        <button type="button" className="linkbtn" onClick={() => openModal(<CommitmentForm c={c} shares={shares || []} />)}>Editar esta cuenta</button>
        <button type="button" className="linkbtn" style={{ color: 'var(--muted)' }} onClick={async () => {
          if (!confirm('¿Dejar de mostrar "' + c.name + '"? Queda guardada como inactiva y se puede reactivar desde Editar.')) return
          const { error } = await sb.from('hogar_commitments').update({ active: false }).eq('id', c.id)
          if (error) { toast('Error: ' + error.message); return }
          closeModal(); bumpData(); toast(c.name + ' ya no se muestra')
        }}>Ya no pagamos esto</button>
      </div>
    </ModalShell>
  )
}

// Un toque: si hay monto sugerido se marca directo; si no, se pide solo el monto
export function usePay() {
  const { family, openModal, bumpData, toast } = useApp()
  // Un toque solo si el monto es fijo; si varía, se pide el monto (con el último como sugerencia)
  return async (c: Commitment, period: string, suggested: number | null, shares?: Share[], bill?: Bill) => {
    // Pago en el mes actual con el mes anterior abierto y esta cuenta sin pagar ahí: preguntar de qué mes es
    if (period === periodOf()) {
      const before = shiftPeriod(period, -1)
      const { data } = await sb.from('hogar_payments').select('amount,paid_on').eq('commitment_id', c.id).eq('period', before).limit(1)
      const last = (data || [])[0] as { amount: number; paid_on: string } | undefined
      // Si el mes anterior no le tocaba (p. ej. contribuciones), tampoco hay duda
      const prev = inMonth(c, before) ? await openPrevPeriod(family!.id) : null
      // Si el mes anterior quedó "sin deuda", no hay duda de qué mes es
      const free = prev && !last
        ? ((await sb.from('hogar_bills').select('id').eq('commitment_id', c.id).eq('period', prev).eq('status', 'sin_deuda').limit(1)).data || []).length > 0
        : false
      if (prev && !last && !free) { openModal(<PaySheet c={c} period={period} suggested={suggested} shares={shares} choices={[prev, period]} />); return }
      // ¿Doble registro? El mes anterior ya tiene un pago igual hecho hace pocos días (p. ej. gastos comunes)
      if (last && suggested != null && last.amount === suggested && (daysFromToday(last.paid_on) ?? -99) >= -20
        && !confirm(periodLabel(before) + ' ya tiene un pago de ' + c.name + ' por ' + clp(last.amount) + ' hecho el ' + fmtDate(last.paid_on)
          + '.\n\n¿Este es otro pago, de ' + monthName(period) + '?')) return
    }
    if (suggested == null || (c.amount == null && bill?.amount == null) || c.parts?.length) { openModal(<PaySheet c={c} period={period} suggested={suggested} shares={shares} bill={bill} />); return }
    if (!(await okToWrite(family!.id, period))) return
    const { error } = await savePayment(family!.id, c, period, suggested)
    if (error) { toast('Error: ' + error.message); return }
    bumpData(); toast(c.name + ' pagado · ' + clp(suggested))
  }
}

// Detalle de un pago ya marcado: corregir el monto o desmarcar
export function PaidSheet({ c, p }: { c: Commitment; p: Payment }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const [amount, setAmount] = useState(String(p.amount))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!(await okToWrite(family!.id, p.period))) return
    const { error } = await sb.from('hogar_payments').update({ amount: toInt(amount) }).eq('id', p.id)
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  const unmark = async () => {
    if (!(await okToWrite(family!.id, p.period))) return
    await sb.from('hogar_payments').delete().eq('id', p.id)
    closeModal(); bumpData(); toast('Desmarcado')
  }
  return (
    <ModalShell title={c.name} onClose={closeModal}>
      <p className="muted" style={{ marginTop: 0 }}>
        {periodLabel(p.period)} · pagado el {fmtDate(p.paid_on)} · {p.confirmed ? 'conciliado con la cartola' : 'por conciliar con la cartola'}
        {p.breakdown ? ' · ' + Object.entries(p.breakdown).map(([k, v]) => k + ' ' + clp(v)).join(' · ') : ''}
      </p>
      <form onSubmit={save}>
        <AmountInput value={amount} onChange={setAmount} />
        <Gap h={12} />
        <button className="btn block">Guardar</button>
        <Gap h={8} />
        <button type="button" className="btn ghost block" onClick={unmark}>No estaba pagado (desmarcar)</button>
      </form>
    </ModalShell>
  )
}

// ---------- GASTO ----------
// Achica la foto (lado mayor 1600 px, JPEG) para que suba rápido con datos móviles
async function shrinkImage(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f)
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const cv = document.createElement('canvas')
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k)
    cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height)
    return await new Promise((ok) => cv.toBlob((b) => ok(b || f), 'image/jpeg', 0.8))
  } catch { return f }
}
export function SpendSheet({ cats, defaultCat }: { cats: Commitment[]; defaultCat?: string }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState(defaultCat || cats[0]?.id || '')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false)
  const preview = useMemo(() => photo ? URL.createObjectURL(photo) : null, [photo])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!toInt(amount)) { toast('Anota el monto'); return }
    if (!cat) { toast('Elige en qué fue'); return }
    setBusy(true)
    let receipt_path: string | null = null
    if (photo) {
      receipt_path = family!.id + '/' + crypto.randomUUID() + '.jpg'
      const up = await sb.storage.from('boletas').upload(receipt_path, photo, { contentType: 'image/jpeg' })
      if (up.error) { setBusy(false); toast('No se pudo subir la foto: ' + up.error.message); return }
    }
    const { error } = await sb.from('hogar_budget_spends').insert({
      family_id: family!.id, commitment_id: cat, period: periodOf(), amount: toInt(amount), spent_on: todayISO(), note: note.trim() || null,
      ...(receipt_path ? { receipt_path } : {}),
    })
    setBusy(false)
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast('Gasto anotado')
  }
  return (
    <ModalShell title="Anotar gasto" onClose={closeModal}>
      <form onSubmit={submit}>
        <AmountInput value={amount} onChange={setAmount} />
        <label>¿En qué?</label>
        <div className="chips wrapchips">
          {cats.map((c) => <button type="button" key={c.id} className={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>{c.name.split(' (')[0]}</button>)}
        </div>
        <label>Detalle (opcional)</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Compra de la semana…" />
        <label>Foto de la boleta (opcional)</label>
        <div className="receipt-prev">
          {preview && <img src={preview} alt="Boleta" />}
          <label className="btn sec sm" style={{ margin: 0, cursor: 'pointer' }}>
            <input type="file" accept="image/*" capture="environment" style={{ display: 'none' }}
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhoto(await shrinkImage(f)) }} />
            {photo ? 'Cambiar foto' : 'Sacar foto'}
          </label>
          {photo && <button type="button" className="linkbtn" onClick={() => setPhoto(null)}>Quitar</button>}
        </div>
        <p className="muted" style={{ fontSize: 13 }}>Se guarda con la fecha y hora de ahora y quién lo anotó.</p>
        <button className="btn block big-btn" disabled={busy}><Ic name="plus" /> {busy ? 'Guardando…' : 'Anotar'}</button>
      </form>
    </ModalShell>
  )
}

// ---------- TAREA / RECORDATORIO ----------
export function TaskSheet({ t, shares }: { t?: Partial<Task>; shares: Share[] }) {
  const isEdit = !!t?.id
  const { family, closeModal, bumpData, toast } = useApp()
  const [title, setTitle] = useState(t?.title || '')
  const [due, setDue] = useState(t?.due_on || '')
  const [repeat, setRepeat] = useState<Repeat>(t?.repeat || 'none')
  const [who, setWho] = useState(t?.assignee_member_id || '')
  const [notes, setNotes] = useState(t?.notes || '')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) { toast('¿Qué hay que hacer?'); return }
    // una tarea que se repite sin fecha parte hoy
    const dueOn = due || (repeat !== 'none' ? todayISO() : null)
    const row = { family_id: family!.id, title: title.trim(), due_on: dueOn, repeat, assignee_member_id: who || null, notes: notes.trim() || null }
    const res = isEdit ? await sb.from('hogar_tasks').update(row).eq('id', t!.id!) : await sb.from('hogar_tasks').insert(row)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Guardado')
  }
  const del = async () => {
    if (!confirm('¿Borrar "' + t!.title + '"?')) return
    await sb.from('hogar_tasks').delete().eq('id', t!.id!)
    closeModal(); bumpData(); toast('Borrada')
  }
  return (
    <ModalShell title={isEdit ? 'Editar' : 'Nueva tarea o recordatorio'} onClose={closeModal}>
      <form onSubmit={submit}>
        <label>¿Qué hay que hacer?</label>
        <input autoFocus={!isEdit} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sacar la basura, pagar contribuciones…" />
        <label>¿Cuándo?</label>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        {repeat !== 'none' && !due && <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>Sin fecha, parte hoy.</p>}
        <label>¿Se repite?</label>
        <div className="chips wrapchips">
          {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => <button type="button" key={r} className={'chip' + (repeat === r ? ' on' : '')} onClick={() => setRepeat(r)}>{REPEAT_LABEL[r]}</button>)}
        </div>
        <label>¿Quién?</label>
        <div className="chips wrapchips">
          <button type="button" className={'chip' + (!who ? ' on' : '')} onClick={() => setWho('')}>Cualquiera</button>
          {shares.map((s) => <button type="button" key={s.member_id} className={'chip' + (who === s.member_id ? ' on' : '')} onClick={() => setWho(s.member_id)}>{s.display_name}</button>)}
        </div>
        <label>Nota (opcional)</label>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Gap h={12} />
        <button className="btn block big-btn">Guardar</button>
        {isEdit && <><Gap h={8} /><button type="button" className="btn ghost block" onClick={del}>Borrar</button></>}
      </form>
    </ModalShell>
  )
}

// Marca hecha una tarea: las únicas se cierran; las periódicas saltan a la próxima fecha
export async function completeTask(t: Task) {
  if (t.last_done_on === todayISO()) return { error: { message: 'Ya se marcó hoy' } }
  if (t.repeat === 'none' || !t.due_on) return sb.from('hogar_tasks').update({ done_at: new Date().toISOString() }).eq('id', t.id)
  let next = nextDue(t.due_on, t.repeat)
  const today = todayISO()
  while (next <= today) next = nextDue(next, t.repeat)
  return sb.from('hogar_tasks').update({ due_on: next, last_done_on: today }).eq('id', t.id)
}

// ---------- MENÚ DEL BOTÓN + ----------
export function QuickMenu({ onGasto, onPago, onMeta, onTarea }: { onGasto: () => void; onPago: () => void; onMeta: () => void; onTarea: () => void }) {
  const { closeModal } = useApp()
  const Opt = ({ ic, t, d, on }: { ic: string; t: string; d: string; on: () => void }) => (
    <button className="quickopt" onClick={on}><span className="qo-ic"><Ic name={ic} /></span><span><b>{t}</b><br /><span className="muted">{d}</span></span></button>
  )
  return (
    <ModalShell title="¿Qué quieres anotar?" onClose={closeModal}>
      <Gap h={6} />
      <Opt ic="plus" t="Un gasto" d="Súper, Rappi, mascota…" on={onGasto} />
      <Opt ic="checkcircle" t="Un pago" d="Marcar una cuenta como pagada" on={onPago} />
      <Opt ic="target" t="Una meta de ahorro" d="Vacaciones, fondo de emergencia…" on={onMeta} />
      <Opt ic="bell" t="Algo para la pizarra" d="Tarea o recordatorio: basura, contribuciones…" on={onTarea} />
    </ModalShell>
  )
}

// ---------- APORTE ----------
// Marca (o desmarca) el aporte del mes de un miembro. Lo que paga directo "junto con su aporte"
// (p. ej. el crédito del auto) sigue el mismo estado.
export async function toggleContribution(familyId: string, period: string, memberId: string, amount: number,
  existingId: string | null, linked: Commitment[]): Promise<string | null> {
  const res = existingId
    ? await sb.from('hogar_contributions').delete().eq('id', existingId)
    : await sb.from('hogar_contributions').insert({ family_id: familyId, member_id: memberId, period, amount, transferred_on: todayISO() })
  if (res.error) return res.error.message
  if (linked.length) {
    const ids = linked.map((c) => c.id)
    const r2 = existingId
      ? await sb.from('hogar_payments').delete().eq('period', period).in('commitment_id', ids)
      : await sb.from('hogar_payments').upsert(linked.filter((c) => c.amount != null).map((c) => ({
        family_id: familyId, commitment_id: c.id, period, amount: c.amount!, paid_on: todayISO(),
      })), { onConflict: 'commitment_id,period', ignoreDuplicates: true })
    if (r2.error) return 'Aporte guardado, pero no se pudo marcar ' + linked.map((c) => c.name).join(', ')
  }
  return null
}

// ---------- BOTÓN + (siempre a mano) ----------
// La hoja carga sus datos solo al abrirse.
function FabSheet() {
  const { openModal, closeModal } = useApp()
  const period = periodOf()
  const h = useHogar(period)
  const pay = usePay()
  const [step, setStep] = useState<'menu' | 'pago'>('menu')
  if (h.loading) return <ModalShell title="¿Qué quieres anotar?" onClose={closeModal}><div className="spin" /></ModalShell>
  const cats = h.commitments.filter((c) => c.kind === 'presupuesto' && c.active)
  if (step === 'menu') return (
    <QuickMenu
      onGasto={() => openModal(<SpendSheet cats={cats} />)}
      onPago={() => setStep('pago')}
      onMeta={() => openModal(<GoalForm />)}
      onTarea={() => openModal(<TaskSheet shares={h.shares} />)} />
  )
  const paid = new Set(h.payments.map((p) => p.commitment_id))
  const unpaid = h.commitments.filter((c) => c.kind === 'compromiso' && c.active && !paid.has(c.id) && !c.paid_with_contribution && h.bills.get(c.id)?.status !== 'sin_deuda')
  return (
    <ModalShell title="¿Qué se pagó?" onClose={closeModal}>
      {unpaid.length === 0 ? <div className="empty">Todo pagado este mes.</div> : unpaid.map((c) => {
        const bill = h.bills.get(c.id)
        const sug = suggestedAmount(c, h.lastPaid, bill)
        const oneTap = sug != null && (c.amount != null || bill?.amount != null) && !c.parts?.length
        return (
          <div className="todo" key={c.id}>
            <div className="grow"><div className="t ellipsis">{c.name}</div><div className="d">{sug != null ? (bill?.amount != null ? '' : '≈ ') + clp(sug) : 'Monto por anotar'}</div></div>
            <button className="act" onClick={async () => { if (oneTap) closeModal(); await pay(c, period, sug, h.shares, bill) }}><Ic name="check" /> Pagado</button>
          </div>
        )
      })}
    </ModalShell>
  )
}

export function Fab() {
  const { openModal } = useApp()
  return <button className="fab" aria-label="Anotar" onClick={() => openModal(<FabSheet />)}><Ic name="plus" /></button>
}
