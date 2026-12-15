import { useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { DOC_CATEGORIES } from '../../lib/hogar'
import type { Doc } from '../../lib/hogar'
import { daysFromToday, fmtDate } from '../../lib/helpers'
import { DocForm } from './HogarForms'

// Expediente familiar: una sección por carpeta; tocar un documento lo abre en OneDrive (vista previa)
export default function Docs() {
  const { family, openModal, dataVersion } = useApp()
  const [list, setList] = useState<Doc[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    if (!family) return
    sb.from('hogar_documents').select('*').eq('family_id', family.id).order('title')
      .then(({ data }) => setList((data || []) as Doc[]))
  }, [family, dataVersion])

  if (list === null) return <Spinner />
  const term = q.trim().toLowerCase()
  const shown = term ? list.filter((d) => (d.title + ' ' + (d.notes || '') + ' ' + (d.holder || '')).toLowerCase().includes(term)) : list
  const cats = [...DOC_CATEGORIES, ...new Set(list.map((d) => d.category).filter((k) => !DOC_CATEGORIES.includes(k)))]
  const alerts = list.filter((d) => (daysFromToday(d.expires_on) ?? 999) <= 60)

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="note" /> Expediente</h2>
        <button className="btn sm" onClick={() => openModal(<DocForm />)}><Ic name="plus" /> Agregar</button>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>Los archivos están en la carpeta “Documentos Familiares” de OneDrive. Toca uno para verlo.</p>
      {alerts.length > 0 && (
        <div className="alert-row over"><b>Por vencer o vencidos:</b>&nbsp;{alerts.map((d) => d.title).join(', ')}</div>
      )}
      <input type="search" placeholder="Buscar documento…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      {cats.map((k) => {
        const docs = shown.filter((d) => d.category === k)
        if (term && !docs.length) return null
        if (k === 'Otros' && !docs.length) return null
        const isOpen = !!term || open === k
        return (
          <div className="card folder" key={k}>
            <button className="folderhead" onClick={() => setOpen(isOpen && !term ? null : k)} aria-expanded={isOpen}>
              <span className="t">{k}</span>
              <span className="muted">{docs.length ? docs.length + (docs.length === 1 ? ' documento' : ' documentos') : 'vacía'}</span>
              <Ic name="chevron" style={{ transform: isOpen ? 'rotate(180deg)' : undefined, width: 16, height: 16 }} />
            </button>
            {isOpen && (docs.length === 0 ? <div className="muted" style={{ padding: '8px 0 2px' }}>Aún no hay documentos aquí.</div> : docs.map((d) => {
              const n = daysFromToday(d.expires_on)
              const sub = [d.holder, d.expires_on ? 'vence ' + fmtDate(d.expires_on) : null, d.notes].filter(Boolean).join(' · ')
              return (
                <div className="docrow" key={d.id}>
                  {d.url
                    ? <a className="payinfo" href={d.url} target="_blank" rel="noopener noreferrer"><span className="t">{d.title}</span>{sub && <span className="d">{sub}</span>}</a>
                    : <button className="payinfo" onClick={() => openModal(<DocForm d={d} />)}><span className="t">{d.title}</span><span className="d">Sin enlace</span></button>}
                  {n != null && n <= 60 && <span className={'pill ' + (n < 0 ? 'rose' : 'warn')}>{n < 0 ? 'Vencido' : n + ' días'}</span>}
                  <button className="iconbtn" aria-label={'Editar ' + d.title} onClick={() => openModal(<DocForm d={d} />)}><Ic name="pencil" style={{ width: 15, height: 15 }} /></button>
                </div>
              )
            }))}
          </div>
        )
      })}
    </div>
  )
}
