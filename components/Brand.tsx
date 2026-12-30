import { APP_NAME } from "@/lib/brand";
import { WORDMARK } from "@/lib/wordmark";

const Bars = () => (
  <g transform="translate(50 49) skewX(-16) translate(-50 -50)">
    <path d="M20 28h14v46H20zM42 28h14v46H42z" fill="#fff" />
    <path d="M66 28h14v14H66z" fill="#D4F53C" />
  </g>
);

/** El dibujo del icono sin su fondo, para el círculo del entrenador. */
export function Mark({ size = 38 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: "block", flex: "none" }}><Bars /></svg>;
}

/** El entrenador en la barra de abajo: el dibujo del icono con el color de la barra. Con mensajes sin leer, el aviso ocupa el sitio del punto. */
export function IconCoach({ dot = true }: { dot?: boolean }) {
  return (
    <svg className="mark" viewBox="12 19 76 64" aria-hidden="true">
      <g transform="translate(50 51) skewX(-16) translate(-50 -51)">
        <path d="M20 28h14v46H20zM42 28h14v46H42z" fill="currentColor" />
        {dot && <path className="dot" d="M66 28h14v14H66z" />}
      </g>
    </svg>
  );
}

/** El icono de la app: dos barras y el punto. */
export function Logo({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ display: "block", flex: "none" }}>
      <rect width="100" height="100" rx="22.5" fill="#2F45E8" />
      <Bars />
    </svg>
  );
}

/** El nombre dibujado. El brazo de la r, en lima sobre negro y en azul sobre blanco (el lima ahí no se ve). */
export function Wordmark({ height = 34 }: { height?: number }) {
  const { width: w, height: h, letters, arm } = WORDMARK, m = 4;
  return (
    <svg role="img" aria-label={APP_NAME} height={height} width={(height * w) / (h + m)} viewBox={`0 ${-h} ${w} ${h + m}`} style={{ display: "block" }}>
      <path d={arm} fill="var(--logo-dot)" />
      <path d={letters} fill="currentColor" />
    </svg>
  );
}
