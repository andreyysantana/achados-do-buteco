import type { NextConfig } from "next";

const producao = process.env.NODE_ENV === "production";
// O App Router e o bootstrap de tema usam scripts inline; o React também usa style inline.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${producao ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  `connect-src 'self'${producao ? "" : " ws: wss:"}`,
  "object-src 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const privados = [
  { key: "Content-Security-Policy", value: `${csp}; frame-ancestors 'none'` },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: process.platform === "win32" ? undefined : "standalone",
  images: { remotePatterns: [] },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Anti-framing em todas as rotas (o site não deve ser embutido).
          { key: "X-Frame-Options", value: "DENY" },
          // Vale também para as imagens nativas (<img>), sem alteração nos componentes.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Content-Security-Policy", value: csp },
          ...(producao ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
        ],
      },
      { source: "/admin/:path*", headers: privados },
      { source: "/minha-area/:path*", headers: privados },
    ];
  },
};

export default nextConfig;
