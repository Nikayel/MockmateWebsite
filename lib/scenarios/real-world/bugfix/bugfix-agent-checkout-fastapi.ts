import { defineBugfixScenario } from "../../define-bugfix-scenario"
import { agentCheckoutWorkspaceFiles as files } from "./agent-checkout/workspace-files.generated"

const TEST_MODULE = /(^|\/)test_[^/]+\.py$/
const pathsWhere = (predicate: (file: (typeof files)[number]) => boolean) =>
  files.filter(predicate).map((file) => file.path)

const editablePaths = pathsWhere((file) => file.role === "editable")
const visibleTestPaths = pathsWhere(
  (file) => file.role === "test" && !file.hidden && TEST_MODULE.test(file.path)
)
const hiddenTestPaths = pathsWhere(
  (file) => file.role === "test" && Boolean(file.hidden) && TEST_MODULE.test(file.path)
)
const PRIMARY_FILE = "app/services/checkout_service.py"

export const bugfixAgentCheckoutFastapiScenario = defineBugfixScenario({
  id: "bugfix-agent-checkout-fastapi",
  title: "Shelfwise: On Call After the Agent's Checkout PR",
  type: "bugfix",
  executionMode: "workspace",
  difficulty: "hard",
  description:
    "A FastAPI grocery service where a coding agent shipped checkout. Three tickets came in the next morning.",
  task: "Triage the three tickets filed after the agent's checkout PR shipped and fix each one in the Shelfwise FastAPI service.",
  symptom: {
    subject: "Order ord_7f3a91c2",
    tag: "captured charges",
    expected: "1 charge",
    actual: "2 charges",
    caveat: "14 orders affected on December 3, all during a gateway latency spike.",
  },
  userReport:
    "Finance found 14 orders from yesterday with two captured charges each. Support says order history errors for every customer, and merchandising says Produce, Pantry and Snacks show everything out of stock. All three started after the SHW-412 checkout PR deployed.",
  tags: ["python", "fastapi", "pydantic", "real-codebase", "ai-generated-code", "payments"],
  estimatedTime: 75,
  problemStatement:
    "You are on call for the Shelfwise API the morning after a coding agent's checkout PR (SHW-412) deployed. Triage tickets SHW-431, SHW-433 and SHW-436, reproduce each one, fix it in app/, and explain how you know each fix works.",
  buggyCode: {
    python: files.find((file) => file.path === PRIMARY_FILE)!.content,
  },
  codebaseFiles: {
    python: files
      .filter((file) => !file.hidden)
      .map((file) => ({
        fileName: file.path,
        content: file.content,
        description: file.description ?? file.role,
      })),
  },
  expectedBehavior:
    "Order history pages newest first, availability matches inventory for categories of any size and reads unknown during an outage, and every order has exactly one captured charge even when the gateway times out.",
  bugDescription: "",
  observedSymptoms: [
    "GET /v1/customers/{id}/orders returns 500 for every customer, including customers with no orders.",
    "Quick-add shows every product in Produce, Pantry and Snacks as out of stock; Bakery, Dairy and Frozen look right. Nothing is logged.",
    "14 orders placed during a gateway latency spike have two captured charges each; the order record references only one.",
    "The agent's PR notes say the checkout tests pass.",
  ],
  reproductionSteps: [
    "Read task.md and the three bug tickets in tickets/.",
    "Click Run Tests to see the full suite before editing anything.",
    "Compare logs/api-2026-12-03.log with each ticket's timestamps and ids.",
    "Read AGENT_NOTES.md alongside the code and tests it describes.",
  ],
  visibleLogs: [
    "08:17:40 WARNING [shelfwise.retry] charge for order ord_7f3a91c2 failed: payments gateway timed out, retrying (1/3)",
    "08:17:41 INFO [shelfwise.webhooks] gateway event charge.captured charge=ch_4f1b8e02d9 order=ord_7f3a91c2 amount=8412",
    "08:17:41 INFO [shelfwise.checkout] order ord_7f3a91c2 placed for c_3318: total=8412 charge=ch_9a0c6e7741",
    '09:02:11 INFO [shelfwise.access] "GET /v1/customers/c_1042/orders?limit=20 HTTP/1.1" 500',
    '08:02:44 INFO [shelfwise.access] "GET /v1/catalog/categories/produce/availability HTTP/1.1" 200',
  ],
  successCriteria: [
    "SHW-431: order history returns the customer's orders newest first, honors limit, and pages with before.",
    "SHW-433: availability matches inventory for categories of any size; an inventory outage reads unknown and is logged at WARNING or above.",
    "SHW-436: one order produces exactly one captured charge even when the gateway times out, a timeout still does not fail checkout, and a repeated basket is a new order with its own charge.",
    "Each fix is explained with evidence and verified with the full suite.",
  ],
  debuggingSkills: [
    "triage",
    "reading production logs",
    "codebase navigation",
    "upstream API contracts",
    "retries and idempotency",
    "reviewing AI-generated code",
    "regression verification",
  ],
  expectedTouchedFiles: [
    "app/services/order_history.py",
    "app/services/availability.py",
    "app/services/checkout_service.py",
    "app/clients/inventory.py",
    // Valid alternative fixes: add the missing repository method (SHW-431), or put the
    // idempotency key or retry policy in the payments client, retry helper, or settings (SHW-436).
    "app/repositories/orders.py",
    "app/clients/payments.py",
    "app/core/retry.py",
    "app/config.py",
  ],
  rootCauseRubric: [
    "Reproduces each ticket with a failing request, test or log line before editing.",
    "Explains each ticket's cause from code and upstream docs, not from test names.",
    "Checks the agent's claims and test changes against the code and the docs.",
    "Keeps the SHW-412 requirements intact and verifies every fix with the full suite.",
  ],
  hints: [
    "Run the whole suite and compare what passes with each ticket's acceptance criteria.",
    "For the silent ticket, follow what happens to a category request when the inventory call fails, and check that request against docs/inventory-api.md.",
    "For the payments ticket, read what a timeout means in docs/payments-gateway.md, then compare the agent's account of the checkout tests with what they assert.",
  ],
  testCases: [
    {
      input: { gatewayFault: "timeout_after_commit", customer: "c_1001" },
      expected: { status: 201, capturedCharges: 1 },
      description: "A checkout that hits a gateway timeout still charges the customer exactly once",
    },
  ],
  workspace: {
    language: "python",
    primaryFilePath: PRIMARY_FILE,
    editableFilePaths: editablePaths,
    visibleTestPaths,
    hiddenTestPaths,
    testRunnerPath: "tests/run_workspace_tests.py",
    runtime: { profile: "fastapi-0.115" },
    files,
  },
})
