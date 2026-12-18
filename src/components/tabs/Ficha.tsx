import { useState } from 'react'
import { Ic } from '../../lib/icons'
import General from './General'
import Medico from './Medico'
import Alertas from './Alertas'
import Contactos from './Contactos'

type Sub = 'general' | 'medico' | 'alertas' | 'contactos'

export default function Ficha() {
  const [sub, setSub] = useState<Sub>('general')
  return (
    <div>
      <div className="sect-title"><h2><Ic name="paw" /> Ficha</h2></div>
      <div className="subtabs">
        <button className={sub === 'general' ? 'on' : ''} onClick={() => setSub('general')}>General</button>
        <button className={sub === 'medico' ? 'on' : ''} onClick={() => setSub('medico')}>Médico</button>
        <button className={sub === 'alertas' ? 'on' : ''} onClick={() => setSub('alertas')}>Avisos</button>
        <button className={sub === 'contactos' ? 'on' : ''} onClick={() => setSub('contactos')}>Contactos</button>
      </div>
      {sub === 'general' && <General />}
      {sub === 'medico' && <Medico />}
      {sub === 'alertas' && <Alertas />}
      {sub === 'contactos' && <Contactos />}
    </div>
  )
}
