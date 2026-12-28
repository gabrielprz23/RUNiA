export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="screen no-tabs" style={{ justifyContent: "center", minHeight: "100dvh" }}>
      <div className="stack" style={{ alignItems: "center", gap: 8, marginBottom: 12 }}>
        <span className="avatar display" style={{ width: 64, height: 64, fontSize: 26, borderRadius: 18 }}>R</span>
        <h1 className="h1 display">RUNiA</h1>
        <span className="small muted">Tu entrenador personal</span>
      </div>
      <form action="/api/login" method="post" className="card">
        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" className="input" autoComplete="current-password" required autoFocus />
        </div>
        {error && <span className="error" role="alert">{error === "intentos" ? "Demasiados intentos. Espera 15 minutos." : error === "espera" ? "No se ha podido entrar. Prueba en un minuto." : "Contraseña incorrecta"}</span>}
        <button className="btn">Entrar</button>
      </form>
    </main>
  );
}
