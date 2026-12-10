"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChat, IconHeart, IconHome, IconPlan, IconPulse } from "./icons";

const TABS = [
  { href: "/", label: "Hoy", Icon: IconHome },
  { href: "/plan", label: "Plan", Icon: IconPlan },
  { href: "/actividades", label: "Actividades", Icon: IconPulse },
  { href: "/recuperacion", label: "Recuperación", Icon: IconHeart },
  { href: "/entrenador", label: "Entrenador", Icon: IconChat },
];

export default function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Navegación principal">
      {TABS.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
            <Icon />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
