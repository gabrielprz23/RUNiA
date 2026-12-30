"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconCoach } from "./Brand";
import { IconHeart, IconHome, IconPlan, IconPulse } from "./icons";

const TABS = [
  { href: "/", label: "Hoy", Icon: IconHome },
  { href: "/plan", label: "Plan", Icon: IconPlan },
  { href: "/actividades", label: "Actividades", Icon: IconPulse },
  { href: "/recuperacion", label: "Recuperación", Icon: IconHeart },
  { href: "/entrenador", label: "Entrenador", Icon: IconCoach },
];

/** Mensajes del entrenador sin leer (como WhatsApp). Dentro del chat se marcan como leídos. */
function useUnread(inChat: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const read = () => fetch("/api/coach/unread", { method: "POST" }).catch(() => null);
    const check = () => fetch("/api/coach/unread", { cache: "no-store" }).then((r) => r.json()).then((j) => setN(Number(j?.unread) || 0)).catch(() => null);
    if (inChat) {
      setN(0);
      read();
      const onVis = () => { if (document.visibilityState === "visible") read(); };
      document.addEventListener("visibilitychange", onVis);
      return () => { document.removeEventListener("visibilitychange", onVis); read(); };
    }
    check();
    const t = setInterval(check, 60_000);
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [inChat]);
  return n;
}

export default function TabBar() {
  const path = usePathname();
  const unread = useUnread(path.startsWith("/entrenador"));
  return (
    <nav className="tabbar" aria-label="Navegación principal">
      {TABS.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        const badge = href === "/entrenador" && !active && unread > 0 ? unread : 0;
        return (
          <Link key={href} href={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}
            aria-label={badge ? `${label}, ${badge} sin leer` : undefined}>
            <span className="tab-icon">
              {href === "/entrenador" ? <IconCoach dot={badge === 0} /> : <Icon />}
              {badge > 0 && <span className="tab-badge" aria-hidden="true">{badge > 9 ? "9+" : badge}</span>}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
