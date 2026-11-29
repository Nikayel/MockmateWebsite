"use client"

import { useState } from "react"
import {
  Clock,
  HardDrive,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Zap,
  Info,
} from "lucide-react"
import { cn } from "@/lib/utils"
import type { SessionComplexityAnalysis } from "@/lib/rag/knowledge-base/types"

interface AlternativeApproach {
  name: string
  timeComplexity: string
  spaceComplexity: string
  tradeOff: string
  isOptimalTime: boolean
  isOptimalSpace: boolean
}

interface ComplexityAnalysisCardProps {
  complexityAnalysis?: SessionComplexityAnalysis | null
  /** Alternative approaches from knowledge base */
  alternativeApproaches?: AlternativeApproach[]
  /** Problem type - only show for DSA problems */
  problemType?: string
}

/**
 * Displays complexity analysis comparison:
 * - What user stated vs what code analysis detected
 * - Whether their claim was accurate
 * - Alternative approaches they could have used
 */
export function ComplexityAnalysisCard({
  complexityAnalysis,
  alternativeApproaches,
  problemType,
}: ComplexityAnalysisCardProps) {
  const [showAlternatives, setShowAlternatives] = useState(false)

  // Only show for DSA problems (not system-design or bugfix)
  if (problemType === "system-design" || problemType === "bugfix") {
    return null
  }

  // Don't show if no complexity data
  if (!complexityAnalysis) {
    return null
  }

  const { codeAnalyzed, userStated, approachUsed, isAccurate, feedback } = complexityAnalysis

  // Check if user stated anything
  const userStatedTime = userStated?.timeComplexity
  const userStatedSpace = userStated?.spaceComplexity
  const hasUserStated = userStatedTime || userStatedSpace

  // Determine if time/space were correct
  const timeMatches =
    userStatedTime && codeAnalyzed.timeComplexity
      ? normalizeComplexity(userStatedTime) === normalizeComplexity(codeAnalyzed.timeComplexity)
      : null

  const spaceMatches =
    userStatedSpace && codeAnalyzed.spaceComplexity
      ? normalizeComplexity(userStatedSpace) === normalizeComplexity(codeAnalyzed.spaceComplexity)
      : null

  // Filter alternatives to show approaches different from what was used
  const otherApproaches = alternativeApproaches?.filter(
    (a) => approachUsed && a.name.toLowerCase() !== approachUsed.toLowerCase()
  )

  return (
    <div className="border-border/50 bg-card/50 rounded-xl border p-4">
      <div className="mb-3 flex items-center gap-2">
        <Zap className="h-4 w-4 text-cyan-400" />
        <span className="text-xs font-medium text-cyan-400">Complexity Analysis</span>
        {codeAnalyzed.confidence && (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-[10px]",
              codeAnalyzed.confidence === "high"
                ? "bg-success/20 text-success"
                : codeAnalyzed.confidence === "medium"
                  ? "bg-warning/20 text-warning"
                  : "bg-muted text-muted-foreground"
            )}
          >
            {codeAnalyzed.confidence} confidence
          </span>
        )}
      </div>

      {/* Approach Used */}
      {approachUsed && (
        <div className="bg-muted/50 mb-3 rounded-lg px-3 py-2">
          <span className="text-muted-foreground text-[10px]">Your Approach</span>
          <p className="text-foreground text-sm font-medium">{approachUsed}</p>
        </div>
      )}

      {/* Complexity Comparison Table */}
      <div className="border-border mb-3 overflow-hidden rounded-lg border">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-border bg-muted/50 border-b">
              <th className="text-muted-foreground px-3 py-2 text-left font-medium"></th>
              <th className="text-muted-foreground px-3 py-2 text-center font-medium">
                <div className="flex items-center justify-center gap-1">
                  <Clock className="h-3 w-3" />
                  Time
                </div>
              </th>
              <th className="text-muted-foreground px-3 py-2 text-center font-medium">
                <div className="flex items-center justify-center gap-1">
                  <HardDrive className="h-3 w-3" />
                  Space
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {/* User Stated Row */}
            {hasUserStated && (
              <tr className="border-border/50 border-b">
                <td className="text-muted-foreground px-3 py-2">You Said</td>
                <td className="px-3 py-2 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-foreground">{userStatedTime || "—"}</span>
                    {timeMatches !== null && (
                      <>
                        {timeMatches ? (
                          <CheckCircle className="text-success h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="text-destructive h-3.5 w-3.5" />
                        )}
                      </>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-foreground">{userStatedSpace || "—"}</span>
                    {spaceMatches !== null && (
                      <>
                        {spaceMatches ? (
                          <CheckCircle className="text-success h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="text-destructive h-3.5 w-3.5" />
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            )}

            {/* Actual/Detected Row */}
            <tr>
              <td className="text-muted-foreground px-3 py-2">
                {hasUserStated ? "Actual" : "Detected"}
              </td>
              <td className="px-3 py-2 text-center">
                <span className="font-mono text-cyan-400">
                  {codeAnalyzed.timeComplexity || "—"}
                </span>
              </td>
              <td className="px-3 py-2 text-center">
                <span className="font-mono text-cyan-400">
                  {codeAnalyzed.spaceComplexity || "—"}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Accuracy Feedback */}
      {hasUserStated && isAccurate !== null && (
        <div
          className={cn(
            "mb-3 flex items-start gap-2 rounded-lg p-3",
            isAccurate ? "bg-success/10" : "bg-warning/10"
          )}
        >
          {isAccurate ? (
            <CheckCircle className="text-success mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="text-warning mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className={cn("text-xs font-medium", isAccurate ? "text-success" : "text-warning")}>
              {isAccurate ? "Correct Analysis!" : "Complexity Mismatch"}
            </p>
            {feedback && <p className="text-muted-foreground mt-1 text-[11px]">{feedback}</p>}
          </div>
        </div>
      )}

      {/* No User Statement Warning */}
      {!hasUserStated && (
        <div className="bg-muted/50 mb-3 flex items-start gap-2 rounded-lg p-3">
          <Info className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
          <p className="text-muted-foreground text-[11px]">
            You didn't discuss complexity during the interview. In real interviews, always state
            your time and space complexity after coding.
          </p>
        </div>
      )}

      {/* Detected Patterns */}
      {codeAnalyzed.detectedPatterns && codeAnalyzed.detectedPatterns.length > 0 && (
        <div className="mb-3">
          <span className="text-muted-foreground text-[10px]">Detected Patterns</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {codeAnalyzed.detectedPatterns.map((pattern, i) => (
              <span
                key={i}
                className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-[10px]"
              >
                {pattern}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Alternative Approaches */}
      {otherApproaches && otherApproaches.length > 0 && (
        <>
          <button
            onClick={() => setShowAlternatives(!showAlternatives)}
            className="bg-muted/30 text-muted-foreground hover:bg-muted/50 flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition-colors"
          >
            <span>Other Valid Approaches ({otherApproaches.length})</span>
            {showAlternatives ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {showAlternatives && (
            <div className="mt-2 space-y-2">
              {otherApproaches.map((approach, i) => (
                <div key={i} className="border-border/50 bg-muted/30 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-foreground text-xs font-medium">{approach.name}</span>
                    <div className="flex gap-2">
                      {approach.isOptimalTime && (
                        <span className="bg-success/20 text-success rounded px-1.5 py-0.5 text-[9px]">
                          Optimal Time
                        </span>
                      )}
                      {approach.isOptimalSpace && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] text-sky-400">
                          Optimal Space
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 flex gap-4 text-[10px]">
                    <span className="text-muted-foreground">
                      Time:{" "}
                      <span className="text-muted-foreground font-mono">
                        {approach.timeComplexity}
                      </span>
                    </span>
                    <span className="text-muted-foreground">
                      Space:{" "}
                      <span className="text-muted-foreground font-mono">
                        {approach.spaceComplexity}
                      </span>
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-2 text-[10px]">{approach.tradeOff}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/**
 * Normalize complexity notation for comparison
 * e.g., "O(n)" === "O(N)" === "o(n)"
 */
function normalizeComplexity(complexity: string): string {
  return complexity
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\*\*/g, "^") // ** to ^
    .replace(/log_2/g, "log") // log_2 to log
    .replace(/logn/g, "log n") // logn to log n
}
