"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import type { ActionResult } from "@/actions/catalog"
import type { DnsReport } from "@/lib/email-dns"

import { audit, authenticateUser } from "@/lib/auth"
import { checkEmailDns, linkDomain } from "@/lib/email-dns"
import { getMailer, storeFooter, testEmail } from "@/lib/mailer"
import { db } from "@/lib/prisma"
import { hasDataKey, sealSecret } from "@/lib/sensitive"

async function owner() {
  return authenticateUser(["OWNER"]).catch(() => null)
}

const TermsSchema = z.object({
  linkTermsZh: z.string().trim().max(8000),
  linkTermsEn: z.string().trim().max(8000),
})

/** Terms customers accept on a staff link. Empty = the built-in default. */
export async function saveLinkTerms(input: unknown): Promise<ActionResult> {
  const user = await owner()
  if (!user) return { ok: false, error: "forbidden" }
  const p = TermsSchema.safeParse(input)
  if (!p.success) return { ok: false, error: "validation" }
  const data = {
    linkTermsZh: p.data.linkTermsZh || null,
    linkTermsEn: p.data.linkTermsEn || null,
  }
  await db.siteSetting.upsert({
    where: { id: "site" },
    update: data,
    create: { id: "site", ...data },
  })
  await audit(user.id, "update", "SiteSetting", "link-terms")
  revalidatePath("/", "layout")
  return { ok: true }
}

const EmailSchema = z
  .object({
    smtpProvider: z.enum(["OFF", "GMAIL", "M365", "CUSTOM"]),
    smtpHost: z.string().trim().max(200),
    smtpPort: z.coerce.number().int().min(1).max(65535).or(z.literal("")),
    smtpSecure: z.boolean(),
    smtpUser: z.string().trim().max(200),
    /** Empty = keep the saved password */
    smtpPass: z.string().max(200),
    smtpFromName: z.string().trim().max(100),
    smtpFrom: z.string().trim().max(200).email().or(z.literal("")),
  })
  .superRefine((v, ctx) => {
    if (v.smtpProvider === "OFF") return
    if (!z.string().email().safeParse(v.smtpUser).success)
      ctx.addIssue({ code: "custom", path: ["smtpUser"], message: "email" })
    if (v.smtpProvider === "CUSTOM") {
      if (!v.smtpHost)
        ctx.addIssue({ code: "custom", path: ["smtpHost"], message: "host" })
      if (v.smtpPort === "")
        ctx.addIssue({ code: "custom", path: ["smtpPort"], message: "port" })
    }
  })

export async function saveEmailSettings(input: unknown): Promise<ActionResult> {
  const user = await owner()
  if (!user) return { ok: false, error: "forbidden" }
  const p = EmailSchema.safeParse(input)
  if (!p.success)
    return {
      ok: false,
      error: "validation",
      fields: p.error.flatten().fieldErrors as Record<string, string[]>,
    }
  const v = p.data
  const current = await db.siteSetting.findUnique({
    where: { id: "site" },
    select: { smtpPassEnc: true },
  })
  if (v.smtpProvider !== "OFF" && !v.smtpPass && !current?.smtpPassEnc)
    return {
      ok: false,
      error: "validation",
      fields: { smtpPass: ["required"] },
    }
  if (v.smtpPass && !hasDataKey()) return { ok: false, error: "key" }

  const data =
    v.smtpProvider === "OFF"
      ? { smtpProvider: null, smtpPassEnc: null }
      : {
          smtpProvider: v.smtpProvider,
          smtpHost: v.smtpProvider === "CUSTOM" ? v.smtpHost : null,
          smtpPort:
            v.smtpProvider === "CUSTOM" && v.smtpPort !== ""
              ? v.smtpPort
              : null,
          smtpSecure: v.smtpProvider === "CUSTOM" ? v.smtpSecure : false,
          smtpUser: v.smtpUser,
          smtpFromName: v.smtpFromName || null,
          smtpFrom: v.smtpFrom || null,
          // App passwords are shown with spaces (Gmail); they work without
          ...(v.smtpPass
            ? {
                smtpPassEnc: sealSecret(
                  v.smtpPass.replace(/\s+/g, ""),
                  "smtp-password"
                ),
              }
            : {}),
        }
  await db.siteSetting.upsert({
    where: { id: "site" },
    update: data,
    create: { id: "site", ...data },
  })
  await audit(user.id, "update", "SiteSetting", "email")
  revalidatePath("/", "layout")
  return { ok: true }
}

/** Send a test message to the owner's own address */
export async function sendTestEmail(lang?: unknown): Promise<ActionResult> {
  const user = await owner()
  if (!user) return { ok: false, error: "forbidden" }
  const mailer = await getMailer()
  if (!mailer) return { ok: false, error: "not_configured" }
  try {
    const locale = lang === "en" ? "en" : "zh"
    await mailer.transport.sendMail({
      from: mailer.from,
      replyTo: mailer.replyTo,
      to: user.email,
      ...testEmail(locale, await storeFooter(locale), user.email),
    })
    return { ok: true }
  } catch (e) {
    const code = (e as { code?: string; responseCode?: number })?.code
    console.error("Test email failed:", e)
    return { ok: false, error: code === "EAUTH" ? "auth" : "send" }
  }
}

/** Look up the sending domain's SPF / DKIM / DMARC (owner only) */
export async function checkSenderDns(): Promise<
  { ok: true; report: DnsReport } | { ok: false; error: string }
> {
  const user = await owner()
  if (!user) return { ok: false, error: "forbidden" }
  const mailer = await getMailer()
  if (!mailer) return { ok: false, error: "not_configured" }
  const address =
    typeof mailer.from === "string" ? mailer.from : mailer.from.address
  const provider = mailer.settings.smtpProvider as "GMAIL" | "M365" | "CUSTOM"
  const report = await checkEmailDns(
    address.split("@")[1] ?? "",
    provider,
    user.email,
    undefined,
    linkDomain(process.env.CUSTOMER_SITE_URL)
  )
  return { ok: true, report }
}
