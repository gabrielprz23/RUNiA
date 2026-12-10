import Link from "next/link";
import TabBar from "@/components/TabBar";
import SyncButton from "@/components/SyncButton";
import SportTile from "@/components/SportTile";
import { db } from "@/lib/db";
import { shortDate } from "@/lib/dates";
import { duration, km, pace } from "@/lib/format";
import { SPORT_LABEL, type Activity } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Actividades() {
  const { data } = await db().from("activities").select("id,sport,name,local_date,start_time,distance_m,duration_s,elapsed_s,avg_speed,avg_hr,rpe").order("start_time", { ascending: false }).limit(80);
  const acts = (data || []) as Activity[];
  return (
    <>
      <main className="screen">
        <header className="between">
          <h1 className="h1 display">Actividades</h1>
          <SyncButton />
        </header>
        {acts.length === 0 && (
          <section className="card">
            <p className="body">Aún no hay actividades. Dale al botón de sincronizar para traerlas de Garmin.</p>
          </section>
        )}
        <section className="stack-md">
          {acts.map((a) => (
            <Link key={a.id} href={`/actividades/${a.id}`} className="list-item">
              <SportTile sport={a.sport} />
              <div className="stack" style={{ flex: 1, gap: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{a.name || SPORT_LABEL[a.sport]}</span>
                <span className="small muted">
                  {shortDate(a.local_date)} · {SPORT_LABEL[a.sport]}
                  {a.distance_m ? ` · ${km(a.distance_m)} km` : ""}
                  {a.sport === "running" && a.avg_speed ? ` · ${pace(a.avg_speed)} /km` : a.duration_s ? ` · ${duration(a.elapsed_s || a.duration_s)}` : ""}
                </span>
              </div>
              {a.rpe && <span className="xs muted" style={{ fontWeight: 600 }}>RPE {a.rpe}</span>}
            </Link>
          ))}
        </section>
      </main>
      <TabBar />
    </>
  );
}
