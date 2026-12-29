import { WORDMARK as M } from "@/lib/wordmark";

/** Tamaño en pantalla: ancho de la palabra y cuánto más grande sale antes el icono. Las imágenes de arranque
 *  del iPhone (public/icons/arranque) están hechas con estas medidas: si cambian, hay que rehacerlas. */
const WIDTH = 232, ZOOM = 2.2;

/** Apertura: el icono en grande, el punto se une al palo para formar la r y aparece el nombre. Es solo CSS (globals.css, .intro);
 *  la app se va cargando debajo. Se ve al abrir la app, no al cambiar de pantalla: lo decide introScript. */
export default function Intro() {
  const { x, y, width, height } = M.armRect;
  const start = `translate(${M.center.x}px, ${M.center.y}px) scale(${ZOOM}) translate(${-M.logo.x}px, ${-M.logo.y}px)`;
  return (
    <div className="intro" aria-hidden="true">
      <svg width={WIDTH} height={(WIDTH * (M.height + 3)) / M.width} viewBox={`0 ${-M.height} ${M.width} ${M.height + 3}`} style={{ overflow: "visible" }}>
        <g className="intro-all" style={{ "--intro-start": start } as React.CSSProperties}>
          <path className="intro-left" d={M.h + M.a} fill="#fff" />
          <path className="intro-right" d={M.e} fill="#fff" />
          <path className="intro-idot" d={M.iDot} fill="#fff" />
          <g transform="skewX(-16)"><rect className="intro-arm" x={x - 3} y={y} width={width + 3} height={height} fill="#D4F53C" /></g>
          <path d={M.bars} fill="#fff" />
        </g>
      </svg>
    </div>
  );
}

/** Va en la cabecera, antes de pintar nada. sessionStorage se vacía al cerrar la app: una vez por apertura. Tocar la salta. */
export const introScript = `(function(){try{var d=document.documentElement;if(sessionStorage.getItem('intro')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;sessionStorage.setItem('intro','1');d.dataset.intro='';var end=function(){delete d.dataset.intro;removeEventListener('pointerdown',end)};addEventListener('pointerdown',end);setTimeout(end,2050);}catch(e){}})();`;

/** Lo que enseña el iPhone mientras arranca la app: el mismo primer fotograma, para que no haya un salto en blanco. */
export const startupImages = ([[375, 667, 2], [414, 896, 2], [375, 812, 3], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [420, 912, 3], [440, 956, 3]] as const).map(([w, h, k]) => ({
  url: `/icons/arranque/${w}x${h}-${k}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${k}) and (orientation: portrait)`,
}));
