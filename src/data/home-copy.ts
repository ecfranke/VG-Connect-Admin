/**
 * The website home page's marketing copy that can be edited in 「官网文案」.
 * Each key has a Chinese and an English text; an empty one shows the
 * website's built-in default (repeated here so the form can show it).
 * Keep the defaults in step with VG_Connect_Web/src/lib/dictionary.ts (home).
 */

export const HOME_COPY_GROUPS = [
  {
    id: "hero",
    keys: ["eyebrow", "titleA", "titleB", "intro", "ctaMobile", "ctaInternet"],
  },
  { id: "lineup", keys: ["lineupLabel"] },
  { id: "featured", keys: ["featuredTitle", "featuredLink"] },
  { id: "internet", keys: ["internetTitle", "internetIntro", "internetLink"] },
  { id: "deals", keys: ["dealsTitle", "dealsLink"] },
  {
    id: "why",
    keys: [
      "whyTitle",
      "why1Title",
      "why1Body",
      "why2Title",
      "why2Body",
      "why3Title",
      "why3Body",
      "why4Title",
      "why4Body",
    ],
  },
  { id: "visit", keys: ["visitTitle", "visitLink"] },
] as const

export type HomeCopyKey = (typeof HOME_COPY_GROUPS)[number]["keys"][number]
export const HOME_COPY_KEYS = HOME_COPY_GROUPS.flatMap(
  (g) => g.keys
) as HomeCopyKey[]

/** Longer texts get a text area and a higher limit */
export const LONG_KEYS: HomeCopyKey[] = [
  "intro",
  "internetIntro",
  "why1Body",
  "why2Body",
  "why3Body",
  "why4Body",
]
export const maxLength = (k: HomeCopyKey) => (LONG_KEYS.includes(k) ? 200 : 60)

/** Stored on SiteSetting.homeCopy; only the texts that were changed */
export type HomeCopy = {
  zh?: Partial<Record<HomeCopyKey, string>>
  en?: Partial<Record<HomeCopyKey, string>>
}

export const HOME_COPY_DEFAULTS: Record<
  "zh" | "en",
  Record<HomeCopyKey, string>
> = {
  zh: {
    eyebrow: "官方授权经销商",
    titleA: "所有运营商，",
    titleB: "一站搞定。",
    intro: "并排比较加拿大各大运营商的套餐，一次到店即可完成转网，号码不变。",
    ctaMobile: "比较手机套餐",
    ctaInternet: "了解家庭网络",
    lineupLabel: "我们获得授权销售的运营商",
    featuredTitle: "值得换的套餐。",
    featuredLink: "查看全部手机套餐",
    internetTitle: "跟得上你的家庭网络。",
    internetIntro: "光纤、有线和 5G 家庭网络，来自你熟悉的运营商。",
    internetLink: "查看全部家庭网络",
    dealsTitle: "本月优惠。",
    dealsLink: "查看全部优惠",
    whyTitle: "为什么找我们办。",
    why1Title: "一处比较所有套餐",
    why1Body: "不用跑四家店，各家套餐放在一起看。",
    why2Title: "保留原号码",
    why2Body: "到店即可办理转网，通常几分钟完成。",
    why3Title: "中英文服务",
    why3Body: "用你最习惯的语言把问题讲清楚。",
    why4Title: "售后随时找我们",
    why4Body: "账单或设置有疑问？随时回来问。",
    visitTitle: "欢迎到店。",
    visitLink: "查找门店",
  },
  en: {
    eyebrow: "Authorized Dealer",
    titleA: "Every carrier.",
    titleB: "One counter.",
    intro:
      "Compare plans from Canada’s major carriers side by side, then switch in one visit — with your number.",
    ctaMobile: "Compare Phone Plans",
    ctaInternet: "Explore Home Internet",
    lineupLabel: "Carriers we’re authorized to sell",
    featuredTitle: "Plans worth switching for.",
    featuredLink: "See all phone plans",
    internetTitle: "Home internet that keeps up.",
    internetIntro:
      "Fibre, cable and 5G home internet from the networks you already know.",
    internetLink: "See all internet plans",
    dealsTitle: "This month’s deals.",
    dealsLink: "See all deals",
    whyTitle: "Why switch with us.",
    why1Title: "Compare in one place",
    why1Body:
      "See every carrier’s plans together instead of visiting four stores.",
    why2Title: "Keep your number",
    why2Body: "We handle the transfer while you wait, usually in minutes.",
    why3Title: "English & 中文",
    why3Body: "Talk it through in the language you’re most comfortable with.",
    why4Title: "Help after you buy",
    why4Body: "Questions about a bill or a setting? Come back anytime.",
    visitTitle: "Come say hi.",
    visitLink: "Find a store",
  },
}
