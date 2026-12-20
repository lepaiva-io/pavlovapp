import { useState } from 'react'
import { useApp } from '../state/store'
import { Ic } from '../lib/icons'
import { PawLogo, TyboLogo, Spinner } from './ui'
import { PetForm } from './forms/Forms'
import Inicio from './tabs/Inicio'
import Ficha from './tabs/Ficha'
import Diario from './tabs/Diario'
import Entreno from './tabs/Entreno'
import Ajustes from './Ajustes'
import Hogar, { HOGAR_NAV } from './hogar/Hogar'
import { Fab } from './hogar/Quick'
import type { HogarTab } from './hogar/Hogar'

type PetTab = 'inicio' | 'ficha' | 'diario' | 'entreno'

const PET_NAV: { key: PetTab; ic: string; label: string }[] = [
  { key: 'inicio', ic: 'paw', label: 'Inicio' },
  { key: 'ficha', ic: 'clipboard', label: 'Ficha' },
  { key: 'diario', ic: 'notebook', label: 'Diario' },
  { key: 'entreno', ic: 'cap', label: 'Entreno' },
]

export default function Shell() {
  const { pets, pet, setPet, family, loading, openModal } = useApp()
  const [petTab, setPetTab] = useState<PetTab>('inicio')
  const [tab, setTab] = useState<HogarTab>('hoy')
  const [settings, setSettings] = useState(false)
  const isPet = tab === 'mascota'

  const petContent = () => {
    if (!pet) return (
      <div className="card"><h2>Mascota</h2><p className="muted">Aún no hay mascotas registradas.</p>
        <button className="btn" onClick={() => { if (family) openModal(<PetForm />) }}><Ic name="plus" /> Agregar mascota</button></div>
    )
    return (
      <>
        <div className="subtabs">
          {PET_NAV.map((n) => (
            <button key={n.key} className={petTab === n.key ? 'on' : ''} onClick={() => setPetTab(n.key)}><Ic name={n.ic} /> {n.label}</button>
          ))}
        </div>
        {petTab === 'inicio' && <Inicio />}
        {petTab === 'ficha' && <Ficha />}
        {petTab === 'diario' && <Diario />}
        {petTab === 'entreno' && <Entreno />}
      </>
    )
  }

  return (
    <div>
      <header className="top">
        {isPet ? <div className="paw"><PawLogo /></div> : <div className="logo"><TyboLogo /></div>}
        <b style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-.3px' }}>{isPet ? pet?.name || 'Aurora' : 'TYBO'}</b>
        {isPet && pets.length > 1 && (
          <select value={pet?.id || ''} onChange={(e) => setPet(pets.find((p) => p.id === e.target.value) || null)} title="Mascota">
            {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <div className="sp" />
        {isPet && (
          <button className="iconbtn" title="Agregar mascota" aria-label="Agregar mascota" onClick={() => { if (family) openModal(<PetForm />) }}>
            <Ic name="plus" style={{ width: 18, height: 18, verticalAlign: '-.2em' }} />
          </button>
        )}
        <button className="iconbtn" title="Ajustes" aria-label="Ajustes" onClick={() => setSettings(true)}>
          <Ic name="gear" style={{ width: 18, height: 18, verticalAlign: '-.2em' }} />
        </button>
      </header>

      <div className="wrap">
        {loading ? <Spinner /> : isPet ? petContent() : <Hogar tab={tab} setTab={setTab} />}
      </div>

      <nav className="tabs">
        {HOGAR_NAV.map((n) => (
          <button key={n.key} className={tab === n.key ? 'active' : ''} onClick={() => { setTab(n.key); window.scrollTo(0, 0) }}>
            <span className="ic"><Ic name={n.ic} /></span>{n.label}
          </button>
        ))}
      </nav>

      {!isPet && tab !== 'docs' && !loading && <Fab />}

      {settings && <Ajustes onClose={() => setSettings(false)} />}
    </div>
  )
}
