import Link from "next/link";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";
import { saveCoachKnowledge } from "@/app/actions";
import { getProfile } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** Lo que sabe tu entrenador de ti. Lo mantiene él; aquí puedes leerlo o corregirlo. */
export default async function SobreTi() {
  const p = await getProfile();
  return (
    <>
      <main className="screen">
        <header className="row" style={{ gap: 8 }}>
          <Link href="/perfil" className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Volver"><IconBack /></Link>
          <h1 className="h2 display">Sobre ti</h1>
        </header>
        <form action={saveCoachKnowledge} className="card">
          <div className="field">
            <label htmlFor="about">Historial y cómo entrenas</label>
            <textarea id="about" name="about" className="textarea" style={{ minHeight: 280 }} defaultValue={p.about ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="goals">Objetivos</label>
            <textarea id="goals" name="goals" className="textarea" style={{ minHeight: 120 }} defaultValue={p.goals ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="coach_notes">Lo que ha apuntado de vuestras charlas</label>
            <textarea id="coach_notes" name="coach_notes" className="textarea" style={{ minHeight: 160 }} defaultValue={p.coach_notes ?? ""} placeholder="Aún nada." />
          </div>
          <button className="btn secondary">Guardar</button>
        </form>
      </main>
      <TabBar />
    </>
  );
}
