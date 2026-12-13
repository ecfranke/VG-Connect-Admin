/** @type {import('next').NextConfig} */

// Strict security headers for the admin. The admin is reached through a
// 宝塔 Nginx HTTPS site; these headers are a second layer on top of sign-in + 2FA.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" +
        (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; "),
  },
]

// The admin's public address. Behind 宝塔 Nginx the Host header can be
// "127.0.0.1" / "localhost" (宝塔's default 发送域名), which makes Next.js reject
// Server Actions (sign-in, 2FA, every save). Allow the configured domain.
function publicHost() {
  try {
    return new URL(process.env.NEXTAUTH_URL || process.env.BASE_URL || "").host
  } catch {
    return ""
  }
}

const nextConfig = {
  poweredByHeader: false,
  experimental: {
    serverActions: {
      allowedOrigins: publicHost() ? [publicHost()] : [],
    },
  },
  // See https://lucide.dev/guide/packages/lucide-react#nextjs-example
  transpilePackages: ["lucide-react"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default nextConfig
