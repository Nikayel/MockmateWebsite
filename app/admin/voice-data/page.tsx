"use client"

import { useCallback, useEffect, useState } from "react"
import { Mic } from "lucide-react"
import {
  AdminLayout,
  AdminSection,
  DataTable,
  renderBadge,
  type Column,
} from "@/components/admin/shared"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getCurrentUserToken } from "@/lib/firebase-lazy"
import type {
  DueRecordingRow,
  VoiceConsentRow,
  VoiceDataSummary,
} from "@/lib/voice-data/admin-readout"
import type { StoredVoiceDataEvent } from "@/lib/voice-data/events"

/**
 * Who agreed to have their voice recordings saved, who withdrew, and whether
 * everything we hold is on schedule to be deleted. An "Overdue" badge anywhere on
 * this page is a broken promise in the privacy policy and should be fixed that day.
 */
type View = "opted-in" | "opted-out" | "deletions" | "events"

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : "none")
const dateTime = (iso: string) => new Date(iso).toLocaleString()

function deadlineBadge(row: { overdue: boolean; deletionDeadline: string | null }) {
  if (row.overdue) return renderBadge(`Overdue since ${date(row.deletionDeadline)}`, "error")
  return row.deletionDeadline ? date(row.deletionDeadline) : "nothing held"
}

const consentColumns = (optedIn: boolean): Column<VoiceConsentRow>[] => [
  { key: "email", label: "User", render: (_, row) => row.email ?? row.userId },
  {
    key: "decidedAt",
    label: optedIn ? "Opted in" : "Opted out",
    render: (_, row) => dateTime(row.decidedAt),
  },
  ...(optedIn
    ? ([
        {
          key: "style",
          label: "Form",
          render: (_, row) =>
            row.style === "explicit" ? (row.signed ? "Full + signed" : "Full") : "One checkbox",
        },
        {
          key: "purposes",
          label: "Purposes",
          render: (_, row) =>
            [
              row.purposes.productImprovement && "Improve",
              row.purposes.cuesModelTraining && "Cues model",
            ]
              .filter(Boolean)
              .join(", "),
        },
      ] satisfies Column<VoiceConsentRow>[])
    : []),
  { key: "location", label: "Location" },
  { key: "recordingCount", label: "Recordings held" },
  {
    key: "lastRecordingAt",
    label: "Last recording",
    render: (_, row) => date(row.lastRecordingAt),
  },
  {
    key: "deletionDeadline",
    label: optedIn ? "Next scheduled deletion" : "Must be deleted by",
    render: (_, row) => deadlineBadge(row),
  },
]

const dueColumns: Column<DueRecordingRow>[] = [
  { key: "userId", label: "User id" },
  { key: "createdAt", label: "Recorded", render: (_, row) => date(row.createdAt) },
  {
    key: "deleteAfter",
    label: "Scheduled deletion",
    render: (_, row) =>
      row.overdue
        ? renderBadge(`Overdue: ${date(row.deleteAfter)}`, "error")
        : date(row.deleteAfter),
  },
  {
    key: "durationMs",
    label: "Length",
    render: (_, row) => `${Math.round(row.durationMs / 1000)}s`,
  },
]

const EVENT_LABELS: Record<StoredVoiceDataEvent["type"], string> = {
  consent_given: "Opted in",
  consent_withdrawn: "Opted out",
  recordings_deleted: "Recordings deleted",
}

const eventColumns: Column<StoredVoiceDataEvent>[] = [
  { key: "createdAt", label: "When", render: (_, row) => dateTime(row.createdAt) },
  {
    key: "type",
    label: "Event",
    render: (_, row) =>
      renderBadge(
        EVENT_LABELS[row.type],
        row.type === "consent_given"
          ? "success"
          : row.type === "consent_withdrawn"
            ? "warning"
            : "default"
      ),
  },
  { key: "userId", label: "User id" },
  {
    key: "id",
    label: "Details",
    render: (_, row) => {
      if (row.type === "recordings_deleted") {
        const reason = {
          withdrawal: "withdrawal",
          user_request: "user request",
          retention: "12-month retention",
        }[row.reason]
        return `${row.count} deleted (${reason})`
      }
      if (row.type === "consent_given") {
        return row.style === "explicit" ? "Full form" : "One checkbox"
      }
      return ""
    },
  },
]

export default function VoiceDataAdminPage() {
  const [view, setView] = useState<View>("opted-in")
  const [rows, setRows] = useState<unknown[]>([])
  const [summary, setSummary] = useState<VoiceDataSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (which: View) => {
    setLoading(true)
    setError(null)
    try {
      const token = await getCurrentUserToken()
      if (!token) throw new Error("Not signed in")
      const res = await fetch(`/api/admin/voice-data?view=${which}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error(`Request failed (${res.status})`)
      const data = (await res.json()) as { rows: unknown[]; summary: VoiceDataSummary }
      setRows(data.rows ?? [])
      setSummary(data.summary ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load")
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(view)
  }, [view, load])

  const storageShare = summary ? summary.storageBytes / summary.storageCapBytes : 0
  const gb = (bytes: number) => (bytes / 1e9).toFixed(2)

  const stats: Array<{ label: string; value: number | string | undefined; alert?: boolean }> = [
    { label: "Opted in", value: summary?.optedIn },
    { label: "Opted out", value: summary?.optedOut },
    { label: "Recordings held", value: summary?.recordings },
    {
      label: "Overdue for deletion",
      value: summary?.overdueRecordings,
      alert: (summary?.overdueRecordings ?? 0) > 0,
    },
    {
      // New recordings stop saving at the cap, which keeps R2 inside its free tier.
      label: "Storage used (GB)",
      value: summary ? `${gb(summary.storageBytes)} of ${gb(summary.storageCapBytes)}` : undefined,
      alert: storageShare >= 0.8,
    },
  ]

  return (
    <AdminLayout
      title="Voice data"
      description="Voice-recording consent, withdrawals, and scheduled deletions."
      icon={Mic}
      error={error}
      onRefresh={() => void load(view)}
      refreshing={loading}
    >
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.label} className={stat.alert ? "border-destructive" : undefined}>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs">{stat.label}</p>
              <p className={`text-2xl font-semibold ${stat.alert ? "text-destructive" : ""}`}>
                {stat.value ?? "…"}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <TabsList>
          <TabsTrigger value="opted-in">Opted in</TabsTrigger>
          <TabsTrigger value="opted-out">Opted out</TabsTrigger>
          <TabsTrigger value="deletions">Scheduled deletions</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
        </TabsList>

        <TabsContent value="opted-in">
          <AdminSection
            title="Opted in"
            description="Each recording is deleted 12 months after it was made. Last recording is the user's last voice-data interaction."
          >
            <DataTable
              data={rows as VoiceConsentRow[]}
              columns={consentColumns(true)}
              keyExtractor={(row) => row.userId}
              loading={loading}
              emptyMessage="Nobody has opted in yet."
            />
          </AdminSection>
        </TabsContent>

        <TabsContent value="opted-out">
          <AdminSection
            title="Opted out"
            description="Withdrawing deletes recordings at once. Anything still held must be gone within 30 days of opting out."
          >
            <DataTable
              data={rows as VoiceConsentRow[]}
              columns={consentColumns(false)}
              keyExtractor={(row) => row.userId}
              loading={loading}
              emptyMessage="Nobody has opted out."
            />
          </AdminSection>
        </TabsContent>

        <TabsContent value="deletions">
          <AdminSection
            title="Scheduled deletions"
            description="Soonest first. The daily retention cron deletes anything past its date; an overdue row means that cron is not running."
          >
            <DataTable
              data={rows as DueRecordingRow[]}
              columns={dueColumns}
              keyExtractor={(row) => row.id}
              loading={loading}
              emptyMessage="No recordings held."
            />
          </AdminSection>
        </TabsContent>

        <TabsContent value="events">
          <AdminSection
            title="Events"
            description="Every opt-in, opt-out and deletion, newest first, with why recordings were deleted."
          >
            <DataTable
              data={rows as StoredVoiceDataEvent[]}
              columns={eventColumns}
              keyExtractor={(row) => row.id}
              loading={loading}
              emptyMessage="No events yet."
            />
          </AdminSection>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  )
}
