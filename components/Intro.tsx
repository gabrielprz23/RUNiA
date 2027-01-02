import { WORDMARK as M } from "@/lib/wordmark";

/** Tamaño en pantalla: ancho de la palabra y cuánto más grande sale antes el icono. Las imágenes de arranque
 *  del iPhone (public/icons/arranque) están hechas con estas medidas: si cambian, hay que rehacerlas. */
const WIDTH = 232, ZOOM = 2.2;

/** Apertura: el icono en grande, el punto se une al palo para formar la r y aparece el nombre. Es solo CSS (globals.css, .intro);
 *  la app se va cargando debajo. Se ve al abrir la app, no al cambiar de pantalla: lo decide introScript.
 *  Cada pieza es un elemento suelto y todo está dibujado en grande y se reduce: así lo mueve la gráfica del móvil
 *  (no da tirones aunque la app esté cargando) y se ve nítido desde el principio. */
export default function Intro() {
  const u = (WIDTH * ZOOM) / M.width, H = M.height + 3, { x, y, width, height } = M.armRect;
  const piece = (cls: string, d: string) => (
    <svg className={cls} viewBox={`0 ${-M.height} ${M.width} ${H}`}><path d={d} fill="#fff" /></svg>
  );
  const vars = { "--u": `${u}px`, "--end": 1 / ZOOM, "--dx": `${(M.center.x - M.logo.x) * u}px`, "--dy": `${(M.center.y - M.logo.y) * u}px`, width: M.width * u, height: H * u, transformOrigin: `${M.logo.x * u}px ${(M.logo.y + M.height) * u}px` };
  // El brazo, sin inclinar, colocado por su esquina de arriba (la inclinación se la da el CSS)
  const arm = { left: (x - 3 + Math.tan((16 * Math.PI) / 180) * -y) * u, top: (y + M.height) * u, width: (width + 3) * u, height: height * u };
  return (
    <div className="intro" aria-hidden="true">
      <div className="intro-all" style={vars as React.CSSProperties}>
        {piece("intro-left", M.h + M.a)}
        {piece("intro-right", M.e)}
        {piece("intro-idot", M.iDot)}
        <div className="intro-arm" style={arm} />
        {piece("", M.bars)}
      </div>
    </div>
  );
}

/** Va en la cabecera, antes de pintar nada. sessionStorage se vacía al cerrar la app: una vez por apertura. Tocar la salta.
 *  Guarda cuándo empezó: si la app cambia de página a mitad (de Hoy a la bienvenida), sigue por donde iba (--ya).
 *  Sale también con «Reducir movimiento» activado, a propósito: lo pidió Gabriel, es corta y se puede saltar. */
export const introScript = `(function(){try{var d=document.documentElement,s=sessionStorage,t=s.getItem('intro'),ya=t===null?0:Date.now()-Number(t);if(ya<0||ya>2500)return;if(t===null)s.setItem('intro',String(Date.now()));d.style.setProperty('--ya',ya+'ms');d.dataset.intro='';var fin=function(){delete d.dataset.intro;d.style.removeProperty('--ya');removeEventListener('pointerdown',salta)},salta=function(){s.setItem('intro','0');fin()};addEventListener('pointerdown',salta);setTimeout(fin,2700-ya);}catch(e){}})();`;

/** Lo que enseña el iPhone mientras arranca la app: el mismo primer fotograma, para que no haya un salto en blanco. */
export const startupImages = ([[375, 667, 2], [414, 896, 2], [375, 812, 3], [414, 896, 3], [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [420, 912, 3], [440, 956, 3]] as const).map(([w, h, k]) => ({
  url: `/icons/arranque/${w}x${h}-${k}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${k}) and (orientation: portrait)`,
}));
