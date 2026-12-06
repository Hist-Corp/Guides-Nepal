import { useEffect, useMemo, useState } from "react"
import {
  getGuideAssignmentRequests,
  reviewGuideAssignmentRequest,
} from "../services/api"

/** Fallback labels when an older row has no `fields` projection. */
const FIELDS: { key: string; label: string }[] = [
  { key: "guide_bio", label: "Guide bio for this experience" },
  { key: "languages", label: "Languages spoken" },
  { key: "availability", label: "Availability" },
  { key: "certifications", label: "Certifications" },
  { key: "notes", label: "Notes for travellers" },
  { key: "max_guests", label: "Maximum guests" },
]

interface ComparisonField {
  field_path: string
  label: string
  value_type: string
  old_value: unknown
  new_value: unknown
  changed: boolean
  review_sensitive: boolean
}

function render(value: unknown) {
  if (value === null || value === undefined || value === "") return "—"
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—"
  return String(value)
}

function statusClass(status: string) {
  if (status === "approved" || status === "applied") return "bg-green-100 text-green-700"
  if (status === "rejected") return "bg-red-100 text-red-700"
  if (status === "changes_requested") return "bg-sky-100 text-sky-700"
  if (status === "withdrawn") return "bg-gray-200 text-gray-600"
  return "bg-yellow-100 text-yellow-700"
}

function fieldsOf(row: any): ComparisonField[] {
  if (Array.isArray(row.fields) && row.fields.length > 0) return row.fields
  const previous = row.previous_values || {}
  const proposed = row.proposed_values || {}
  return FIELDS.filter(
    (f) => f.key in proposed || f.key in previous
  ).map((f) => ({
    field_path: f.key,
    label: f.label,
    value_type: "string",
    old_value: previous[f.key] ?? null,
    new_value: proposed[f.key] ?? null,
    changed: JSON.stringify(previous[f.key] ?? null) !== JSON.stringify(proposed[f.key] ?? null),
    review_sensitive: f.key === "max_guests",
  }))
}

export default function RegionalGuideAssignmentRequests() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>("pending")
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState<number | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getGuideAssignmentRequests(
        filter ? { status: filter, page_size: 100 } : { page_size: 100 }
      )
      setItems(Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [])
    } catch (e: any) {
      setItems([])
      setError(e?.response?.data?.detail?.message || e?.response?.data?.detail || "Unable to load change requests.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter])

  const review = async (row: any, decision: "approved" | "rejected" | "changes_requested") => {
    const note = (notes[row.id] || "").trim()
    if (decision !== "approved" && note.length < 10) {
      setError("A review note of at least 10 characters is required for this decision.")
      return
    }
    setBusy(row.id)
    setMsg(null)
    setError(null)
    try {
      await reviewGuideAssignmentRequest(row.id, decision, {
        note: note || undefined,
        expected_version: row.current_version,
        idempotency_key:
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `${row.id}-${Date.now()}`,
      })
      setMsg(
        decision === "approved"
          ? `Approved — changes to ${row.experience_name || "the experience"} are live`
          : decision === "rejected"
          ? "Rejected — live data is unchanged and the guide has been notified."
          : "Sent back to the guide for changes."
      )
      setNotes((prev) => ({ ...prev, [row.id]: "" }))
      await load()
    } catch (e: any) {
      setError(
        e?.response?.data?.detail?.message ||
          e?.response?.data?.detail ||
          "Action failed"
      )
    } finally {
      setBusy(null)
    }
  }

  const changedCount = useMemo(
    () => items.reduce((sum, row) => sum + fieldsOf(row).filter((f) => f.changed).length, 0),
    [items]
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-darkBlue">Guide Assignment Changes</h2>
          <p className="text-sm text-gray-600">
            Edits guides submitted for experiences assigned to them. Nothing goes live
            until you approve it.
          </p>
          {items.length > 0 && (
            <p className="mt-1 text-xs font-medium text-gray-500">
              {items.length} request{items.length === 1 ? "" : "s"} · {changedCount} field
              {changedCount === 1 ? "" : "s"} changed
            </p>
          )}
        </div>
        <select
          className="appearance-none rounded-lg border border-line bg-surface px-4 py-2 pr-9 text-sm font-medium text-main shadow-sm cursor-pointer"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="changes_requested">Changes requested</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
      </div>

      {msg && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {msg}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-gray-500">Loading…</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border bg-white p-4 text-gray-500">
          No change requests found.
        </p>
      ) : (
        <div className="space-y-4">
          {items.map((r) => {
            const fields = fieldsOf(r)
            const status = r.status as string
            return (
              <article key={r.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-darkBlue">
                      {r.experience_name || r.experience?.title || "Experience"}
                      {r.reference ? (
                        <span className="ml-2 text-xs font-medium text-gray-500">{r.reference}</span>
                      ) : null}
                    </h3>
                    <p className="text-sm text-gray-600">
                      {r.experience_type || r.experience?.experience_type || "Assigned experience"}
                      {r.location ? ` · ${r.location}` : ""}
                      {r.province ? ` · ${r.province}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-gray-600">
                      Guide: {r.guide_name || "—"}
                      {r.guide_email ? ` · ${r.guide_email}` : ""}
                    </p>
                    <p className="text-xs text-gray-500">
                      Submitted{" "}
                      {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : "—"}
                      {r.age_hours ? ` · ${Math.round(r.age_hours)}h ago` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(status)}`}
                  >
                    {status.replace("_", " ")}
                  </span>
                </div>

                {r.is_stale && status === "pending" && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                    This experience changed after the request was submitted (v
                    {r.base_version} → v{r.current_version}). Approving now would overwrite
                    newer data, so the decision will be rejected until the guide resubmits.
                  </div>
                )}

                {r.request_note && (
                  <p className="mt-3 rounded-lg bg-gray-50 p-2 text-sm text-gray-700">
                    <span className="font-semibold">Guide's note:</span> {r.request_note}
                  </p>
                )}

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-600">
                        <th className="p-2">Field</th>
                        <th className="p-2">Current (live)</th>
                        <th className="p-2">Proposed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((f) => (
                        <tr key={f.field_path} className="border-b last:border-0">
                          <td className="p-2 font-medium text-darkBlue">{f.label}</td>
                          <td className="p-2 whitespace-pre-wrap text-gray-600">
                            {render(f.old_value)}
                          </td>
                          <td
                            className={`p-2 whitespace-pre-wrap ${
                              f.changed ? "font-semibold text-green-700" : "text-gray-600"
                            }`}
                          >
                            {f.changed ? "＋ " : ""}
                            {render(f.new_value)}
                          </td>
                        </tr>
                      ))}
                      {fields.length === 0 && (
                        <tr>
                          <td className="p-2 text-gray-500" colSpan={3}>
                            No field differences were recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {status === "pending" ? (
                  <div className="mt-4 space-y-2">
                    <textarea
                      value={notes[r.id] || ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                      placeholder="Review notes (required to reject or request changes, kept for the guide)"
                      className="min-h-16 w-full rounded-lg border border-line bg-surface p-3 text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => review(r, "approved")}
                        disabled={busy === r.id || Boolean(r.is_stale)}
                        className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        {busy === r.id ? "Working…" : "Approve & publish"}
                      </button>
                      <button
                        onClick={() => review(r, "changes_requested")}
                        disabled={busy === r.id}
                        className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        Request changes
                      </button>
                      <button
                        onClick={() => review(r, "rejected")}
                        disabled={busy === r.id}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  r.decision_notes && (
                    <p className="mt-3 rounded-lg bg-gray-50 p-2 text-xs text-gray-600">
                      Review notes: {r.decision_notes}
                    </p>
                  )
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
