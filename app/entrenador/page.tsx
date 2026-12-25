import TabBar from "@/components/TabBar";
import Composer from "@/components/Composer";
import PendingBubble from "@/components/PendingBubble";
import ScrollToBottom from "@/components/ScrollToBottom";
import { db } from "@/lib/db";
import { localDate, localTime, shortDate } from "@/lib/dates";
import type { Message } from "@/lib/types";
import Link from "next/link";
import ProposalButtons from "@/components/ProposalButtons";
import type { Proposal } from "@/lib/coach/chat";
import { CopyButton, EditableUserBubble, HideAfterEdit } from "@/components/ChatBubbles";

export const dynamic = "force-dynamic";

/** Negritas (**así**) en los mensajes del entrenador. */
function rich(text: string) {
  return text.split(/(\*\*[^*\n]+\*\*)/g).map((part, i) =>
    /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

export default async function Entrenador() {
  const { data } = await db().from("messages").select("*").order("created_at", { ascending: false }).limit(80);
  const msgs = ((data || []) as Message[]).reverse();
  let lastDay = "";
  const lastUserId = [...msgs].reverse().find((m) => m.role === "user")?.id ?? null;

  return (
    <>
      {/* Franja fija arriba: el fondo tapa la barra de estado y funde el chat que pasa por debajo de la tarjeta */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, padding: "calc(env(safe-area-inset-top) + 8px) 14px 0", pointerEvents: "none" }}>
      <header className="row glass" style={{ borderRadius: 32, padding: "10px 18px 10px 10px", overflow: "hidden", pointerEvents: "auto", clipPath: "inset(0 round 32px)", WebkitClipPath: "inset(0 round 32px)" }}>
        <span className="avatar display" style={{ width: 46, height: 46, fontSize: 19, position: "relative" }}>R<span aria-hidden="true" style={{ position: "absolute", right: 4, top: 6, width: 8, height: 8, borderRadius: 4, background: "var(--yellow)" }} /></span>
        <div className="stack" style={{ gap: 2 }}>
          <h1 className="h3 display">Tu entrenador</h1>
          <span className="xs muted">Conoce tu plan, tu historial y tus marcas</span>
        </div>
      </header>
      </div>
      <main className="screen" style={{ paddingTop: 14, gap: 12, paddingBottom: "calc(env(safe-area-inset-bottom) + 170px + var(--composer-extra, 0px))" }}>
        {msgs.length === 0 && (
          <div className="bubble coach-b">¡Hola! Soy tu entrenador. Cuéntame cómo estás, o pídeme que prepare tu semana. Si me cuentas algo que deba recordar (un cambio de horario, un objetivo nuevo…), me lo apunto.</div>
        )}
        {msgs.map((m) => {
          const day = localDate(m.created_at);
          const showDay = day !== lastDay;
          lastDay = day;
          const changes = Number((m.meta as { plan_changes?: number } | null)?.plan_changes || 0);
          const proposal = (m.meta as { proposal?: Proposal } | null)?.proposal;
          const att = (m.meta as { attachment?: { name: string; mimeType: string; thumb: string | null } } | null)?.attachment;
          const attNode = att && (att.thumb
            ? <img src={att.thumb} alt="Foto adjunta" style={{ display: "block", maxWidth: 220, width: "100%", borderRadius: 12, marginBottom: 8 }} />
            : <span style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, fontWeight: 600 }}>📄 {att.name}</span>);
          const edited = !!(m.meta as { edited?: boolean } | null)?.edited;
          return (
            <HideAfterEdit key={m.id} id={m.id}>
            <div className="stack-md" style={{ gap: 12 }}>
              {showDay && <span className="stamp">{shortDate(day)}</span>}
              {m.role === "user" && m.id === lastUserId ? (
                <EditableUserBubble id={m.id} content={m.content} time={localTime(m.created_at)} edited={edited}>{attNode}</EditableUserBubble>
              ) : (
                <>
                <div className={`bubble ${m.role === "user" ? "user-b" : "coach-b"}`}>
                  {attNode}
                  {m.role === "coach" ? rich(m.content) : m.content}
                  <div className="bubble-foot">
                    <span>{edited ? "editado · " : ""}{localTime(m.created_at)}</span>
                  </div>
                </div>
                {m.role === "coach" && <div className="bubble-tools"><CopyButton text={m.content} /></div>}
                </>
              )}
              {proposal && <ProposalButtons id={m.id} status={proposal.status} hasAsked={proposal.asked.length > 0} />}
              {!proposal && changes > 0 && (
                <div className="inset" style={{ background: "var(--accent-soft)", alignSelf: "flex-start", maxWidth: "85%", borderRadius: 18 }}>
                  <span className="label" style={{ color: "var(--accent-ink)" }}>Plan actualizado</span>
                  <Link href="/plan" className="small" style={{ fontWeight: 600 }}>Ver los cambios en el plan →</Link>
                </div>
              )}
            </div>
            </HideAfterEdit>
          );
        })}
        <PendingBubble />
        <ScrollToBottom last={msgs.length ? msgs[msgs.length - 1].id : 0} />
      </main>
      <Composer placeholder="Escribe a tu entrenador…" />
      <TabBar />
    </>
  );
}
