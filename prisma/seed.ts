/**
 * Seeds carriers, site settings and SAMPLE plans/deals so the website has
 * something to show. Every sample price is made up — replace them in the admin
 * before going live. Safe to run more than once (carriers are upserted; sample
 * plans are only added when the tables are empty).
 *
 *   pnpm db:seed
 */
import { PrismaClient } from "@prisma/client"

const db = new PrismaClient()

const carriers = [
  {
    slug: "rogers",
    name: "Rogers",
    nameZh: "Rogers",
    brandColor: "#DA291C",
    sortOrder: 10,
  },
  {
    slug: "fido",
    name: "Fido",
    nameZh: "Fido",
    parentName: "Rogers",
    brandColor: "#F5C400",
    sortOrder: 20,
  },
  {
    slug: "bell",
    name: "Bell",
    nameZh: "Bell",
    brandColor: "#00549A",
    sortOrder: 30,
  },
  {
    slug: "virgin-plus",
    name: "Virgin Plus",
    nameZh: "Virgin Plus",
    parentName: "Bell",
    brandColor: "#CC0000",
    sortOrder: 40,
  },
  {
    slug: "telus",
    name: "TELUS",
    nameZh: "TELUS",
    brandColor: "#4B286D",
    sortOrder: 50,
  },
  {
    slug: "koodo",
    name: "Koodo",
    nameZh: "Koodo",
    parentName: "TELUS",
    brandColor: "#00A19A",
    sortOrder: 60,
  },
  {
    slug: "freedom",
    name: "Freedom Mobile",
    nameZh: "Freedom Mobile",
    brandColor: "#F26B21",
    sortOrder: 70,
  },
]

const SAMPLE_EN = "Sample pricing for demo only. Plus applicable taxes."
const SAMPLE_ZH = "示例价格，仅供演示。另加适用税费。"

async function main() {
  for (const c of carriers) {
    await db.carrier.upsert({ where: { slug: c.slug }, create: c, update: {} })
  }
  const bySlug = Object.fromEntries(
    (await db.carrier.findMany()).map((c) => [c.slug, c.id])
  )

  await db.siteSetting.upsert({
    where: { id: "site" },
    create: {
      id: "site",
      phone: "(416) 555-0123",
      email: "hello@example.com",
      disclaimerEn:
        "VG Connect, a V.G. Global company, is an independent authorized dealer. Carrier names and logos are trademarks of their respective owners. Prices are in CAD and exclude taxes. Offers can change without notice.",
      disclaimerZh:
        "VG Connect 为 V.G. Global 旗下的独立授权经销商。运营商名称和标志为各自所有者的商标。价格以加元计，不含税。优惠如有变动，恕不另行通知。",
    },
    update: {},
  })

  if ((await db.mobilePlan.count()) === 0) {
    const m = (
      slug: string,
      titleEn: string,
      titleZh: string,
      dataEn: string,
      dataZh: string,
      price: number,
      promoPrice: number | null,
      extra: Partial<{
        network: string
        featured: boolean
        badgeEn: string
        badgeZh: string
        paymentOption: "BYOD" | "FINANCING" | "PREPAID"
        featuresEn: string[]
        featuresZh: string[]
        promoMonths: number
        contractMonths: number
      }> = {}
    ) => ({
      carrierId: bySlug[slug],
      titleEn,
      titleZh,
      dataEn,
      dataZh,
      price,
      promoPrice,
      network: extra.network ?? "5G",
      paymentOption: extra.paymentOption ?? "BYOD",
      featured: extra.featured ?? false,
      badgeEn: extra.badgeEn,
      badgeZh: extra.badgeZh,
      promoMonths: extra.promoMonths ?? (promoPrice ? 24 : null),
      contractMonths: extra.contractMonths ?? null,
      featuresEn: extra.featuresEn ?? [
        "Unlimited Canada-wide talk & text",
        "Call display, voicemail and conference calling",
        "Bring your own phone or keep your number",
      ],
      featuresZh: extra.featuresZh ?? [
        "全加拿大无限通话和短信",
        "来电显示、语音信箱和多方通话",
        "可自带手机，保留原号码",
      ],
      finePrintEn: SAMPLE_EN,
      finePrintZh: SAMPLE_ZH,
      status: "PUBLISHED" as const,
    })

    await db.mobilePlan.createMany({
      data: [
        m(
          "rogers",
          "5G+ Essentials",
          "5G+ 基础套餐",
          "100 GB",
          "100 GB",
          75,
          55,
          {
            network: "5G+",
            featured: true,
            badgeEn: "Most Popular",
            badgeZh: "最受欢迎",
          }
        ),
        m("fido", "Fido 5G 60 GB", "Fido 5G 60 GB", "60 GB", "60 GB", 50, 39),
        m(
          "bell",
          "Bell 5G+ Ultimate",
          "Bell 5G+ 尊享套餐",
          "175 GB",
          "175 GB",
          95,
          70,
          {
            network: "5G+",
            featured: true,
            badgeEn: "Includes U.S. Roaming",
            badgeZh: "含美国漫游",
            featuresEn: [
              "Use your plan in Canada, the U.S. and Mexico",
              "Unlimited Canada-wide talk & text",
              "Unlimited international texting",
            ],
            featuresZh: [
              "在加拿大、美国和墨西哥使用套餐",
              "全加拿大无限通话和短信",
              "无限国际短信",
            ],
          }
        ),
        m(
          "virgin-plus",
          "Virgin Plus 5G 50 GB",
          "Virgin Plus 5G 50 GB",
          "50 GB",
          "50 GB",
          45,
          35
        ),
        m(
          "telus",
          "TELUS 5G+ Complete",
          "TELUS 5G+ 全能套餐",
          "150 GB",
          "150 GB",
          85,
          65,
          {
            network: "5G+",
            featured: true,
          }
        ),
        m(
          "koodo",
          "Koodo 5G 40 GB",
          "Koodo 5G 40 GB",
          "40 GB",
          "40 GB",
          40,
          34,
          {
            badgeEn: "Best Value",
            badgeZh: "最超值",
          }
        ),
        m(
          "freedom",
          "Freedom 5G+ 100 GB",
          "Freedom 5G+ 100 GB",
          "100 GB",
          "100 GB",
          50,
          34,
          {
            network: "5G+",
            featured: true,
            badgeEn: "Lowest Price",
            badgeZh: "价格最低",
          }
        ),
        m(
          "rogers",
          "iPhone with Financing",
          "iPhone 分期购机套餐",
          "150 GB",
          "150 GB",
          95,
          null,
          {
            network: "5G+",
            paymentOption: "FINANCING",
            contractMonths: 24,
            featuresEn: [
              "Pay for your phone over 24 months at 0% APR",
              "Trade in your current phone",
              "Unlimited Canada-wide talk & text",
            ],
            featuresZh: [
              "24 个月 0% 利息分期购机",
              "可用旧机折价",
              "全加拿大无限通话和短信",
            ],
          }
        ),
      ],
    })
  }

  if ((await db.internetPlan.count()) === 0) {
    const i = (
      slug: string,
      titleEn: string,
      titleZh: string,
      technology: "FIBRE" | "CABLE" | "FIXED_WIRELESS",
      down: number,
      up: number,
      price: number,
      promoPrice: number | null,
      featured = false,
      badgeEn?: string,
      badgeZh?: string
    ) => ({
      carrierId: bySlug[slug],
      titleEn,
      titleZh,
      technology,
      downloadMbps: down,
      uploadMbps: up,
      dataCapZh: "无限流量",
      price,
      promoPrice,
      promoMonths: promoPrice ? 12 : null,
      featured,
      badgeEn,
      badgeZh,
      featuresEn: [
        "Unlimited usage",
        "Wi-Fi 7 gateway included",
        "Free professional installation",
      ],
      featuresZh: ["无限用量", "含 Wi-Fi 7 网关", "免费专业安装"],
      finePrintEn: SAMPLE_EN,
      finePrintZh: SAMPLE_ZH,
      status: "PUBLISHED" as const,
    })
    await db.internetPlan.createMany({
      data: [
        i(
          "bell",
          "Fibe Gigabit 1.5",
          "Fibe 千兆光纤 1.5",
          "FIBRE",
          1500,
          940,
          110,
          75,
          true,
          "Fastest Upload",
          "上传最快"
        ),
        i(
          "rogers",
          "Rogers Xfinity 1G",
          "Rogers Xfinity 1G",
          "CABLE",
          1000,
          50,
          105,
          70,
          true
        ),
        i(
          "telus",
          "PureFibre 1 Gig",
          "PureFibre 1G 光纤",
          "FIBRE",
          1000,
          1000,
          105,
          70,
          true,
          "Symmetrical",
          "上下行对称"
        ),
        i(
          "freedom",
          "Freedom Home Internet 500",
          "Freedom 家庭网络 500",
          "CABLE",
          500,
          30,
          60,
          45
        ),
        i(
          "virgin-plus",
          "Virgin Plus 5G Home",
          "Virgin Plus 5G 家庭网络",
          "FIXED_WIRELESS",
          300,
          30,
          55,
          40,
          false,
          "No Install Needed",
          "免安装"
        ),
      ],
    })
  }

  if ((await db.promotion.count()) === 0) {
    await db.promotion.createMany({
      data: [
        {
          titleEn: "Switch and save on 5G+.",
          titleZh: "转网享 5G+ 优惠。",
          subtitleEn: "Bring your number. We’ll handle the transfer in store.",
          subtitleZh: "保留原号码，到店帮你办好转网。",
          highlightEn: "$20 off",
          highlightZh: "省 $20",
          highlightNoteEn: "every month for 24 months",
          highlightNoteZh: "每月立减，连续 24 个月",
          bodyEn: "Sample offer for demo only.",
          bodyZh: "示例优惠，仅供演示。",
          category: "mobile",
          theme: "dark",
          featured: true,
          status: "PUBLISHED",
          sortOrder: 10,
        },
        {
          titleEn: "Home internet + mobile, one bill.",
          titleZh: "家庭网络 + 手机，一张账单。",
          subtitleEn: "Bundle and save every month.",
          subtitleZh: "组合办理，每月更省。",
          highlightEn: "Up to 25%",
          highlightZh: "最高省 25%",
          highlightNoteEn: "on your home internet",
          highlightNoteZh: "家庭网络月费",
          category: "bundle",
          theme: "accent",
          featured: true,
          status: "PUBLISHED",
          sortOrder: 20,
        },
        {
          titleEn: "Students save more.",
          titleZh: "学生专享优惠。",
          subtitleEn: "Bring your student ID to any of our stores.",
          subtitleZh: "带上学生证到任意门店办理。",
          category: "mobile",
          theme: "light",
          featured: true,
          status: "PUBLISHED",
          sortOrder: 30,
        },
      ],
    })
  }

  if ((await db.store.count()) === 0) {
    await db.store.create({
      data: {
        nameEn: "VG Connect — Downtown (Sample)",
        nameZh: "VG Connect 市中心店（示例）",
        address: "100 Example Street",
        city: "Toronto",
        province: "ON",
        postalCode: "M5V 0A1",
        phone: "(416) 555-0123",
        hoursEn: "Mon–Fri 10–8 · Sat 10–6 · Sun 12–5",
        hoursZh: "周一至周五 10–8 · 周六 10–6 · 周日 12–5",
      },
    })
  }

  console.log(
    "✓ Seed complete (sample prices — replace them before going live)"
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
