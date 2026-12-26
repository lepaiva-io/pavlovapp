import { useCallback, useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import { inMonth } from '../../lib/hogar'
import type { Bill, Commitment, Contribution, Payment, Share, Spend } from '../../lib/hogar'

export interface HogarData {
  shares: Share[]
  // commitments: solo los que tocan en este mes; offMonth: los que se pagan en otros meses
  commitments: Commitment[]; offMonth: Commitment[]
  payments: Payment[]; contributions: Contribution[]; spends: Spend[]
  // boletas anotadas del mes, por compromiso
  bills: Map<string, Bill>
  // último monto pagado de cada compromiso antes de este mes (para sugerir el monto de los variables)
  lastPaid: Map<string, number>
  // user_id -> nombre a mostrar (para decir quién anotó un gasto)
  whoByUser: Map<string, string>
  loading: boolean; reload: () => Promise<void>
}

type D = Omit<HogarData, 'loading' | 'reload'>
const EMPTY: D = { shares: [], commitments: [], offMonth: [], payments: [], contributions: [], spends: [], bills: new Map(), lastPaid: new Map(), whoByUser: new Map() }

// Carga lo necesario para un mes (period = YYYY-MM-01)
export function useHogar(period: string): HogarData {
  const { family, dataVersion } = useApp()
  const [d, setD] = useState<D>(EMPTY)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!family) return
    const fid = family.id
    const [s, c, p, k, g, prev, fm, b] = await Promise.all([
      sb.from('hogar_shares').select('*').eq('family_id', fid).order('display_name'),
      sb.from('hogar_commitments').select('*').eq('family_id', fid).order('sort').order('created_at'),
      sb.from('hogar_payments').select('*').eq('family_id', fid).eq('period', period),
      sb.from('hogar_contributions').select('*').eq('family_id', fid).eq('period', period),
      sb.from('hogar_budget_spends').select('*').eq('family_id', fid).eq('period', period).order('created_at', { ascending: false }),
      sb.from('hogar_payments').select('commitment_id,amount,period').eq('family_id', fid).lt('period', period).order('period', { ascending: false }).limit(200),
      sb.from('family_members').select('id,user_id').eq('family_id', fid),
      sb.from('hogar_bills').select('*').eq('family_id', fid).eq('period', period),
    ])
    const shares = (s.data || []) as Share[]
    const lastPaid = new Map<string, number>()
    for (const r of (prev.data || []) as { commitment_id: string; amount: number }[]) if (!lastPaid.has(r.commitment_id)) lastPaid.set(r.commitment_id, r.amount)
    const whoByUser = new Map<string, string>()
    for (const m of (fm.data || []) as { id: string; user_id: string | null }[]) {
      const n = shares.find((x) => x.member_id === m.id)?.display_name
      if (m.user_id && n) whoByUser.set(m.user_id, n)
    }
    const all = (c.data || []) as Commitment[]
    const payments = (p.data || []) as Payment[]
    const bills = new Map(((b.data || []) as Bill[]).map((x) => [x.commitment_id, x]))
    // Si algo se pagó o se anotó fuera de sus meses, igual se muestra: no se esconde plata registrada
    const toca = (x: Commitment) => inMonth(x, period) || bills.has(x.id) || payments.some((y) => y.commitment_id === x.id)
    setD({
      shares, commitments: all.filter(toca), offMonth: all.filter((x) => !toca(x)), payments, contributions: (k.data || []) as Contribution[], spends: (g.data || []) as Spend[],
      bills, lastPaid, whoByUser,
    })
    setLoading(false)
  }, [family, period])

  useEffect(() => { setLoading(true); reload() }, [reload, dataVersion])
  return { ...d, loading, reload }
}
