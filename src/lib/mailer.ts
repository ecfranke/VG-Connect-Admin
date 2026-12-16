import "server-only"

import nodemailer from "nodemailer"

import { db } from "@/lib/prisma"
import { openSecret } from "@/lib/sensitive"

/** Server settings for the providers we name in Site Settings */
export const SMTP_PRESETS = {
  GMAIL: { host: "smtp.gmail.com", port: 465, secure: true },
  M365: { host: "smtp.office365.com", port: 587, secure: false },
} as const

export type SmtpProvider = keyof typeof SMTP_PRESETS | "CUSTOM"

/** The configured mailer, or null when email isn't set up */
export async function getMailer() {
  const s = await db.siteSetting.findUnique({ where: { id: "site" } })
  if (!s?.smtpProvider || !s.smtpUser || !s.smtpPassEnc) return null
  const preset =
    s.smtpProvider === "CUSTOM"
      ? s.smtpHost
        ? { host: s.smtpHost, port: s.smtpPort ?? 587, secure: s.smtpSecure }
        : null
      : SMTP_PRESETS[s.smtpProvider as keyof typeof SMTP_PRESETS]
  if (!preset) return null
  let pass: string
  try {
    pass = openSecret(s.smtpPassEnc, "smtp-password")
  } catch {
    return null // DATA_ENCRYPTION_KEY changed or missing
  }
  const transport = nodemailer.createTransport({
    ...preset,
    auth: { user: s.smtpUser, pass },
    // Fail fast instead of hanging a staff member's request
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  const address = s.smtpFrom || s.smtpUser
  const from = s.smtpFromName ? { name: s.smtpFromName, address } : address
  return { transport, from }
}

export async function emailConfigured() {
  const s = await db.siteSetting.findUnique({
    where: { id: "site" },
    select: { smtpProvider: true, smtpUser: true, smtpPassEnc: true },
  })
  return Boolean(s?.smtpProvider && s.smtpUser && s.smtpPassEnc)
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!
  )

/** Email the customer their link, in their language */
export function linkEmail(opts: {
  locale: "zh" | "en"
  store: string
  name?: string | null
  planLine: string
  url: string
  expiresAt: Date
}) {
  const zh = opts.locale === "zh"
  const until = new Intl.DateTimeFormat(zh ? "zh-CN" : "en-CA", {
    timeZone: "America/Toronto",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  }).format(opts.expiresAt)
  const hi = opts.name
    ? zh
      ? `${opts.name}，你好：`
      : `Hi ${opts.name},`
    : zh
      ? "你好："
      : "Hi,"
  const lines = zh
    ? [
        hi,
        `${opts.store} 的店员为你准备了以下套餐，请点下面的链接确认订单信息并填写资料：`,
        opts.planLine,
        `链接在 ${until}（多伦多时间）前有效，只能提交一次。`,
        "如果不是你本人申请，请忽略这封邮件。",
      ]
    : [
        hi,
        `A ${opts.store} team member set up this plan for you. Open the link to confirm the order and fill in your details:`,
        opts.planLine,
        `The link works until ${until} (Toronto time) and can be submitted once.`,
        "If you didn't ask for this, you can ignore this email.",
      ]
  const button = zh ? "确认订单并填写资料" : "Confirm and fill in details"
  const subject = zh
    ? `${opts.store}：请确认你的套餐订单`
    : `${opts.store}: please confirm your plan order`
  const text = [...lines.slice(0, 3), opts.url, ...lines.slice(3)].join("\n\n")
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif;color:#1d1d1f">
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;padding:32px">
<p style="margin:0 0 16px;font-size:17px">${esc(lines[0])}</p>
<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${esc(lines[1])}</p>
<p style="margin:0 0 24px;font-size:17px;font-weight:600">${esc(lines[2])}</p>
<p style="margin:0 0 24px"><a href="${esc(opts.url)}" style="display:inline-block;background:#0071e3;color:#fff;text-decoration:none;font-size:17px;padding:12px 22px;border-radius:980px">${esc(button)}</a></p>
<p style="margin:0 0 8px;font-size:14px;color:#6e6e73">${esc(lines[3])}</p>
<p style="margin:0;font-size:14px;color:#6e6e73">${esc(lines[4])}</p>
</div></body></html>`
  return { subject, text, html }
}
