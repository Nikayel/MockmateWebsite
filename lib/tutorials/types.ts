/**
 * Tutorial curriculum — content tree + exercise + progress types.
 *
 * The Level → Module → Lesson → (Read/Apply/Practice) skeleton is genuinely identical across
 * courses, so it is **generic over the exercise payload** (`TutorialLevel<E>` etc.). Only the graded
 * `exercise` shape diverges per course: `PythonExercise` (single-file `testCases` / workspace files)
 * vs `SqlExercise` (seeded result-set compare / seeded assertion queries). Python keeps its concrete
 * aliases (`PythonLevel = TutorialLevel<PythonExercise>`, …) so no Python call site churns.
 *
 * Two distinct concerns live here:
 *  - **Authored content** (`PythonLevel`/`SqlLevel` → Module → Lesson). Static, imported, never
 *    user-specific.
 *  - **Per-user progress** (`TutorialLessonProgress`), owned by the server (userId + timestamps are
 *    never trusted from the client). 100% shared across courses — namespaced by `lessonId`.
 *
 * Exercises deliberately reuse the EXACT field shapes the executor already understands
 * (`DSAScenario.testCases` / `WorkspaceScenarioConfig` for Python; a seeded result set / assertion
 * queries for SQL) so grading needs zero new execution code — see `lib/tutorials/exercise-scenarios.ts`.
 */
import type { DifficultyLevel, WorkspaceScenarioConfig } from "@/lib/scenarios/types"

// ---- shared, course-agnostic skeleton ----

/**
 * The three courses. `"data-engineering"` is the course that grew out of the original SQL track:
 * SQL is now one section of it (levels 1-5) alongside the cloud, pipeline, and AI-era sections.
 * Its authored content still lives under `lib/tutorials/sql/` and its L1-L6 lesson ids still carry
 * the frozen `sql-` prefix, because those ids key every stored progress and telemetry row.
 */
export type CourseId = "python" | "data-engineering" | "system-design"

/**
 * SQL ships 6 levels (L5 is the advanced/company-specific DE-interview capstone; L6 is the
 * Cloud & Data Engineering Foundations level); Python ships 4;
 * System Design ships 12 levels numbered **L0–L11** (L0 is the "Interview & Communication Method").
 * `PythonLevelId` stays pinned to 1-4 so Python-only maps (e.g. `LEVEL_PREVIEWS`) are not forced to
 * grow, while the shared `TutorialLevelId` (used by `TutorialLessonProgress.levelId` and the SQL /
 * System-Design level ids) spans the full 0..11 range. Widening it is a type-only change — the
 * serialized shape is unaffected. Widen `tutorialLevelIdSchema` in ./level-id-schema to match:
 * it is the runtime half of this union and the only thing the request boundaries validate against.
 */
export type TutorialLevelId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12
export type PythonLevelId = 1 | 2 | 3 | 4 | 5

/** The three phases of every lesson — the spine of the learning loop. */
export type LessonSection = "teach" | "apply" | "practice"

export type ExerciseExecutionMode = "single-file" | "workspace"

/** Teach: pure reading + an optional non-graded runnable demo. */
export interface TeachSection {
  /** Self-contained explanation, rendered by `MarkdownRenderer`. */
  markdown: string
  /** Optional snippet the learner can Run to "see it work" (no grading). */
  demoCode?: string
  /**
   * SQL lessons only: a seed DB so `demoCode` can be executed LIVE to show its output table, rather
   * than hand-authoring a result that would silently drift. When present alongside a SELECT
   * `demoCode`, the Read phase runs it and renders the returned rows. (Python teach omits this.)
   */
  demoSeedSql?: string
  /** SQL lessons only: also render the seeded input tables above the demo output. */
  showDemoInput?: boolean
  estimatedMinutes: number
}

/** A lesson, generic over its graded-exercise payload `E`. */
export interface TutorialLesson<E> {
  /** e.g. `"py-l1-temperature"` / `"sql-l1-select-columns"`. */
  id: string
  title: string
  /** One line, for the module list. */
  summary: string
  /**
   * The `<title>` for this lesson's public reading page, written for a searcher rather than for a
   * learner already inside the course.
   *
   * Optional, and absent on most lessons. `learnLessonMetadata` falls back to {@link title}, which
   * is usually right: the curriculum title names the lesson well. Where it is wrong is where the
   * curriculum's name for a topic is not the name people search for it by, and that gap is worth
   * real positions. The measured case (2026-08-18) was the SLI lesson, titled
   * "SLI / SLO / SLA Hierarchy": it ranked for THIRTY query variants of "sli definition",
   * "sli meaning", and "sli vs slo" at an average position near 72, with a title containing the
   * word "Hierarchy", which none of those thirty queries used.
   *
   * Rules, enforced by `lib/seo/__tests__/learn-seo-title.test.ts`:
   *
   *  - Must differ from {@link title}; an override identical to the fallback is noise.
   *  - At most 60 characters INCLUDING the ` | CodeSparring` the root template appends, so it never
   *    reaches the `absolute` rung of {@link composeLearnTitle} and never gets cut mid-phrase.
   *  - Must not contain the brand: the template adds it exactly once.
   *
   * Set it only where search demand justifies it, same rule as {@link seoDescription}. A guessed
   * title on a page nobody searches for trades an accurate name for a worse one.
   */
  seoTitle?: string
  /**
   * The meta description for this lesson's public reading page, written for a searcher.
   *
   * Optional, and absent on most lessons. `learnLessonMetadata` falls back to {@link summary}, which
   * is the right default: the summary is one line about the lesson and it reads acceptably in a
   * SERP. What it is not is an answer to the query that got someone there. The summary orients a
   * learner who is already inside the course ("this lesson covers ..."); the searcher wants the
   * first clause to say the thing they asked about.
   *
   * Rules, enforced by `lib/seo/__tests__/learn-description-budget.test.ts`:
   *
   *  - 110 to 155 characters. Under 110 wastes the snippet; over 155 is cut by Google, often badly
   *    enough that it discards the tag and writes its own from page text.
   *  - Does not open with "In this lesson" or "This lesson". Those spend the first and most
   *    valuable clause describing the page rather than answering the question.
   *
   * Set it only where there is search demand to write against (SEO-02 scopes this to the top pages
   * by impressions). A guessed `seoDescription` on a page nobody searches for is worse than the
   * summary, because the summary is at least true to the lesson.
   */
  seoDescription?: string
  estimatedMinutes: number
  /** Reuses the shared `"easy" | "medium" | "hard"`. */
  difficulty: DifficultyLevel
  /** Browse/filter tags. */
  skills: string[]
  teach: TeachSection
  /** Guided exercise: more hints; reference revealed after a few attempts. */
  apply: E
  /** Combined challenge: hidden reference + (workspace) hidden tests. */
  practice: E
  /**
   * Optional bonus drills for the practice phase, ordered easy → hard. Rendered below the main
   * practice problem as "Extra practice (optional)"; they do NOT gate lesson completion, so the
   * progress model is unchanged. Each is graded independently by the same runner. Absent on most
   * lessons.
   */
  extraPractice?: E[]
}

export interface TutorialModule<E> {
  /** e.g. `"py-l1-fundamentals"`. */
  id: string
  title: string
  description: string
  lessons: TutorialLesson<E>[]
}

export interface TutorialLevel<E, Id extends TutorialLevelId = TutorialLevelId> {
  id: Id
  slug: string
  /** e.g. `"Level 1 — Python Fundamentals"`. */
  title: string
  tagline: string
  /**
   * Which runner a level's exercises default to. Optional because not every course executes: the
   * System-Design course is free-response (no runner), so its levels omit this rather than carry a
   * bogus value. Python (L1/L2 `"single-file"`, L3/L4 `"workspace"`) and SQL always set it.
   */
  defaultExecutionMode?: ExerciseExecutionMode
  estimatedHours: number
  modules: TutorialModule<E>[]
}

// ---- Python course (concrete instantiation — no call-site changes) ----

/**
 * A single keyed test case for single-file grading. Shape matches `DSAScenario.testCases`
 * (`lib/scenarios/types.ts`) so `/api/execute` runs it unchanged — but typed more strictly here
 * (`input` is a keyed arg map, `expected` is `unknown`) to keep authored content honest.
 */
export interface PythonTestCase {
  /** KEYED args: argument-name → value, e.g. `{ f: 212 }`. See ARCHITECTURE.md §4. */
  input: Record<string, unknown>
  expected: unknown
  description: string
  /** For order-insensitive array outputs. */
  orderMatters?: boolean
  /** For set-like comparison. */
  compareAsSet?: boolean
}

/**
 * A graded Python exercise. Mirrors `DSAScenario.testCases` (single-file) and
 * `WorkspaceScenarioConfig` (workspace) so the existing executor grades it with no new code.
 */
export interface PythonExercise {
  /** Namespaced id, e.g. `"py-l1-temperature-apply"`. Used directly as the executor `scenarioId`. */
  id: string
  /** Markdown task description. */
  prompt: string
  executionMode: ExerciseExecutionMode
  /** single-file: editor seed. workspace: ignored (the workspace `files` carry the seed). */
  starterCode: string
  hints: string[]
  /** single-file model answer (gated reveal). */
  referenceSolution?: string

  /**
   * Budgeted minutes for this phase, derived by counting lines to read and lines to write.
   * A lesson that sets it on both exercises must have `lesson.estimatedMinutes` equal to
   * `teach + apply + practice`, and the derivation belongs in a comment at the top of the
   * lesson module (`level5/unsafe-sink.ts` is the model). Optional because most of the corpus
   * has not been measured yet; a guessed number is worse than none.
   */
  estimatedMinutes?: number

  /** single-file grading — required when `executionMode === "single-file"`. */
  testCases?: PythonTestCase[]

  /** workspace grading — required when `executionMode === "workspace"`. */
  workspace?: WorkspaceScenarioConfig
}

export type PythonLevelSlug = "fundamentals" | "intermediate" | "applied" | "engineering"

export type PythonLesson = TutorialLesson<PythonExercise>
export type PythonModule = TutorialModule<PythonExercise>
export type PythonLevel = TutorialLevel<PythonExercise, PythonLevelId>

// ---- SQL course (concrete instantiation) ----

/** A tabular result: row-major `rows`, column order matches `columns`. */
export interface SqlResultSet {
  columns: string[]
  rows: unknown[][]
}

/**
 * Runtime guard for {@link SqlResultSet}. A graded run's `actual`/`expected` can be a non-result-set
 * sentinel (the shared result mapper's "fail" string) on an errored query, so callers must narrow
 * before handing the value to a table renderer — otherwise a failing query throws in render. Checks
 * BOTH `columns` and `rows` are arrays so a half-formed object can't slip through.
 */
export function isSqlResultSet(value: unknown): value is SqlResultSet {
  return (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { columns?: unknown }).columns) &&
    Array.isArray((value as { rows?: unknown }).rows)
  )
}

/** Single-query grading (L1/L2): seed a DB, run the learner's SELECT, compare to one expected set. */
export interface SqlSingleFileGrading {
  /** DDL + DML run once to build the DB the learner queries. */
  seedSql: string
  /** The single expected result set for the reference SELECT. */
  expected: SqlResultSet
  /** true → row order must match (learner used ORDER BY). Default false → compare as multiset. */
  orderMatters?: boolean
  /** true → string cell comparison is case-insensitive. Default false. */
  caseInsensitive?: boolean
  /**
   * true → the learner's column NAMES must match `expected.columns` (case-insensitive). Set on lessons
   * where aliasing is the graded skill so an unaliased answer with the right values still fails.
   */
  assertColumnNames?: boolean
}

/** One hidden assertion query — the dbt "count of violations = 0" convention (zero rows = pass). */
export interface SqlAssertion {
  suite: string
  name: string
  /** Query that MUST return zero rows on success. */
  sql: string
  isHidden?: boolean
}

/**
 * Script/workspace grading (L3/L4). **Extends `WorkspaceScenarioConfig`** so the reused (git-clean)
 * `WorkspaceExerciseRunner` renders the SQL script as its single editable file exactly like a Python
 * workspace lesson; `seedSql` / `assertions` / `checkIdempotency` ride alongside for the grader.
 */
export interface SqlWorkspaceGrading extends WorkspaceScenarioConfig {
  /** DDL + DML run once before the learner's script. */
  seedSql: string
  /** Run AFTER the learner's multi-statement script, in order. Zero rows returned = pass. */
  assertions: SqlAssertion[]
  /** true → the grader runs the learner script twice and asserts a stable result (idempotency). */
  checkIdempotency?: boolean
  /**
   * When set, the idempotency double-run compares the CONTENT (all rows, order-independent) of exactly
   * these graded tables between run 1 and run 2 — so a learner's scratch/staging tables don't perturb
   * the check and a value-only change that preserves the row count is still caught. Omitted → falls
   * back to summing row counts across all user tables.
   */
  idempotencyTables?: string[]
}

/** A graded SQL exercise. Mirrors `PythonExercise` (id-as-scenarioId, gated reference, mode union). */
export interface SqlExercise {
  /** `sql-l{N}-{slug}-{apply|practice}` — used directly as the executor scenarioId. */
  id: string
  prompt: string
  executionMode: ExerciseExecutionMode
  /** single-file: editor seed SQL. workspace: initial script (the editable file's content). */
  starterCode: string
  hints: string[]
  /** single-file model answer (gated reveal on Apply; never present on Practice). */
  referenceSolution?: string

  /** single-file grading — required when `executionMode === "single-file"`. */
  singleFile?: SqlSingleFileGrading

  /** workspace grading — required when `executionMode === "workspace"`. */
  workspace?: SqlWorkspaceGrading
}

export type SqlLevelSlug =
  | "foundations"
  | "aggregation"
  | "modeling"
  | "engineering"
  | "advanced-company-sql"
  | "cloud-data-foundations"

export type SqlLesson = TutorialLesson<SqlExercise>
export type SqlModule = TutorialModule<SqlExercise>
export type SqlLevel = TutorialLevel<SqlExercise>

// ---- System Design course (concrete instantiation) ----

/**
 * A free-response system-design exercise — the third payload plugged into the shared content tree,
 * the mirror image of `PythonExercise` / `SqlExercise`. It has **no** execution fields at all
 * (`executionMode`, `starterCode`-grading, `testCases`, `seedSql`, `workspace`): system design is
 * not code-graded. The learner reads the concept, writes a free-text design answer, saves it, then
 * reveals the `modelAnswerOutline` to self-compare. The saved answer is persisted separately in the
 * `user_design_answers` collection keyed by `id` (see `lib/tutorials/design-answers.ts`).
 */
export interface DesignExercise {
  /** `sd-l{N}-{slug}-{apply|practice}`. Stable; used as the answer-persistence key. */
  id: string
  /**
   * Markdown prompt. MUST lead with the deliverable ("Write...", "Design...", "Explain how you
   * would...") per the content style rules.
   */
  prompt: string
  /** Guiding questions shown beside the editor to structure thinking. Ordered. */
  thinkAbout: string[]
  /**
   * The model answer, revealed on demand (never auto-shown), rendered as a bullet list. Built from
   * the curriculum map's `modelAnswerOutline`. No auto-grading — the learner self-compares.
   */
  modelAnswerOutline: string[]
  /** Optional seed text for the answer editor (e.g. a scaffold the learner fills in). */
  starterAnswer?: string
  /**
   * Read-only material the exercise gives the learner to work ON, as opposed to work FROM.
   *
   * ## Why this cannot be `starterAnswer`
   *
   * All 416 System Design exercises are generation tasks and 303 of them open with the word
   * "Design", which is the single thing a language model already does perfectly and therefore the
   * weakest discriminator a 2026 interview has. The genres that DO discriminate are the ones a
   * model is measurably bad at: critique (here is a flawed design, find what is wrong), incident
   * diagnosis (here are the symptoms and the graphs, what is happening), and defending a position
   * under informed pushback.
   *
   * Every one of those needs to hand the learner an artifact. `starterAnswer` cannot carry it,
   * because it is editable SEED TEXT: a flawed design placed there lands inside the learner's own
   * saved answer, so their critique and the thing being critiqued become one buffer, and the saved
   * record of their work is mostly someone else's prose. Reset would also silently restore the
   * flawed design over whatever they wrote.
   *
   * `supplied` renders beside the editor and never enters the answer buffer.
   * `design-exercise-supplied.test.ts` pins that separation, because the failure mode is quiet:
   * nothing throws, the learner just ends up grading text they did not write.
   */
  supplied?: {
    /** What this artifact is, e.g. "Proposed design" or "Incident timeline". */
    label: string
    /** Markdown. Rendered read-only; never seeded into the editor. */
    body: string
  }
  /**
   * Self-scoring dimensions revealed alongside the model answer.
   *
   * A bullet list says what a good answer CONTAINS. It does not say how to tell whether yours did,
   * and there is no point in 208 System Design lessons where a learner gets feedback on their own
   * writing, so "reveal the bullets and self-compare" is the entire feedback loop. Learners reliably
   * read a model answer, recognise every idea in it, and conclude they knew it.
   *
   * A rubric changes the question from "did I recognise this?" to "which of these three paragraphs
   * describes what I actually wrote?", which is answerable against their own text. Named dimensions
   * also localise the gap: "weak on failure modes, strong on the data model" is actionable in a way
   * that "I missed a few bullets" is not.
   *
   * This is NOT an autograder and must not become one. The learner scores themselves; nothing is
   * sent anywhere and nothing gates on it.
   */
  rubric?: RubricDimension[]
}

/**
 * One axis a design answer is judged on, with the three bands written as descriptions of an ANSWER
 * rather than as advice.
 *
 * "Weak: does not mention replication lag" is checkable against the learner's own text. "Weak: should
 * consider consistency" is advice, and the learner cannot tell which band they are in from it. The
 * distinction matters enough that `rubric-dimensions.test.ts` enforces it.
 */
export interface RubricDimension {
  /** The axis, as a noun phrase: "Consistency contract", "Failure modes", "Cost per request". */
  name: string
  /** What an answer that misses this axis looks like. */
  weak: string
  /** What a serviceable answer on this axis looks like. */
  adequate: string
  /** What a strong answer looks like, i.e. the bar an interviewer is actually applying. */
  strong: string
}

/** The twelve System-Design level slugs (L0–L11), verbatim from `CURRICULUM-MAP.md`. */
export type SystemDesignLevelSlug =
  | "interview-method" // L0
  | "foundations" // L1
  | "data-storage" // L2
  | "scaling-data" // L3
  | "scaling-compute" // L4
  | "distributed-core" // L5
  | "event-driven" // L6
  | "reliability-ops" // L7
  | "security-privacy" // L8
  | "modern-architecture" // L9
  | "case-studies" // L10
  | "specialized-systems" // L11
  | "applied-cryptography" // L12

export type DesignLesson = TutorialLesson<DesignExercise>
export type DesignModule = TutorialModule<DesignExercise>
export type DesignLevel = TutorialLevel<DesignExercise>

// ---- progress (per-user state — 100% shared across courses) ----

export type SectionStatus = "not_started" | "in_progress" | "completed"

/**
 * Per-user, per-lesson progress. Persisted at `user_tutorial_progress/${uid}__${lessonId}`.
 * `userId` and timestamps are SERVER-owned — never trusted from the client. Course-agnostic: the
 * `lessonId` prefix (`py-` / `sql-` / `sd-`) namespaces all three courses in one collection.
 */
export interface TutorialLessonProgress {
  userId: string
  lessonId: string
  levelId: TutorialLevelId
  /** Optional per-course tag for clean dashboards; absent ⇒ `"python"` (backfill-free). */
  courseId?: CourseId
  sections: Record<LessonSection, SectionStatus>
  /** `"completed"` once `practice` is completed. */
  lessonStatus: SectionStatus
  /** % of tests passed on the most recent `practice` run. */
  lastExerciseScore?: number
  /** ISO timestamp. */
  startedAt: string
  /** ISO timestamp. */
  updatedAt: string
  /** ISO timestamp; omitted while not completed (Firestore rejects `undefined`). */
  completedAt?: string
}

// ---- item-level research telemetry (append-only — 100% shared across courses) ----

/**
 * What kind of learner action a `LearnItemResponse` records.
 *
 *  - `exercise_run`      one graded run of an apply/practice exercise
 *  - `check_answer`      one commit of an inline `check` widget
 *  - `hint_reveal`       the learner opened hint N of M
 *  - `reference_reveal`  the learner opened the reference solution
 *  - `demo_run`          the learner ran the teach example, ungraded
 *
 * `demo_run` is the only one that is not an assessment. It is worth a row because
 * whether a learner experiments with the worked example before attempting the
 * exercise is a real behavioral variable, and the ungraded playground is exactly
 * where self-directed exploration would show up if it happens at all.
 */
export type LearnItemResponseKind =
  | "exercise_run"
  | "check_answer"
  | "hint_reveal"
  | "reference_reveal"
  | "demo_run"

/** One failing assertion, captured for error-taxonomy work. Truncated before write. */
export interface LearnFailedTest {
  name?: string
  expected?: string
  actual?: string
  error?: string
}

/**
 * One append-only row per learner action inside a lesson, at
 * `learn_item_responses/${uid}_${itemId}_${epochMs}`.
 *
 * Deliberately snake_case: this collection is designed to JOIN with
 * `algorithm_research_events` (the spaced-repetition research log), which is the
 * platform's existing research convention. `user_tutorial_progress` stays camelCase
 * because it is product state, not research data.
 *
 * Never overwritten and never deleted on progress reset — a corrected answer is a NEW
 * row, so the full attempt trajectory survives. `user_id` and `timestamp` are
 * server-owned.
 */
export interface LearnItemResponse {
  id: string
  user_id: string
  /** ISO timestamp, server-stamped. */
  timestamp: string
  kind: LearnItemResponseKind
  course_id: CourseId
  lesson_id: string
  level_id: TutorialLevelId
  /** Stable id of the thing responded to: an exercise id, or a check widget's authored `id`. */
  item_id: string
  /** Which phase of the lesson the item lives in. */
  section: LessonSection
  /** The lesson's authored skill chips, verbatim, denormalized so analysis needs one read. */
  skills: string[]
  /**
   * The canonical knowledge components those skills map to. This is the analysis key:
   * authored skills are free-form and full of near-duplicates, which can never
   * accumulate the repeated per-component observations knowledge tracing requires.
   */
  knowledge_components: string[]
  /**
   * Whether the learner had consented to research use AT THE TIME THIS ROW WAS WRITTEN.
   * Stamped, never joined at export: a later opt-in does not retroactively consent past
   * rows, and a withdrawal does not un-consent rows already agreed to.
   */
  research_consent: boolean

  // ---- exercise_run ----
  /** 1-based index of this run within the session. */
  attempt_index?: number
  passed?: boolean
  tests_total?: number
  tests_passed?: number
  /** Up to 3 failing assertions; each field truncated. */
  failed_tests?: LearnFailedTest[]
  /** Coarse failure bucket for taxonomy work (e.g. `syntax`, `assertion`, `timeout`, `runtime`). */
  error_kind?: string

  // ---- check_answer ----
  check_kind?: "predict" | "classify"
  /** predict: the chosen option's index. */
  selected_index?: number
  /** predict: the chosen option's label, so a re-authored option order stays interpretable. */
  selected_label?: string
  /** classify: per-item bucket choices, in authored item order. */
  selected_buckets?: string[]
  correct?: boolean
  /** classify: how many items landed in the right bucket. */
  correct_count?: number
  items_total?: number
  /** 0 on the first commit, incremented on each retry of the same check. */
  retry_index?: number

  // ---- hint_reveal ----
  hint_index?: number
  hints_total?: number

  // ---- demo_run ----
  /** Whether the learner modified the worked example before running it. */
  edited?: boolean

  /** Milliseconds from the item becoming interactive to this action. Client-measured, clamped. */
  latency_ms?: number
}
