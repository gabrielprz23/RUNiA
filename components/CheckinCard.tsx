import { checkin } from "@/app/actions";

const LEGS = ["Muy cargadas", "Cargadas", "Normal", "Bien", "Frescas"];
const MOOD = ["Fatal", "Flojo", "Normal", "Bien", "Con ganas"];

export default function CheckinCard() {
  return (
    <form action={checkin} className="stack-md" style={{ gap: 12 }}>
      <span className="small" style={{ fontWeight: 600 }}>¿Cómo vienes hoy?</span>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <legend className="xs muted" style={{ marginBottom: 6 }}>Piernas</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
          {LEGS.map((l, i) => (
            <label key={l} className="pill">
              <input type="radio" name="piernas" value={i + 1} required className="sr-only" />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <legend className="xs muted" style={{ marginBottom: 6 }}>Ánimo</legend>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
          {MOOD.map((l, i) => (
            <label key={l} className="pill">
              <input type="radio" name="animo" value={i + 1} required className="sr-only" />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <button className="btn small" style={{ alignSelf: "stretch" }}>Guardar</button>
    </form>
  );
}
