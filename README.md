# TYBO — finanzas y organización del hogar

PWA mobile first (Vite + React + TypeScript) sobre Supabase (auth por correo, datos con RLS por familia). Viene de Pavlovapp (ficha de mascotas), que quedó como la pestaña Aurora.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera /dist
```

La URL y la clave *publishable* de Supabase están en `src/lib/supabase.ts` (clave de cliente, pública por diseño y protegida por RLS).

## Estructura

- Pestañas: **Hoy** (pendientes con su botón), **Mes** (pagos, gastos y aportes), **Pizarra** (tareas y recordatorios periódicos), **Docs** (enlaces a OneDrive) y **Aurora** (mascota).
- `src/components/hogar/` — sección Hogar. `Quick.tsx` reúne el registro rápido (botón +, marcar pagado en un toque, anotar gasto, tareas).
- `src/lib/hogar.ts` — tipos y reglas (día de pago por defecto, monto sugerido, aportes, repetición de tareas).
- `src/components/tabs/` — Aurora (ficha, médico, diario, entreno, avisos, contactos).
- `supabase/migrations/` — esquema de la sección Hogar.

## Deploy en Vercel

### Opción A — Auto-deploy por Git (recomendada)
1. Reemplaza el contenido del repo `lepaiva-io/pavlovapp` con **el código fuente** de este proyecto (no subas `node_modules` ni `dist`; ya están en `.gitignore`).
2. En Vercel → Project → Settings → Build & Deployment:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Desde tu Terminal: `git add . && git commit -m "migrar a Vite+React" && git push`.
4. Vercel construye y despliega solo. **Cada push futuro se despliega automáticamente.**

### Opción B — Manual (mantener el flujo actual)
1. `npm run build`
2. Sube el contenido de la carpeta `dist/` al repo (como veníamos haciendo).

Dirección de la app: **https://tybo-hogar.vercel.app** (proyecto Vercel `tybo`, equipo lepaiva-io). En Supabase → Auth → URL Configuration: Site URL `https://tybo-hogar.vercel.app` y Redirect URLs `https://tybo-hogar.vercel.app/**` (más `https://pavlovapp.vercel.app/**` mientras exista la dirección antigua).

## Base de datos (ya aplicado)
- Tabla `daily_events` (registro de un toque) con RLS por familia.
- Columna `pets.target_weight_kg` (peso objetivo, opcional).
