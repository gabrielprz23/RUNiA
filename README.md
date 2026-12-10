# RUNiA 🏃‍♂️

Tu entrenador personal de running. Se conecta a tu Garmin, analiza cada entreno, te prepara la semana, te manda los entrenos al reloj y puedes hablar con él como con un entrenador de verdad.

Cada persona tiene **su propia copia**: tus datos están solo en tu base de datos y nadie más los ve. Todo es **gratis**, y tu copia se actualiza sola cuando la app original mejora.

Se monta en unos **40 minutos desde un ordenador**, siguiendo los pasos en orden. No hace falta saber programar.

---

## Antes de empezar

Necesitas:

- Un **ordenador** con Chrome, Safari o Edge.
- Tu **reloj Garmin** ya enlazado a la app Garmin Connect del móvil.
- Un **bloc de notas** a mano para ir apuntando las claves que vas a sacar. Son como contraseñas: no las compartas con nadie.

Vas a crear 4 cuentas gratuitas: **GitHub**, **Supabase**, **Google AI Studio** y **Vercel**.

---

## Paso 1 · Tu copia del código (GitHub)

1. Crea una cuenta en [github.com](https://github.com) (o entra si ya tienes).
2. Vuelve a esta página y pulsa **Fork** (arriba a la derecha) → **Create fork**. Ya tienes tu copia: `github.com/TU-USUARIO/RUNiA`.
3. En **tu copia**, abre la pestaña **Actions** y pulsa **I understand my workflows, go ahead and enable them**. Esto activa las actualizaciones automáticas.

## Paso 2 · La base de datos (Supabase)

1. Crea una cuenta en [supabase.com](https://supabase.com) y pulsa **New project**.
   - Nombre: `runia`.
   - **Database password**: invéntate una y apúntala (no la vas a necesitar en la app, pero guárdala).
   - Región: **West EU** (o la más cercana).
2. Espera a que termine de crearse (1-2 minutos).
3. En el menú de la izquierda, abre **SQL Editor** → **New query**.
4. En tu copia de GitHub, abre el archivo `supabase/schema.sql`, pulsa el botón de **copiar** (dos cuadraditos, arriba a la derecha del archivo), pégalo en Supabase y pulsa **Run**. Tiene que decir *Success*.
5. Ve a **Project Settings** → **API Keys** (o **API**) y apunta:
   - la **Project URL** (algo como `https://abcd.supabase.co`). A veces está en **Project Settings → Data API**.
   - la **secret key** (empieza por `sb_secret_`; en proyectos antiguos se llama `service_role`).

## Paso 3 · Tu clave de Garmin

1. Entra en [connect.garmin.com](https://connect.garmin.com) desde el ordenador.
2. Busca la página **Personal API Key** y pulsa **Create Key**.
3. Acepta las condiciones y elige la caducidad (te recomiendo **1 año**).
4. **Cópiala en ese momento** y apúntala: Garmin solo la enseña una vez.

## Paso 4 · El cerebro del entrenador (Google AI Studio)

1. Entra en [aistudio.google.com](https://aistudio.google.com) con tu cuenta de Google.
2. Pulsa **Get API key** → **Create API key**.
3. Apunta la clave (empieza por `AI…`). El plan gratuito es suficiente para RUNiA.

## Paso 5 · Publica la app (Vercel)

1. Crea una cuenta en [vercel.com](https://vercel.com) **entrando con GitHub** (plan **Hobby**, el gratuito).
2. Pulsa **Add New… → Project** y, en la lista, pulsa **Import** al lado de tu copia de `RUNiA`.
3. Antes de darle a **Deploy**, abre **Environment Variables** y añade estas, una por una (nombre a la izquierda, valor a la derecha):

| Nombre | Qué poner |
|---|---|
| `APP_PASSWORD` | La contraseña con la que entrarás en tu RUNiA (invéntatela) |
| `AUTH_SECRET` | Un texto largo inventado, de al menos 32 caracteres (aporrea el teclado) |
| `CRON_SECRET` | Otro texto largo inventado, distinto del anterior. **Apúntalo**: lo usarás en el paso 6 |
| `SUPABASE_URL` | La Project URL del paso 2 |
| `SUPABASE_SECRET_KEY` | La secret key del paso 2 |
| `GARMIN_API_KEY` | Tu clave de Garmin del paso 3 |
| `GEMINI_API_KEY` | Tu clave de Google del paso 4 |

4. Pulsa **Deploy** y espera 1-2 minutos. Vercel te dará la dirección de tu app, algo como `https://runia-tuusuario.vercel.app`. **Apúntala.**

## Paso 6 · Sincronización automática con Garmin

1. En Supabase → **SQL Editor** → **New query**.
2. Copia el archivo `supabase/cron.sql` de tu copia de GitHub y pégalo. **Antes de darle a Run**, cambia dos cosas:
   - `https://TU-APP.vercel.app` por la dirección de tu app (paso 5).
   - `TU_CRON_SECRET` por tu `CRON_SECRET` (paso 5).
3. Pulsa **Run**. Desde ahora RUNiA mira tu Garmin cada 20 minutos.

## Paso 7 · Ponla en tu móvil

**iPhone:** abre la dirección de tu app en **Safari**, entra con tu contraseña, pulsa **compartir** (el cuadrado con la flecha) → **Añadir a pantalla de inicio**.

**Android:** ábrela en **Chrome** → menú (⋮) → **Añadir a pantalla de inicio**.

Ábrela siempre desde ese icono.

## Paso 8 · La bienvenida

La primera vez que entras, RUNiA te recibe con una bienvenida de unos 5 minutos:

1. Te explica cómo funciona.
2. Comprueba que todo está bien conectado. Si algo sale en rojo, te dice qué falta.
3. Te pregunta por tu semana tipo (qué días corres y qué otros deportes haces).
4. Trae tu último año de entrenos de Garmin y te enseña lo que ve: kilómetros por semana, ritmos, tus tramos más rápidos, VO2máx…
5. Te pregunta lo que Garmin no sabe: tu experiencia, tus marcas, lesiones y tu objetivo.
6. Tu entrenador te escribe su primera valoración y te prepara los primeros entrenos.

Contéstale en el chat a lo que te pregunte: con eso afina tu plan.

**Activa las notificaciones:** icono de persona (arriba a la derecha) → **Notificaciones → Activar**. Te avisa la noche antes de cada entreno, cuando analiza uno y el domingo con la revisión de la semana.

---

## Opcional · Los entrenos directos al reloj (Intervals.icu)

RUNiA puede mandar cada sesión de carrera, paso a paso, al calendario de tu Garmin. Lo hace a través de [Intervals.icu](https://intervals.icu), que es gratis.

1. Crea una cuenta en [intervals.icu](https://intervals.icu) y, en **Settings → Connections**, conecta **Garmin** (marca que pueda **subir entrenos a Garmin**).
2. En **Settings → Developer Settings**, apunta tu **Athlete ID** (empieza por `i`) y crea una **API Key**.
3. En Vercel → tu proyecto → **Settings → Environment Variables**, añade:
   - `INTERVALS_ATHLETE_ID` = tu Athlete ID
   - `INTERVALS_API_KEY` = tu API Key
4. En **Deployments**, en el último, pulsa los tres puntos → **Redeploy**.

En **Hoy**, al lado de cada entreno verás un icono de reloj: verde si ya está en tu Garmin.

## Actualizaciones

Tu copia se actualiza sola cada noche: GitHub trae lo nuevo de la app original y Vercel lo publica. Tus datos no se tocan, y si una versión nueva necesita cambios en la base de datos, la app los hace sola.

Para asegurarte de que Vercel siempre publica las actualizaciones (recomendado, 2 minutos):

1. En Vercel → tu proyecto → **Settings → Git → Deploy Hooks**: nombre `actualizar`, rama `main` → **Create Hook**. Copia la dirección que te da.
2. En tu copia de GitHub → **Settings → Secrets and variables → Actions → New repository secret**: nombre `VERCEL_DEPLOY_HOOK`, valor la dirección que copiaste → **Add secret**.

Para actualizar en el momento: en tu copia de GitHub, **Actions → Actualizar RUNiA → Run workflow**. Si alguna vez falla, pulsa **Sync fork → Update branch** en la página principal de tu copia.

## Si algo falla

Entra en RUNiA → icono de persona → **Estado de la instalación**. Te dice qué está bien y qué falta.

- **"Falta la variable de entorno…"**: revisa en Vercel → **Settings → Environment Variables** que esté bien escrita y, luego, en **Deployments** pulsa **Redeploy**.
- **Garmin da error 401 o 403**: la clave está mal copiada o ha caducado. Crea una nueva en Garmin Connect, cámbiala en Vercel y vuelve a publicar (**Redeploy**).
- **"Se ha alcanzado el límite gratuito"** de la IA: espera un rato. El plan gratuito de Gemini tiene un tope de usos por minuto y por día; se renueva cada mañana.
- **Faltan las tablas**: repite el paso 2.4 (`supabase/schema.sql`).

## Qué hace RUNiA

- **Hoy:** el entreno del día paso a paso, aviso si va a hacer calor, tu estado de recuperación (verde, ámbar o rojo) y tu racha de semanas cumpliendo.
- **Plan:** la semana con lo planificado y lo hecho, y la estimación de tu tiempo para la carrera.
- **Actividades:** gráficas, zonas, parciales por km o por pasos del entreno, y el análisis del entrenador. En el hybrid o CrossFit, la foto de la pizarra.
- **Recuperación:** sueño, VFC, FC en reposo, Body Battery y carga de los últimos 30 días.
- **Entrenador:** un chat que puede cambiarte el plan. La víspera de cada carrera te escribe cómo llegas y tu plan de carrera.

---

## Para quien toque el código

- Next.js 16 (App Router) + Supabase (Postgres). Una sola contraseña de acceso (`proxy.ts`).
- `lib/garmin.ts`: cliente de la Garmin Connect Personal API. `lib/sync.ts`: actividades y salud diaria.
- `lib/coach/*`: prompts, contexto, análisis, plan semanal, chat y víspera de carrera. `lib/ai.ts`: Gemini (o Claude con `AI_PROVIDER=claude` y `ANTHROPIC_API_KEY`).
- `components/Onboarding.tsx` + `app/api/onboarding/*`: la bienvenida. `lib/capabilities.ts`: lo que se deduce del historial de Garmin.
- **Nada personal en el código**: todo lo de cada usuario vive en su base de datos.
- **Cambios de base de datos**: añádelos al final de `lib/migrations.ts`; cada copia los aplica sola (función `runia_exec` de `schema.sql`).
- `.github/workflows/actualizar.yml`: la actualización nocturna de las copias.
