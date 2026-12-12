import { useState } from 'react'
import { useApp } from '../state/store'
import { Ic } from '../lib/icons'
import { PawLogo, Spinner } from './ui'
import { PetForm } from './forms/Forms'
import Inicio from './tabs/Inicio'
import Ficha from './tabs/Ficha'
import Diario from './tabs/Diario'
import Entreno from './tabs/Entreno'
import Ajustes from './Ajustes'
import Hogar, { HOGAR_NAV } from './hogar/Hogar'
import type { HogarTab } from './hogar/Hogar'

type Section = 'hogar' | 'mascotas'
type PetTab = 'inicio' | 'ficha' | 'diario' | 'entreno'

const PET_NAV: { key: PetTab; ic: string; label: string }[] = [
  { key: 'inicio', ic: 'paw', label: 'Inicio' },
  { key: 'ficha', ic: 'clipboard', label: 'Ficha' },
  { key: 'diario', ic: 'notebook', label: 'Diario' },
  { key: 'entreno', ic: 'cap', label: 'Entreno' },
]

const SECTION_KEY = 'tybo.section'

export default function Shell() {
  const { pets, pet, setPet, family, loading, openModal } = useApp()
  const [section, setSectionState] = useState<Section>(() => (localStorage.getItem(SECTION_KEY) as Section) || 'hogar')
  const [petTab, setPetTab] = useState<PetTab>('inicio')
  const [hogarTab, setHogarTab] = useState<HogarTab>('resumen')
  const [settings, setSettings] = useState(false)

  const setSection = (s: Section) => { setSectionState(s); localStorage.setItem(SECTION_KEY, s) }

  const petContent = () => {
    if (petTab === 'inicio') return <Inicio />
    if (petTab === 'ficha') return <Ficha />
    if (petTab === 'diario') return <Diario />
    return <Entreno />
  }

  return (
    <div>
      <header className="top">
        <div className="paw"><PawLogo /></div>
        <div className="seg" role="tablist" aria-label="Sección">
          <button role="tab" aria-selected={section === 'hogar'} className={section === 'hogar' ? 'on' : ''} onClick={() => setSection('hogar')}>Hogar</button>
          <button role="tab" aria-selected={section === 'mascotas'} className={section === 'mascotas' ? 'on' : ''} onClick={() => setSection('mascotas')}>Mascotas</button>
        </div>
        {section === 'mascotas' && pets.length > 1 && (
          <select value={pet?.id || ''} onChange={(e) => setPet(pets.find((p) => p.id === e.target.value) || null)} title="Mascota">
            {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <div className="sp" />
        {section === 'mascotas' && (
          <button className="iconbtn" title="Agregar mascota" aria-label="Agregar mascota" onClick={() => { if (family) openModal(<PetForm />) }}>
            <Ic name="plus" style={{ width: 18, height: 18, verticalAlign: '-.2em' }} />
          </button>
        )}
        <button className="iconbtn" title="Ajustes" aria-label="Ajustes" onClick={() => setSettings(true)}>
          <Ic name="gear" style={{ width: 18, height: 18, verticalAlign: '-.2em' }} />
        </button>
      </header>

      <div className="wrap">
        {loading ? <Spinner /> : section === 'hogar' ? <Hogar tab={hogarTab} /> : petContent()}
      </div>

      <nav className="tabs">
        {section === 'hogar'
          ? HOGAR_NAV.map((n) => (
            <button key={n.key} className={hogarTab === n.key ? 'active' : ''} onClick={() => setHogarTab(n.key)}>
              <span className="ic"><Ic name={n.ic} /></span>{n.label}
            </button>
          ))
          : PET_NAV.map((n) => (
            <button key={n.key} className={petTab === n.key ? 'active' : ''} onClick={() => setPetTab(n.key)}>
              <span className="ic"><Ic name={n.ic} /></span>{n.label}
            </button>
          ))}
      </nav>

      {settings && <Ajustes onClose={() => setSettings(false)} />}
    </div>
  )
}
