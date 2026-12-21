import { useState } from 'react'
import { Ic } from '../../lib/icons'
import { MIN_PERIOD, periodOf, periodLabel, shiftPeriod } from '../../lib/hogar'
import Hoy from './Hoy'
import Mes from './Mes'
import Pizarra from './Pizarra'
import Docs from './Docs'
import { MonthBadge } from './Cierre'

// 'mascota' lo dibuja Shell (sección Aurora). Cartolas (Movimientos) queda oculto hasta la fase 3.
export type HogarTab = 'hoy' | 'mes' | 'pizarra' | 'docs' | 'mascota'

export const HOGAR_NAV: { key: HogarTab; ic: string; label: string }[] = [
  { key: 'hoy', ic: 'home', label: 'Hoy' },
  { key: 'mes', ic: 'calendar', label: 'Mes' },
  { key: 'pizarra', ic: 'bell', label: 'Pizarra' },
  { key: 'docs', ic: 'note', label: 'Docs' },
  // Aurora (mascotas) oculta por pedido de Esteban (20/12) mientras se decide qué dejar:
  // { key: 'mascota', ic: 'paw', label: 'Aurora' },
]

export default function Hogar({ tab, setTab }: { tab: HogarTab; setTab: (t: HogarTab) => void }) {
  const [period, setPeriod] = useState(() => { const p = periodOf(); return p < MIN_PERIOD ? MIN_PERIOD : p })
  return (
    <>
      {tab === 'mes' && (
        <div className="monthbar">
          <button className="iconbtn dark" aria-label="Mes anterior" disabled={period <= MIN_PERIOD} style={period <= MIN_PERIOD ? { opacity: .3 } : undefined}
            onClick={() => setPeriod(shiftPeriod(period, -1))}>
            <Ic name="chevron" style={{ transform: 'rotate(90deg)' }} />
          </button>
          <div className="monthlbl"><b>{periodLabel(period)}</b><MonthBadge period={period} /></div>
          <button className="iconbtn dark" aria-label="Mes siguiente" onClick={() => setPeriod(shiftPeriod(period, 1))}>
            <Ic name="chevron" style={{ transform: 'rotate(-90deg)' }} />
          </button>
        </div>
      )}
      {tab === 'hoy' && <Hoy goMes={(p?: string) => { if (p) setPeriod(p); else setPeriod(periodOf()); setTab('mes') }} />}
      {tab === 'mes' && <Mes period={period} />}
      {tab === 'pizarra' && <Pizarra />}
      {tab === 'docs' && <Docs />}
    </>
  )
}
