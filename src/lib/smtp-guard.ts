import "server-only"

import { promises as dns } from "node:dns"
import { BlockList, isIP } from "node:net"

/**
 * Agencies are outside parties. A "custom SMTP server" they type in must not
 * let them reach our own machine or private network (e.g. 127.0.0.1:5432),
 * so their server has to be on the public internet, on a mail port.
 */
export const SMTP_PORTS = [25, 465, 587, 2525]

const blocked = new BlockList()
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, bits, "ipv4")
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
  ["2001:db8::", 32],
] as const)
  blocked.addSubnet(net, bits, "ipv6")

export function isPublicIp(ip: string) {
  const v = isIP(ip)
  if (v === 4) return !blocked.check(ip, "ipv4")
  if (v === 6) {
    // ::ffff:10.0.0.1 is an IPv4 address in disguise
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)
    if (mapped) return !blocked.check(mapped[1], "ipv4")
    return !blocked.check(ip, "ipv6")
  }
  return false
}

export type SmtpCheck =
  | { ok: true; ip: string }
  | { ok: false; reason: "port" | "private" | "dns" }

/** Resolve the host; every address it points to must be public */
export async function checkPublicSmtp(
  host: string,
  port: number
): Promise<SmtpCheck> {
  // Escape hatch for local testing only
  if (process.env.SMTP_ALLOW_PRIVATE_HOSTS === "true")
    return { ok: true, ip: host }
  if (!SMTP_PORTS.includes(port)) return { ok: false, reason: "port" }
  let addresses: string[]
  if (isIP(host)) addresses = [host]
  else {
    try {
      addresses = (await dns.lookup(host, { all: true, verbatim: true })).map(
        (a) => a.address
      )
    } catch {
      return { ok: false, reason: "dns" }
    }
  }
  if (addresses.length === 0) return { ok: false, reason: "dns" }
  if (!addresses.every(isPublicIp)) return { ok: false, reason: "private" }
  return { ok: true, ip: addresses[0] }
}
