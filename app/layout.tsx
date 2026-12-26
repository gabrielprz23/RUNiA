import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getCustomSports } from "@/lib/kvdata";
import { customKey, sportVar } from "@/lib/sports";

export const metadata: Metadata = {
  title: "RUNiA",
  description: "Tu entrenador personal de running",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "RUNiA", statusBarStyle: "black-translucent" },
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
  // Colores de los deportes propios como variables CSS (--sport-…)
  const custom = await getCustomSports().catch(() => []);
  const sportCss = custom.length ? `:root{${custom.map((c) => `${sportVar(customKey(c.label))}:${c.color}`).join(";")}}` : "";
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {sportCss && <style dangerouslySetInnerHTML={{ __html: sportCss }} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700;800;900&display=swap"
        />
      </head>
      <body>
        {/* La app llega hasta arriba: velo bajo la hora y la batería para que se lean */}
        <div className="statusbar-scrim" aria-hidden="true" />
        <div className="app">{children}</div>
      </body>
    </html>
  );
}
