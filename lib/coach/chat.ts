import "server-only";
import { applyPlanChanges, previewChanges, resolveRefs, type PlanChange } from "./plan-changes";
import { db } from "../db";
import { generateJson } from "../ai";
import { CHAT_INSTRUCTIONS, COACH_SYSTEM } from "./prompts";
import { buildContext } from "./context";
import { getCustomSports, getEvents, saveEvents, setPause } from "../kvdata";
import { isKnownSport } from "../sports";
import { localDate } from "../dates";
import { claimsChange, isCourtesy, sameReply } from "./chat-guard";
import { reportAilment, type AilmentReport } from "./ailments";

interface ChatResponse {
  evento_nuevo?: { nombre?: string; fecha?: string; distancia?: string; prioridad?: string; objetivo?: string | null } | null;
  respuesta: string;
  cambios_plan?: PlanChange[];
  propuesta?: { cambios_plan?: PlanChange[]; lo_que_pides?: PlanChange[] } | null;
  recordar?: string | null;
  molestia?: AilmentReport | null;
  pausa?: { deporte?: string; desde?: string; hasta?: string | null } | null;
  adjunto_resumen?: string | null;
}

/** Foto o PDF que adjunta el atleta en el chat. Solo se guarda una miniatura y un resumen. */
export interface ChatAttachment { name: string; mimeType: string; base64: string; thumb: string | null }

/** Propuesta pendiente: el entrenador no aplica lo pedido y ofrece una alternativa. Él elige con un botón. */
export interface Proposal { status: "pending" | "alt" | "asked"; alt: PlanChange[]; asked: PlanChange[] }

/** Corrige tu último mensaje: borra lo que respondió el entrenador después y lo deja listo para responder de nuevo. */
async function prepareEdit(editId: number, newText: string): Promise<{ id: number; before: string; hadChanges: boolean }> {
  const { data: last } = await db().from("messages").select("id,role,content,created_at,meta").eq("role", "user").order("created_at", { ascending: false }).limit(1).single();
  if (!last || Number(last.id) !== editId) throw new Error("Solo se puede editar tu último mensaje");
  const { data: after } = await db().from("messages").select("id,meta").gt("created_at", last.created_at).neq("id", editId);
  const hadChanges = (after || []).some((m) => {
    const meta = m.meta as { plan_changes?: number; proposal?: { status?: string } } | null;
    return Number(meta?.plan_changes || 0) > 0 || meta?.proposal?.status === "alt" || meta?.proposal?.status === "asked";
  });
  if (after?.length) await db().from("messages").delete().in("id", after.map((m) => m.id));
  await db().from("messages").update({ content: newText, meta: { ...(last.meta as object | null), edited: true } }).eq("id", editId);
  return { id: editId, before: String(last.content), hadChanges };
}

/** Paso 1, al momento: guarda su mensaje (o la corrección). Devuelve lo que necesita answerChat. */
export async function saveUserMessage(userText: string, attachment: ChatAttachment | null = null, editId?: number): Promise<{ id: number; editNote: string }> {
  if (editId) {
    const ed = await prepareEdit(editId, userText);
    return { id: ed.id, editNote: `\n\nCORRECCIÓN: ha editado su último mensaje porque se equivocó. Antes decía: "${ed.before.slice(0, 600)}". Responde SOLO a lo que dice ahora, como si lo anterior no lo hubiera escrito.${ed.hadChanges ? " Tu respuesta anterior (ya borrada) cambió el plan siguiendo lo que decía antes: mira ESTA SEMANA y, si esos cambios ya no tienen sentido con lo que dice ahora, deshazlos o ajústalos en cambios_plan." : ""}` };
  }
  const att = attachment ? { name: attachment.name, mimeType: attachment.mimeType, thumb: attachment.thumb } : null;
  const { data, error } = await db().from("messages").insert({ role: "user", kind: "chat", content: userText, meta: att ? { attachment: att } : null }).select("id").single();
  if (error || !data) throw new Error("No se ha podido guardar el mensaje. Prueba otra vez.");
  return { id: Number(data.id), editNote: "" };
}

const NO_CHANGES = { cambios_plan: [], propuesta: null, recordar: null, molestia: null, pausa: null, evento_nuevo: null };

/** Paso 2, en segundo plano: el entrenador lee, aplica lo que toque y contesta. Con soloConsulta, el plan no se toca diga lo que diga. */
export async function answerChat(userMsgId: number, editNote = "", attachment: ChatAttachment | null = null, soloConsulta = false): Promise<{ reply: string; changes: number }> {
  const att = attachment ? { name: attachment.name, mimeType: attachment.mimeType, thumb: attachment.thumb } : null;
  const [ctx, { data: recent }] = await Promise.all([
    buildContext({ messages: 30 }),
    db().from("messages").select("id,role,content,meta").order("created_at", { ascending: false }).limit(12),
  ]);
  const rows = (recent || []) as { id: number; role: string; content: string; meta: { proposal?: Proposal } | null }[];
  const at = rows.findIndex((m) => Number(m.id) === userMsgId);
  const last = at >= 0 ? rows[at].content : "", before = rows[at + 1]?.role === "coach" ? rows[at + 1] : null;
  const thanks = !attachment && !editNote && isCourtesy(last, before?.content ?? null, before?.meta?.proposal?.status === "pending");
  const lastNote = last ? `\n\nSU ÚLTIMO MENSAJE (responde SOLO a esto; lo anterior ya está contestado): «${last.slice(0, 1500)}»` : "";
  const kindNote = thanks ? "\n\nSolo te está dando las gracias o cerrando la conversación: contesta con UNA frase corta y natural. No repitas lo que ya le has dicho. Sin cambios en el plan."
    : soloConsulta ? "\n\nES UNA CONSULTA: contesta a lo que pregunta, sin cambiar ni proponer cambios en el plan de entrenamiento (\"cambios_plan\": [], \"propuesta\": null)." : "";

  const attNote = attachment
    ? `\n\nADJUNTO: con su último mensaje te manda ${attachment.mimeType === "application/pdf" ? `un PDF ("${attachment.name}")` : "una foto"}. Míralo con atención y úsalo para responder (puede ser una captura de otra app, unos resultados, un plan, una analítica, una molestia…). Pon en "adjunto_resumen" en 1-2 frases qué es y los datos importantes, para recordarlo después.`
    : "";
  const ask = (extra = "") => generateJson<ChatResponse>({
    system: COACH_SYSTEM,
    messages: [{ role: "user", content: `CONTEXTO:\n${ctx.text}\n\n${CHAT_INSTRUCTIONS}${attNote}${editNote}${lastNote}${kindNote}${extra}` }],
    maxTokens: 5000,
    images: attachment ? [{ mimeType: attachment.mimeType, base64: attachment.base64 }] : undefined,
  });
  let res = await ask();
  // Si repite lo que acababa de decir, se le pide otra vez; y si insiste ante un «gracias», una despedida
  if (!editNote && sameReply(res.respuesta ?? "", before?.content ?? null)) {
    const again = await ask(`\n\nOJO: ibas a contestar casi lo mismo que en tu mensaje anterior («${before!.content.slice(0, 300)}»). Eso ya se lo has dicho y ya está aplicado: no lo repitas.`).catch(() => null);
    if (again?.respuesta && !sameReply(again.respuesta, before!.content)) res = again;
    else if (thanks) res = { ...res, respuesta: "¡A ti! Cualquier cosa, me escribes." };
  }
  if (thanks) res = { ...res, ...NO_CHANGES, respuesta: claimsChange(res.respuesta ?? "") || (res.respuesta ?? "").length > 240 ? "¡A ti! Cualquier cosa, me escribes." : res.respuesta };
  else if (soloConsulta) res = { ...res, cambios_plan: [], propuesta: null };
  // Antes de tocar el plan: que lo que dice y lo que hace cuadren, y que el resultado tenga sentido
  if (!thanks && !soloConsulta) {
    const wanted = resolveRefs(res.cambios_plan, ctx.refs), asksAlt = !!res.propuesta?.cambios_plan?.length;
    const { refused: lost, clashes: clash } = wanted.length ? await previewChanges(wanted).catch(() => ({ refused: [], clashes: [] })) : { refused: [], clashes: [] };
    const empty = !wanted.length && !asksAlt && claimsChange(res.respuesta ?? "");
    if (lost.length || clash.length || empty) {
      const why = [
        empty ? "En \"respuesta\" dices que cambias el plan, pero \"cambios_plan\" va vacío: o lo pones ahí o no lo digas." : "",
        lost.length ? `Hay cambios que no se pueden aplicar: ${lost.join("; ")}.` : "",
        clash.length ? `Con tus cambios quedaría: ${clash.join("; ")}. Si es justo lo que ha pedido él, deja los cambios igual y dile en una frase lo que implica; si no, corrígelos.` : "",
      ].filter(Boolean).join(" ");
      const again = await ask(`\n\n## REPASO DE TU PRIMERA RESPUESTA\n${JSON.stringify({ respuesta: res.respuesta, cambios_plan: res.cambios_plan ?? [], propuesta: res.propuesta ?? null })}\n${why}\nDevuelve el JSON completo otra vez.`).catch(() => null);
      if (again?.respuesta) res = again;
    }
  }

  if (att && res.adjunto_resumen) {
    await db().from("messages").update({ meta: { attachment: { ...att, resumen: String(res.adjunto_resumen).slice(0, 500) } } }).eq("id", userMsgId);
  }

  // Lo razonable se aplica ya; si el entrenador propone otra cosa, se guarda para que él elija
  const alt = resolveRefs(res.propuesta?.cambios_plan, ctx.refs);
  const asked = resolveRefs(res.propuesta?.lo_que_pides, ctx.refs);
  const proposal: Proposal | null = alt.length ? { status: "pending", alt, asked } : null;
  const failed: string[] = [];
  const changes = proposal ? 0 : await applyPlanChanges(resolveRefs(res.cambios_plan, ctx.refs), failed);
  if (failed.length) console.error("[chat] cambios no aplicados:", failed.join(" · "));

  // Carrera nueva contada en el chat → se apunta en sus eventos (la valoración ya va en la respuesta)
  const en = res.evento_nuevo;
  if (en?.nombre && /^\d{4}-\d{2}-\d{2}$/.test(en.fecha || "") && (en.fecha as string) >= localDate()) {
    const events = await getEvents();
    const dup = events.some((e) => e.date === en.fecha && e.name.toLowerCase() === String(en.nombre).toLowerCase());
    if (!dup) {
      const pr = String(en.prioridad || "C").toUpperCase();
      await saveEvents([...events, {
        id: `e${Date.now().toString(36)}`, name: String(en.nombre).slice(0, 80), date: en.fecha as string,
        distance: String(en.distancia || "Otra").slice(0, 40), goal: en.objetivo ? String(en.objetivo).slice(0, 80) : null,
        priority: (["A", "B", "C"].includes(pr) ? pr : "C") as "A" | "B" | "C",
      }], localDate());
    }
  }

  await reportAilment(res.molestia).catch(() => null);

  // "El box cierra hasta el 7": ese deporte no se planifica en esas fechas
  const pa = res.pausa;
  if (pa?.deporte && pa.deporte !== "descanso" && isKnownSport(pa.deporte, await getCustomSports())) {
    const isDay = (d?: string | null): d is string => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
    if (pa.hasta === null || isDay(pa.hasta)) await setPause(pa.deporte, isDay(pa.desde) ? pa.desde : localDate(), pa.hasta).catch(() => null);
  }

  if (res.recordar && res.recordar.trim()) {
    const { data: p } = await db().from("profile").select("coach_notes").eq("id", 1).single();
    const line = `- ${localDate()}: ${res.recordar.trim()}`;
    await db().from("profile").update({ coach_notes: [p?.coach_notes, line].filter(Boolean).join("\n") }).eq("id", 1);
  }

  // Las referencias internas del plan ([p6]) no se le enseñan. Y si algo no se ha podido hacer, se dice
  const note = failed.length ? `\n\n${changes ? "Parte de los cambios" : "El cambio"} no se ha podido guardar en el plan (${failed.slice(0, 2).join("; ")}). Dime cómo lo quieres y lo dejo bien.` : "";
  const reply = `${(res.respuesta || "").replace(/\s*\[p\d+\]/g, "").trim()}${note}`.trim() || "No he podido responder ahora mismo, prueba otra vez.";
  const meta = proposal ? { proposal } : changes ? { plan_changes: changes } : null;
  await db().from("messages").insert({ role: "coach", kind: "chat", content: reply, meta });
  return { reply, changes };
}
