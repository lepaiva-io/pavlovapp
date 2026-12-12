import { useState } from 'react'
import { Ic } from '../../lib/icons'
import { periodOf, periodLabel, shiftPeriod } from '../../lib/hogar'
import Resumen from './Resumen'
import Pagos from './Pagos'
import Aportes from './Aportes'
import Docs from './Docs'
import Movimientos from './Movimientos'

export type HogarTab = 'resumen' | 'pagos' | 'aportes' | 'docs' | 'movs'

export const HOGAR_NAV: { key: HogarTab; ic: string; label: string }[] = [
  { key: 'resumen', ic: 'home', label: 'Resumen' },
  { key: 'pagos', ic: 'checkcircle', label: 'Pagos' },
  { key: 'aportes', ic: 'users', label: 'Aportes' },
  { key: 'docs', ic: 'note', label: 'Docs' },
  { key: 'movs', ic: 'upload', label: 'Cartolas' },
]

export default function Hogar({ tab }: { tab: HogarTab }) {
  const [period, setPeriod] = useState(periodOf())
  const monthBar = (tab === 'resumen' || tab === 'pagos' || tab === 'aportes') && (
    <div className="monthbar">
      <button className="iconbtn dark" aria-label="Mes anterior" onClick={() => setPeriod(shiftPeriod(period, -1))}>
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
      {tab === 'movs' && <Movimientos />}
    </>
  )
}
