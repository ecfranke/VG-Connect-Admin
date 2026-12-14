import "server-only"

/**
 * Tell the public website to refresh its cached catalog right away.
 * Fire-and-forget: if this fails, the website still refreshes on its own
 * within its normal cache window (60 s) — so a wrong PUBLIC_SITE_URL shows up
 * as "changes take a minute to appear". We log every failure so that's visible
 * in `journalctl -u vg-connect-admin`.
 */
export function revalidateWeb() {
  const url = process.env.PUBLIC_SITE_URL
  const key = process.env.INTERNAL_API_KEY
  if (!url || !key) {
    console.warn(
      "[revalidate] PUBLIC_SITE_URL or INTERNAL_API_KEY is not set — the website will update within 60 s instead of immediately"
    )
    return
  }

  const target = `${url.replace(/\/$/, "")}/api/revalidate`
  fetch(target, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    redirect: "manual",
    signal: AbortSignal.timeout(3000),
  })
    .then((res) => {
      if (!res.ok) {
        console.warn(
          `[revalidate] ${target} answered ${res.status} — check PUBLIC_SITE_URL and that INTERNAL_API_KEY matches the website's`
        )
      }
    })
    .catch((e: unknown) => {
      console.warn(
        `[revalidate] can't reach ${target} (${(e as Error)?.message ?? e}) — check PUBLIC_SITE_URL (it should be http://127.0.0.1:<website PORT> on the same server)`
      )
    })
}
