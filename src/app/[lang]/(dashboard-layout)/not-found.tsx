import { NotFound404 } from "@/components/pages/not-found-404"

/** A missing record inside the admin (notFound()): keep the sidebar */
export default function DashboardNotFound() {
  return <NotFound404 inLayout />
}
