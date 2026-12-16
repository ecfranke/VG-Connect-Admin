import type { NavigationType } from "@/types"

export const navigationsData: NavigationType[] = [
  {
    title: "Overview",
    items: [
      { title: "Dashboard", href: "/", iconName: "LayoutDashboard" },
      { title: "Inquiries", href: "/inquiries", iconName: "Inbox" },
      { title: "Customer Links", href: "/links", iconName: "Link" },
    ],
  },
  {
    title: "Catalog",
    items: [
      {
        title: "Carriers",
        href: "/carriers",
        iconName: "RadioTower",
        roles: ["OWNER", "ADMIN"],
      },
      {
        title: "Mobile Plans",
        href: "/mobile-plans",
        iconName: "Smartphone",
        roles: ["OWNER", "ADMIN"],
      },
      {
        title: "Internet Plans",
        href: "/internet-plans",
        iconName: "Router",
        roles: ["OWNER", "ADMIN"],
      },
      {
        title: "Deals",
        href: "/deals",
        iconName: "Tag",
        roles: ["OWNER", "ADMIN"],
      },
      {
        title: "Stores",
        href: "/stores",
        iconName: "Store",
        roles: ["OWNER", "ADMIN"],
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        title: "Site Settings",
        href: "/settings",
        iconName: "Settings",
        roles: ["OWNER", "ADMIN"],
      },
      { title: "Users", href: "/users", iconName: "Users", roles: ["OWNER"] },
      {
        title: "Security",
        href: "/security",
        iconName: "ShieldCheck",
        roles: ["OWNER"],
      },
      {
        title: "Audit Log",
        href: "/audit-log",
        iconName: "History",
        roles: ["OWNER", "ADMIN"],
      },
    ],
  },
]
