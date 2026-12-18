import { useEffect, useState } from 'react'
import { sb } from '../lib/supabase'
import { Ic } from '../lib/icons'
import { effectiveTheme, toggleTheme } from '../lib/theme'
import { useApp } from '../state/store'
import { ManageFamily } from './forms/Forms'
import { SharesForm } from './hogar/HogarForms'
import type { Share } from '../lib/hogar'
import type { Member } from '../lib/types'
import { currentSub, disablePush, enablePush, isIOS, isStandalone, pushSupported, testPush } from '../lib/push'

// Ajustes del hogar: familia (miembros y aportes) y la app
export default function Ajustes({ onClose }: { onClose: () => void }) {
  const { family, user, openModal, dataVersion, toast } = useApp()
  const [pushOn, setPushOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { currentSub().then((s) => setPushOn(!!s)) }, [])
  const onPush = async () => {
    setBusy(true)
    if (pushOn) { await disablePush(); setPushOn(false); toast('Avisos desactivados en este celular') }
    else { const err = await enablePush(family!.id); if (err) toast(err); else { setPushOn(true); toast('Avisos activados') } }
    setBusy(false)
  }
  const [theme, setTheme] = useState(effectiveTheme())
  const [members, setMembers] = useState<Member[]>([])
  const [shares, setShares] = useState<Share[]>([])
  useEffect(() => {
    if (!family) return
    sb.from('family_members').select('*').eq('family_id', family.id).then(({ data }) => setMembers((data || []) as Member[]))
    sb.from('hogar_shares').select('*').eq('family_id', family.id).then(({ data }) => setShares((data || []) as Share[]))
  }, [family, dataVersion])

  const logout = async () => { await sb.auth.signOut() }
  const name = (m: Member) => shares.find((s) => s.member_id === m.id)?.display_name || m.email || '(sin correo)'

  return (
    <div className="settings">
      <div className="settings-top">
        <button className="back" onClick={onClose} aria-label="Volver"><Ic name="chevron" style={{ transform: 'rotate(90deg)' }} /></button>
        <h2>Ajustes</h2>
      </div>
      <div className="settings-body">
        <div className="grouplbl" style={{ margin: '4px 2px 8px' }}>Familia</div>
        <div className="card">
          {members.map((m) => (
            <div className="setrow" key={m.id}>
              <div className="lab"><Ic name="users" /> <span>{name(m)}{m.user_id === user?.id ? ' (tú)' : ''}<br /><span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{m.joined_at ? 'activo' : 'invitado, aún no entra'}</span></span></div>
            </div>
          ))}
          <div className="setrow" style={{ borderBottom: 'none', gap: 8 }}>
            <button className="btn sm sec" onClick={() => openModal(<ManageFamily />)}>Invitar</button>
            <button className="btn sm sec" onClick={() => openModal(<SharesForm shares={shares} />)}>Cuánto aporta cada uno</button>
          </div>
        </div>

        <div className="grouplbl" style={{ margin: '16px 2px 8px' }}>Avisos</div>
        <div className="card">
          <div className="setrow" style={pushOn ? undefined : { borderBottom: 'none' }}>
            <div className="lab"><Ic name="bell" /> <span>Notificaciones en este celular<br /><span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>Resumen diario a las 9:00 con lo que vence o está atrasado</span></span></div>
            <button className={'btn sm' + (pushOn ? ' sec' : '')} disabled={busy || pushOn === null} onClick={onPush}>{pushOn ? 'Desactivar' : 'Activar'}</button>
          </div>
          {!pushSupported() && isIOS() && !isStandalone() && (
            <p className="muted" style={{ fontSize: 13 }}>En iPhone, primero instala TYBO: botón Compartir › “Agregar a pantalla de inicio”, y ábrela desde ese ícono.</p>
          )}
          {pushOn && (
            <div className="setrow" style={{ borderBottom: 'none' }}>
              <div className="lab"><Ic name="check" /> Mandar una prueba</div>
              <button className="btn sm sec" onClick={async () => toast(await testPush())}>Probar</button>
            </div>
          )}
        </div>

        <div className="grouplbl" style={{ margin: '16px 2px 8px' }}>App</div>
        <div className="card">
          <div className="setrow">
            <div className="lab"><Ic name={theme === 'dark' ? 'moon' : 'sun'} /> Tema {theme === 'dark' ? 'oscuro' : 'claro'}</div>
            <button className="btn sm sec" onClick={() => setTheme(toggleTheme())}>Cambiar</button>
          </div>
          <div className="setrow" style={{ borderBottom: 'none' }}>
            <div className="lab"><Ic name="undo" /> Cerrar sesión</div>
            <button className="btn sm danger" onClick={logout}>Salir</button>
          </div>
        </div>
      </div>
    </div>
  )
}
