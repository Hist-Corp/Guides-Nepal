import { useEffect, useState } from "react"
import {
  getGuideAssignmentRequests,
  reviewGuideAssignmentRequest,
} from "../services/api"

/** Fields a guide may propose; shown side by side for review. */
const FIELDS: { key: string; label: string }[] = [
  { key: "guide_bio", label: "Introduction (bio)" },
  { key: "languages", label: "Languages" },
  { key: "availability", label: "Availability" },
  { key: "certifications", label: "Certifications" },
  { key: "notes", label: "Notes for travellers" },
]

function render(value: unknown) {
  if (value === null || value === undefined || value === "") return "—"
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—"
  return String(value)
}

export default function RegionalGuideAssignmentRequests() {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>("pending")
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getGuideAssignmentRequests(
        filter ? { status_filter: filter } : undefined
      )
      setItems(Array.isArray(data) ? data : [])
    } catch (e: any) {
      setItems([])
      setError(e?.response?.data?.detail || "Unable to load change requests.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter])

  const review = async (id: number, status: "approved" | "rejected") => {
    setMsg(null)
    setError(null)
    try {
      await reviewGuideAssignmentRequest(id, status, notes[id]?.trim() || undefined)
      setMsg(`Request #${id} ${status}`)
      await load()
    } catch (e: any) {
      setError(e?.response?.data?.detail || "Action failed")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-darkBlue">Guide Assignment Changes</h2>
          <p className="text-sm text-gray-600">
            Edits guides submitted for experiences assigned to them. Nothing goes live
            until you approve it.
          </p>
        </div>
        <select
          className="appearance-none rounded-lg border border-line bg-surface px-4 py-2 pr-9 text-sm font-medium text-main shadow-sm cursor-pointer"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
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
            const status = r.status as string
            const previous = r.previous_values || {}
            const proposed = r.proposed_values || {}
            return (
              <article key={r.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-darkBlue">
                      {r.experience_name || "Experience"} #{r.id}
                    </h3>
                    <p className="text-sm text-gray-600">
                      {r.experience_type || "Assigned experience"}
                      {r.location ? ` · ${r.location}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-gray-600">
                      Guide: {r.guide_name || "—"}
                      {r.guide_email ? ` · ${r.guide_email}` : ""}
                      {r.guide_region ? ` · ${r.guide_region}` : ""}
                    </p>
                    <p className="text-xs text-gray-500">
                      Submitted{" "}
                      {r.submitted_at
                        ? new Date(r.submitted_at).toLocaleString()
                        : "—"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-semibold ${
                      status === "approved"
                        ? "bg-green-100 text-green-700"
                        : status === "rejected"
                        ? "bg-red-100 text-red-700"
                        : "bg-yellow-100 text-yellow-700"
                    }`}
                  >
                    {status}
                  </span>
                </div>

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
                      {FIELDS.filter(
                        (f) =>
                          f.key in proposed ||
                          (r.previous_values && f.key in r.previous_values)
                      ).map((f) => {
                        const changed =
                          JSON.stringify(previous[f.key] ?? null) !==
                          JSON.stringify(proposed[f.key] ?? null)
                        return (
                          <tr key={f.key} className="border-b last:border-0">
                            <td className="p-2 font-medium text-darkBlue">{f.label}</td>
                            <td className="p-2 whitespace-pre-wrap text-gray-600">
                              {render(previous[f.key])}
                            </td>
                            <td
                              className={`p-2 whitespace-pre-wrap ${
                                changed ? "font-semibold text-green-700" : "text-gray-600"
                              }`}
                            >
                              {render(proposed[f.key])}
                            </td>
                          </tr>
                        )
                      })}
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
                      placeholder="Review notes (required to reject, kept for the guide)"
                      className="min-h-16 w-full rounded-lg border border-line bg-surface p-3 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => review(r.id, "approved")}
                        className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
                      >
                        Approve &amp; publish
                      </button>
                      <button
                        onClick={() => review(r.id, "rejected")}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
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
