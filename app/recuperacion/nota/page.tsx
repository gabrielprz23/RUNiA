import Link from "next/link";
import TabBar from "@/components/TabBar";
import { IconBack } from "@/components/icons";

export const dynamic = "force-static";

const ITEMS: [string, string, string][] = [
  ["Variabilidad de la frecuencia cardiaca (VFC)", "35 %", "Se compara el valor nocturno con su media y su dispersión habituales. Un valor igual o superior a la media obtiene la puntuación máxima; la puntuación desciende a medida que el valor se aleja por debajo de su rango normal."],
  ["Sueño", "30 %", "Combina la duración del sueño (8 h o más equivalen a 100; 7 h, a unos 82; 6 h, a unos 60) con la puntuación de calidad que registra el reloj."],
  ["Frecuencia cardiaca en reposo", "20 %", "Se compara con su media reciente. Valores iguales o inferiores obtienen una puntuación alta; un aumento de unas 5 pulsaciones sobre lo habitual la sitúa en torno a 45."],
  ["Body Battery", "15 %", "Se utiliza el valor máximo del día que proporciona el reloj."],
  ["Valoración subjetiva", "15 %", "Estado de piernas y ánimo indicado en el registro diario, cuando existe."],
];

export default function NotaPage() {
  return (
    <>
      <main className="screen">
        <header className="between">
          <Link href="/recuperacion" className="icon-btn" aria-label="Volver"><IconBack /></Link>
        </header>
        <h1 className="h1 display">Cálculo de la nota de recuperación</h1>
        <p className="body">La nota de recuperación (0-100) es una media ponderada de cinco indicadores. Cada indicador se puntúa de 0 a 100 en relación con <b style={{ color: "var(--ink)" }}>los valores habituales del propio usuario</b> durante las últimas semanas, no con valores de referencia generales.</p>
        <div className="stack" style={{ gap: 0 }}>
          {ITEMS.map(([k, w, t], i) => (
            <div key={k} className="stack" style={{ gap: 4, padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <div className="between"><b className="h4">{k}</b><span className="chip" style={{ whiteSpace: "nowrap", flex: "none" }}>{w}</span></div>
              <span className="small" style={{ color: "var(--body)" }}>{t}</span>
            </div>
          ))}
        </div>
        <p className="body small">Si algún indicador no está disponible, la media se calcula con los restantes, redistribuyendo su peso. La nota es coherente con el estado mostrado: <b style={{ color: "var(--ok)" }}>verde</b> (70-100), <b style={{ color: "#D99A06" }}>ámbar</b> (45-69) y <b style={{ color: "var(--danger)" }}>rojo</b> (0-44).</p>
      </main>
      <TabBar />
    </>
  );
}
