// TYBO · aviso diario por push (9:00 Chile, vía pg_cron) y prueba desde Ajustes.
// - Cron: POST con header x-cron-secret = CRON_SECRET → resumen para todas las familias.
// - Prueba: POST con el JWT del usuario y {"test": true} → resumen solo a sus celulares.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const SB_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
// Clave pública VAPID (la misma que usa la app para suscribirse). La privada y el secreto del cron viven en Vault.
const VAPID_PUBLIC = 'BK2kXEKUKmFkfKYDWEQb24UVMNHxGl7IzF-WjnNxV3qZ21rarc506Nod4YpACYblO4GGAIQ23MSTRHS_vkBoBuU'
const db = createClient(SB_URL, SERVICE, { auth: { persistSession: false } })
let CRON_SECRET = ''
let ready: Promise<void> | null = null
const init = () => ready ??= (async () => {
  const [priv, cron] = await Promise.all([
    db.rpc('tybo_secret', { secret_name: 'tybo_vapid_private' }),
    db.rpc('tybo_secret', { secret_name: 'tybo_cron_secret' }),
  ])
  webpush.setVapidDetails('https://tybo-hogar.vercel.app', VAPID_PUBLIC, priv.data as string)
  CRON_SECRET = (cron.data as string) || ''
})()
const DEFAULT_DUE_DAY = 10
const DEFAULT_BILL_TERM = 10
const MIN_PERIOD = '2026-11-01' // primer mes con registros en TYBO
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' }

// Fecha de hoy en Chile (YYYY-MM-DD)
const todayCL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())
const days = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
// Atrasos: se avisa al día siguiente y después una vez por semana, para no saturar
const nagLate = (n: number) => n === -1 || (n < 0 && n % 7 === 0)

const iso = (d: Date) => d.toISOString().slice(0, 10)
const shift = (period: string, n: number) => { const [y, m] = period.split('-').map(Number); return iso(new Date(Date.UTC(y, m - 1 + n, 1))) }
const dayIn = (period: string, day: number, next: boolean) => {
  const [y, m] = (next ? shift(period, 1) : period).split('-').map(Number)
  return iso(new Date(Date.UTC(y, m - 1, Math.min(day, new Date(Date.UTC(y, m, 0)).getUTCDate()))))
}

// userId: las cuentas personales (con dueño) solo se avisan a su dueño
async function linesFor(familyId: string, today: string, userId: string | null): Promise<string[]> {
  const period = today.slice(0, 8) + '01'
  const prev = shift(period, -1)
  const [c, p, b, cl, t, d, pets] = await Promise.all([
    db.from('hogar_commitments').select('id,name,due_day,due_next_month,bill_day,bill_next_month,paid_with_contribution,owner_user_id,created_at,months')
      .eq('family_id', familyId).eq('kind', 'compromiso').eq('active', true),
    db.from('hogar_payments').select('commitment_id,period').eq('family_id', familyId).in('period', [prev, period]),
    db.from('hogar_bills').select('commitment_id,period,status,due_on').eq('family_id', familyId).in('period', [prev, period]),
    db.from('hogar_period_closes').select('period').eq('family_id', familyId).eq('period', prev),
    db.from('hogar_tasks').select('title,due_on').eq('family_id', familyId).is('done_at', null).not('due_on', 'is', null).lte('due_on', today),
    db.from('hogar_documents').select('title,expires_on').eq('family_id', familyId).not('expires_on', 'is', null),
    db.from('pets').select('id,name').eq('family_id', familyId),
  ])
  const out: string[] = []
  const paid = new Set((p.data || []).map((x) => x.period + x.commitment_id))
  const bills = new Map((b.data || []).map((x) => [x.period + x.commitment_id, x]))
  const prevClosed = (cl.data || []).length > 0
  // Mismas reglas que cuentaInfo() en src/lib/hogar.ts: se avisa solo lo que está "por pagar"
  for (const per of prev >= MIN_PERIOD ? [prev, period] : [period]) for (const k of c.data || []) {
    if (paid.has(per + k.id) || k.paid_with_contribution || (k.owner_user_id && k.owner_user_id !== userId)) continue
    const bill = bills.get(per + k.id)
    if (bill?.status === 'sin_deuda') continue
    if (!bill && k.months?.length && !k.months.includes(Number(per.slice(5, 7)))) continue // no toca ese mes
    if (per === prev && !bill && (prevClosed || k.created_at >= period)) continue
    const arrives = k.bill_day == null ? null : dayIn(per, k.bill_day, k.bill_next_month)
    if (!bill && arrives && today < arrives) continue // aún no llega
    const due = bill?.due_on ?? (k.due_day == null && arrives
      ? iso(new Date(Date.parse(arrives + 'T00:00:00Z') + DEFAULT_BILL_TERM * 86400000))
      : dayIn(per, k.due_day ?? DEFAULT_DUE_DAY, k.due_next_month))
    const n = days(today, due)
    // Sin boleta anotada ni día de vencimiento propio no se sabe si hay deuda: se pide revisar, no se da por atrasada
    if (!bill?.due_on && k.due_day == null && arrives) {
      if (n === 0 || nagLate(n)) out.push(`🧾 ${k.name}: revisa si llegó la boleta`)
    } else if (n === 7 && k.months?.length) out.push(`💳 ${k.name} vence en 7 días`) // no es mensual: se avisa antes
    else if (n === 3) out.push(`💳 ${k.name} vence en 3 días`)
    else if (n === 0) out.push(`💳 ${k.name} vence hoy`)
    else if (nagLate(n)) out.push(`⚠️ ${k.name} atrasado (${-n} días)`)
  }
  for (const k of t.data || []) {
    const n = days(today, k.due_on)
    if (n === 0) out.push(`📌 ${k.title}`)
    else if (nagLate(n)) out.push(`📌 ${k.title} (pendiente)`)
  }
  const petIds = (pets.data || []).map((x) => x.id)
  if (petIds.length) {
    const r = await db.from('reminders').select('title,due_date,pet_id').in('pet_id', petIds).eq('done', false).not('due_date', 'is', null)
    for (const k of r.data || []) {
      const n = days(today, k.due_date)
      if (n === 0 || n === 1) out.push(`🐾 ${k.title} ${n === 0 ? 'hoy' : 'mañana'}`)
    }
  }
  for (const k of d.data || []) {
    const n = days(today, k.expires_on)
    if ([60, 30, 7].includes(n)) out.push(`📄 ${k.title} vence en ${n} días`)
    else if (n === 0) out.push(`📄 ${k.title} vence hoy`)
  }
  return out
}

async function sendTo(subs: { id: string; endpoint: string; p256dh: string; auth: string }[], title: string, body: string) {
  let ok = 0
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title, body, url: '/' }), { TTL: 60 * 60 * 12 })
      ok++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) await db.from('hogar_push_subs').delete().eq('id', s.id) // celular dado de baja
      else console.error('push error', code, String(e).slice(0, 200))
    }
  }
  return ok
}

const message = (lines: string[]) => ({
  title: lines.length === 1 ? 'TYBO · 1 pendiente' : `TYBO · ${lines.length} pendientes`,
  body: lines.slice(0, 4).join('\n') + (lines.length > 4 ? `\n…y ${lines.length - 4} más` : ''),
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  await init()
  const today = todayCL()
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  // Prueba desde la app: solo a los celulares de quien la pide
  const body = await req.json().catch(() => ({}))
  if (body?.test) {
    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: u } = await db.auth.getUser(jwt)
    if (!u?.user) return json({ error: 'no autorizado' }, 401)
    const { data: subs } = await db.from('hogar_push_subs').select('id,endpoint,p256dh,auth,family_id').eq('user_id', u.user.id)
    if (!subs?.length) return json({ sent: 0 })
    const lines = await linesFor(subs[0].family_id, today, u.user.id)
    const msg = lines.length ? message(lines) : { title: 'TYBO', body: 'Avisos activados. Hoy no hay nada pendiente.' }
    return json({ sent: await sendTo(subs, msg.title, msg.body), lines: lines.length })
  }

  // Resumen diario (cron)
  if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return json({ error: 'no autorizado' }, 401)
  const { data: subs } = await db.from('hogar_push_subs').select('id,endpoint,p256dh,auth,family_id,user_id')
  // Un resumen por persona: cada una ve lo familiar y lo suyo
  const byUser = new Map<string, typeof subs>()
  for (const s of subs || []) byUser.set(s.family_id + '|' + s.user_id, [...(byUser.get(s.family_id + '|' + s.user_id) || []), s])
  let sent = 0
  for (const list of byUser.values()) {
    const lines = await linesFor(list![0].family_id, today, list![0].user_id)
    if (!lines.length) continue
    const msg = message(lines)
    sent += await sendTo(list!, msg.title, msg.body)
  }
  return json({ today, people: byUser.size, sent })
})
