import type { ReactNode } from "react"
import { LearnNavProvider } from "@/components/learn/study-shell/LearnNavContext"
import { getCourseNavTree } from "@/lib/tutorials/learn-nav"

/**
 * Shared layout for the Data Engineering track. Public and static (no auth, no cookies):
 * provides the allowlisted build-time `LearnNavTree` once per course visit for the
 * 4-pane study shell.
 */
export default function LearnSqlLayout({ children }: { children: ReactNode }) {
  return (
    <LearnNavProvider navTree={getCourseNavTree("data-engineering")}>{children}</LearnNavProvider>
  )
}
