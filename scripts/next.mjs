#!/usr/bin/env node
/**
 * Starts Next.js on the PORT / HOST set in .env.
 *
 *   node scripts/next.mjs dev     (pnpm dev)
 *   node scripts/next.mjs start   (pnpm start, and the systemd service)
 *
 * `start` runs WORKERS processes (.env, default 2) so the site uses more than
 * one CPU core; they share PORT.
 *
 * Next.js picks its port before it reads .env, so a PORT line in .env is
 * ignored by `next start` on its own. This launcher reads .env first.
 * Order: .env.local → .env → defaults below. Works on Linux, macOS and Windows.
 */
import { spawn } from "node:child_process"
import cluster from "node:cluster"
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

// How many Node.js processes serve the site (.env WORKERS, default 2). One
// process uses one CPU core; several share the same PORT (Node's cluster
// module), so Nginx needs no change. `dev` always runs one.
const workersRaw = env.WORKERS ?? "2"
const workers = Number(workersRaw)
if (!Number.isInteger(workers) || workers < 1 || workers > 32) {
  console.error(`Invalid WORKERS in .env: "${workersRaw}" (must be 1–32)`)
  process.exit(2)
}

const where = `http://${host.includes(":") ? `[${host}]` : host}:${port}`

if (cmd === "dev" || workers === 1) {
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next")
  console.log(`▶ next ${cmd} on ${where}`)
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
} else if (cluster.isPrimary) {
  console.log(`▶ next start on ${where} with ${workers} workers`)
  let stopping = false
  const recentCrashes = []

  const fork = () => cluster.fork({ VG_WORKER: "1" })
  for (let i = 0; i < workers; i++) fork()

  // A worker that dies is replaced, unless they keep dying right away (a
  // broken build or .env): then stop and let systemd report the failure.
  cluster.on("exit", (worker, code, signal) => {
    if (stopping) {
      if (Object.keys(cluster.workers ?? {}).length === 0) process.exit(0)
      return
    }
    const now = Date.now()
    recentCrashes.push(now)
    while (recentCrashes.length && now - recentCrashes[0] > 60_000)
      recentCrashes.shift()
    console.error(
      `✖ worker ${worker.process.pid} exited (${signal ?? code}); ${
        recentCrashes.length > 5 ? "too many crashes, stopping" : "restarting"
      }`
    )
    if (recentCrashes.length > 5) process.exit(1)
    setTimeout(fork, 1000)
  })

  // Shared counters for the website's rate limits, so a limit counts across
  // every worker instead of once per worker.
  const hits = new Map()
  cluster.on("message", (worker, msg) => {
    if (!msg || msg.type !== "vg:rate-limit") return
    const { id, key, limit, windowMs } = msg
    const t = Date.now()
    const list = (hits.get(key) ?? []).filter((x) => t - x < windowMs)
    const ok = list.length < limit
    if (ok) list.push(t)
    hits.set(key, list)
    if (hits.size > 5000)
      for (const [k, v] of hits)
        if (!v.some((x) => t - x < 24 * 60 * 60_000)) hits.delete(k)
    worker.send({ type: "vg:rate-limit", id, ok })
  })

  // Stop: let every worker finish its requests, then exit (systemd waits)
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(sig, () => {
      if (stopping) return
      stopping = true
      const list = Object.values(cluster.workers ?? {})
      if (list.length === 0) process.exit(0)
      for (const w of list) w?.process.kill("SIGTERM")
      setTimeout(() => process.exit(0), 30_000).unref()
    })
  }
} else {
  // A worker: exactly what `next start` runs, on the shared port
  const { nextStart } = createRequire(import.meta.url)(
    "next/dist/cli/next-start"
  )
  await nextStart({ port, hostname: host }, root)
}
