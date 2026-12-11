/**
 * Server-only build-time builder for the unified `/learn` 4-pane Study Shell navigation tree.
 *
 * Strictly allowlisted projection: carries only identity, routes, titles, grouping, skills, and
 * boolean modality flags (`hasSim`, `hasPlate`, `hasCode`). Zero teach markdown, zero exercise
 * prompts, zero model answers, zero hints, zero reference solutions.
 *
 * Memoized per process per `CourseId` so statically generating 450+ pages computes each course tree
 * once rather than re-parsing fences on every route.
 */
import { listCourseLevels } from "./course-catalog"
import { extractCsDiagramSources, extractCsWidgetSources } from "./diagrams/extract"
import { parseDiagramSpec } from "./diagrams/schema"
import {
  LEARN_COURSE_LABEL,
  lessonWorkspacePath,
  publicLessonPath,
  trackPath,
} from "./lesson-routes"
import type {
  LearnNavGroup,
  LearnNavItem,
  LearnNavModalities,
  LearnNavTree,
} from "./learn-nav-types"
import type { AuthoredLesson } from "./public-preview"
import {
  SYSTEM_DESIGN_ARCHETYPES,
  SYSTEM_DESIGN_OVERVIEW_GUIDES,
  resolveSystemDesignArchetypeId,
} from "./system-design/archetypes"
import { isHeavyDiagram, SIMULATION_WIDGET_FAMILIES } from "./system-design/coverage"
import { SYSTEM_DESIGN_TRACKS } from "./system-design/tracks"
import type { CourseId } from "./types"
import { parseWidgetSpec } from "./widgets/schema"

const PLATE_IMAGE_RE = /!\[[^\]]*\]\(\/images\/learn\//

const navCache = new Map<CourseId, LearnNavTree>()

function detectModalities(courseId: CourseId, lesson: AuthoredLesson): LearnNavModalities {
  const md = lesson.teach.markdown
  let hasSim = false

  for (const source of extractCsWidgetSources(md)) {
    const parsed = parseWidgetSpec(source)
    if (parsed.ok && SIMULATION_WIDGET_FAMILIES.has(parsed.spec.type)) {
      hasSim = true
      break
    }
  }

  if (!hasSim) {
    for (const source of extractCsDiagramSources(md)) {
      const parsed = parseDiagramSpec(source)
      if (parsed.ok && isHeavyDiagram(parsed.spec)) {
        hasSim = true
        break
      }
    }
  }

  const hasPlate = PLATE_IMAGE_RE.test(md)
  const hasCode =
    courseId === "python" ||
    courseId === "data-engineering" ||
    Boolean(lesson.teach.demoCode?.trim())

  return { hasSim, hasPlate, hasCode }
}

function buildSystemDesignTree(): LearnNavTree {
  const levels = listCourseLevels("system-design")
  const buckets = new Map<string, LearnNavItem[]>(
    SYSTEM_DESIGN_ARCHETYPES.map((arch) => [arch.id, []])
  )

  // Seed the three Overview anchor guides at the top of `overview`.
  const overviewBucket = buckets.get("overview")!
  for (const guide of SYSTEM_DESIGN_OVERVIEW_GUIDES) {
    overviewBucket.push({
      id: guide.id,
      title: guide.title,
      kind: "guide",
      levelId: 0,
      levelSlug: "guides",
      href: guide.href,
      estimatedMinutes: guide.estimatedMinutes,
      skills: ["overview", "prep-plan"],
      modalities: {
        hasSim: guide.slug === "cheat-sheet",
        hasPlate: guide.slug === "rubric",
        hasCode: false,
      },
    })
  }

  // Index modules by id so each archetype preserves its deliberate pedagogical module ordering.
  const lessonsByModule = new Map<string, LearnNavItem[]>()
  const moduleLevelMap = new Map<string, number>()
  let totalLessons = 0

  for (const level of levels) {
    for (const mod of level.modules) {
      const items: LearnNavItem[] = []
      moduleLevelMap.set(mod.id, typeof level.id === "number" ? level.id : 0)
      for (const lesson of mod.lessons) {
        totalLessons += 1
        items.push({
          id: lesson.id,
          title: lesson.title,
          kind: "lesson",
          levelId: level.id,
          levelSlug: level.slug,
          moduleId: mod.id,
          moduleTitle: mod.title,
          href: publicLessonPath("system-design", level.slug, lesson.id),
          workspaceHref: lessonWorkspacePath("system-design", level.slug, lesson.id),
          estimatedMinutes: lesson.estimatedMinutes,
          skills: lesson.skills,
          modalities: detectModalities("system-design", lesson),
        })
      }
      lessonsByModule.set(mod.id, items)
    }
  }

  // Place declared modules in exact archetype order, then catch any future modules cleanly.
  const placedModules = new Set<string>()
  for (const arch of SYSTEM_DESIGN_ARCHETYPES) {
    const target = buckets.get(arch.id)!
    for (const modId of arch.moduleIds) {
      const items = lessonsByModule.get(modId)
      if (!items) continue
      target.push(...items)
      placedModules.add(modId)
    }
  }

  for (const [modId, items] of lessonsByModule.entries()) {
    if (placedModules.has(modId)) continue
    const archId = resolveSystemDesignArchetypeId(modId, moduleLevelMap.get(modId) ?? 0)
    buckets.get(archId)!.push(...items)
  }

  const groups: LearnNavGroup[] = SYSTEM_DESIGN_ARCHETYPES.map((arch) => ({
    id: arch.id,
    title: arch.title,
    defaultOpen: arch.defaultOpen,
    items: buckets.get(arch.id) ?? [],
  })).filter((g) => g.items.length > 0)

  return {
    courseId: "system-design",
    courseLabel: LEARN_COURSE_LABEL["system-design"],
    courseHref: trackPath("system-design"),
    totalLessons,
    groups,
    tracks: SYSTEM_DESIGN_TRACKS.map((t) => ({
      id: t.id,
      label: t.label,
      description: t.description,
      estimatedHours: t.estimatedHours,
      levelIds: t.levelIds,
      lessonIds: t.lessonIds,
    })),
  }
}

function buildLevelGroupedTree(courseId: CourseId): LearnNavTree {
  const levels = listCourseLevels(courseId)
  let totalLessons = 0

  const groups: LearnNavGroup[] = levels
    .map((level, idx) => {
      const items: LearnNavItem[] = []
      for (const mod of level.modules) {
        for (const lesson of mod.lessons) {
          totalLessons += 1
          items.push({
            id: lesson.id,
            title: lesson.title,
            kind: "lesson",
            levelId: level.id,
            levelSlug: level.slug,
            moduleId: mod.id,
            moduleTitle: mod.title,
            href: publicLessonPath(courseId, level.slug, lesson.id),
            workspaceHref: lessonWorkspacePath(courseId, level.slug, lesson.id),
            estimatedMinutes: lesson.estimatedMinutes,
            skills: lesson.skills,
            modalities: detectModalities(courseId, lesson),
          })
        }
      }
      return {
        id: `level-${level.slug}`,
        title: level.title,
        defaultOpen: idx === 0,
        items,
      }
    })
    .filter((g) => g.items.length > 0)

  return {
    courseId,
    courseLabel: LEARN_COURSE_LABEL[courseId],
    courseHref: trackPath(courseId),
    totalLessons,
    groups,
  }
}

/** Return the memoized, allowlisted navigation tree for a course. */
export function getCourseNavTree(courseId: CourseId): LearnNavTree {
  const cached = navCache.get(courseId)
  if (cached) return cached
  const tree =
    courseId === "system-design" ? buildSystemDesignTree() : buildLevelGroupedTree(courseId)
  navCache.set(courseId, tree)
  return tree
}
