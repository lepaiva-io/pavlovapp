// Metas de ahorro: objetivo, cuánto llevan y cuánto falta por mes
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { ModalShell, Gap } from '../ui'
import { clp, monthlyNeeded } from '../../lib/hogar'
import type { Goal, GoalMove } from '../../lib/hogar'
import { fmtDate, todayISO } from '../../lib/helpers'

const toInt = (s: string) => Number(String(s).replace(/[^\d]/g, '') || 0)
const money = (v: string) => (v ? '$' + toInt(v).toLocaleString('es-CL') : '')

export function MetasCard() {
  const { family, openModal, dataVersion } = useApp()
  const [goals, setGoals] = useState<Goal[] | null>(null)
  const [moves, setMoves] = useState<GoalMove[]>([])
  useEffect(() => {
    if (!family) return
    Promise.all([
      sb.from('hogar_goals').select('*').eq('family_id', family.id).eq('archived', false).order('created_at'),
      sb.from('hogar_goal_moves').select('*').eq('family_id', family.id).order('moved_on', { ascending: false }),
    ]).then(([g, m]) => { setGoals((g.data || []) as Goal[]); setMoves((m.data || []) as GoalMove[]) })
  }, [family, dataVersion])
  if (goals === null) return null
  const saved = (id: string) => moves.filter((m) => m.goal_id === id).reduce((a, m) => a + m.amount, 0)
  return (
    <section className="hoy-sec">
      <h3>Metas de ahorro</h3>
      {goals.length === 0 && (
        <button className="todo txtbtn" style={{ width: '100%' }} onClick={() => openModal(<GoalForm />)}>
          <div className="grow"><div className="t">Crear una meta</div><div className="d">Vacaciones, fondo de emergencia…</div></div>
          <span className="act sec"><Ic name="plus" /> Nueva</span>
        </button>
      )}
      {goals.map((g) => {
        const s = saved(g.id)
        const pct = Math.min(100, Math.max(0, s / g.target * 100))
        const per = monthlyNeeded(g, s)
        return (
          <button key={g.id} className="goal" onClick={() => openModal(<GoalSheet g={g} moves={moves.filter((m) => m.goal_id === g.id)} />)}>
            <div className="spread"><b className="ellipsis">{g.name}</b><span className="muted">{Math.round(pct)}%</span></div>
            <div className="progbar"><span style={{ width: pct + '%', background: pct >= 100 ? 'var(--ok)' : undefined }} /></div>
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              {clp(s)} de {clp(g.target)}{per ? ' · ' + clp(per) + ' al mes para llegar' : ''}{g.due_on ? ' · ' + fmtDate(g.due_on) : ''}
            </div>
          </button>
        )
      })}
      {goals.length > 0 && <button className="btn ghost block sm" onClick={() => openModal(<GoalForm />)}><Ic name="plus" /> Otra meta</button>}
    </section>
  )
}

function GoalSheet({ g, moves }: { g: Goal; moves: GoalMove[] }) {
  const { family, closeModal, openModal, bumpData, toast } = useApp()
  const [amount, setAmount] = useState('')
  const [out, setOut] = useState(false)
  const s = moves.reduce((a, m) => a + m.amount, 0)
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const v = toInt(amount)
    if (!v) { toast('Anota el monto'); return }
    const { error } = await sb.from('hogar_goal_moves').insert({ family_id: family!.id, goal_id: g.id, amount: out ? -v : v, moved_on: todayISO() })
    if (error) { toast('Error: ' + error.message); return }
    closeModal(); bumpData(); toast(out ? 'Retiro anotado' : 'Ahorro anotado')
  }
  return (
    <ModalShell title={g.name} onClose={closeModal}>
      <p className="muted" style={{ marginTop: 0 }}>Llevan {clp(s)} de {clp(g.target)}. Falta {clp(Math.max(0, g.target - s))}.</p>
      <form onSubmit={add}>
        <div className="seg3" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button type="button" className={!out ? 'on' : ''} onClick={() => setOut(false)}>Ahorré</button>
          <button type="button" className={out ? 'on' : ''} onClick={() => setOut(true)}>Saqué</button>
        </div>
        <input className="amount" inputMode="numeric" placeholder="$0" autoFocus value={money(amount)} onChange={(e) => setAmount(String(toInt(e.target.value) || ''))} />
        <Gap h={10} />
        <button className="btn block big-btn">Anotar</button>
      </form>
      {moves.length > 0 && (
        <div style={{ marginTop: 14 }}>
          {moves.slice(0, 10).map((m) => (
            <div className="txrow" key={m.id}><span className="grow">{fmtDate(m.moved_on)}</span><b className={m.amount > 0 ? 'pos' : ''}>{m.amount > 0 ? '+' : '−'}{clp(Math.abs(m.amount))}</b></div>
          ))}
        </div>
      )}
      <Gap h={10} />
      <button className="btn ghost block" onClick={() => openModal(<GoalForm g={g} />)}>Editar meta</button>
    </ModalShell>
  )
}

function GoalForm({ g }: { g?: Goal }) {
  const { family, closeModal, bumpData, toast } = useApp()
  const [name, setName] = useState(g?.name || '')
  const [target, setTarget] = useState(g ? String(g.target) : '')
  const [due, setDue] = useState(g?.due_on || '')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !toInt(target)) { toast('Falta el nombre o el monto'); return }
    const row = { family_id: family!.id, name: name.trim(), target: toInt(target), due_on: due || null }
    const res = g ? await sb.from('hogar_goals').update(row).eq('id', g.id) : await sb.from('hogar_goals').insert(row)
    if (res.error) { toast('Error: ' + res.error.message); return }
    closeModal(); bumpData(); toast('Guardada')
  }
  const archive = async () => {
    if (!confirm('¿Cerrar la meta "' + g!.name + '"? Se guarda el historial.')) return
    await sb.from('hogar_goals').update({ archived: true }).eq('id', g!.id)
    closeModal(); bumpData(); toast('Meta cerrada')
  }
  return (
    <ModalShell title={g ? 'Editar meta' : 'Nueva meta de ahorro'} onClose={closeModal}>
      <form onSubmit={submit}>
        <label>¿Para qué?</label>
        <input autoFocus={!g} value={name} onChange={(e) => setName(e.target.value)} placeholder="Vacaciones, fondo de emergencia…" />
        <label>¿Cuánto necesitan?</label>
        <input className="amount" inputMode="numeric" placeholder="$0" value={money(target)} onChange={(e) => setTarget(String(toInt(e.target.value) || ''))} />
        <label>¿Para cuándo? (opcional)</label>
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <Gap h={12} />
        <button className="btn block big-btn">Guardar</button>
        {g && <><Gap h={8} /><button type="button" className="btn ghost block" onClick={archive}>Cerrar meta</button></>}
      </form>
    </ModalShell>
  )
}
