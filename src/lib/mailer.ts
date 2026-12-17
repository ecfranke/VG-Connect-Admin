import "server-only"

import nodemailer from "nodemailer"

import { db } from "@/lib/prisma"
import { openSecret } from "@/lib/sensitive"
import { checkPublicSmtp } from "@/lib/smtp-guard"

/** Server settings for the providers we name in Site Settings */
export const SMTP_PRESETS = {
  GMAIL: { host: "smtp.gmail.com", port: 465, secure: true },
  M365: { host: "smtp.office365.com", port: 587, secure: false },
} as const

export type SmtpProvider = keyof typeof SMTP_PRESETS | "CUSTOM"

/** The configured mailer, or null when email isn't set up */
/** The outgoing-email fields shared by SiteSetting and Agency */
export type SmtpFields = {
  smtpProvider: string | null
  smtpHost: string | null
  smtpPort: number | null
  smtpSecure: boolean
  smtpUser: string | null
  smtpPassEnc: string | null
  smtpFromName: string | null
  smtpFrom: string | null
}

export const hasSmtp = (s: SmtpFields | null | undefined) =>
  Boolean(s?.smtpProvider && s.smtpUser && s.smtpPassEnc)

/** Our own mailbox (Site Settings) */
export async function getMailer() {
  const s = await db.siteSetting.findUnique({ where: { id: "site" } })
  return s ? buildMailer(s, s.email) : null
}

/**
 * The mailbox for an agency's customer emails: its own if set up; ours if
 * we've allowed it; otherwise none (it can still copy the link / QR code).
 */
export async function agencyMailer(agencyId: string) {
  const a = await db.agency.findUnique({ where: { id: agencyId } })
  if (!a) return null
  if (hasSmtp(a)) {
    if (a.smtpProvider !== "CUSTOM" || !a.smtpHost) return buildMailer(a, null)
    // Checked again on every send (DNS can change after saving), and we
    // connect to the address we checked, not whatever the name resolves to next
    const check = await checkPublicSmtp(a.smtpHost, a.smtpPort ?? 587)
    if (!check.ok) return null
    return buildMailer(a, null, check.ip)
  }
  return a.canUseOurMailer ? getMailer() : null
}

/** The mailbox a given person sends customer emails from */
export async function mailerFor(me: { agencyId: string | null }) {
  return me.agencyId ? agencyMailer(me.agencyId) : getMailer()
}

function buildMailer<S extends SmtpFields>(
  s: S,
  replyToEmail: string | null,
  /** Connect to this checked address (TLS still verifies the host name) */
  pinnedIp?: string
) {
  if (!s.smtpProvider || !s.smtpUser || !s.smtpPassEnc) return null
  const preset =
    s.smtpProvider === "CUSTOM"
      ? s.smtpHost
        ? {
            host: pinnedIp ?? s.smtpHost,
            port: s.smtpPort ?? 587,
            secure: s.smtpSecure,
            ...(pinnedIp && pinnedIp !== s.smtpHost
              ? { tls: { servername: s.smtpHost } }
              : {}),
          }
        : null
      : SMTP_PRESETS[s.smtpProvider as keyof typeof SMTP_PRESETS]
  if (!preset) return null
  let pass: string
  try {
    pass = openSecret(s.smtpPassEnc, "smtp-password")
  } catch {
    return null // DATA_ENCRYPTION_KEY changed or missing
  }
  // Gmail and Microsoft 365 only send as the signed-in mailbox (or an alias on
  // the same domain); anything else fails SPF/DKIM alignment and looks spoofed
  const domainOf = (a: string) => a.split("@")[1]?.toLowerCase() ?? ""
  const address =
    s.smtpFrom &&
    (s.smtpProvider === "CUSTOM" ||
      domainOf(s.smtpFrom) === domainOf(s.smtpUser))
      ? s.smtpFrom
      : s.smtpUser
  const transport = nodemailer.createTransport({
    ...preset,
    // Introduce ourselves with a real domain, not the server's machine name
    // ("debian", "localhost"): a bare host name is a common spam signal
    name: heloName(address),
    auth: { user: s.smtpUser, pass },
    // Fail fast instead of hanging a staff member's request
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  const from = s.smtpFromName ? { name: s.smtpFromName, address } : address
  // Replies go to the store's main email (Site Settings), if it has one
  const replyTo =
    replyToEmail && replyToEmail.toLowerCase() !== address.toLowerCase()
      ? replyToEmail
      : undefined
  return { transport, from, replyTo, settings: s }
}

/** EHLO name: the website's host if known, else the sender's domain */
function heloName(address: string) {
  try {
    const site = process.env.CUSTOMER_SITE_URL
    if (site) return new URL(site).hostname
  } catch {
    /* fall through */
  }
  return address.split("@")[1] || "localhost"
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

/** Name, phone, email and first store's address, for email footers */
export async function storeFooter(locale: "zh" | "en"): Promise<StoreFooter> {
  const [site, store] = await Promise.all([
    db.siteSetting.findUnique({ where: { id: "site" } }),
    db.store.findFirst({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ])
  return {
    name:
      (locale === "zh" ? site?.storeNameZh : site?.storeNameEn) ?? "VG Connect",
    phone: site?.phone ?? store?.phone ?? null,
    email: site?.email ?? null,
    address: store
      ? [store.address, store.city, store.province, store.postalCode]
          .filter(Boolean)
          .join(", ")
      : null,
  }
}

/** Store details for the footer of every email we send */
export type StoreFooter = {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
}

function footerLines(store: StoreFooter) {
  return [
    store.address,
    [store.phone, store.email].filter(Boolean).join(" · "),
  ].filter((l): l is string => Boolean(l))
}

/** Shared layout: plain, light HTML with a text twin (filters distrust
 *  image-only or HTML-only mail) */
function layout(opts: {
  locale: "zh" | "en"
  title: string
  preheader: string
  body: string
  store: StoreFooter
  why: string
}) {
  const foot = footerLines(opts.store)
  return `<!doctype html><html lang="${opts.locale === "zh" ? "zh-CN" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif;color:#1d1d1f">
<div style="display:none;max-height:0;overflow:hidden">${esc(opts.preheader)}</div>
<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:18px;padding:32px">
${opts.body}
</div>
<div style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#6e6e73;text-align:center">
<p style="margin:0 0 4px;font-weight:600">${esc(opts.store.name)}</p>
${foot.map((l) => `<p style="margin:0 0 4px">${esc(l)}</p>`).join("\n")}
<p style="margin:8px 0 0">${esc(opts.why)}</p>
</div></body></html>`
}

/** Email the customer their link, in their language */
export function linkEmail(opts: {
  locale: "zh" | "en"
  store: StoreFooter
  name?: string | null
  planLine: string
  /** One-time SIM fee, when the plan has one */
  simLine?: string | null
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
  const intro = zh
    ? `${opts.store.name} 的店员为你准备了以下套餐。请打开链接核对订单信息，并填写开通需要的资料。`
    : `A ${opts.store.name} team member set up this plan for you. Open the link to check the order and fill in the details we need to set it up.`
  const valid = zh
    ? `链接在 ${until}（多伦多时间）前有效，只能提交一次。`
    : `The link works until ${until} (Toronto time) and can be submitted once.`
  const ignore = zh
    ? "如果你没有在我们店里办理套餐，请忽略这封邮件。"
    : "If you didn't ask us about a plan, you can ignore this email."
  const button = zh ? "确认订单并填写资料" : "Confirm and fill in details"
  const orCopy = zh
    ? "按钮打不开的话，可以复制这个网址到浏览器："
    : "If the button doesn't work, copy this address into your browser:"
  const why = zh
    ? "你收到这封邮件，是因为店员在为你办理套餐时填写了这个邮箱。"
    : "You're getting this email because a team member entered this address while setting up your plan."
  const subject = zh
    ? `${opts.store.name}：请确认你的套餐订单`
    : `${opts.store.name}: please confirm your plan order`
  const text = [
    hi,
    intro,
    opts.planLine,
    ...(opts.simLine ? [opts.simLine] : []),
    `${button}: ${opts.url}`,
    valid,
    ignore,
    "—",
    opts.store.name,
    ...footerLines(opts.store),
    why,
  ].join("\n\n")
  const html = layout({
    locale: opts.locale,
    title: subject,
    preheader: `${opts.planLine} · ${valid}`,
    store: opts.store,
    why,
    body: `<p style="margin:0 0 16px;font-size:17px">${esc(hi)}</p>
<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${esc(intro)}</p>
${
  opts.simLine
    ? `<p style="margin:0 0 4px;font-size:17px;font-weight:600">${esc(opts.planLine)}</p>
<p style="margin:0 0 24px;font-size:15px;color:#6e6e73">${esc(opts.simLine)}</p>`
    : `<p style="margin:0 0 24px;font-size:17px;font-weight:600">${esc(opts.planLine)}</p>`
}
<p style="margin:0 0 24px"><a href="${esc(opts.url)}" style="display:inline-block;background:#0066cc;color:#fff;text-decoration:none;font-size:17px;padding:12px 22px;border-radius:980px">${esc(button)}</a></p>
<p style="margin:0 0 4px;font-size:14px;color:#6e6e73">${esc(orCopy)}</p>
<p style="margin:0 0 20px;font-size:14px;word-break:break-all"><a href="${esc(opts.url)}" style="color:#0066cc">${esc(opts.url)}</a></p>
<p style="margin:0 0 8px;font-size:14px;color:#6e6e73">${esc(valid)}</p>
<p style="margin:0;font-size:14px;color:#6e6e73">${esc(ignore)}</p>`,
  })
  return { subject, text, html }
}

/** The owner's "send me a test email": a normal, readable message */
export function testEmail(locale: "zh" | "en", store: StoreFooter, to: string) {
  const zh = locale === "zh"
  const subject = zh
    ? `${store.name}：邮件发送已设置好`
    : `${store.name}: email sending is set up`
  const lines = zh
    ? [
        "你好：",
        `这封邮件来自 ${store.name} 后台的「网站设置 → 邮件发送」，用来确认发信设置可以正常使用。`,
        `收件地址：${to}`,
        "如果这封邮件进了垃圾邮件文件夹，请把它标记为「不是垃圾邮件」，并在后台点「检查发信设置」看看还有哪里可以改进。",
      ]
    : [
        "Hi,",
        `This message comes from Site Settings → Email in the ${store.name} admin, to confirm that sending works.`,
        `Sent to: ${to}`,
        "If it landed in spam, mark it as not spam, and use “Check sender setup” in the admin to see what else can be improved.",
      ]
  const why = zh
    ? "这封邮件只发给店主本人。"
    : "This email is only sent to the store owner."
  const text = [...lines, "—", store.name, ...footerLines(store)].join("\n\n")
  const html = layout({
    locale,
    title: subject,
    preheader: lines[1],
    store,
    why,
    body: lines
      .map(
        (l) =>
          `<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${esc(l)}</p>`
      )
      .join("\n"),
  })
  return { subject, text, html }
}
