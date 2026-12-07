/**
 * Shared types for interview scenarios
 * Separated for tree-shaking and module optimization
 */

import { DSAPattern } from "../types/dsa-patterns"
import type { ValidatorConfig, ReferenceSolution } from "../validators/types"
import type { ScenarioConceptId } from "./concept-notes"
import type { GuidedLabConfig } from "../bugfix/guided-lab/types"
import type { BugfixCompanyAlignment } from "./company-alignment"

export type ScenarioType = "dsa" | "bugfix" | "system-design" | "add-functionality"
export type DifficultyLevel = "easy" | "medium" | "hard"
/**
 * Interview role / track a question is representative of, used for role-aware
 * roadmaps and company filtering. Seniority tags (intern / new-grad / junior /
 * senior) and track tags (swe = core software engineer, fdse = forward deployed
 * software engineer) can be combined, e.g. ["new-grad", "junior", "swe", "fdse"].
 */
export type RoleTag = "intern" | "new-grad" | "junior" | "senior" | "swe" | "fdse"
export type Company =
  | "Google"
  | "Meta"
  | "Amazon"
  | "Netflix"
  | "Apple"
  | "Microsoft"
  | "Startup"
  | "Generic"
  | "Airbnb"
  | "Shopify"
  | "Walmart"
  | "Stripe"
  | "Slack"
  | "Notion"
  | "Figma"
  | "Discord"
  | "LinkedIn"
  | "Bloomberg"
  | "Cloudflare"
  | "Algolia"
  | "Elasticsearch"
  | "Twitter"
  | "Uber"
  | "Lyft"
  | "DoorDash"
  | "Instacart"
  | "eBay"
  | "Alibaba"
  | "Dropbox"
  | "Box"
  | "Goldman Sachs"
  | "Jane Street"
  | "Coinbase"
  | "Robinhood"
  | "Square"
  | "Databricks"
  | "Snowflake"
  | "Palantir"
  | "Veeva"
  | "Salesforce"
  // Popular tech companies for interns and new grads
  | "Roblox"
  | "TikTok"
  | "NVIDIA"
  | "Snap"
  | "Pinterest"
  | "Reddit"
  | "Atlassian"
  | "Oracle"
  | "Spotify"
  | "Twitch"
  | "ZipRecruiter"

export interface BaseScenario {
  id: string
  /** One catalog entry, with a stable attempt/grading ID per language. */
  variantGroup?: string
  /** Optional public foundations; never a diagnosis or a prescribed repair. */
  conceptIds?: ScenarioConceptId[]
  title: string
  type: ScenarioType
  difficulty: DifficultyLevel
  companies: Company[]
  /**
   * Optional role/track tags indicating which interview roles this question is
   * representative of (e.g. Palantir FDSE vs core SWE, intern vs senior). Used
   * by role-aware roadmaps. Absent = not yet role-mapped (treated as all-role).
   */
  roles?: RoleTag[]
  description: string
  tags: string[]
  estimatedTime: number // in minutes
  executionMode?: "single-file" | "workspace"
  workspace?: WorkspaceScenarioConfig
}

export type WorkspaceScenarioLanguage = "javascript" | "typescript" | "python" | "sql"
export type WorkspaceScenarioFileRole = "editable" | "readonly" | "test" | "docs"

export interface WorkspaceScenarioFile {
  path: string
  content: string
  role: WorkspaceScenarioFileRole
  language: WorkspaceScenarioLanguage | "markdown" | "json" | "text"
  description?: string
  hidden?: boolean
}

export interface WorkspaceScenarioConfig {
  language: WorkspaceScenarioLanguage
  primaryFilePath: string
  editableFilePaths: string[]
  visibleTestPaths: string[]
  hiddenTestPaths: string[]
  /**
   * Executable entrypoint for the assert-based runner. Absent for stdout-oracle
   * packs, which are graded by running `pack.runCmd` and byte-diffing stdout —
   * they have no test runner to execute.
   */
  testRunnerPath?: string
  files: WorkspaceScenarioFile[]
  referenceFiles?: WorkspaceScenarioFile[]
  /**
   * Named Python runtime profile the workspace needs installed in Pyodide (see
   * lib/workspace-execution/python-sandbox/runtime-profiles.ts). Never free URLs.
   */
  runtime?: { profile: "fastapi-0.115" }
}

/**
 * Clarifying question that candidates should ask in "Real Interview Mode"
 */
export interface ClarifyingQuestion {
  /** The question topic/intent (used for semantic matching) */
  question: string
  /** Semantic topic for flexible LLM matching (e.g., "output_format", "edge_cases") */
  topic?: string
  /** The answer the interviewer would give */
  answer: string
  /** Is this critical to ask? Affects scoring */
  required: boolean
}

/**
 * Common wrong approach detection for proactive AI intervention
 */
export interface WrongApproach {
  /** Description of the suboptimal approach */
  description: string
  /** Keywords/patterns to detect in code (for hint matching, not regex) */
  codeSignals: string[]
  /** What the AI should say to nudge them */
  intervention: string
}

/**
 * Mid-coding probe for proactive AI engagement
 */
export interface MidCodingProbe {
  /** When to trigger this probe (semantic description) */
  trigger: string
  /** The question to ask */
  question: string
}

export interface DSAScenario extends BaseScenario {
  type: "dsa"
  pattern: DSAPattern
  problemStatement: string
  examples: {
    input: string
    output: string
    explanation?: string
  }[]
  constraints: string[]
  hints: string[]
  starterCode: {
    [language: string]: string
  }
  optimalComplexity: {
    time: string
    space: string
  }
  testCases: {
    input: any
    expected: any
    description: string
    compareAsSet?: boolean
    orderMatters?: boolean
    // Optional property-based validation config
    // If not provided, auto-detection kicks in based on scenario ID
    validation?: ValidatorConfig
  }[]
  // Optional reference solution for dynamic validation
  // Allows running canonical solution and comparing outputs
  referenceSolution?: ReferenceSolution

  // ==========================================
  // Real Interview Mode (Fuzzy Mode) Fields
  // ==========================================

  /** Vague problem statement for "Real Interview Mode" - requires candidate to ask clarifying Qs */
  fuzzyStatement?: string

  /** Expected clarifying questions - checked via batch LLM at phase transition */
  clarifyingQuestions?: ClarifyingQuestion[]

  // ==========================================
  // Proactive AI Interviewer Fields
  // ==========================================

  /** Common wrong approaches to detect and intervene on */
  commonWrongApproaches?: WrongApproach[]

  /** Problem-specific "what if" questions (e.g., "What if array is empty?") */
  whatIfQuestions?: string[]

  /** Context-aware probes to ask during coding */
  midCodingProbes?: MidCodingProbe[]

  /** When to push for optimization */
  optimizationPush?: {
    /** The suboptimal complexity that triggers the nudge */
    suboptimalComplexity: string
    /** The nudge message */
    nudge: string
  }

  /** Notes about correct implementation patterns - helps AI avoid incorrectly questioning correct code */
  correctPatternNotes?: string[]
}

/**
 * Runtime marker present only on stdout-oracle bugfix PACKS (see
 * `lib/bugfix/packs/`). Its presence tells the interview engine to run the pack
 * state machine + character-exact stdout runner instead of the assert-test path.
 * Client-safe: carries only the PUBLIC oracle and run command, never sealed content.
 */
/**
 * The shape of the bug, stated as two comparable values.
 *
 * Lands pre-verbally: a candidate sees "1,240s vs 1,980s (+740)" faster than they
 * read a paragraph. Strictly symptom-level — it says WHAT is wrong, never WHY.
 * Never populate this from `bugDescription` or `groundTruth`; both name the root
 * cause, and locating it is the assessment.
 */
export interface BugSymptom {
  /** What the numbers are about, e.g. "acct_7f3". */
  subject: string
  /** Optional qualifier, e.g. "both streams". */
  tag?: string
  /** The correct value, e.g. "1,240s". */
  expected: string
  /** The observed wrong value, e.g. "1,980s". */
  actual: string
  /** Optional signed difference, e.g. "+740". */
  delta?: string
  /** One line scoping the blast radius, e.g. which accounts are affected. */
  caveat?: string
}

export interface BugfixPackRuntime {
  packId: string
  /** e.g. "python3 src/main.py fixtures/input.txt". */
  runCmd: string
  /** The exact correct stdout — PUBLIC oracle, also embedded in the task doc. */
  expectedOutput: string
  /** The editable source the candidate runs, e.g. "src/main.py". */
  primaryFilePath: string
  language: "python"
}

export interface BugFixScenario extends BaseScenario {
  type: "bugfix"
  /** Required on published questions; defineBugfixScenario defaults authors to generic. */
  companyAlignment: BugfixCompanyAlignment
  problemStatement: string
  /**
   * Present only on stdout-oracle packs. Legacy assert-based scenarios leave this
   * undefined and continue to run the workspace test suite.
   */
  pack?: BugfixPackRuntime
  /**
   * One high-level instruction for the problem panel. The full public assignment
   * remains in problemStatement/task.md for the candidate and interviewer.
   */
  task?: string
  /** Expected vs actual as two comparable values. Symptom-level only. */
  symptom?: BugSymptom
  userReport?: string
  observedSymptoms?: string[]
  reproductionSteps?: string[]
  visibleLogs?: string[]
  successCriteria?: string[]
  debuggingSkills?: string[]
  expectedTouchedFiles?: string[]
  rootCauseRubric?: string[]
  bugfixKind?: "real-codebase" | "micro-debugging"
  buggyCode: {
    [language: string]: string
  }
  codebaseFiles: {
    [language: string]: {
      fileName: string
      content: string
      description: string
    }[]
  }
  expectedBehavior: string
  bugDescription: string
  groundTruth?: string
  hints: string[]
  testCases: {
    input: any
    expected: any
    description: string
    compareAsSet?: boolean
    orderMatters?: boolean
    validation?: ValidatorConfig
  }[]
  referenceSolution?: ReferenceSolution
  /**
   * Optional guided-lab overlay (sequential milestones, knowledge cards, quizzes).
   * Present only on curated multi-bug labs like the BookClub reading-tracker lab.
   */
  guidedLab?: GuidedLabConfig
}

export interface SystemDesignScenario extends BaseScenario {
  type: "system-design"
  problemStatement: string
  functionalRequirements: string[]
  nonFunctionalRequirements: string[]
  constraints: string[]
  keyComponents: string[]
  hints: string[]
  evaluationCriteria: {
    category: string
    description: string
    weight: number
  }[]
  exampleSolution: {
    overview: string
    architecture: string[]
    dataModel: string[]
    apiDesign: string[]
    scalability: string[]
    tradeoffs: string[]
  }
  discussionPoints: string[]
}

export interface AddFunctionalityScenario extends BaseScenario {
  type: "add-functionality"
  /** Short, candidate-facing goal; the complete assignment lives in task.md. */
  task?: string
  problemStatement: string
  featureRequirements: string[]
  existingCode: {
    [language: string]: string
  }
  codebaseFiles: {
    [language: string]: {
      fileName: string
      content: string
      description: string
    }[]
  }
  hints: string[]
  testCases: {
    input: any
    expected: any
    description: string
    compareAsSet?: boolean
  }[]
  acceptanceCriteria: string[]
}

export type Scenario =
  | DSAScenario
  | BugFixScenario
  | SystemDesignScenario
  | AddFunctionalityScenario

// Scenario metadata for listing without loading full content
export interface ScenarioMeta {
  id: string
  title: string
  type: ScenarioType
  difficulty: DifficultyLevel
  companies: Company[]
  roles?: RoleTag[]
  description: string
  tags: string[]
  estimatedTime: number
  pattern?: DSAPattern
}
