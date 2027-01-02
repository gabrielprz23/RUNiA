import Link from "next/link";
import AccountForm from "@/components/AccountForm";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import { currentAccount } from "@/lib/user";

export const dynamic = "force-dynamic";

export default async function Cuenta() {
  const a = await currentAccount();
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Correo y contraseña</h1>
        </header>
        <section className="card" style={{ gap: 2 }}><span className="label">Correo</span><span className="body">{a.email}</span></section>
        <AccountForm mode="clave" email={a.email ?? ""} button="Cambiar contraseña" />
        <p className="xs muted" style={{ margin: 0 }}>Al cambiarla se cierra la sesión en tus otros dispositivos.</p>
      </main>
      <TabBar />
    </>
  );
}
