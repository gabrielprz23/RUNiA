import { APP_LABEL, APP_TAGLINE } from "@/lib/brand";

export const dynamic = "force-static";

const manifest = {
  "name": APP_LABEL,
  "short_name": APP_LABEL,
  "description": APP_TAGLINE,
  "start_url": "/",
  "display": "standalone",
  "background_color": "#F4F4F1",
  "theme_color": "#2F45E8",
  "lang": "es",
  "icons": [
    {
      "src": "/icons/icon-192.png",
      "sizes": "192x192",
      "type": "image/png"
    },
    {
      "src": "/icons/icon-512.png",
      "sizes": "512x512",
      "type": "image/png"
    },
    {
      "src": "/icons/icon-maskable-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
};

export const GET = () => new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json; charset=utf-8" } });
