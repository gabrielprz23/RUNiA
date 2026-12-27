import Link from "next/link";
import KeysForm from "@/components/KeysForm";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";

export const dynamic = "force-dynamic";

export default function Conexiones() {
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h1 display">Conexiones</h1>
        </header>
        <KeysForm />
      </main>
      <TabBar />
    </>
  );
}
