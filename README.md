# haire

Entrenamiento personalizado con tu reloj. Lee tus entrenos y tu recuperación, prepara cada semana, envía las sesiones al reloj y tiene un entrenador con el que hablar.

Es una sola app para varias personas. **Se entra solo con invitación** y cada una ve únicamente lo suyo.

---

## Si tienes una invitación

Tardas unos 15 minutos. Es gratis.

1. **Abre el enlace** en el móvil y crea tu cuenta con tu correo y una contraseña.
2. **Instálala.** iPhone, en Safari: Compartir → Añadir a pantalla de inicio. Android, en Chrome: menú ⋮ → Añadir a pantalla de inicio. Continúa desde ese icono.
3. **Conecta tu reloj.**
   - *Garmin:* en [connect.garmin.com](https://connect.garmin.com), mejor desde un ordenador, busca **Personal API Key** → **Create Key**. Elige 1 año de caducidad y copia la clave: solo se muestra una vez.
   - *Otra marca:* crea una cuenta en [intervals.icu](https://intervals.icu) y conecta el reloj en **Settings → Connections**. En **Settings → Developer Settings** están tu **Athlete ID** y la **API Key**.
4. **Conecta el entrenador.** En [aistudio.google.com](https://aistudio.google.com/apikey), con tu cuenta de Google, pulsa **Create API key** y copia la clave. No hace falta suscripción.
5. **Responde a las preguntas** sobre tu semana, tu experiencia y tu objetivo. Con eso y tu historial, el entrenador prepara tus primeros entrenos.

**Sesiones en el reloj (opcional).** Con Garmin se envían a través de [intervals.icu](https://intervals.icu), gratis: conecta Garmin en **Settings → Connections**, permite subir entrenos y pon tu Athlete ID y tu API Key en Perfil → Conexiones.

**Avisos.** Perfil → Notificaciones → Activar.

### Tus datos

- Tus claves se guardan cifradas y no se vuelven a mostrar.
- Quien administra la app ve si tu sincronización funciona, pero la app no le enseña tus datos. Sí tiene acceso a la base de datos donde están guardados.
- Tus entrenos se envían a Google (Gemini), con tu propia clave, para que el entrenador los analice. En el plan gratuito, Google puede usar esos textos para mejorar sus productos.

### Si algo falla

- **El reloj da error 401 o 403:** la clave está mal copiada o ha caducado. Crea otra y cámbiala en Perfil → Conexiones.
- **El entrenador ha llegado a su límite:** el plan gratuito de Gemini tiene un tope por minuto y por día. Se renueva solo.
- **Has olvidado la contraseña:** pide un enlace nuevo a quien te invitó.

---

## Para quien la administra

- **Personas** (Perfil): crear invitaciones, enlaces para cambiar la contraseña, pausar un acceso y ver si a cada uno le funciona la sincronización.
- **Estado de la instalación** (Perfil): qué está bien conectado y qué falta.
- **Copias de seguridad** (Estado de la instalación): una por semana y persona, en un almacén privado de Supabase. Se guardan las 8 últimas y desde ahí se recuperan.
- **`AUTH_SECRET` no se puede cambiar** sin que todos tengan que volver a poner sus claves: con él se cifran. Guárdalo en un sitio seguro.

### Montarla desde cero

1. **Supabase:** proyecto nuevo → SQL Editor → ejecutar `supabase/schema.sql`. Apunta la Project URL y la secret key.
2. **Vercel:** importa este repositorio y añade `APP_PASSWORD`, `AUTH_SECRET` y `CRON_SECRET` (textos largos y distintos), `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GARMIN_API_KEY` y `GEMINI_API_KEY`. Opcionales: `INTERVALS_ATHLETE_ID` e `INTERVALS_API_KEY`.
3. **Sincronización:** ejecuta `supabase/cron.sql` en Supabase con la dirección de la app y tu `CRON_SECRET`.
4. Abre la app: con `APP_PASSWORD` activas la cuenta de administración y la base de datos se prepara sola.
5. La dirección está en `lib/multi/moved.ts` (`HOME`).

---

## Para quien toque el código

- Next.js 16 (App Router) y Supabase (Postgres). Sesiones en `lib/auth.ts` y `lib/accounts.ts`; quién es la persona de cada petición, en `lib/user.ts`.
- **Aislamiento:** está en la base de datos (`lib/multi/schema.ts`). Las tablas viven en el esquema `runia` y la app usa unas vistas que solo enseñan las filas de la persona indicada en la cabecera `x-runia-user`. Sin cabecera no sale nada.
- **Cambios de base de datos:** al final de `lib/migrations.ts`. Se aplican solos. Al añadir una columna hay que volver a crear su vista.
- **Copias de seguridad:** `lib/backup.ts`. **Mudanza de copias antiguas:** `lib/multi/transfer.ts`.
- `lib/garmin.ts` y `lib/sync.ts`: actividades y salud. `lib/intervals.ts`: envío al reloj.
- `lib/coach/*`: prompts, contexto, análisis, plan, chat y víspera de carrera. `lib/ai.ts`: Gemini (o Claude, con `AI_PROVIDER=claude`).
- **Marca:** `lib/brand.ts`, `lib/wordmark.ts`, `components/Brand.tsx` y la apertura en `components/Intro.tsx`.
- Nada personal en el código: todo lo de cada persona vive en la base de datos.
