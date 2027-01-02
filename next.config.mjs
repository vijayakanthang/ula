export default {
  env: { ULA_STORE: process.env.ULA_STORE || "local" },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/samples/:path*",
        destination: "/assets/images/samples/:path*",
      },
      {
        source: "/hills.webp",
        destination: "/assets/images/heroes/hills.webp",
      },
      {
        source: "/hills-mobile.webp",
        destination: "/assets/images/heroes/hills-mobile.webp",
      },
      {
        source: "/coast.svg",
        destination: "/assets/images/heroes/coast.svg",
      },
      {
        source: "/:avatar(12|22|32|44|68|75).webp",
        destination: "/assets/images/avatars/:avatar.webp",
      },
    ];
  },
  experimental: { cpus: 2 },
};
