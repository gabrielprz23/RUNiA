import Link from "next/link";
import { notFound } from "next/navigation";
import InviteLink from "@/components/InviteLink";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import { listAccounts, pendingInvites } from "@/lib/accounts";
import { currentAccount } from "@/lib/user";
import { isOldCopy } from "@/lib/multi/moved";
import { localDate, localTime, shortDate } from "@/lib/dates";
import { removeInvite, toggleActive } from "./actions";

export const dynamic = "force-dynamic";

/** Quién usa la app. Solo se ve si a cada uno le funciona la sincronización, nunca sus datos. */
export default async function Personas() {
  if (isOldCopy() || (await currentAccount()).rol !== "dueno") notFound();
  const [people, invites] = await Promise.all([listAccounts(), pendingInvites()]);
  const when = (t: string | null) => (t ? `${shortDate(localDate(t))}, ${localTime(t)}` : null);
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Personas</h1>
        </header>
        <section className="card"><h2 className="h3 display">Invitar</h2><InviteLink /></section>
        {invites.length > 0 && (
          <section className="card">
            <h2 className="h3 display">Invitaciones pendientes</h2>
            {invites.map((i) => (
              <form key={i.hash} action={removeInvite} className="between"><input type="hidden" name="hash" value={i.hash} /><span className="stack" style={{ gap: 0 }}><b className="small">{i.nota}</b><span className="xs muted">Hasta el {shortDate(localDate(i.caduca))}</span></span><button className="link-btn" style={{ color: "var(--muted)" }}>Anular</button></form>
            ))}
          </section>
        )}
        <section className="card">
          <h2 className="h3 display">En la app ({people.length})</h2>
          {people.map((p) => (
            <div key={p.id} className="stack" style={{ gap: 6, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
              <div className="between"><b>{p.nombre ?? p.email}</b>{p.rol === "dueno" && <span className="chip">Tú</span>}</div>
              <span className="small muted" style={{ overflowWrap: "anywhere" }}>{p.email}</span>
              {!p.activa ? <span className="small muted">Acceso en pausa</span> : p.ultimo_error ? <span className="small error">Falla su sincronización: {p.ultimo_error.slice(0, 140)}</span> : <span className="small muted">{when(p.ultima_sync) ? `Sincronizado: ${when(p.ultima_sync)}` : "Aún sin sincronizar"}</span>}
              {p.rol !== "dueno" && (
                <div className="between">
                  <InviteLink cuenta={p.id} />
                  <form action={toggleActive}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="activa" value={p.activa ? "0" : "1"} /><button className="link-btn" style={{ color: "var(--muted)" }}>{p.activa ? "Pausar acceso" : "Reactivar"}</button></form>
                </div>
              )}
            </div>
          ))}
        </section>
      </main>
      <TabBar />
    </>
  );
}
