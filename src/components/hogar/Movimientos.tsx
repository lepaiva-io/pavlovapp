import { useEffect, useRef, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { Ic } from '../../lib/icons'
import { Spinner } from '../ui'
import { clp } from '../../lib/hogar'
import type { Account, Txn } from '../../lib/hogar'
import { fmtDate } from '../../lib/helpers'
import { parseCartola } from '../../features/cartola'
import type { ParsedCartola } from '../../features/cartola'
import { AccountForm } from './HogarForms'

const digits = (s: string | null) => (s || '').replace(/\D/g, '')

export default function Movimientos() {
  const { family, openModal, toast } = useApp()
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [acc, setAcc] = useState<string>('')
  const [txns, setTxns] = useState<Txn[] | null>(null)
  const [preview, setPreview] = useState<{ file: string; parsed: ParsedCartola; account: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadAccounts = async () => {
    if (!family) return
    const { data } = await sb.from('hogar_accounts').select('*').eq('family_id', family.id).order('created_at')
    const list = (data || []) as Account[]
    setAccounts(list)
    if (!acc && list[0]) setAcc(list[0].id)
  }
  const loadTxns = async (id: string) => {
    setTxns(null)
    const { data } = await sb.from('hogar_transactions').select('*').eq('account_id', id)
      .order('txn_date', { ascending: false }).order('created_at', { ascending: false }).limit(200)
    setTxns((data || []) as Txn[])
  }
  useEffect(() => { loadAccounts() }, [family]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (acc) loadTxns(acc) }, [acc])

  const onFile = async (f: File | undefined) => {
    if (!f) return
    try {
      const parsed = await parseCartola(f)
      if (!parsed.rows.length) { toast('No encontré movimientos en el archivo'); return }
      // Elegir la cuenta cuyo número coincide con el de la cartola
      const match = accounts?.find((a) => digits(a.number_hint) && digits(parsed.accountNumber).endsWith(digits(a.number_hint)))
      setPreview({ file: f.name, parsed, account: match?.id || acc })
    } catch (e) {
      toast((e as Error).message)
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const doImport = async () => {
    if (!preview || !preview.account) { toast('Elige la cuenta'); return }
    setBusy(true)
    const { parsed, account } = preview
    const { data: imp, error: e1 } = await sb.from('hogar_imports')
      .insert({ family_id: family!.id, account_id: account, filename: preview.file, rows_total: parsed.rows.length }).select().single()
    if (e1) { toast('Error: ' + e1.message); setBusy(false); return }
    const rows = parsed.rows.map((r) => ({ ...r, family_id: family!.id, account_id: account, import_id: imp!.id }))
    const { data: ins, error } = await sb.from('hogar_transactions')
      .upsert(rows, { onConflict: 'account_id,dedupe_key', ignoreDuplicates: true }).select('id')
    if (error) { toast('Error: ' + error.message); setBusy(false); return }
    const nuevos = ins?.length || 0
    await sb.from('hogar_imports').update({ rows_new: nuevos }).eq('id', imp!.id)
    setBusy(false); setPreview(null); setAcc(account); loadTxns(account)
    toast(`${nuevos} movimientos nuevos, ${parsed.rows.length - nuevos} ya estaban`)
  }

  if (accounts === null) return <Spinner />
  const cur = accounts.find((a) => a.id === acc)

  return (
    <div>
      <div className="sect-title">
        <h2><Ic name="upload" /> Cartolas</h2>
        <button className="btn sm sec" onClick={() => openModal(<AccountForm onSaved={loadAccounts} />)}><Ic name="plus" /> Cuenta</button>
      </div>
      {accounts.length === 0 ? (
        <div className="empty">Primero agrega una cuenta, por ejemplo la cuenta familiar 06.</div>
      ) : (
        <>
          <div className="chips">
            {accounts.map((a) => (
              <button key={a.id} className={'chip' + (a.id === acc ? ' on' : '')} onClick={() => setAcc(a.id)}>
                {a.name}{a.owner_user_id ? ' · personal' : ''}
              </button>
            ))}
          </div>
          <div className="card">
            <p className="muted" style={{ marginTop: 0 }}>Sube el .xls que descargas del portal del Banco de Chile (cartola histórica o últimos movimientos). Los movimientos repetidos se ignoran solos.</p>
            <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Archivo de cartola" />
            {cur && <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>{cur.owner_user_id ? 'Cuenta personal: solo tú ves sus movimientos.' : 'Cuenta común: toda la familia ve sus movimientos.'}</div>}
          </div>

          {preview && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Revisar antes de importar</h3>
              <div className="muted" style={{ fontSize: 13 }}>
                {preview.file} · cuenta {preview.parsed.accountNumber || 'sin número'} · {preview.parsed.rows.length} movimientos
              </div>
              <label>Importar en</label>
              <select value={preview.account} onChange={(e) => setPreview({ ...preview, account: e.target.value })}>
                <option value="">Elige la cuenta…</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <div className="txlist" style={{ marginTop: 10 }}>
                {preview.parsed.rows.slice(0, 5).map((r) => (
                  <div className="spread" key={r.dedupe_key}><span className="grow ellipsis">{fmtDate(r.txn_date)} · {r.description}</span><b className={r.amount < 0 ? 'neg' : 'pos'}>{clp(r.amount)}</b></div>
                ))}
                {preview.parsed.rows.length > 5 && <div className="muted" style={{ fontSize: 13 }}>…y {preview.parsed.rows.length - 5} más</div>}
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn grow" disabled={busy} onClick={doImport}>{busy ? 'Importando…' : 'Importar'}</button>
                <button className="btn ghost" onClick={() => setPreview(null)}>Cancelar</button>
              </div>
            </div>
          )}

          {txns === null ? <Spinner /> : txns.length === 0 ? <div className="empty">Sin movimientos en esta cuenta.</div> : (
            <div className="card txlist">
              {txns.map((t) => (
                <div className="txrow" key={t.id}>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="ellipsis" style={{ fontWeight: 600 }}>{t.description}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{fmtDate(t.txn_date)}{t.channel ? ' · ' + t.channel : ''}</div>
                  </div>
                  <b className={t.amount < 0 ? 'neg' : 'pos'}>{clp(t.amount)}</b>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
