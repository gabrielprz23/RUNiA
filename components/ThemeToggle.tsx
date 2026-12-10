"use client";
import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./icons";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.dataset.theme === "dark"), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem("runia-theme", next ? "dark" : "light"); } catch {}
  };
  return (
    <button className="icon-btn" onClick={toggle} aria-label={dark ? "Activar modo claro" : "Activar modo oscuro"}>
      {dark ? <IconSun /> : <IconMoon />}
    </button>
  );
}
