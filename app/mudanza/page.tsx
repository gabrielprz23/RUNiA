import { redirect } from "next/navigation";
import Move from "@/components/Move";
import { isOldCopy } from "@/lib/multi/moved";

export const dynamic = "force-dynamic";

export default function Mudanza() {
  if (!isOldCopy()) redirect("/");
  return (
    <main className="screen no-tabs">
      <h1 className="h1 display">RUNiA se muda</h1>
      <p className="body" style={{ margin: 0 }}>Ahora es una sola app para todos, cada uno con su cuenta. Se pasa todo: entrenos, planes, conversaciones y ajustes. Aquí no se borra nada.</p>
      <Move />
    </main>
  );
}
