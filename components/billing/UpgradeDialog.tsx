"use client"

import { useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { trackEvent } from "@/lib/analytics"
import { useUpgradePrompt } from "@/lib/billing/upgrade-prompt-store"
import { UPGRADE_PATH } from "@/lib/interview/refusal-copy"
import { ProUpgradePanel } from "./ProUpgradePanel"

/**
 * The single "go Pro" popup, mounted once in the root layout and opened through
 * openUpgradePrompt(). It sits over the page instead of navigating, so someone mid-round keeps
 * their code and their message and can carry on after closing it.
 */
export function UpgradeDialog() {
  const request = useUpgradePrompt((state) => state.request)
  const close = useUpgradePrompt((state) => state.close)

  useEffect(() => {
    if (request) trackEvent("upgrade_prompt_shown", { source: request.source, code: request.code })
  }, [request])

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && close()}>
      {request ? (
        <DialogContent className="sm:max-w-md">
          <ProUpgradePanel
            heading={request.title}
            headingAs={DialogTitle}
            body={<DialogDescription>{request.description}</DialogDescription>}
          >
            <Button asChild className="min-h-11">
              <Link
                href={UPGRADE_PATH}
                onClick={() => {
                  trackEvent("upgrade_prompt_clicked", {
                    source: request.source,
                    code: request.code,
                  })
                  close()
                }}
              >
                See Pro plans
              </Link>
            </Button>
            <Button variant="outline" className="min-h-11" onClick={close}>
              Keep practicing
            </Button>
          </ProUpgradePanel>
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
