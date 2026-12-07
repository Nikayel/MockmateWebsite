"use client"

import { useRef, useState, type ComponentProps } from "react"
import { FileText, FolderTree, MessageCircleCode, PanelLeftClose } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { ProblemColumn, type ProblemColumnCtx } from "./ProblemColumn"
import { SparraPartnerWidget } from "./SparraPartnerWidget"
import { FileTreeSidebar } from "./FileTreeSidebar"
import { isWorkspaceScenario } from "../_utils/workspace"

type PartnerProps = ComponentProps<typeof SparraPartnerWidget>
type LeftTab = "problem" | "files"

interface ProblemPartnerPanelProps {
  problemCtx: ProblemColumnCtx
  partner: PartnerProps
  onPartnerExpandedChange: (expanded: boolean) => void
  hasPartner: boolean
  onToggleCollapse?: () => void
  onOpenPartner: () => void
}

const TAB_CLASS = "gap-1.5 px-2 text-xs"
// Icons drop out when the rail is dragged narrow, so three tabs and the collapse button still fit.
const TAB_ICON_CLASS = "hidden h-4 w-4 @[17rem]:inline"

/**
 * The left rail: the brief, the codebase explorer, and Sparra, one at a time.
 *
 * The explorer used to sit under the brief in a vertical split, so on a large workspace the
 * candidate got either a few lines of incident text or a few rows of tree. As its own tab each
 * gets the full height, and opening a file keeps the tree on screen the way an IDE does.
 */
export function ProblemPartnerPanel({
  problemCtx,
  partner,
  onPartnerExpandedChange,
  hasPartner,
  onToggleCollapse,
  onOpenPartner,
}: ProblemPartnerPanelProps) {
  const problemTabRef = useRef<HTMLButtonElement>(null)
  const [leftTab, setLeftTab] = useState<LeftTab>("problem")
  const showPartner = hasPartner && partner.expanded && !problemCtx.focusMode
  const files = problemCtx.workspaceContext
  const hasFiles = isWorkspaceScenario(problemCtx.selectedScenario) && files.length > 0
  const activeLeftTab: LeftTab = hasFiles ? leftTab : "problem"

  const returnToProblem = () => {
    onPartnerExpandedChange(false)
    requestAnimationFrame(() => problemTabRef.current?.focus())
  }

  return (
    <Tabs
      value={showPartner ? "sparra" : activeLeftTab}
      activationMode="manual"
      onValueChange={(value) => {
        if (value === "sparra") return onOpenPartner()
        setLeftTab(value as LeftTab)
        onPartnerExpandedChange(false)
      }}
      className="workspace-panel @container flex h-full min-h-0 flex-col overflow-hidden border"
    >
      <div className="border-border flex shrink-0 items-center justify-between border-b px-2">
        <TabsList
          aria-label="Problem, files, and partner"
          className="workspace-tabs h-auto min-w-0 justify-start gap-0.5 rounded-none bg-transparent p-0"
        >
          <TabsTrigger ref={problemTabRef} value="problem" className={TAB_CLASS}>
            <FileText className={TAB_ICON_CLASS} aria-hidden="true" /> Problem
          </TabsTrigger>
          {hasFiles && (
            <TabsTrigger
              value="files"
              className={TAB_CLASS}
              aria-label={`Files, ${files.length} in this workspace`}
              data-bugfix-tour={partner.isDebuggingScenario ? "workspace-files" : undefined}
            >
              <FolderTree className={TAB_ICON_CLASS} aria-hidden="true" /> Files
              <span className="text-muted-foreground tabular-nums">{files.length}</span>
            </TabsTrigger>
          )}
          {hasPartner && (
            <TabsTrigger
              value="sparra"
              className={TAB_CLASS}
              aria-label="Sparra coding partner"
              data-bugfix-tour={partner.isDebuggingScenario ? "ai-partner" : undefined}
            >
              <MessageCircleCode className={TAB_ICON_CLASS} aria-hidden="true" /> Sparra
            </TabsTrigger>
          )}
        </TabsList>
        {onToggleCollapse && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleCollapse}
            className="text-muted-foreground hidden h-11 w-11 shrink-0 lg:inline-flex"
            aria-label="Collapse problem panel"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <TabsContent
        value="problem"
        forceMount
        className="m-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden"
      >
        <ProblemColumn ctx={problemCtx} />
      </TabsContent>
      {hasFiles && (
        // Force-mounted so folders the candidate opened stay open across tab switches.
        <TabsContent
          value="files"
          forceMount
          className="m-0 min-h-0 flex-1 overflow-y-auto data-[state=inactive]:hidden"
        >
          <FileTreeSidebar
            files={files}
            activePath={problemCtx.activeWorkspacePath}
            onFileSelect={problemCtx.onWorkspaceFileSelect}
          />
        </TabsContent>
      )}
      {hasPartner && (
        <TabsContent
          value="sparra"
          className="m-0 min-h-0 flex-1 overflow-hidden"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.defaultPrevented) return
            event.preventDefault()
            event.stopPropagation()
            returnToProblem()
          }}
        >
          <SparraPartnerWidget {...partner} expanded={showPartner} />
        </TabsContent>
      )}
    </Tabs>
  )
}
