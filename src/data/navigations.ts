import type { NavigationType } from "@/types"

export const navigationsData: NavigationType[] = [
  {
    title: "Overview",
    items: [
      {
        title: "Dashboard",
        href: "/",
        iconName: "LayoutDashboard",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      { title: "Inquiries", href: "/inquiries", iconName: "Inbox" },
      {
        title: "Customer Links",
        href: "/links",
        iconName: "Link",
        roles: ["OWNER", "ADMIN", "STAFF", "AGENCY_ADMIN", "AGENCY_MEMBER"],
      },
    ],
  },
  {
    title: "Catalog",
    items: [
      {
        title: "Carriers",
        href: "/carriers",
        iconName: "RadioTower",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      {
        title: "Mobile Plans",
        href: "/mobile-plans",
        iconName: "Smartphone",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      {
        title: "Internet Plans",
        href: "/internet-plans",
        iconName: "Router",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      {
        title: "Deals",
        href: "/deals",
        iconName: "Tag",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      {
        title: "Stores",
        href: "/stores",
        iconName: "Store",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        title: "Agencies",
        href: "/agencies",
        iconName: "Building2",
        roles: ["OWNER", "ADMIN", "STAFF"],
      },
      {
        title: "My Company",
        href: "/company",
        iconName: "Building2",
        roles: ["AGENCY_ADMIN"],
      },
      {
        title: "Site Settings",
        href: "/settings",
        iconName: "Settings",
        roles: ["OWNER"],
      },
      {
        title: "Site Copy",
        href: "/site-copy",
        iconName: "Type",
        roles: ["OWNER"],
      },
      {
        title: "Users",
        href: "/users",
        iconName: "Users",
        roles: ["OWNER", "ADMIN"],
      },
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
        roles: ["OWNER"],
      },
    ],
  },
]
