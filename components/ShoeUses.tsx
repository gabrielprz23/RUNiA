import { SHOE_USES } from "@/lib/shoe-types";

/** Usos de una zapatilla: se pueden marcar varios. */
export default function ShoeUses({ id, value = [] }: { id: string; value?: string[] }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      {(["Running", "Otros deportes"] as const).map((g) => (
        <fieldset key={g} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="xs muted" style={{ marginBottom: 6 }}>{g}</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {SHOE_USES.filter((u) => u.group === g).map((u) => (
              <label key={u.key} className="pill use" htmlFor={`${id}_${u.key}`}>
                <input id={`${id}_${u.key}`} type="checkbox" name="usos" value={u.key} defaultChecked={value.includes(u.key)} className="sr-only" />
                <span>{u.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
