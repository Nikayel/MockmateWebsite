"use client"

import { AlertTriangle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"

interface OverwhelmedBannerProps {
  totalDue: number
  maxDailyReviews: number
  deferCount: number
  onDeferClick: () => void
  isDeferring: boolean
}

export function OverwhelmedBanner({
  totalDue,
  maxDailyReviews,
  deferCount,
  onDeferClick,
  isDeferring,
}: OverwhelmedBannerProps) {
  if (totalDue <= maxDailyReviews) return null

  return (
    <div className="border-warning/20 bg-warning/5 mb-4 rounded-lg border p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="text-warning mt-0.5 h-5 w-5 flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-warning text-sm font-medium">Feeling overwhelmed?</p>
          <p className="text-warning/80 mt-1 text-sm">
            You have {totalDue} reviews due (your limit is {maxDailyReviews}). Defer low-priority
            items to spread them across the next few days.
          </p>
          <p className="text-warning/60 mt-2 text-xs">
            Deferred items are simply moved to later days. Your memory scores are not penalized.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={onDeferClick}
          disabled={isDeferring}
          className="border-warning/30 bg-warning/10 text-warning hover:bg-warning/20 hover:text-warning flex-shrink-0"
        >
          {isDeferring ? (
            <>
              <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
              Deferring...
            </>
          ) : (
            <>Defer {deferCount} items</>
          )}
        </Button>
      </div>
    </div>
  )
}
