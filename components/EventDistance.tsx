"use client";
import { useState } from "react";
import { HYBRID_OPTIONS } from "@/lib/hybrid-race";

/** Distancia del evento. En una híbrida con otro formato se piden los tramos que se corren. */
export default function EventDistance() {
  const [v, setV] = useState("10K");
  const hybrid = v === "Híbrida" || HYBRID_OPTIONS.some((o) => o.value === v);
  return (
    <>
      <div className="field">
        <label htmlFor="ev_dist">Distancia o prueba</label>
        <select id="ev_dist" name="distance" className="select" value={v} onChange={(e) => setV(e.target.value)}>
          <optgroup label="Carrera a pie">
            {["5K", "10K", "15K", "Media maratón", "Maratón", "Trail", "Cross", "Otra"].map((d) => <option key={d}>{d}</option>)}
          </optgroup>
          <optgroup label="Competición híbrida">
            {HYBRID_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            <option value="Híbrida">Otra híbrida</option>
          </optgroup>
        </select>
      </div>
      {v === "Híbrida" && (
        <div className="grid2">
          <div className="field"><label htmlFor="ev_tn">Tramos corriendo</label><input id="ev_tn" name="tramos" type="number" inputMode="numeric" min={2} max={40} required className="input" placeholder="6" /></div>
          <div className="field"><label htmlFor="ev_tm">Metros por tramo</label><input id="ev_tm" name="metros" type="number" inputMode="numeric" min={50} max={5000} required className="input" placeholder="800" /></div>
        </div>
      )}
      {hybrid && <span className="xs muted">El plan prepara la carrera de la prueba, no las estaciones.</span>}
    </>
  );
}
