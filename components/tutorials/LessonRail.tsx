"use client"

import { LessonOutline, type OutlineModuleGroup, type UpNextLesson } from "./LessonOutline"
import { LessonRailStrip } from "./LessonRailStrip"
import type { CourseId, LessonSection, SectionStatus } from "@/lib/tutorials/types"

/**
 * The lesson workspace's left column, in one of two widths. Collapsed (default) it's a slim strip of
 * phase dots (`LessonRailStrip`); expanded it's the full stepper plus level outline (`LessonOutline`).
 */
export function LessonRail({
  collapsed,
  onToggle,
  sections,
  active,
  onSelect,
  upNext,
  levelModules,
  currentLessonId,
  courseId,
  sectionOrder,
  sectionLabels,
}: {
  collapsed: boolean
  onToggle: () => void
  sections: Record<LessonSection, SectionStatus>
  active: LessonSection
  onSelect: (section: LessonSection) => void
  upNext: UpNextLesson[]
  levelModules?: OutlineModuleGroup[]
  currentLessonId?: string
  courseId: CourseId
  sectionOrder?: LessonSection[]
  sectionLabels?: Partial<Record<LessonSection, string>>
}) {
  return (
    <div className="border-border h-full overflow-y-auto border-r">
      {collapsed ? (
        <LessonRailStrip
          sections={sections}
          active={active}
          onSelect={onSelect}
          onExpand={onToggle}
          sectionOrder={sectionOrder}
          sectionLabels={sectionLabels}
        />
      ) : (
        <div className="px-4 py-6">
          <LessonOutline
            sections={sections}
            active={active}
            onSelect={onSelect}
            upNext={upNext}
            levelModules={levelModules}
            currentLessonId={currentLessonId}
            courseId={courseId}
            onCollapse={onToggle}
            sectionOrder={sectionOrder}
            sectionLabels={sectionLabels}
          />
        </div>
      )}
    </div>
  )
}
