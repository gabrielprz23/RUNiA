import { notFound } from "next/navigation";
import { currentAccount } from "@/lib/user";
import Link from "next/link";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import { isOldCopy } from "@/lib/multi/moved";
import { checkSetup } from "@/lib/onboarding";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Estado de la instalación: qué está bien conectado y qué falta. */
export default async function Estado() {
  if ((await currentAccount()).rol !== "dueno") notFound();
  const checks = await checkSetup();
  const sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
  const msg = process.env.VERCEL_GIT_COMMIT_MESSAGE?.split("\n")[0];
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Estado de la instalación</h1>
        </header>
        <section className="card" style={{ gap: 12 }}>
          {checks.map((c) => (
            <div key={c.key} className="row" style={{ alignItems: "flex-start", gap: 10 }}>
              <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 11, flex: "none", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, color: "#fff", background: c.ok ? "var(--ok)" : c.optional ? "var(--muted)" : "var(--danger)" }}>{c.ok ? "✓" : c.optional ? "–" : "!"}</span>
              <div className="stack" style={{ gap: 2 }}>
                <b className="small">{c.label}{c.optional ? <span className="muted" style={{ fontWeight: 400 }}> · opcional</span> : null}</b>
                <span className="xs muted" style={{ lineHeight: 1.45 }}>{c.info}</span>
              </div>
            </div>
          ))}
        </section>
        {!isOldCopy() && <section className="card tight"><div className="between"><span className="body">Copias de seguridad</span><Link href="/perfil/copias" className="small" style={{ fontWeight: 600 }}>Ver</Link></div></section>}
        {sha && (
          <section className="card tight">
            <div className="between small"><span className="muted">Versión</span><b>{sha}</b></div>
            {msg && <span className="xs muted">{msg}</span>}
          </section>
        )}
      </main>
      <TabBar />
    </>
  );
}
