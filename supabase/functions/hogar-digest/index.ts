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
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info' }

// Fecha de hoy en Chile (YYYY-MM-DD)
const todayCL = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())
const days = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000)
// Atrasos: se avisa al día siguiente y después una vez por semana, para no saturar
const nagLate = (n: number) => n === -1 || (n < 0 && n % 7 === 0)

async function linesFor(familyId: string, today: string): Promise<string[]> {
  const [y, m] = today.split('-').map(Number)
  const period = `${y}-${String(m).padStart(2, '0')}-01`
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const [c, p, t, d, pets] = await Promise.all([
    db.from('hogar_commitments').select('id,name,due_day,paid_with_contribution').eq('family_id', familyId).eq('kind', 'compromiso').eq('active', true),
    db.from('hogar_payments').select('commitment_id').eq('family_id', familyId).eq('period', period),
    db.from('hogar_tasks').select('title,due_on').eq('family_id', familyId).is('done_at', null).not('due_on', 'is', null).lte('due_on', today),
    db.from('hogar_documents').select('title,expires_on').eq('family_id', familyId).not('expires_on', 'is', null),
    db.from('pets').select('id,name').eq('family_id', familyId),
  ])
  const out: string[] = []
  const paid = new Set((p.data || []).map((x) => x.commitment_id))
  for (const k of c.data || []) {
    if (paid.has(k.id) || k.paid_with_contribution) continue
    const due = `${period.slice(0, 8)}${String(Math.min(k.due_day ?? DEFAULT_DUE_DAY, last)).padStart(2, '0')}`
    const n = days(today, due)
    if (n === 3) out.push(`💳 ${k.name} vence en 3 días`)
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
    const lines = await linesFor(subs[0].family_id, today)
    const msg = lines.length ? message(lines) : { title: 'TYBO', body: 'Avisos activados. Hoy no hay nada pendiente.' }
    return json({ sent: await sendTo(subs, msg.title, msg.body), lines: lines.length })
  }

  // Resumen diario (cron)
  if (!CRON_SECRET || req.headers.get('x-cron-secret') !== CRON_SECRET) return json({ error: 'no autorizado' }, 401)
  const { data: subs } = await db.from('hogar_push_subs').select('id,endpoint,p256dh,auth,family_id')
  const byFam = new Map<string, typeof subs>()
  for (const s of subs || []) byFam.set(s.family_id, [...(byFam.get(s.family_id) || []), s])
  let sent = 0
  for (const [fid, list] of byFam) {
    const lines = await linesFor(fid, today)
    if (!lines.length) continue
    const msg = message(lines)
    sent += await sendTo(list!, msg.title, msg.body)
  }
  return json({ today, families: byFam.size, sent })
})
