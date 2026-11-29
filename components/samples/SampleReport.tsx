import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import PracticeFeedback from "@/components/PracticeFeedback"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SAMPLE_NOTE, type SampleFeedbackProps } from "@/lib/samples/feedback-samples"

/** A public sample: the real feedback report, fed by a fixture, with an honesty note on top. */
export function SampleReport({ report }: { report: SampleFeedbackProps }) {
  return (
    <main className="bg-background min-h-screen">
      <Header />
      <div className="container mx-auto max-w-5xl px-4 pt-24 pb-4">
        <Link
          href="/samples"
          className="text-accent-strong hover:text-accent-strong/80 inline-flex items-center text-sm"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Samples
        </Link>
        <p className="text-muted-foreground mt-3 text-sm">{SAMPLE_NOTE}</p>
      </div>
      <TooltipProvider>
        <div className="pb-12">
          <PracticeFeedback {...report} contained={false} />
        </div>
      </TooltipProvider>
      <Footer />
    </main>
  )
}
