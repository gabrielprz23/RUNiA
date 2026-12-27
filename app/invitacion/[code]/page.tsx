import { APP_INITIAL, APP_NAME, APP_TAGLINE } from "@/lib/brand";
import AccountForm from "@/components/AccountForm";
import { findInvite, getAccount } from "@/lib/accounts";
import { isOldCopy } from "@/lib/multi/moved";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { robots: "noindex", referrer: "no-referrer" };

export default async function Invitacion({ params }: { params: Promise<{ code: string }> }) {
  if (isOldCopy()) notFound();
  const { code } = await params, inv = await findInvite(code).catch(() => null);
  const reset = inv?.tipo === "clave", account = reset && inv?.cuenta_id ? await getAccount(inv.cuenta_id) : null;
  return (
    <main className="screen no-tabs" style={{ justifyContent: "center", minHeight: "100dvh" }}>
      <div className="stack" style={{ alignItems: "center", gap: 8, marginBottom: 12, textAlign: "center" }}>
        <span className="avatar display" style={{ width: 64, height: 64, fontSize: 26, borderRadius: 18 }}>{APP_INITIAL}</span>
        <h1 className="h1 display">{!inv ? "Invitación caducada" : reset ? "Nueva contraseña" : "Crear cuenta"}</h1>
        <span className="small muted">{!inv ? "Solicita un nuevo enlace." : reset ? account?.email : `${APP_NAME} · ${APP_TAGLINE}`}</span>
      </div>
      {inv && <AccountForm mode={reset ? "olvidada" : "invitacion"} code={code} email={account?.email ?? ""} next={reset ? "/" : "/bienvenida"} button={reset ? "Guardar" : "Crear cuenta"} />}
    </main>
  );
}
