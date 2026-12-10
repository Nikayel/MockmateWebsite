"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { LayoutGrid, List, Target } from "lucide-react"
import { useShallow } from "zustand/react/shallow"

import { useScenarioFilters } from "@/lib/hooks/useScenarioFilters"
import { getScenarioLanguages, SCENARIO_LANGUAGES, scenarios, type Scenario } from "@/lib/scenarios"
import { prioritizeDebuggingScenarios, sortByDifficulty } from "./scenario-discovery"
import { groupScenarioVariants } from "@/lib/scenarios/variants"
import { useInterviewStore, type UsageLimit } from "@/lib/stores"

import {
  ALL_ROUNDS_PATH,
  DebuggingFormatNavigation,
  debuggingViewFrom,
} from "./DebuggingFormatNavigation"
import { DebuggingPath } from "./DebuggingPath"
import { DEBUGGING_PATH_STAGES, requestsPathAutoStart } from "./debugging-path"

const PATH_ROUND_COUNT = DEBUGGING_PATH_STAGES.reduce(
  (sum, stage) => sum + stage.roundIds.length,
  0
)
import { DSARoadmap } from "./DSARoadmap"
import { InterviewTrackHeader } from "./InterviewTrackHeader"
import { InterviewResumeNotice } from "./InterviewResumeNotice"
import { PatternBrowser } from "./PatternBrowser"
import { RoadmapPitch } from "./RoadmapPitch"
import { ScenarioFilters } from "./ScenarioFilters"
import { ScenarioList } from "./ScenarioList"
import { ScenarioViewControl } from "./ScenarioViewControl"
import { useScenarioDensity } from "./useScenarioDensity"
import { TrackViewTabs, type TrackViewTab } from "./TrackViewTabs"
import {
  scenariosInTrackView,
  showsRoadmapPitch,
  trackProgress,
  willResumeExistingSession,
} from "./interview-track-browsing"
import {
  INTERVIEW_TRACK_PARAM,
  findInterviewTrack,
  resolveInterviewTrack,
} from "./interview-tracks"

interface ScenarioBrowserProps {
  onStartInterview: (scenario: Scenario) => void
  // True while a start is in flight; keeps the selected scenario's Start button in a
  // loading/disabled state so a double-click cannot kick off a second session.
  isStarting?: boolean
  usageLimit: UsageLimit | null
  completedProblems: string[]
  /** False until the signed-in completion list has loaded; gates the path's first-round start. */
  completedProblemsLoaded?: boolean
  hasGuestBanner?: boolean
  /**
   * True when the bare landing should pitch the roadmap instead of the track cards. The page
   * owns the calculus (auth resolved, no Firebase user, no live guest trial) and only mounts
   * this browser after auth resolution, so the flag can never flash the pitch at a signed-in
   * user mid-load. A fresh-trial guest is NOT eligible: they get the cards and their session.
   */
  roadmapPitchEligible?: boolean
}

/** DSA's own ways of looking at its problem set. Owned by the DSA track, not by the browser. */
type DsaView = "roadmap" | "patterns" | "all"
const DSA_VIEWS: readonly TrackViewTab<DsaView>[] = [
  { id: "all", label: "All problems", Icon: List },
  { id: "roadmap", label: "Roadmap", Icon: Target },
  { id: "patterns", label: "Patterns", Icon: LayoutGrid },
]

/**
 * `/interview`: one track, addressed by `?track=`.
 *
 * This used to be a two-tab browser whose tab lived in component state, defaulting to Debugging.
 * That made the choice unlinkable, reset it on every reload, and opened the smaller track in front
 * of everyone who came for the far larger one. The track is a URL now, this component reads it,
 * and it renders exactly one track or the choice between them. There is no default and no blend.
 */
export const ScenarioBrowser = memo(function ScenarioBrowser({
  onStartInterview,
  isStarting = false,
  usageLimit,
  completedProblems,
  completedProblemsLoaded = false,
  hasGuestBanner = false,
  roadmapPitchEligible = false,
}: ScenarioBrowserProps) {
  const remainingSessions = usageLimit ? Math.max(0, usageLimit.limit - usageLimit.used) : 0
  // Safe without a Suspense boundary of its own: page.tsx already wraps this whole tree in one.
  const searchParams = useSearchParams()
  // A named track wins. Without one, the page is either about to resume a session, pitching a
  // spent-trial visitor, or opening the default track (Debugging): there is no chooser step.
  const requestedTrack = findInterviewTrack(searchParams?.get(INTERVIEW_TRACK_PARAM))
  const holding =
    !requestedTrack &&
    (willResumeExistingSession(searchParams) ||
      showsRoadmapPitch(searchParams, roadmapPitchEligible))
  const track = holding ? null : resolveInterviewTrack(searchParams?.get(INTERVIEW_TRACK_PARAM))
  const trackId = track?.id ?? null
  const debuggingView = debuggingViewFrom(searchParams?.get("view"))
  const browsingLabs = trackId === "debugging" && debuggingView === "guided-labs"
  // The path is the debugging default; the filterable grid is one tab away.
  const showingPath = trackId === "debugging" && debuggingView === "path"

  // Opens on the problem list, easiest first. The roadmap tree as a default showed a newcomer 221
  // locked, grey nodes and nothing to click.
  const [dsaView, setDsaView] = useState<DsaView>("all")
  const { density, updateDensity } = useScenarioDensity()

  const { selectedScenario, setSelectedScenario } = useInterviewStore(
    useShallow((state) => ({
      selectedScenario: state.selectedScenario,
      setSelectedScenario: state.setSelectedScenario,
    }))
  )

  const {
    filterType,
    filterDifficulty,
    filterCompanies,
    filterLanguages,
    searchQuery,
    filteredScenarios,
    hasActiveFilters,
    setSearchQuery,
    clearAllFilters,
    toggleTypeFilter,
    toggleDifficultyFilter,
    toggleCompanyFilter,
    toggleLanguageFilter,
    removeDifficultyFilter,
    removeCompanyFilter,
    removeLanguageFilter,
    clearCompanyFilters,
  } = useScenarioFilters()

  // Switching track clears filters, the way the old tab switch did, so a difficulty or company
  // narrowed for debugging does not silently follow the user into DSA. Switching is a navigation
  // now, so the trigger is the track id changing. `clearAllFilters` is a fresh closure on every
  // render, so it is reached through a ref: depending on it directly would clear the filters the
  // user just set, on the render that set them.
  const clearAllFiltersRef = useRef(clearAllFilters)
  useEffect(() => {
    clearAllFiltersRef.current = clearAllFilters
  })
  useEffect(() => {
    clearAllFiltersRef.current()
  }, [trackId, browsingLabs, showingPath])

  // Narrowed to the track before anything renders it, so a track can never show another track's
  // problems whatever the shared filter store holds. Memoized because ScenarioList resets its
  // progressive reveal whenever this array's identity changes. Curated debugging rounds
  // lead the list; pin only results that survived the filters.
  const viewScenarios = useMemo(
    () => (track ? scenariosInTrackView(track, scenarios, browsingLabs) : []),
    [track, browsingLabs]
  )
  const trackScenarios = useMemo(() => {
    if (!track) return []
    const list = scenariosInTrackView(track, filteredScenarios, browsingLabs)
    if (track.id === "debugging") return prioritizeDebuggingScenarios(list)
    return track.id === "dsa" ? sortByDifficulty(list) : list
  }, [track, filteredScenarios, browsingLabs])

  // Counted off the full registry rather than the filtered view: the header states how big the
  // track is, which is not a fact about the current search.
  const progress = useMemo(
    () => (track ? trackProgress(track, viewScenarios, completedProblems) : null),
    [track, viewScenarios, completedProblems]
  )

  const availableLanguages = useMemo(() => {
    if (!track || track.id !== "debugging") return []
    const supported = new Set(viewScenarios.flatMap((scenario) => getScenarioLanguages(scenario)))
    return SCENARIO_LANGUAGES.filter((language) => supported.has(language))
  }, [track, viewScenarios])

  // Dynamic padding: clear the floating navbar (64px) plus comfortable breathing room below it;
  // extra when the guest banner (~40px) is also shown.
  const topPadding = hasGuestBanner ? "pt-40" : "pt-32"

  const renderFilters = () => (
    <ScenarioFilters
      viewControl={
        browsingLabs ? null : <ScenarioViewControl value={density} onChange={updateDensity} />
      }
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      resultsCount={groupScenarioVariants(trackScenarios).length}
      hasActiveFilters={hasActiveFilters}
      onClearFilters={clearAllFilters}
      // Derived from the track, never hand-listed. The old constant advertised Optimization and
      // Security chips against zero scenarios, so clicking one could only empty the list. A
      // single-type track shows no row at all, because a chip that can only reselect everything
      // already on screen is the same kind of dead control.
      catalogScenarios={groupScenarioVariants(viewScenarios).map(([scenario]) => scenario)}
      availableTypes={
        track &&
        track.types.filter((type) => viewScenarios.some((scenario) => scenario.type === type))
          .length > 1
          ? track.types.filter((type) => viewScenarios.some((scenario) => scenario.type === type))
          : []
      }
      filterType={filterType}
      onToggleType={toggleTypeFilter}
      filterDifficulty={filterDifficulty}
      onToggleDifficulty={toggleDifficultyFilter}
      onRemoveDifficulty={removeDifficultyFilter}
      filterCompanies={filterCompanies}
      onToggleCompany={toggleCompanyFilter}
      onRemoveCompany={removeCompanyFilter}
      onClearCompanies={clearCompanyFilters}
      availableLanguages={availableLanguages}
      filterLanguages={filterLanguages}
      onToggleLanguage={toggleLanguageFilter}
      onRemoveLanguage={removeLanguageFilter}
    />
  )

  const renderProblemList = () => (
    <div
      role="region"
      aria-label="Practice problems"
      tabIndex={-1}
      className="focus-visible:ring-ring rounded-xl focus-visible:ring-2 focus-visible:outline-none"
    >
      <ScenarioList
        density={browsingLabs ? "cards" : density}
        scenarios={trackScenarios}
        selectedScenarioId={selectedScenario?.id ?? null}
        completedProblems={completedProblems}
        usageLimit={usageLimit}
        isStarting={isStarting}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAllFilters}
        onSelect={setSelectedScenario}
        onStart={onStartInterview}
      />
    </div>
  )

  const renderTrack = () => {
    if (!track || !progress) return null
    return (
      <>
        <InterviewTrackHeader
          track={track}
          total={progress.total}
          completed={progress.completed}
          showProgress={!showingPath}
          collectionLabel={
            track.id === "debugging" ? (browsingLabs ? "labs" : "rounds") : undefined
          }
          navigation={
            track.id === "debugging" && (
              <DebuggingFormatNavigation
                view={debuggingView}
                pathCount={PATH_ROUND_COUNT}
                roundCount={
                  groupScenarioVariants(scenariosInTrackView(track, scenarios, false)).length
                }
                labCount={
                  groupScenarioVariants(scenariosInTrackView(track, scenarios, true)).length
                }
              />
            )
          }
          collectionDescription={
            track.id === "debugging"
              ? browsingLabs
                ? "Repair one codebase in phases. Verified fixes open the next phase."
                : showingPath
                  ? `${PATH_ROUND_COUNT} rounds in ${DEBUGGING_PATH_STAGES.length} stages, from a short warm-up to a full FastAPI service.`
                  : "Work through an incident independently, with an AI interviewer."
              : undefined
          }
        >
          {track.id === "debugging" && (
            <>
              {!showingPath && renderFilters()}
              {usageLimit && (
                <p
                  aria-label="Practice session allowance"
                  className="text-muted-foreground mt-3 text-xs"
                >
                  {usageLimit.allowed ? (
                    <>
                      {remainingSessions} session{remainingSessions === 1 ? "" : "s"} remaining
                    </>
                  ) : (
                    <>
                      Session limit reached.{" "}
                      <Link
                        href="/limit-reached"
                        className="text-accent-strong underline underline-offset-4"
                      >
                        Upgrade to keep practicing
                      </Link>
                      .
                    </>
                  )}
                </p>
              )}
            </>
          )}
        </InterviewTrackHeader>
        {track.id === "dsa" ? (
          <>
            <TrackViewTabs
              label="DSA practice view"
              tabs={DSA_VIEWS}
              value={dsaView}
              onChange={setDsaView}
              className="mb-6"
            />
            {dsaView === "roadmap" && (
              <DSARoadmap
                onStartInterview={onStartInterview}
                completedProblems={completedProblems}
              />
            )}
            {dsaView === "patterns" && (
              <PatternBrowser
                onStartInterview={onStartInterview}
                completedProblems={completedProblems}
              />
            )}
            {dsaView === "all" && (
              <>
                <div className="border-border bg-card mb-4 rounded-2xl border p-4">
                  {renderFilters()}
                </div>
                {renderProblemList()}
              </>
            )}
          </>
        ) : showingPath ? (
          <DebuggingPath
            catalog={viewScenarios}
            completedProblems={completedProblems}
            usageLimit={usageLimit}
            isStarting={isStarting}
            selectedScenarioId={selectedScenario?.id ?? null}
            onSelect={setSelectedScenario}
            onStart={onStartInterview}
            allRoundsHref={ALL_ROUNDS_PATH}
            autoStartNext={completedProblemsLoaded && requestsPathAutoStart(searchParams)}
          />
        ) : (
          renderProblemList()
        )}
      </>
    )
  }

  // No track resolved: a deep link is still resuming (holding state, so nothing flashes before the
  // session opens) or a spent-trial signed-out visitor is on the bare address, who gets the roadmap
  // pitch because every round would only lead to a login wall (see `showsRoadmapPitch`).
  const renderUntracked = () => {
    if (willResumeExistingSession(searchParams)) return <InterviewResumeNotice />
    return <RoadmapPitch />
  }

  return (
    <section className={`${topPadding} bg-background relative overflow-hidden pb-12`}>
      {/* One subtle page-level accent, deliberately. No per-section rainbow glows. */}
      <div className="from-accent/5 pointer-events-none absolute top-0 left-1/2 z-0 h-[420px] w-[640px] -translate-x-1/2 rounded-full bg-gradient-to-b to-transparent opacity-40 blur-[120px]" />

      <div className="relative z-10 container mx-auto px-4">
        <div className="mx-auto max-w-7xl">{track ? renderTrack() : renderUntracked()}</div>
      </div>
    </section>
  )
})
