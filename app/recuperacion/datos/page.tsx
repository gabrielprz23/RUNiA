import TabBar from "@/components/TabBar";
import BackButton from "@/components/BackButton";

export const dynamic = "force-static";

const ITEMS: { id: string; k: string; t: string }[] = [
  { id: "sueno", k: "Sueño", t: "Duración total del sueño registrada por el reloj. Una duración inferior a 6 horas durante varias noches consecutivas se asocia a una peor recuperación y a un menor rendimiento." },
  { id: "vfc", k: "Variabilidad de la frecuencia cardiaca (VFC)", t: "Variación del intervalo entre latidos medida durante la noche. Se interpreta siempre respecto a los valores habituales de cada persona: un valor superior a la media indica buena recuperación; uno inferior puede reflejar fatiga, estrés, falta de sueño o el inicio de una enfermedad." },
  { id: "fc", k: "Frecuencia cardiaca en reposo", t: "Frecuencia cardiaca más baja registrada en el día. Un aumento de 3 a 5 pulsaciones por minuto sobre la media habitual suele indicar fatiga acumulada, descanso insuficiente o un proceso infeccioso incipiente." },
  { id: "bb", k: "Body Battery", t: "Estimación de la energía disponible (0-100) que calcula Garmin a partir de la frecuencia cardiaca, la VFC y la actividad. Se muestra el valor máximo de cada día. Es un indicador orientativo." },
  { id: "franja", k: "Franja sombreada", t: "Rango habitual de cada indicador: media de los días anteriores más y menos una desviación típica. Los valores fuera de la franja son los que merecen atención." },
  { id: "carga", k: "Carga semanal", t: "Suma de la carga de todas las sesiones de la semana. La carga de cada sesión se calcula a partir de su duración y de su intensidad relativa (frecuencia cardiaca media respecto a la de reposo y la máxima), de modo que una sesión corta e intensa puede equivaler a una larga y suave." },
  { id: "aviso", k: "Avisos de carga", t: "Se compara la última semana completa con la media de las cuatro anteriores. Un aumento superior al 30 % se asocia a un mayor riesgo de lesión; una carga inferior al 60 % corresponde a una semana de descarga o de menor volumen." },
];

export default function DatosPage() {
  return (
    <>
      <main className="screen">
        <header className="between">
          <BackButton fallback="/recuperacion" />
        </header>
        <h1 className="h1 display">Indicadores de recuperación y carga</h1>
        <p className="body">Todos los indicadores se interpretan en relación con los valores habituales del propio usuario, no con valores de referencia generales.</p>
        <div className="stack" style={{ gap: 0 }}>
          {ITEMS.map((x, i) => (
            <div key={x.id} id={x.id} className="stack" style={{ gap: 4, padding: "12px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <b style={{ fontSize: 16 }}>{x.k}</b>
              <span className="small" style={{ color: "var(--body)" }}>{x.t}</span>
            </div>
          ))}
        </div>
      </main>
      <TabBar />
    </>
  );
}
