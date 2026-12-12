import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { DOC_CATEGORIES } from '../../lib/hogar'
import type { Doc } from '../../lib/hogar'
import { daysFromToday, fmtDate } from '../../lib/helpers'
import { DocForm } from './HogarForms'

export default function Docs() {
  const { family, openModal, dataVersion } = useApp()
  const [list, setList] = useState<Doc[] | null>(null)
  useEffect(() => {
    if (!family) return
    sb.from('hogar_documents').select('*').eq('family_id', family.id).order('title')
      .then(({ data }) => setList((data || []) as Doc[]))
  }, [family, dataVersion])

  if (list === null) return <Spinner />
  const groups = DOC_CATEGORIES.map((k) => [k, list.filter((d) => d.category === k)] as const).filter(([, v]) => v.length)
  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="note" /> Documentos</h2>
        <button className="btn sm" onClick={() => openModal(<DocForm />)}><Ic name="plus" /> Agregar</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Los archivos viven en la carpeta OneDrive familiar. Aquí va solo el enlace y la fecha de vencimiento.</p>
      {list.length === 0 && <div className="empty">Agrega seguros, hipotecario, papeles del auto, pasaportes…</div>}
      {groups.map(([k, docs]) => (
        <div className="card" key={k}>
          <div className="grouplbl">{k}</div>
          {docs.map((d) => {
            const n = daysFromToday(d.expires_on)
            return (
              <div className="docrow" key={d.id}>
                <button className="payinfo" onClick={() => openModal(<DocForm d={d} />)}>
                  <span className="t">{d.title}</span>
                  <span className="d">{[d.holder, d.expires_on ? 'vence ' + fmtDate(d.expires_on) : null].filter(Boolean).join(' · ') || 'Sin vencimiento'}</span>
                </button>
                {n != null && n <= 60 && <span className={'pill ' + (n < 0 ? 'rose' : 'warn')}>{n < 0 ? 'Vencido' : n + ' días'}</span>}
                {d.url && <a className="btn sm sec" href={d.url} target="_blank" rel="noopener noreferrer">Abrir</a>}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
