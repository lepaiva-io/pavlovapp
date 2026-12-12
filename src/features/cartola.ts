// Lector de cartolas del Banco de Chile / Edwards (.xls del portal).
// Acepta dos formatos: "Movimientos al dd/mm/aaaa" y "Cartola histórica" (fechas dd/mm sin año).
export interface ParsedTxn {
  txn_date: string; description: string; channel: string | null;
  amount: number; balance: number | null; dedupe_key: string
}
export interface ParsedCartola { accountNumber: string | null; refDate: string | null; rows: ParsedTxn[] }

const norm = (s: unknown) => String(s ?? '').trim()
const low = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

function num(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return v
  const s = String(v).replace(/\$/g, '').replace(/\./g, '').replace(',', '.').trim()
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function findDate(text: string): string | null {
  const m = text.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

export async function parseCartola(file: File): Promise<ParsedCartola> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const grid: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' })

  let accountNumber: string | null = null
  let refDate: string | null = null
  let header = -1
  const col = { fecha: -1, desc: -1, canal: -1, cargo: -1, abono: -1, saldo: -1 }

  for (let r = 0; r < grid.length; r++) {
    const row = grid[r].map(norm)
    for (let c = 0; c < row.length; c++) {
      const v = low(row[c])
      if (v === 'cuenta:' && !accountNumber) accountNumber = row.slice(c + 1).find((x) => x) || null
      if (v.startsWith('fecha de emision') && !refDate) refDate = findDate(row.slice(c + 1).join(' '))
      if ((v.startsWith('movimientos al') || v.startsWith('saldos al')) && !refDate) refDate = findDate(row[c])
    }
    const lows = row.map(low)
    if (header < 0 && lows.includes('fecha') && lows.some((x) => x.startsWith('descripcion'))) {
      header = r
      lows.forEach((x, i) => {
        if (x === 'fecha') col.fecha = i
        else if (x.startsWith('descripcion')) col.desc = i
        else if (x.startsWith('canal')) col.canal = i
        else if (x.startsWith('cargos')) col.cargo = i
        else if (x.startsWith('abonos')) col.abono = i
        else if (x.startsWith('saldo')) col.saldo = i
      })
      break
    }
  }
  if (header < 0 || col.fecha < 0 || col.desc < 0) throw new Error('No reconozco el formato: falta la fila con Fecha y Descripción.')

  const ref = refDate ? new Date(`${refDate}T12:00:00`) : new Date()
  const toISO = (raw: unknown): string | null => {
    if (typeof raw === 'number') { // fecha serial de Excel
      const d = new Date(Math.round((raw - 25569) * 86400000))
      return d.toISOString().slice(0, 10)
    }
    const s = norm(raw)
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    m = s.match(/^(\d{1,2})\/(\d{1,2})$/)
    if (m) {
      const month = Number(m[2])
      const year = month > ref.getMonth() + 1 ? ref.getFullYear() - 1 : ref.getFullYear()
      return `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
    }
    return null
  }

  const rows: ParsedTxn[] = []
  const seen = new Map<string, number>()
  for (let r = header + 1; r < grid.length; r++) {
    const row = grid[r]
    const date = toISO(row[col.fecha])
    const desc = norm(row[col.desc])
    if (!date || !desc) { if (!norm(row[col.fecha]) && rows.length) break; continue }
    if (/^saldo (inicial|final)/i.test(desc)) continue
    const cargo = col.cargo >= 0 ? num(row[col.cargo]) : null
    const abono = col.abono >= 0 ? num(row[col.abono]) : null
    const amount = (abono || 0) - (cargo || 0)
    if (!amount) continue
    const base = `${date}|${low(desc)}|${amount}`
    const n = (seen.get(base) || 0) + 1
    seen.set(base, n)
    rows.push({
      txn_date: date, description: desc, channel: col.canal >= 0 ? norm(row[col.canal]) || null : null,
      amount, balance: col.saldo >= 0 ? num(row[col.saldo]) : null, dedupe_key: `${base}|${n}`,
    })
  }
  return { accountNumber, refDate, rows }
}
