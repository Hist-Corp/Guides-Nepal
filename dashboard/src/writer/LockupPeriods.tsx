import { useCallback, useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import Card from "../components/Card";
import Button from "../components/Button";
import Loading from "../components/Loading";
import Modal from "../components/Modal";
import {
  decideLockupRequest,
  getLockupExperiences,
  getLockupRequests,
  removeLockupExperience,
  revokeLockupOverride,
  saveLockupExperience,
} from "../services/api";

type LockupExperience = {
  experience_id: number;
  title: string | null;
  city: string | null;
  source: string;
  lockup_days: number;
  experience_start_date: string | null;
  is_active: boolean;
  configured: boolean;
  window_start: string | null;
  window_end: string | null;
};

type LockupRequest = {
  id: number;
  experience_id: number;
  experience_title: string | null;
  guide_user_id: number;
  guide_name: string | null;
  guide_email: string | null;
  interval_start: string;
  interval_end: string;
  reason: string;
  status: string;
  approved_start: string | null;
  approved_end: string | null;
  decided_by_role: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  created_at: string | null;
};

function apiError(error: any, fallback: string) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item: any) =>
        typeof item === "string" ? item : item?.msg || JSON.stringify(item)
      )
      .join(" ");
  }
  if (detail && typeof detail === "object") return detail.msg || JSON.stringify(detail);
  return error?.message || fallback;
}

function fmtDateTime(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString() : "—";
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-green-100 text-green-700",
    rejected: "bg-red-100 text-red-700",
    cancelled: "bg-gray-200 text-gray-600",
  };
  return (
    <span
      className={`rounded-full px-2 py-1 text-xs font-semibold ${
        styles[status] ?? "bg-gray-100 text-gray-700"
      }`}
    >
      {status}
    </span>
  );
}

function RequestCard({
  request,
  onChanged,
}: {
  request: LockupRequest;
  onChanged: (message: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState("");
  const [overrideStart, setOverrideStart] = useState("");
  const [overrideEnd, setOverrideEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (action: "approve" | "deny") => {
    if (action === "deny" && !notes.trim()) {
      setError("A decision note is required when denying a request.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await decideLockupRequest(request.id, {
        action,
        notes: notes.trim() || undefined,
        override_start: overrideStart || undefined,
        override_end: overrideEnd || undefined,
      });
      setNotes("");
      setOverrideStart("");
      setOverrideEnd("");
      const opened = Array.isArray(res?.opened_dates) ? res.opened_dates.length : 0;
      await onChanged(
        action === "approve"
          ? `Request #${request.id} approved. ${opened} date${opened === 1 ? "" : "s"} opened for the guide.`
          : `Request #${request.id} denied.`
      );
    } catch (e: any) {
      setError(apiError(e, "Unable to save the decision."));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!confirm("Revoke this approved override? Dates with active bookings stay open.")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await revokeLockupOverride(request.id, notes.trim() || undefined);
      const closed = Array.isArray(res?.closed_dates) ? res.closed_dates.length : 0;
      const kept = Array.isArray(res?.kept_for_bookings) ? res.kept_for_bookings.length : 0;
      setNotes("");
      await onChanged(
        `Override revoked. ${closed} date${closed === 1 ? "" : "s"} closed${
          kept > 0 ? `, ${kept} kept open for active bookings` : ""
        }.`
      );
    } catch (e: any) {
      setError(apiError(e, "Unable to revoke the override."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase text-soft">
            Experience #{request.experience_id}
          </div>
          <div className="mt-0.5 font-semibold text-main">
            {request.experience_title || "Untitled experience"}
          </div>
          <div className="mt-1 text-xs text-soft">
            {request.guide_name || request.guide_email || `Guide #${request.guide_user_id}`}
            {request.guide_email && request.guide_name ? ` · ${request.guide_email}` : ""}
            {" · "}Submitted {fmtDateTime(request.created_at)}
          </div>
        </div>
        <StatusBadge status={request.status} />
      </div>

      <div className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-xl bg-surface-2 p-3">
          <div className="text-xs font-semibold uppercase text-soft">Requested interval</div>
          <div className="mt-1 font-semibold text-main">
            {request.interval_start} to {request.interval_end}
          </div>
        </div>
        <div className="rounded-xl bg-surface-2 p-3">
          <div className="text-xs font-semibold uppercase text-soft">Formal reason</div>
          <div className="mt-1 text-main whitespace-pre-line">{request.reason}</div>
        </div>
      </div>

      {request.approved_start && request.approved_end && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <span className="font-semibold">Override opened:</span> {request.approved_start} to{" "}
          {request.approved_end}
        </div>
      )}

      {request.decision_notes && (
        <div className="rounded-xl bg-surface-2 p-3 text-sm text-main">
          <span className="font-semibold">Decision note:</span> {request.decision_notes}
          {request.decided_by_role ? ` (by ${request.decided_by_role})` : ""}
          {request.decided_at ? ` · ${fmtDateTime(request.decided_at)}` : ""}
        </div>
      )}

      {request.status === "pending" && (
        <div className="space-y-3 border-t border-line pt-3">
          <div>
            <label className="block text-xs font-semibold uppercase text-soft mb-1">
              Decision note (required to deny)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Explain the decision for the guide."
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-soft mb-1">
                Override start (optional)
              </label>
              <input
                type="date"
                value={overrideStart}
                min={request.interval_start}
                max={request.interval_end}
                onChange={(e) => setOverrideStart(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-soft mb-1">
                Override end (optional)
              </label>
              <input
                type="date"
                value={overrideEnd}
                min={request.interval_start}
                max={request.interval_end}
                onChange={(e) => setOverrideEnd(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>
          <p className="text-xs text-soft">
            Leave both dates empty to open the exact requested interval. The override must stay
            inside the locked window.
          </p>
          {error && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</div>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => decide("approve")} disabled={busy}>
              {busy ? "Saving…" : "Approve & open"}
            </Button>
            <Button size="sm" variant="danger" onClick={() => decide("deny")} disabled={busy}>
              Deny
            </Button>
          </div>
        </div>
      )}

      {request.status === "approved" && (
        <div className="space-y-3 border-t border-line pt-3">
          <div>
            <label className="block text-xs font-semibold uppercase text-soft mb-1">
              Revoke note (optional)
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reason for revoking the override"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
            />
          </div>
          {error && <div className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</div>}
          <Button size="sm" variant="secondary" onClick={revoke} disabled={busy}>
            {busy ? "Revoking…" : "Revoke override"}
          </Button>
        </div>
      )}
    </div>
  );
}

export default function WriterLockupPeriods() {
  const [tab, setTab] = useState<"rules" | "requests">("rules");
  const [experiences, setExperiences] = useState<LockupExperience[]>([]);
  const [requests, setRequests] = useState<LockupRequest[]>([]);
  const [loadingRules, setLoadingRules] = useState(true);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [statusFilter, setStatusFilter] = useState("pending");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<LockupExperience | null>(null);
  const [days, setDays] = useState("0");
  const [startDate, setStartDate] = useState("");
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadExperiences = useCallback(async () => {
    setLoadingRules(true);
    try {
      const data = await getLockupExperiences();
      setExperiences(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(apiError(e, "Unable to load experiences."));
    } finally {
      setLoadingRules(false);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const data = await getLockupRequests(statusFilter === "all" ? undefined : statusFilter);
      setRequests(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError(apiError(e, "Unable to load lockup requests."));
    } finally {
      setLoadingRequests(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadExperiences();
  }, [loadExperiences]);

  useEffect(() => {
    if (tab === "requests" || experiences.length > 0) {
      void loadRequests();
    }
    // Reload the queue when the filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, tab]);

  const openEdit = (exp: LockupExperience) => {
    setEditing(exp);
    setDays(String(exp.lockup_days || 0));
    setStartDate(exp.experience_start_date || "");
    setActive(exp.configured ? exp.is_active : true);
    setFormError(null);
  };

  const saveRule = async () => {
    if (!editing) return;
    const value = Number(days);
    if (!Number.isInteger(value) || value < 0 || value > 365) {
      setFormError("Lockup days must be a whole number between 0 and 365.");
      return;
    }
    setSaving(true);
    setFormError(null);
    setError(null);
    setMessage(null);
    try {
      const res = await saveLockupExperience(editing.experience_id, {
        lockup_days: value,
        experience_start_date: startDate || null,
        is_active: active,
      });
      const enforcement = res?.enforcement;
      const closed = Number(enforcement?.closed || 0);
      const keptBookings = Number(enforcement?.kept_for_bookings || 0);
      const keptOverrides = Number(enforcement?.kept_for_overrides || 0);
      setMessage(
        `Lockup for "${editing.title || `#${editing.experience_id}`}" saved. ` +
          `${closed} open date${closed === 1 ? "" : "s"} closed` +
          (keptBookings > 0
            ? `; ${keptBookings} kept open for active booking${keptBookings === 1 ? "" : "s"}`
            : "") +
          (keptOverrides > 0
            ? `; ${keptOverrides} kept open for approved override${keptOverrides === 1 ? "" : "s"}`
            : "") +
          "."
      );
      setEditing(null);
      await loadExperiences();
      await loadRequests();
    } catch (e: any) {
      setFormError(apiError(e, "Unable to save the lockup period."));
    } finally {
      setSaving(false);
    }
  };

  const removeRule = async (exp: LockupExperience) => {
    if (!confirm(`Turn off the lockup period for "${exp.title || exp.experience_id}"?`)) return;
    setError(null);
    setMessage(null);
    try {
      await removeLockupExperience(exp.experience_id);
      setMessage(`Lockup period for "${exp.title || `#${exp.experience_id}`}" turned off.`);
      await loadExperiences();
    } catch (e: any) {
      setError(apiError(e, "Unable to turn off the lockup period."));
    }
  };

  const onRequestChanged = async (text: string) => {
    setMessage(text);
    setError(null);
    await loadRequests();
  };

  return (
    <>
      <PageShell
        title="Lockup Periods"
        description="Set a mandatory buffer per experience. Guides cannot open dates inside the locked window without a Content Manager-approved exception."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-line bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setTab("rules")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  tab === "rules" ? "bg-darkBlue text-white" : "text-soft hover:text-main"
                }`}
              >
                Lockup rules
              </button>
              <button
                type="button"
                onClick={() => setTab("requests")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  tab === "requests" ? "bg-darkBlue text-white" : "text-soft hover:text-main"
                }`}
              >
                Exception requests
              </button>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void loadExperiences();
                void loadRequests();
              }}
            >
              Refresh
            </Button>
          </div>
        }
        noCard
      >
        {message && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {tab === "rules" ? (
          <div className="space-y-4">
            <Card className="text-sm text-soft">
              <div className="font-semibold text-main mb-1">How the locked window works</div>
              <p>
                Set <span className="font-semibold text-main">lockup days</span> and an optional
                experience start date. With a start date, the window is the N days before it. With
                no start date, the window rolls forward from today for N days. A lockup of 0 or an
                inactive rule turns the lockup off.
              </p>
              <p className="mt-2">
                Turning a lockup on closes future open dates inside the window. Dates with active
                bookings or approved overrides stay open.
              </p>
            </Card>

            <Card padding="p-0" className="overflow-hidden">
              {loadingRules ? (
                <div className="p-6">
                  <Loading label="Loading experiences…" />
                </div>
              ) : experiences.length === 0 ? (
                <div className="p-6 text-sm text-soft">No experiences found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-line text-xs uppercase text-soft">
                        <th className="px-4 py-3">Experience</th>
                        <th className="px-4 py-3">Lockup days</th>
                        <th className="px-4 py-3">Start date</th>
                        <th className="px-4 py-3">Locked window</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {experiences.map((exp) => (
                        <tr key={exp.experience_id} className="border-b border-line last:border-0">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-main">
                              {exp.title || "Untitled experience"}
                            </div>
                            <div className="text-xs text-soft">
                              #{exp.experience_id} · {exp.city || "—"} ·{" "}
                              {exp.source.replace("_", " ")}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-main">{exp.lockup_days || 0}</td>
                          <td className="px-4 py-3 text-main">
                            {exp.experience_start_date || "Rolling"}
                          </td>
                          <td className="px-4 py-3 text-main">
                            {exp.window_start && exp.window_end ? (
                              <span>
                                {exp.window_start} → {exp.window_end}
                              </span>
                            ) : (
                              <span className="text-soft">Not locked</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {exp.configured && exp.is_active && exp.lockup_days > 0 ? (
                              <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
                                Active
                              </span>
                            ) : (
                              <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">
                                Off
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <Button size="sm" variant="secondary" onClick={() => openEdit(exp)}>
                                {exp.configured ? "Edit" : "Set lockup"}
                              </Button>
                              {exp.configured && (
                                <Button size="sm" variant="ghost" onClick={() => removeRule(exp)}>
                                  Turn off
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-soft">
                {requests.length} request{requests.length === 1 ? "" : "s"} in this view.
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-main focus:border-brand-500 focus:outline-none"
              >
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="cancelled">Cancelled</option>
                <option value="all">All</option>
              </select>
            </div>
            {loadingRequests ? (
              <Card>
                <Loading label="Loading exception requests…" />
              </Card>
            ) : requests.length === 0 ? (
              <Card>
                <div className="text-sm text-soft">Nothing here — the queue is clear.</div>
              </Card>
            ) : (
              <div className="space-y-3">
                {requests.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    onChanged={onRequestChanged}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </PageShell>

      <Modal
        open={editing !== null}
        title={`Lockup period — ${editing?.title || `#${editing?.experience_id ?? ""}`}`}
        onClose={() => setEditing(null)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-main mb-1">
              Lockup duration (days) *
            </label>
            <input
              type="number"
              min={0}
              max={365}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-soft">
              0 turns the lockup off. Max 365 days.
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-main mb-1">
              Experience period start date (optional)
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-main focus:border-brand-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-soft">
              The locked window is the N days before this date. Leave empty for a rolling window
              starting today.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-main">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            Lockup is active
          </label>
          {formError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
              {formError}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={saveRule} disabled={saving}>
              {saving ? "Saving…" : "Save lockup"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
