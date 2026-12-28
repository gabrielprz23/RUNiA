/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Que nadie pueda meter la app dentro de otra web, ni el navegador adivine tipos de archivo, ni se envíe la dirección a terceros
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=(), payment=()" },
    ],
  }],
};
export default nextConfig;
