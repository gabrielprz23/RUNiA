import TabBar from "@/components/TabBar";
import { Mark } from "@/components/Brand";
import Composer from "@/components/Composer";
import ChatLive, { ChatFeed, CoachMessage } from "@/components/ChatLive";
import { chatTask } from "@/lib/coach/chat-task";
import { db } from "@/lib/db";
import { localDate, localTime, shortDate } from "@/lib/dates";
import type { Message } from "@/lib/types";
import Link from "next/link";
import ProposalButtons from "@/components/ProposalButtons";
import type { Proposal } from "@/lib/coach/chat";
import { CopyButton, EditableUserBubble, HideAfterEdit } from "@/components/ChatBubbles";

export const dynamic = "force-dynamic";

export default async function Entrenador() {
  const [{ data }, task] = await Promise.all([db().from("messages").select("*").order("created_at", { ascending: false }).limit(80), chatTask()]);
  const msgs = ((data || []) as Message[]).reverse();
  let lastDay = "";
  const lastUserId = [...msgs].reverse().find((m) => m.role === "user")?.id ?? null;

  return (
    <>
      {/* El chat se funde al llegar a la hora y la batería */}
      <div className="chat-fade" aria-hidden="true" />
      <div className="chat-top">
        <header className="glass">
          <span className="avatar"><Mark size={30} /></span>
          <h1 className="h2 display">Entrenador</h1>
        </header>
      </div>
      <main className="screen" style={{ paddingTop: 14, gap: 12, paddingBottom: "calc(env(safe-area-inset-bottom) + 170px + var(--composer-extra, 0px))" }}>
        {msgs.length === 0 && (
          <div className="bubble coach-b">¡Hola! Soy tu entrenador. Cuéntame cómo estás, o pídeme que prepare tu semana. Si me cuentas algo que deba recordar (un cambio de horario, un objetivo nuevo…), me lo apunto.</div>
        )}
        <ChatFeed last={Number(msgs.at(-1)?.id ?? 0)}>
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
              ) : m.role === "user" ? (
                <div className="bubble user-b">
                  {attNode}
                  {m.content}
                  <div className="bubble-foot"><span>{edited ? "editado · " : ""}{localTime(m.created_at)}</span></div>
                </div>
              ) : (
                <CoachMessage id={Number(m.id)} text={m.content} top={attNode} foot={<span>{localTime(m.created_at)}</span>}>
                  <div className="bubble-tools"><CopyButton text={m.content} /></div>
                  {proposal && <ProposalButtons id={m.id} status={proposal.status} hasAsked={proposal.asked.length > 0} />}
                  {!proposal && changes > 0 && (
                    <div className="inset" style={{ background: "var(--accent-soft)", alignSelf: "flex-start", maxWidth: "85%", borderRadius: 18 }}>
                      <span className="label" style={{ color: "var(--accent-ink)" }}>Plan actualizado</span>
                      <Link href="/plan" className="small" style={{ fontWeight: 600 }}>Ver los cambios en el plan →</Link>
                    </div>
                  )}
                </CoachMessage>
              )}
            </div>
            </HideAfterEdit>
          );
        })}
        </ChatFeed>
        <ChatLive task={task ? { estado: task.estado, error: task.error } : null} lastUser={Number(lastUserId ?? 0)} />
      </main>
      <Composer placeholder="Escribe a tu entrenador…" waiting={task?.estado === "escribiendo"} />
      <TabBar />
    </>
  );
}
