import type { ReactNode } from "react"
import { LearnNavProvider } from "@/components/learn/study-shell/LearnNavContext"
import { getCourseNavTree } from "@/lib/tutorials/learn-nav"

/**
 * Shared layout for the System Design track. Public and static (no auth, no cookies):
 * provides the allowlisted build-time `LearnNavTree` once per course visit so the 4-pane
 * study shell persists smoothly across lesson navigations without duplicating nav JSON
 * inside every statically generated lesson page.
 */
export default function LearnSystemDesignLayout({ children }: { children: ReactNode }) {
  return <LearnNavProvider navTree={getCourseNavTree("system-design")}>{children}</LearnNavProvider>
}
