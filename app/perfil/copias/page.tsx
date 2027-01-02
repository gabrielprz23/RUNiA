import Link from "next/link";
import { notFound } from "next/navigation";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import SubmitButton from "@/components/SubmitButton";
import { listAccounts } from "@/lib/accounts";
import { listBackups, type BackupState } from "@/lib/backup";
import { shortDate } from "@/lib/dates";
import { kvGet } from "@/lib/db";
import { isOldCopy } from "@/lib/multi/moved";
import { asUser, currentAccount } from "@/lib/user";
import { backupNow, restore } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const label = (name: string) => `${shortDate(name.slice(0, 10))}${name.includes("-antes") ? " · antes de recuperar" : ""}`;

export default async function Copias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  if (isOldCopy() || (await currentAccount()).rol !== "dueno") notFound();
  const { ok, error } = await searchParams;
  const people = await Promise.all((await listAccounts()).map(async (a) => ({
    a, last: await asUser(a.id, () => kvGet<BackupState>("copia")).catch(() => null),
    list: await listBackups(a.id).catch((e) => (e as Error).message),
  })));
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil/estado" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Copias de seguridad</h1>
        </header>
        {(ok || error) && <span className={error ? "error" : "small"} role="status">{(error ?? ok ?? "").slice(0, 300)}</span>}
        <form action={backupNow} className="card" style={{ gap: 10 }}>
          <span className="small muted">Una por semana. Se guardan las 8 últimas.</span>
          <SubmitButton className="btn" pending="Guardando…">Hacer una copia ahora</SubmitButton>
        </form>
        {people.map(({ a, last, list }) => (
          <section key={a.id} className="card" style={{ gap: 8 }}>
            <div className="between"><b>{a.nombre ?? a.email}</b>{last && !last.ok && <span className="xs error">Falló la última</span>}</div>
            {last?.error && <span className="xs muted" style={{ overflowWrap: "anywhere" }}>{last.error}</span>}
            {typeof list === "string" ? <span className="xs muted" style={{ overflowWrap: "anywhere" }}>{list}</span> : !list.length ? <span className="small muted">Aún sin copias</span> : (
              <>
                <span className="small muted">Última: {label(list[0].name)} · {list[0].kb} KB</span>
                <details>
                  <summary className="small" style={{ fontWeight: 600 }}>Recuperar</summary>
                  <form action={restore} className="stack" style={{ gap: 10, marginTop: 10 }}>
                    <input type="hidden" name="id" value={a.id} />
                    <div className="field"><label htmlFor={`c-${a.id}`}>Copia</label><select id={`c-${a.id}`} name="copia" className="input" style={{ fontSize: 16 }}>{list.map((f) => <option key={f.name} value={f.name}>{label(f.name)}</option>)}</select></div>
                    <div className="field"><label htmlFor={`r-${a.id}`}>Escribe RECUPERAR</label><input id={`r-${a.id}`} name="confirmar" className="input" style={{ fontSize: 16 }} autoComplete="off" autoCapitalize="characters" required /></div>
                    <span className="xs muted">Sus datos vuelven a ese día. Lo posterior se pierde, pero antes se guarda una copia de cómo está ahora.</span>
                    <SubmitButton className="btn secondary" pending="Recuperando…">Recuperar</SubmitButton>
                  </form>
                </details>
              </>
            )}
          </section>
        ))}
      </main>
      <TabBar />
    </>
  );
}
