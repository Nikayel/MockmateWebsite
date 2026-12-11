import type { ElementType, ReactNode } from "react"
import { Check } from "lucide-react"
import { PRICING_CONFIG } from "@/lib/config"

/** Free users already get same-period redos, so that is not a reason to upgrade. */
export const DEFAULT_PRO_BENEFITS: readonly string[] = PRICING_CONFIG.pro.highlights
  .filter((line) => !line.toLowerCase().includes("counts once"))
  .slice(0, 4)

interface ProUpgradePanelProps {
  heading: ReactNode
  /** Lets a dialog pass its own title element so the heading names the dialog. */
  headingAs?: ElementType
  headingId?: string
  body: ReactNode
  benefits?: readonly string[]
  footnote?: ReactNode
  /** The buttons. Each surface owns its own actions. */
  children: ReactNode
}

/**
 * The Pro pitch: a reason, what Pro adds, and the actions. Shared by every place that offers an
 * upgrade (the limit popup, the roadmap gate) so the offer reads the same everywhere and the
 * benefit list comes from one config.
 */
export function ProUpgradePanel({
  heading,
  headingAs: Heading = "h2",
  headingId,
  body,
  benefits = DEFAULT_PRO_BENEFITS,
  footnote,
  children,
}: ProUpgradePanelProps) {
  return (
    <div className="text-left">
      <Heading id={headingId} className="text-foreground text-xl font-semibold">
        {heading}
      </Heading>
      <div className="text-muted-foreground mt-3 text-sm leading-6">{body}</div>
      <ul className="text-muted-foreground mt-5 space-y-3 text-sm">
        {benefits.map((benefit) => (
          <li key={benefit} className="flex items-start gap-2">
            <Check aria-hidden="true" className="text-accent-strong mt-0.5 h-4 w-4 shrink-0" />
            {benefit}
          </li>
        ))}
      </ul>
      {footnote ? (
        <p className="text-muted-foreground mt-5 text-xs leading-5">{footnote}</p>
      ) : null}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">{children}</div>
    </div>
  )
}
