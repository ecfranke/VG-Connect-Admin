#!/usr/bin/env node
/**
 * Starts Next.js on the PORT / HOST set in .env.
 *
 *   node scripts/next.mjs dev     (pnpm dev)
 *   node scripts/next.mjs start   (pnpm start, and the systemd service)
 *
 * Next.js picks its port before it reads .env, so a PORT line in .env is
 * ignored by `next start` on its own. This launcher reads .env first.
 * Order: .env.local → .env → defaults below. Works on Linux, macOS and Windows.
 */
import { spawn } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const DEFAULT_PORT = 3001
const DEFAULT_HOST = "127.0.0.1" // only this machine; people come in through 宝塔 Nginx (HTTPS)

const cmd = process.argv[2]
if (cmd !== "dev" && cmd !== "start") {
  console.error("Usage: node scripts/next.mjs <dev|start> [extra next args]")
  process.exit(2)
}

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
    if (quoted)
      val = quoted[2] // "value"  # comment
    else val = val.replace(/\s+#.*$/, "") // value  # comment
    out[key] = val
  }
  return out
}

const root = process.cwd()
const env = {
  ...readEnvFile(path.join(root, ".env")),
  ...readEnvFile(path.join(root, ".env.local")),
}

const port = Number(env.PORT || DEFAULT_PORT)
const host = env.HOST || DEFAULT_HOST

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT in .env: "${env.PORT}" (must be 1–65535)`)
  process.exit(2)
}
if (!/^[A-Za-z0-9.:-]+$/.test(host)) {
  console.error(`Invalid HOST in .env: "${env.HOST}"`)
  process.exit(2)
}

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next")
console.log(
  `▶ next ${cmd} on http://${host.includes(":") ? `[${host}]` : host}:${port}`
)

const child = spawn(
  process.execPath,
  [nextBin, cmd, "-p", String(port), "-H", host, ...process.argv.slice(3)],
  { stdio: "inherit", env: process.env }
)

// Pass stop signals through so systemd / Ctrl+C shut Next.js down cleanly
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => child.kill(sig))
}
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})
