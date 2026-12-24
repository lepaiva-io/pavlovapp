// Pizarra familiar: tareas y recordatorios, únicos o periódicos (basura, contribuciones, revisión técnica…)
import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { REPEAT_LABEL } from '../../lib/hogar'
import type { Share, Task } from '../../lib/hogar'
import { daysFromToday, todayISO } from '../../lib/helpers'
import { TaskSheet, completeTask } from './Quick'
import { when } from './cuentaText'

const IDEAS: Partial<Task>[] = [
  { title: 'Sacar la basura', repeat: 'weekly' },
  { title: 'Llevar el reciclaje', repeat: 'monthly' },
  { title: 'Pagar contribuciones', repeat: 'quarterly' },
  { title: 'Revisión técnica del auto', repeat: 'yearly' },
  { title: 'Permiso de circulación', repeat: 'yearly' },
]

export default function Pizarra() {
  const { family, openModal, dataVersion, bumpData, toast } = useApp()
  const [list, setList] = useState<Task[] | null>(null)
  const [shares, setShares] = useState<Share[]>([])
  useEffect(() => {
    if (!family) return
    Promise.all([
      sb.from('hogar_tasks').select('*').eq('family_id', family.id).is('done_at', null).order('due_on', { nullsFirst: false }).order('created_at'),
      sb.from('hogar_shares').select('*').eq('family_id', family.id),
    ]).then(([t, s]) => { setList((t.data || []) as Task[]); setShares((s.data || []) as Share[]) })
  }, [family, dataVersion])

  if (list === null) return <Spinner />
  const groups: [string, Task[]][] = [
    ['Atrasadas', list.filter((t) => t.due_on && (daysFromToday(t.due_on) ?? 0) < 0)],
    ['Esta semana', list.filter((t) => t.due_on && (daysFromToday(t.due_on) ?? 0) >= 0 && (daysFromToday(t.due_on) ?? 0) <= 7)],
    ['Más adelante', list.filter((t) => t.due_on && (daysFromToday(t.due_on) ?? 0) > 7)],
    ['Sin fecha', list.filter((t) => !t.due_on)],
  ]
  const done = async (t: Task) => {
    const { error } = await completeTask(t)
    if (error) toast('Error: ' + error.message); else toast(t.repeat === 'none' ? 'Hecho' : 'Hecho · vuelve ' + REPEAT_LABEL[t.repeat].toLowerCase())
    bumpData()
  }
  const who = (id: string | null) => shares.find((s) => s.member_id === id)?.display_name

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="bell" /> Pizarra</h2>
      </div>
      {list.length === 0 && (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>Cosas de la casa por hacer y fechas del año que no hay que olvidar. Agrega con el botón + o parte con una idea:</p>
          <div className="chips wrapchips">
            {IDEAS.map((i) => <button key={i.title} className="chip" onClick={() => openModal(<TaskSheet t={i} shares={shares} />)}>{i.title}</button>)}
          </div>
        </div>
      )}
      {groups.map(([g, ts]) => ts.length > 0 && (
        <section className="hoy-sec" key={g}>
          <h3>{g}</h3>
          {ts.map((t) => (
            <div className="todo" key={t.id}>
              <button className="grow txtbtn" onClick={() => openModal(<TaskSheet t={t} shares={shares} />)}>
                <div className="t ellipsis">{t.title}</div>
                <div className="d">
                  {[t.due_on ? when(t.due_on) : null, t.repeat !== 'none' ? REPEAT_LABEL[t.repeat] : null, who(t.assignee_member_id)].filter(Boolean).join(' · ')}
                </div>
              </button>
              {t.last_done_on === todayISO()
                ? <span className="act done"><Ic name="check" /> Hecho hoy</span>
                : <button className="act" onClick={() => done(t)}><Ic name="check" /> Hecho</button>}
            </div>
          ))}
        </section>
      ))}
      {list.length > 0 && (
        <div className="chips wrapchips" style={{ marginTop: 12 }}>
          {IDEAS.filter((i) => !list.some((t) => t.title === i.title)).map((i) => <button key={i.title} className="chip" onClick={() => openModal(<TaskSheet t={i} shares={shares} />)}>+ {i.title}</button>)}
        </div>
      )}
    </div>
  )
}
