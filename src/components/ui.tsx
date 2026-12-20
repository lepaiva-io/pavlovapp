import type { ReactNode } from 'react'

export function PawLogo() {
  return (
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M32 12c-9.6 0-15.2 7.4-15.2 18.4 0 5.4-1.7 9-3.8 11.7-1.7 2.1-.2 4.9 2.5 4.9h33c2.7 0 4.2-2.8 2.5-4.9-2.1-2.7-3.8-6.3-3.8-11.7C47.2 19.4 41.6 12 32 12Z" fill="#2374AB" />
      <circle cx="32" cy="11.5" r="6.2" fill="#18211D" />
      <path d="M27.3 46h9.4v6.8c0 2.6-2.1 4.7-4.7 4.7s-4.7-2.1-4.7-4.7V46Z" fill="#FF8484" />
    </svg>
  )
}

// Logo de TYBO: dos personas bajo un techo de aurora boreal (la huella queda para Aurora)
export function TyboLogo() {
  return (
    <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="tyboSky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0B2C40" /><stop offset="1" stopColor="#071A2C" /></linearGradient>
        <linearGradient id="tyboAur" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#2EE59D" /><stop offset=".55" stopColor="#17C3B2" /><stop offset="1" stopColor="#3A86FF" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#tyboSky)" />
      <path d="M12 30 Q32 10 52 30" stroke="url(#tyboAur)" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <circle cx="26" cy="40" r="9" fill="#FFFFFF" />
      <circle cx="38" cy="40" r="9" fill="#2EE59D" fillOpacity=".92" />
    </svg>
  )
}

export function Spinner() {
  return <div className="spin" />
}

export function Field({ label, name, defaultValue, type = 'text', placeholder = '' }: {
  label: string; name: string; defaultValue?: string | number | null; type?: string; placeholder?: string
}) {
  return (
    <>
      <label>{label}</label>
      <input name={name} type={type} defaultValue={defaultValue == null ? '' : String(defaultValue)} placeholder={placeholder} />
    </>
  )
}

export function Area({ label, name, defaultValue }: { label: string; name: string; defaultValue?: string | null }) {
  return (
    <>
      <label>{label}</label>
      <textarea name={name} defaultValue={defaultValue || ''} />
    </>
  )
}

export function SelectF({ label, name, defaultValue, options }: {
  label: string; name: string; defaultValue?: string; options: [string, string][]
}) {
  return (
    <>
      <label>{label}</label>
      <select name={name} defaultValue={defaultValue || ''}>
        {options.map((o) => <option key={o[0]} value={o[0]}>{o[1]}</option>)}
      </select>
    </>
  )
}

export function Gap({ h = 12 }: { h?: number }) {
  return <div style={{ height: h }} />
}

export function FullScreen({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fs">
      <div className="fs-top">
        <h3>{title}</h3>
        <button className="fs-x" onClick={onClose} aria-label="Cerrar">×</button>
      </div>
      <div className="fs-body">{children}</div>
    </div>
  )
}

export function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-bg" onClick={(e) => { if ((e.target as HTMLElement).classList.contains('modal-bg')) onClose() }}>
      <div className="modal">
        <button className="close" onClick={onClose} aria-label="Cerrar">×</button>
        <h3>{title}</h3>
        <div>{children}</div>
      </div>
    </div>
  )
}
