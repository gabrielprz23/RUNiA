"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { WAV_RATE, encodeWav, hasSound, resample, splitQuiet } from "@/lib/wav";

export const MAX_VOICE_S = 300;
export type VoiceState = "idle" | "recording" | "working" | "failed";

/** Grabar un mensaje de voz y pasarlo a texto. Si la transcripción falla, el audio se conserva para reintentar. */
export function useVoice(onText: (text: string, send: boolean) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<{ mr: MediaRecorder; stream: MediaStream; ctx: AudioContext | null; timer: ReturnType<typeof setInterval>; parts: Blob[] } | null>(null);
  const wavs = useRef<ArrayBuffer[]>([]);
  const texts = useRef<(string | null)[]>([]);
  const wantSend = useRef(false);
  const alive = useRef(true);

  const close = () => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop()); // apaga el micrófono
    r.ctx?.close().catch(() => null);
  };

  const upload = useCallback(async () => {
    setState("working");
    setErr(null);
    try {
      // Los trozos que ya se pasaron a texto no se repiten al reintentar
      await Promise.all(wavs.current.map(async (w, i) => {
        if (texts.current[i] != null) return;
        const res = await fetch("/api/coach/transcribe", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: w });
        const j = await res.json().catch(() => ({ error: res.status === 504 ? "Ha tardado demasiado." : `Error ${res.status}` }));
        if (!res.ok) throw new Error(j.error || "No se ha podido transcribir");
        texts.current[i] = String(j.text || "");
      }));
      if (!alive.current) return;
      const text = texts.current.filter(Boolean).join(" ").trim();
      wavs.current = []; texts.current = [];
      setState("idle");
      if (text) onText(text, wantSend.current);
      else setErr("No se ha entendido el audio. Prueba otra vez.");
    } catch (e) {
      if (!alive.current) return;
      setErr(e instanceof TypeError ? "Sin conexión. El audio sigue aquí." : (e as Error).message);
      setState("failed");
    }
  }, [onText]);

  const start = useCallback(async () => {
    setErr(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setErr("Este dispositivo no permite grabar audio desde la app."); return; }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      setErr((e as Error).name === "NotAllowedError" ? "Sin permiso para el micrófono. Actívalo en los ajustes del móvil." : "No se ha podido usar el micrófono.");
      return;
    }
    if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
    const mr = new MediaRecorder(stream);
    const parts: Blob[] = [];
    mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    // Volumen en directo, solo para las barritas: si falla, se graba igual
    let ctx: AudioContext | null = null, an: AnalyserNode | null = null;
    try { ctx = new AudioContext(); an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an); } catch { an = null; }
    const data = new Float32Array(1024), t0 = Date.now();
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - t0) / 1000));
      if (an) { an.getFloatTimeDomainData(data); const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length); setLevels((l) => [...l.slice(-39), Math.min(1, rms * 7)]); }
      if (Date.now() - t0 >= MAX_VOICE_S * 1000) stopRef.current(false); // al llegar al máximo, se queda para revisar
    }, 100);
    rec.current = { mr, stream, ctx, timer, parts };
    setSeconds(0); setLevels([]);
    mr.start();
    setState("recording");
  }, []);

  const stop = useCallback((send: boolean) => {
    const r = rec.current;
    if (!r || r.mr.state === "inactive") return;
    wantSend.current = send;
    setState("working");
    r.mr.onstop = async () => {
      const blob = new Blob(r.parts, { type: r.mr.mimeType });
      close();
      try {
        const audio = await new OfflineAudioContext(1, 1, WAV_RATE).decodeAudioData(await blob.arrayBuffer());
        const x = resample(audio.getChannelData(0), audio.sampleRate);
        if (!hasSound(x)) { setState("idle"); setErr("No se ha oído nada. Prueba otra vez."); return; }
        const chunks = splitQuiet(x);
        wavs.current = chunks.map((c) => encodeWav(c));
        texts.current = chunks.map(() => null);
      } catch {
        setState("idle"); setErr("No se ha podido leer el audio. Prueba otra vez."); return;
      }
      await upload();
    };
    r.mr.stop();
  }, [upload]);
  const stopRef = useRef(stop);
  useEffect(() => { stopRef.current = stop; }, [stop]);

  const cancel = useCallback(() => {
    const r = rec.current;
    if (r) { r.mr.onstop = null; if (r.mr.state !== "inactive") r.mr.stop(); close(); }
    wavs.current = []; texts.current = [];
    setErr(null); setState("idle");
  }, []);

  useEffect(() => {
    alive.current = true;
    // Si sale de la app a media grabación, el móvil corta el micrófono: se guarda lo dicho para revisarlo
    const onHide = () => { if (document.visibilityState === "hidden") stopRef.current(false); };
    document.addEventListener("visibilitychange", onHide);
    return () => { alive.current = false; document.removeEventListener("visibilitychange", onHide); const r = rec.current; if (r) { r.mr.onstop = null; if (r.mr.state !== "inactive") r.mr.stop(); close(); } };
  }, []);

  return { state, seconds, levels, err, start, stop, cancel, retry: upload, clearErr: () => setErr(null) };
}
