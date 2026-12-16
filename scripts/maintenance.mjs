#!/usr/bin/env node
/**
 * Daily housekeeping (run by the vg-connect-admin-maintenance systemd timer):
 * asks the running admin to delete expired ID / card numbers.
 * Reads PORT / HOST / INTERNAL_API_KEY from .env, like scripts/next.mjs.
 */
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

function readEnvFile(file) {
  const out = {}
  if (!existsSync(file)) return out
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const i = line.indexOf("=")
    if (i < 1) continue
    const key = line
      .slice(0, i)
      .replace(/^export\s+/, "")
      .trim()
    let val = line.slice(i + 1).trim()
    const quoted = /^(['"])(.*?)\1(\s+#.*)?$/.exec(val)
    val = quoted ? quoted[2] : val.replace(/\s+#.*$/, "")
    out[key] = val
  }
  return out
}

const root = process.cwd()
const env = {
  ...readEnvFile(path.join(root, ".env")),
  ...readEnvFile(path.join(root, ".env.local")),
}
const port = Number(env.PORT || 3001)
let host = env.HOST || "127.0.0.1"
if (host === "0.0.0.0" || host === "::") host = "127.0.0.1"
const url = `http://${host.includes(":") ? `[${host}]` : host}:${port}/api/v1/maintenance`

const res = await fetch(url, {
  method: "POST",
  headers: { authorization: `Bearer ${env.INTERNAL_API_KEY ?? ""}` },
  signal: AbortSignal.timeout(60_000),
}).catch((e) => {
  console.error("Maintenance request failed:", e.message)
  process.exit(1)
})
const body = await res.text()
if (!res.ok) {
  console.error(`Maintenance failed: HTTP ${res.status} ${body}`)
  process.exit(1)
}
console.log("Maintenance done:", body)
