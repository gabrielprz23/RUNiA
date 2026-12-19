import Link from "next/link";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";

export const dynamic = "force-static";

const ITEMS: [string, string, string][] = [
  ["VFC", "35 %", "Si tu VFC de esta noche está en tu media o por encima, casi 100. Cuanto más por debajo de lo normal en ti, más baja."],
  ["Sueño", "30 %", "Mezcla las horas (8 h o más = 100, 7 h ≈ 82, 6 h ≈ 60) con la nota de sueño de tu reloj."],
  ["FC en reposo", "20 %", "En tu media o por debajo, alta. Unas 5 pulsaciones por encima de lo normal, ≈ 45."],
  ["Body Battery", "15 %", "Tal cual la da tu reloj (el máximo del día)."],
  ["Cómo dices que estás", "15 %", "Si ese día has puesto cómo tienes las piernas y el ánimo."],
];

export default function NotaPage() {
  return (
    <>
      <main className="screen">
        <header className="between">
          <Link href="/recuperacion" className="icon-btn" aria-label="Volver"><IconBack /></Link>
        </header>
        <h1 className="h1 display">Cómo se calcula la nota</h1>
        <p className="body">Cada dato se puntúa del 0 al 100 comparándolo con <b style={{ color: "var(--ink)" }}>lo normal en ti</b> en las últimas semanas, y la nota es la media con estos pesos:</p>
        <div className="stack" style={{ gap: 0 }}>
          {ITEMS.map(([k, w, t], i) => (
            <div key={k} className="stack" style={{ gap: 4, padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div className="between"><b style={{ fontSize: 16 }}>{k}</b><span className="chip">{w}</span></div>
              <span className="small" style={{ color: "var(--body)" }}>{t}</span>
            </div>
          ))}
        </div>
        <p className="body small">Si falta algún dato, la media se hace con los que haya. La nota siempre cuadra con el color: <b style={{ color: "var(--ok)" }}>verde</b> de 70 a 100, <b style={{ color: "#D99A06" }}>ámbar</b> de 45 a 69 y <b style={{ color: "var(--danger)" }}>rojo</b> por debajo de 45.</p>
      </main>
      <TabBar />
    </>
  );
}
