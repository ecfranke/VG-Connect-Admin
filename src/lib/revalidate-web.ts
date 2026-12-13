import "server-only"

/**
 * Tell the public website to refresh its cached catalog right away.
 * Fire-and-forget: if the website is down, it will still refresh on its own
 * within its normal cache window (60 s).
 */
export function revalidateWeb() {
  const url = process.env.PUBLIC_SITE_URL
  const key = process.env.INTERNAL_API_KEY
  if (!url || !key) return

  fetch(`${url.replace(/\/$/, "")}/api/revalidate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(3000),
  }).catch(() => {
    /* ignore — the website's own cache timeout is the fallback */
  })
}
