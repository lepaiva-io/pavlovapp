// Notificaciones push del celular (Web Push). En iPhone solo funcionan con TYBO instalada en la pantalla de inicio.
import { sb } from './supabase'

export const VAPID_PUBLIC = 'BK2kXEKUKmFkfKYDWEQb24UVMNHxGl7IzF-WjnNxV3qZ21rarc506Nod4YpACYblO4GGAIQ23MSTRHS_vkBoBuU'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

export async function currentSub(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) || null
}

// Pide permiso, suscribe este dispositivo y lo guarda. Devuelve un mensaje de error o null.
export async function enablePush(familyId: string): Promise<string | null> {
  if (!pushSupported()) return isIOS() && !isStandalone()
    ? 'En iPhone primero instala TYBO: Compartir › Agregar a pantalla de inicio, y ábrela desde ese ícono.'
    : 'Este navegador no permite notificaciones.'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return 'No se dio permiso. Puedes activarlo en los ajustes del teléfono, en Notificaciones.'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) })
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  const { error } = await sb.from('hogar_push_subs').upsert({
    family_id: familyId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  }, { onConflict: 'endpoint' })
  return error ? 'No se pudo guardar: ' + error.message : null
}

export async function disablePush() {
  const sub = await currentSub()
  if (!sub) return
  await sb.from('hogar_push_subs').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function testPush(): Promise<string> {
  const { data, error } = await sb.functions.invoke('hogar-digest', { body: { test: true } })
  if (error) return 'No se pudo enviar la prueba'
  return data?.sent ? 'Listo, debería llegar en unos segundos' : 'Este celular no está registrado todavía'
}
