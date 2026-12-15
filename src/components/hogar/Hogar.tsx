import { useState } from 'react'
import { Ic } from '../../lib/icons'
import { MIN_PERIOD, periodOf, periodLabel, shiftPeriod } from '../../lib/hogar'
import Resumen from './Resumen'
import Pagos from './Pagos'
import Aportes from './Aportes'
import Docs from './Docs'

// 'mascota' lo dibuja Shell (sección Aurora). Cartolas (Movimientos) queda oculto por ahora.
export type HogarTab = 'resumen' | 'pagos' | 'aportes' | 'docs' | 'mascota'

export const HOGAR_NAV: { key: HogarTab; ic: string; label: string }[] = [
  { key: 'resumen', ic: 'home', label: 'Resumen' },
  { key: 'pagos', ic: 'checkcircle', label: 'Pagos' },
  { key: 'aportes', ic: 'users', label: 'Aportes' },
  { key: 'docs', ic: 'note', label: 'Docs' },
  { key: 'mascota', ic: 'paw', label: 'Mascota' },
]

export default function Hogar({ tab }: { tab: HogarTab }) {
  const [period, setPeriod] = useState(() => { const p = periodOf(); return p < MIN_PERIOD ? MIN_PERIOD : p })
  const monthBar = (tab === 'resumen' || tab === 'pagos' || tab === 'aportes') && (
    <div className="monthbar">
      <button className="iconbtn dark" aria-label="Mes anterior" disabled={period <= MIN_PERIOD} style={period <= MIN_PERIOD ? { opacity: .3 } : undefined}
        onClick={() => setPeriod(shiftPeriod(period, -1))}>
        <Ic name="chevron" style={{ transform: 'rotate(90deg)' }} />
      </button>
      <b>{periodLabel(period)}</b>
      <button className="iconbtn dark" aria-label="Mes siguiente" onClick={() => setPeriod(shiftPeriod(period, 1))}>
        <Ic name="chevron" style={{ transform: 'rotate(-90deg)' }} />
      </button>
    </div>
  )
  return (
    <>
      {monthBar}
      {tab === 'resumen' && <Resumen period={period} />}
      {tab === 'pagos' && <Pagos period={period} />}
      {tab === 'aportes' && <Aportes period={period} />}
      {tab === 'docs' && <Docs />}
    </>
  )
}
