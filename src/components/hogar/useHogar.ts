import { useCallback, useEffect, useState } from 'react'
import { sb } from '../../lib/supabase'
import { useApp } from '../../state/store'
import type { Commitment, Contribution, Payment, Share, Spend } from '../../lib/hogar'

export interface HogarData {
  shares: Share[]; commitments: Commitment[]; payments: Payment[]; contributions: Contribution[]; spends: Spend[]
  loading: boolean; reload: () => Promise<void>
}

// Carga lo necesario para un mes (period = YYYY-MM-01)
export function useHogar(period: string): HogarData {
  const { family, dataVersion } = useApp()
  const [d, setD] = useState<Omit<HogarData, 'loading' | 'reload'>>({ shares: [], commitments: [], payments: [], contributions: [], spends: [] })
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!family) return
    const fid = family.id
    const [s, c, p, k, g] = await Promise.all([
      sb.from('hogar_shares').select('*').eq('family_id', fid).order('display_name'),
      sb.from('hogar_commitments').select('*').eq('family_id', fid).order('sort').order('created_at'),
      sb.from('hogar_payments').select('*').eq('family_id', fid).eq('period', period),
      sb.from('hogar_contributions').select('*').eq('family_id', fid).eq('period', period),
      sb.from('hogar_budget_spends').select('*').eq('family_id', fid).eq('period', period).order('spent_on'),
    ])
    setD({
      shares: (s.data || []) as Share[], commitments: (c.data || []) as Commitment[],
      payments: (p.data || []) as Payment[], contributions: (k.data || []) as Contribution[], spends: (g.data || []) as Spend[],
    })
    setLoading(false)
  }, [family, period])

  useEffect(() => { setLoading(true); reload() }, [reload, dataVersion])
  return { ...d, loading, reload }
}
