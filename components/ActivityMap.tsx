"use client";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

// Mapas de OpenFreeMap: gratis, sin clave y con un estilo limpio
const STYLE_LIGHT = "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";
// Plan B si OpenFreeMap fallara: OpenStreetMap estándar
const osmFallback = (dark: boolean) => ({
  version: 8 as const,
  sources: { osm: { type: "raster" as const, tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap" } },
  layers: [
    { id: "bg", type: "background" as const, paint: { "background-color": dark ? "#121417" : "#F4F4F1" } },
    // En gris y suave para que no sea tan "recargado"
    { id: "osm", type: "raster" as const, source: "osm", paint: dark
      ? { "raster-saturation": -1, "raster-brightness-max": 0.45, "raster-contrast": -0.2 }
      : { "raster-saturation": -1, "raster-opacity": 0.55, "raster-contrast": -0.2 } },
  ],
});

export default function ActivityMap({ track, styles }: { track: [number, number][]; styles?: { light: string; dark: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("maplibre-gl").Map | null = null;
    let cancelled = false;
    (async () => {
      const maplibregl = await import("maplibre-gl");
      if (cancelled || !ref.current) return;
      // El "worker" de MapLibre se sirve desde /public (Next no lo empaqueta bien por su cuenta)
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      const dark = document.documentElement.dataset.theme === "dark";
      const coords = track.map(([lat, lon]) => [lon, lat] as [number, number]);
      const lons = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
      const bounds: [[number, number], [number, number]] = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
      const m = new maplibregl.Map({
        container: ref.current,
        style: dark ? styles?.dark ?? STYLE_DARK : styles?.light ?? STYLE_LIGHT,
        bounds,
        fitBoundsOptions: { padding: 28 },
        attributionControl: false,
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
      });
      map = m;
      m.touchZoomRotate.disableRotation();
      // Créditos del mapa: solo un icono "i" discreto; al tocarlo se despliegan
      m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
      const collapse = () => ref.current?.querySelectorAll(".maplibregl-ctrl-attrib").forEach((el) => el.classList.remove("maplibregl-compact-show"));
      m.once("load", collapse);
      m.once("idle", collapse);
      let loaded = false;
      let markersAdded = false;
      let fellBack = false;
      const color = "#D4F53C"; // amarillo de RUNiA
      const addRoute = () => {
        if (m.getSource("route")) return;
        m.addSource("route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
        m.addLayer({ id: "route-casing", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#0B0B0C", "line-width": 8, "line-opacity": dark ? 0.9 : 0.75 } });
        m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": color, "line-width": 4 } });
        if (!markersAdded) {
          markersAdded = true;
          // Inicio (triángulo de "play") y fin (bandera), en amarillo
          const pin = (svg: string, label: string) => {
            const el = document.createElement("div");
            el.setAttribute("aria-label", label);
            el.style.cssText = "width:26px;height:26px;border-radius:13px;background:#D4F53C;border:2px solid #0B0B0C;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)";
            el.innerHTML = svg;
            return el;
          };
          const play = '<svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="#0B0B0C"/></svg>';
          const flag = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0B0B0C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>';
          new maplibregl.Marker({ element: pin(play, "Inicio") }).setLngLat(coords[0]).addTo(m);
          new maplibregl.Marker({ element: pin(flag, "Fin") }).setLngLat(coords[coords.length - 1]).addTo(m);
        }
      };
      // El recorrido se (re)añade cada vez que el estilo del mapa termina de cargar
      m.on("style.load", addRoute);
      m.on("styledata", () => { if (m.isStyleLoaded()) addRoute(); });
      m.on("load", () => { loaded = true; });
      const fallBack = () => {
        if (fellBack || cancelled) return;
        fellBack = true;
        m.setStyle(osmFallback(dark), { diff: false });
      };
      // Solo si falla el estilo entero (no por un trozo de mapa suelto)
      m.on("error", (e) => {
        const ev = e as unknown as { tile?: unknown; sourceId?: string };
        if (!loaded && !ev.tile && !ev.sourceId && !m.isStyleLoaded()) fallBack();
      });
      setTimeout(() => { if (!loaded && !m.isStyleLoaded()) fallBack(); }, 8000);
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [track]);
  return <div ref={ref} role="img" aria-label="Mapa del recorrido" style={{ height: 230, borderRadius: 18, overflow: "hidden", background: "var(--track)" }} />;
}
