/**
 * RoadmapHeader Component
 *
 * Header for DSA Roadmap showing:
 * - Title and legend
 * - Overall progress statistics
 * - Mini-legend for node states
 */

import { GitBranch, Lock } from "lucide-react"
import { Progress } from "@/components/ui/progress"

interface RoadmapHeaderProps {
  totalCompleted: number
  totalProblems: number
}

export function RoadmapHeader({ totalCompleted, totalProblems }: RoadmapHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3">
        <h2 className="text-foreground flex items-center gap-2 text-xl font-semibold">
          <GitBranch className="text-success h-5 w-5" />
          DSA Skill Tree
        </h2>
        {/* Inline mini-legend */}
        <div className="text-muted-foreground hidden items-center gap-3 text-xs sm:flex">
          <span className="flex items-center gap-1">
            <div className="bg-muted h-2 w-2 rounded-full"></div>
            Ready
          </span>
          <span className="flex items-center gap-1">
            <div className="bg-success h-2 w-2 rounded-full"></div>
            Done
          </span>
          <span className="flex items-center gap-1">
            <Lock className="h-3 w-3" />
            Locked
          </span>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-muted-foreground text-sm">
          <span className="text-foreground font-medium">{totalCompleted}</span>/{totalProblems}{" "}
          solved
        </div>
        <Progress value={(totalCompleted / totalProblems) * 100} className="bg-muted h-1.5 w-24" />
      </div>
    </div>
  )
}
