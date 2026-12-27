import { APP_INITIAL, APP_NAME, APP_TAGLINE } from "@/lib/brand";
import AccountForm from "@/components/AccountForm";
import { getOwner } from "@/lib/accounts";
import { ensureShared } from "@/lib/migrations";
import { isOldCopy } from "@/lib/multi/moved";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams, old = isOldCopy();
  const base = await ensureShared();
  const first = !old && base.ok && !(await getOwner())?.clave_hash;
  return (
    <main className="screen no-tabs" style={{ justifyContent: "center", minHeight: "100dvh" }}>
      <div className="stack" style={{ alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span className="avatar display" style={{ width: 64, height: 64, fontSize: 26, borderRadius: 18 }}>{APP_INITIAL}</span>
        <h1 className="h1 display">{APP_NAME}</h1>
        <span className="small muted">{first ? "Activa tu cuenta" : APP_TAGLINE}</span>
      </div>
      {!base.ok ? <section className="card"><span className="body">Estamos actualizando la app. Vuelve a abrirla en un minuto.</span><span className="xs muted">{base.error}</span></section>
        : first ? <AccountForm mode="activar" button="Activar" />
        : (
          <form action="/api/login" method="post" className="card">
            {!old && (
              <div className="field">
                <label htmlFor="email">Correo</label>
                <input id="email" name="email" type="email" className="input" autoComplete="username" autoCapitalize="none" required />
              </div>
            )}
            <div className="field">
              <label htmlFor="password">Contraseña</label>
              <input id="password" name="password" type="password" className="input" autoComplete="current-password" required />
            </div>
            {error && <span className="error" role="alert">{error.slice(0, 120)}</span>}
            <button className="btn">Entrar</button>
          </form>
        )}
    </main>
  );
}
