import TabBar from "./TabBar";

/** Pantalla de carga: aparece al instante al cambiar de pestaña mientras llegan los datos. */
export default function Skeleton({ title, blocks = [140, 220, 120], tabs = true }: { title?: string; blocks?: number[]; tabs?: boolean }) {
  return (
    <>
      <main className={`screen${tabs ? "" : " no-tabs"}`} aria-busy="true" aria-label="Cargando">
        {title ? <h1 className="h1 display">{title}</h1> : <span className="skel" style={{ height: 34, width: "55%", borderRadius: 10 }} />}
        {blocks.map((h, i) => <div key={i} className="skel card" style={{ height: h }} />)}
      </main>
      {tabs && <TabBar />}
    </>
  );
}
