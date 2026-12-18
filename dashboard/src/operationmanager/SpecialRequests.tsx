import { useEffect, useState, type FormEvent } from "react";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import Table from "../components/Table";
import Badge from "../components/Badge";
import Loading from "../components/Loading";
import Button from "../components/Button";
import Modal from "../components/Modal";
import {
  assignOperationSpecialBooking,
  getOperationGuides,
  getOperationSpecialBookings,
  updateOperationSpecialBooking,
} from "../services/api";
import { STATUS_VARIANT, apiErrorMessage, formatDate, formatMoney } from "./shared";

export default function OperationSpecialRequests() {
  const [requests, setRequests] = useState<any[]>([]);
  const [guides, setGuides] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeRequest, setActiveRequest] = useState<any | null>(null);
  const [chosenGuide, setChosenGuide] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async (status = statusFilter) => {
    setLoading(true);
    setError(null);
    try {
      const [requestRows, guideRows] = await Promise.all([
        getOperationSpecialBookings(status || undefined),
        getOperationGuides(),
      ]);
      setRequests(Array.isArray(requestRows) ? requestRows : []);
      setGuides(Array.isArray(guideRows) ? guideRows : []);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load special booking requests."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAssign = (request: any) => {
    setActiveRequest(request);
    setChosenGuide("");
    setNote(request.assignment_note || "");
    setActionError(null);
    setMessage(null);
  };

  const submitAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRequest) return;
    setSaving(true);
    setActionError(null);
    setMessage(null);
    try {
      const payload: { guide_id?: number; note?: string } = {};
      if (chosenGuide) payload.guide_id = Number(chosenGuide);
      if (note.trim()) payload.note = note.trim();
      const result = await assignOperationSpecialBooking(activeRequest.id, payload);
      setMessage(
        `Request #${result.id} assigned to ${result.assigned_guide?.name || "guide"}. The guide was notified.`,
      );
      setActiveRequest(null);
      await load();
    } catch (e) {
      setActionError(apiErrorMessage(e, "Could not assign the request."));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (requestId: number, status: string) => {
    setActionError(null);
    setMessage(null);
    try {
      const result = await updateOperationSpecialBooking(requestId, { status });
      setMessage(`Request #${result.id} marked ${result.status}.`);
      await load();
    } catch (e) {
      setActionError(apiErrorMessage(e, "Could not update the request."));
    }
  };

  return (
    <PageShell
      title="Special Booking Requests"
      description="Requests submitted from the public frontend. Assign each one to a guide who is open on the preferred date using the existing availability and assignment logic."
      action={
        <select
          aria-label="Filter special requests by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            void load(e.target.value);
          }}
          className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-main"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="assigned">Assigned</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
          <option value="rejected">Rejected</option>
        </select>
      }
      noCard
    >
      {message ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {message}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {actionError}
        </p>
      ) : null}

      {loading && requests.length === 0 ? (
        <div className="py-12">
          <Loading label="Loading special requests…" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : (
        <SectionCard
          title="Request queue"
          subtitle="Newest submissions first"
          bodyClassName="space-y-4"
        >
          <Table
            rows={requests}
            rowKey={(r) => r.id}
            emptyMessage="No special booking requests yet. Requests submitted on the public site appear here."
            columns={[
              {
                key: "traveler",
                label: "Traveller",
                render: (r) => (
                  <div>
                    <div className="font-semibold text-main">{r.traveler_name}</div>
                    <div className="text-xs text-soft">{r.traveler_email}</div>
                    {r.traveler_phone ? (
                      <div className="text-xs text-soft">{r.traveler_phone}</div>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "request",
                label: "Request",
                render: (r) => (
                  <div className="max-w-xs">
                    <div className="font-semibold text-main">
                      {r.experience_title || "Custom experience"}
                    </div>
                    <div className="text-xs text-soft">
                      {r.city || "—"}
                      {r.region ? `, ${r.region}` : ""} · {r.guests} guest(s) ·{" "}
                      {formatDate(r.preferred_date)}
                    </div>
                    {r.budget ? (
                      <div className="text-xs text-soft">
                        Budget: {formatMoney(r.budget, r.currency)}
                      </div>
                    ) : null}
                    {r.message ? (
                      <div className="mt-1 line-clamp-3 text-xs text-soft">{r.message}</div>
                    ) : null}
                    <div className="mt-1 text-[11px] text-soft">
                      Received {formatDate(r.created_at)}
                    </div>
                  </div>
                ),
              },
              {
                key: "status",
                label: "Status",
                render: (r) => (
                  <Badge variant={STATUS_VARIANT[r.status] ?? "default"} size="sm">
                    {r.status}
                  </Badge>
                ),
              },
              {
                key: "assigned_guide",
                label: "Assigned guide",
                render: (r) =>
                  r.assigned_guide ? (
                    <div>
                      <div className="text-sm font-semibold text-main">
                        {r.assigned_guide.name}
                      </div>
                      <div className="text-xs text-soft">{r.assigned_guide.email}</div>
                      <div className="text-xs text-soft">
                        {(r.assigned_guide.cities ?? []).join(", ") ||
                          r.assigned_guide.region ||
                          "—"}
                      </div>
                      {r.assignment_note ? (
                        <div className="mt-1 text-[11px] text-soft">{r.assignment_note}</div>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-xs text-soft">Unassigned</span>
                  ),
              },
              {
                key: "actions",
                label: "Actions",
                render: (r) => (
                  <div className="flex flex-col items-start gap-1.5">
                    {["pending", "assigned"].includes(r.status) ? (
                      <Button type="button" size="sm" onClick={() => openAssign(r)}>
                        {r.assigned_guide ? "Reassign guide" : "Assign guide"}
                      </Button>
                    ) : null}
                    {r.status === "assigned" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => void changeStatus(r.id, "completed")}
                      >
                        Mark completed
                      </Button>
                    ) : null}
                    {["pending", "assigned"].includes(r.status) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => void changeStatus(r.id, "cancelled")}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        </SectionCard>
      )}

      <Modal
        open={activeRequest !== null}
        title={`Assign special booking request #${activeRequest?.id ?? ""}`}
        onClose={() => setActiveRequest(null)}
      >
        {activeRequest ? (
          <form onSubmit={submitAssign} className="space-y-4">
            <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs text-soft">
              <div className="font-semibold text-main">{activeRequest.traveler_name}</div>
              <div>
                {activeRequest.experience_title || "Custom experience"} ·{" "}
                {activeRequest.city || "—"}
                {activeRequest.region ? `, ${activeRequest.region}` : ""}
              </div>
              <div>
                Preferred date: {formatDate(activeRequest.preferred_date)} ·{" "}
                {activeRequest.guests} guest(s)
              </div>
              {activeRequest.message ? (
                <p className="mt-2 whitespace-pre-line">{activeRequest.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="assign-guide">
                Guide
              </label>
              <select
                id="assign-guide"
                value={chosenGuide}
                onChange={(e) => setChosenGuide(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
              >
                <option value="">Auto-select an available guide</option>
                {guides.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · {(g.cities ?? []).join(", ") || g.region || "Nepal"}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-soft">
                Auto-select checks guide calendars for the preferred date and experience, prefers
                guides in the request's area, then picks the highest-rated open guide. A manually
                selected guide must also have an open slot on the preferred date.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="assign-note">
                Assignment note (optional)
              </label>
              <textarea
                id="assign-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={1000}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
                placeholder="Instructions for the guide or traveller"
              />
            </div>

            {actionError ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {actionError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setActiveRequest(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Assigning…" : "Assign & notify guide"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </PageShell>
  );
}
