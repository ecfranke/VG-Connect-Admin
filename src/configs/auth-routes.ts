import type { RouteType } from "@/types"

// Everything in the admin requires sign-in, except the sign-in page itself.
export const routeMap = new Map<string, RouteType>([
  ["/sign-in", { type: "guest" }],
])
