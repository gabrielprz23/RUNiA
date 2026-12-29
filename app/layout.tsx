import type { Metadata, Viewport } from "next";
import "./globals.css";
import Intro, { introScript, startupImages } from "@/components/Intro";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCustomSports } from "@/lib/kvdata";
import { readSession, SESSION_COOKIE } from "@/lib/auth";
import { sessionUserId } from "@/lib/user";
import { kvGet } from "@/lib/db";
import { homeUrl, isOldCopy } from "@/lib/multi/moved";
import { customKey, sportVar } from "@/lib/sports";

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent", startupImage: startupImages },
  icons: { icon: "/icons/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

// Pone el tema antes de pintar para que no haya parpadeo
const themeScript = `(function(){try{var t=localStorage.getItem('runia-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const old = isOldCopy(), signed = !old && !!readSession((await cookies()).get(SESSION_COOKIE)?.value);
  // Cookie buena pero cuenta en pausa o con la contraseña cambiada: fuera
  if (signed && (await sessionUserId().catch(() => "?")) == null) redirect("/salir");
  const moved = old && !!(await kvGet("mudanza").catch(() => null));
  // Colores de los deportes propios como variables CSS (--sport-…)
  const custom = signed || old ? await getCustomSports().catch(() => []) : [];
  const good = custom.filter((c) => /^#[0-9a-f]{6}$/i.test(c.color)), sportCss = good.length ? `:root{${good.map((c) => `${sportVar(customKey(c.label))}:${c.color}`).join(";")}}` : "";
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + introScript }} />
        {sportCss && <style dangerouslySetInnerHTML={{ __html: sportCss }} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700;800;900&display=swap"
        />
      </head>
      <body>
        <Intro />
        {/* La app llega hasta arriba: velo bajo la hora y la batería para que se lean */}
        <div className="statusbar-scrim" aria-hidden="true" />
        <div className="app">{moved ? (
          <main className="screen no-tabs" style={{ justifyContent: "center", minHeight: "100dvh" }}>
            <section className="card">
              <h1 className="h3 display">Esta app ha cambiado de dirección</h1>
              <p className="body small" style={{ margin: 0 }}>Tus datos están en la nueva. Añádela a tu pantalla de inicio y elimina este icono.</p>
              <a className="btn" href={homeUrl()}>Abrir</a>
            </section>
          </main>
        ) : children}</div>
      </body>
    </html>
  );
}
