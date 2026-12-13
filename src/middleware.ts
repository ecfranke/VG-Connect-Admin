import { NextResponse } from "next/server"
import { getToken } from "next-auth/jwt"

import type { NextRequest } from "next/server"

import { isGuestRoute, isPublicRoute } from "@/lib/auth-routes"
import {
  ensureLocalizedPathname,
  getLocaleFromPathname,
  getPreferredLocale,
  isPathnameMissingLocale,
} from "@/lib/i18n"
import { ensureRedirectPathname, ensureWithoutPrefix } from "@/lib/utils"

const SAFE_HOST = /^[A-Za-z0-9.-]+(:\d{1,5})?$|^\[[0-9A-Fa-f:.]+\](:\d{1,5})?$/

/**
 * The address the browser actually used. Behind a reverse proxy (宝塔 Nginx)
 * or on the LAN, request.nextUrl points at this server's own listen address
 * (e.g. http://localhost:3000), which visitors can't open.
 */
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i

function configuredOrigin() {
  try {
    return new URL(process.env.NEXTAUTH_URL || process.env.BASE_URL || "")
  } catch {
    return null
  }
}

function publicOrigin(request: NextRequest) {
  const h = request.headers
  const first = (v: string | null) => v?.split(",")[0]?.trim() || ""
  let host = first(h.get("x-forwarded-host")) || first(h.get("host"))
  let proto =
    first(h.get("x-forwarded-proto")) ||
    request.nextUrl.protocol.replace(/:$/, "")
  if (!SAFE_HOST.test(host)) host = request.nextUrl.host

  const configured = configuredOrigin()
  if (configured) {
    // 宝塔 may send Host: 127.0.0.1 / localhost → use the configured domain
    if (LOOPBACK.test(host)) return configured.origin
    // 宝塔 doesn't always send X-Forwarded-Proto: trust NEXTAUTH_URL's scheme
    if (host === configured.host) return configured.origin
    if (!h.get("x-forwarded-proto") && configured.protocol === "https:") {
      proto = "https"
    }
  }
  if (proto !== "https") proto = "http"
  return `${proto}://${host}`
}

function redirect(pathname: string, request: NextRequest) {
  const { search, hash } = request.nextUrl
  let resolvedPathname = pathname

  if (isPathnameMissingLocale(pathname)) {
    const preferredLocale = getPreferredLocale(request)
    resolvedPathname = ensureLocalizedPathname(pathname, preferredLocale)
  }
  if (search) {
    resolvedPathname += search
  }
  if (hash) {
    resolvedPathname += hash
  }

  return NextResponse.redirect(new URL(resolvedPathname, publicOrigin(request)))
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const locale = getLocaleFromPathname(pathname)
  const pathnameWithoutLocale = ensureWithoutPrefix(pathname, `/${locale}`)
  const isNotPublic = !isPublicRoute(pathnameWithoutLocale)

  // Handle authentication for protected and guest routes
  if (isNotPublic) {
    const token = await getToken({ req: request })
    const isAuthenticated = !!token
    const isGuest = isGuestRoute(pathnameWithoutLocale)
    const isProtected = !isGuest

    // Redirect authenticated users away from guest routes
    if (isAuthenticated && isGuest) {
      return redirect(
        locale ? `/${locale}` : process.env.HOME_PATHNAME || "/",
        request
      )
    }

    // Redirect unauthenticated users from protected routes to sign-in
    if (!isAuthenticated && isProtected) {
      let redirectPathname = locale ? `/${locale}/sign-in` : "/sign-in"

      // Maintain the original path for redirection
      if (pathnameWithoutLocale !== "") {
        redirectPathname = ensureRedirectPathname(redirectPathname, pathname)
      }

      return redirect(redirectPathname, request)
    }
  }

  // Redirect to localized URL if the pathname is missing a locale
  if (!locale) {
    return redirect(pathname, request)
  }

  /**
   * NOTE
   * If your homepage is not '/', you need to configure a redirect
   * in next.config.mjs using the redirects() function,
   * and set the HOME_PATHNAME environment variable accordingly.
   *
   * See https://nextjs.org/docs/app/building-your-application/routing/redirecting#redirects-in-nextconfigjs
   */

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico, sitemap.xml, robots.txt (metadata files)
     * - images folder
     * - docs
     */
    "/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|images|docs).*)",
  ],
}
