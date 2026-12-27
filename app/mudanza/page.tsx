import { redirect } from "next/navigation";
import Move from "@/components/Move";
import { isOldCopy } from "@/lib/multi/moved";

export const dynamic = "force-dynamic";

export default function Mudanza() {
  if (!isOldCopy()) redirect("/");
  return (
    <main className="screen no-tabs">
      <h1 className="h1 display">Trasladar mi cuenta</h1>
      <p className="body" style={{ margin: 0 }}>La app pasa a ser única, con una cuenta por persona. Se trasladan entrenos, planes, conversaciones y ajustes. Los datos de esta copia no se borran.</p>
      <Move />
    </main>
  );
}
