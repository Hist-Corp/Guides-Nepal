import { useEffect, useState, type FormEvent } from "react";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import Table from "../components/Table";
import Badge from "../components/Badge";
import Loading from "../components/Loading";
import Button from "../components/Button";
import {
  getOperationBookingMap,
  getOperationPaymentEvents,
  recordOperationPaymentEvent,
  updateOperationPaymentEvent,
} from "../services/api";
import { STATUS_VARIANT, apiErrorMessage, formatDate, formatMoney } from "./shared";

const METHODS = [
  { value: "khalti", label: "Khalti" },
  { value: "esewa", label: "eSewa" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "card", label: "Card" },
];

export default function OperationPayments() {
  const [events, setEvents] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [bookingId, setBookingId] = useState("");
  const [method, setMethod] = useState("khalti");
  const [eventStatus, setEventStatus] = useState("success");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("EUR");
  const [reference, setReference] = useState("");

  const load = async (status = statusFilter, methodValue = methodFilter) => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (status) params.status = status;
      if (methodValue) params.method = methodValue;
      const [eventRows, map] = await Promise.all([
        getOperationPaymentEvents(params),
        getOperationBookingMap({}),
      ]);
      setEvents(Array.isArray(eventRows) ? eventRows : []);
      setBookings(Array.isArray(map?.mappings) ? map.mappings : []);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load payment events."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setMessage(null);
    if (!bookingId) {
      setFormError("Select a booking to receive the payment for.");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        booking_id: Number(bookingId),
        method,
        status: eventStatus,
        currency: currency || undefined,
        reference: reference.trim() || undefined,
      };
      if (amount.trim()) payload.amount = Number(amount);
      const result = await recordOperationPaymentEvent(payload as any);
      if (result?.duplicate) {
        setMessage(
          `Payment reference already received (event #${result.id}). Existing payment event returned.`,
        );
      } else {
        setMessage(
          `Payment event #${result.id} recorded${result.redirect_message ? ` — ${result.redirect_message}` : ""}`,
        );
      }
      setReference("");
      setAmount("");
      await load();
    } catch (e) {
      setFormError(apiErrorMessage(e, "Could not record the payment event."));
    } finally {
      setSaving(false);
    }
  };

  const markSuccess = async (eventId: number) => {
    setError(null);
    setMessage(null);
    try {
      const result = await updateOperationPaymentEvent(eventId, "success");
      setMessage(
        `Payment event #${result.id} marked successful${result.redirect_message ? ` — ${result.redirect_message}` : ""}`,
      );
      await load();
    } catch (e) {
      setError(apiErrorMessage(e, "Could not update the payment event."));
    }
  };

  return (
    <PageShell
      title="Payments & Guide Redirects"
      description="Receive traveller payment events for Khalti, eSewa, Bank Transfer and Card, then redirect successful payments to the right guide."
      noCard
    >
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SectionCard
          title="Receive payment event"
          subtitle="Successful events update the booking and notify the assigned guide"
          className="xl:col-span-1"
        >
          <form onSubmit={onSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-booking">
                Booking
              </label>
              <select
                id="pay-booking"
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
              >
                <option value="">Select a booking…</option>
                {bookings.map((b) => (
                  <option key={b.booking_id} value={b.booking_id}>
                    #{b.booking_id} · {b.traveler?.name} · {b.experience_title} ·{" "}
                    {formatMoney(b.total_price, b.currency)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-method">
                  Method
                </label>
                <select
                  id="pay-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
                >
                  {METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-status">
                  Event status
                </label>
                <select
                  id="pay-status"
                  value={eventStatus}
                  onChange={(e) => setEventStatus(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
                >
                  <option value="success">Success</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-amount">
                  Amount (optional)
                </label>
                <input
                  id="pay-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Booking total"
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-currency">
                  Currency
                </label>
                <input
                  id="pay-currency"
                  value={currency}
                  maxLength={3}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-soft" htmlFor="pay-reference">
                Gateway / bank reference (optional)
              </label>
              <input
                id="pay-reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Unique transaction reference"
                className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
              />
              <p className="mt-1 text-[11px] text-soft">
                Re-sending the same reference is idempotent and returns the existing event.
              </p>
            </div>
            {formError ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </p>
            ) : null}
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Recording…" : "Record payment event"}
            </Button>
          </form>
        </SectionCard>

        <div className="space-y-4 xl:col-span-2">
          <SectionCard title="Payment flow compatibility" subtitle="Existing booking flow stays intact">
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-soft">
              <li>
                Booking creation still works without a payment step; unpaid bookings keep their
                existing status and can receive a payment event later.
              </li>
              <li>
                Supported event methods: <strong>Khalti</strong>, <strong>eSewa</strong>,{" "}
                <strong>Bank Transfer</strong> and <strong>Card</strong>.
              </li>
              <li>
                On a successful event the booking payment fields are updated and the paid booking
                is redirected to the assigned guide. If no guide is assigned, the existing
                listing/agency/availability logic resolves a guide and notifies both guide and
                traveller.
              </li>
            </ul>
          </SectionCard>

          <SectionCard
            title="Payment events"
            subtitle="All received payment events and where they were redirected"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    void load(e.target.value, methodFilter);
                  }}
                  className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-main"
                >
                  <option value="">All statuses</option>
                  <option value="success">Success</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
                <select
                  aria-label="Filter by method"
                  value={methodFilter}
                  onChange={(e) => {
                    setMethodFilter(e.target.value);
                    void load(statusFilter, e.target.value);
                  }}
                  className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-main"
                >
                  <option value="">All methods</option>
                  {METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            {message ? (
              <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {message}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            ) : null}
            {loading ? (
              <Loading label="Loading payment events…" />
            ) : (
              <Table
                rows={events}
                rowKey={(r) => r.id}
                emptyMessage="No payment events received yet."
                columns={[
                  {
                    key: "id",
                    label: "Event",
                    render: (r) => (
                      <div>
                        <div className="font-semibold text-main">#{r.id}</div>
                        <div className="text-xs text-soft">{formatDate(r.created_at)}</div>
                      </div>
                    ),
                  },
                  {
                    key: "booking",
                    label: "Booking / traveller",
                    render: (r) => (
                      <div>
                        <div className="text-sm font-semibold text-main">
                          Booking #{r.booking_id}
                        </div>
                        <div className="text-xs text-soft">
                          {r.traveler_name} · {r.booking?.experience_title || "—"}
                        </div>
                        <div className="text-xs text-soft">
                          {r.booking?.city || "—"} ·{" "}
                          {formatDate(r.booking?.date)}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "payment",
                    label: "Payment",
                    render: (r) => (
                      <div>
                        <div className="font-semibold tabular-nums">
                          {formatMoney(r.amount, r.currency)}
                        </div>
                        <div className="text-xs text-soft">
                          {METHODS.find((m) => m.value === r.method)?.label ?? r.method}
                          {r.external_reference ? ` · ${r.external_reference}` : ""}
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
                    key: "guide",
                    label: "Redirected to guide",
                    render: (r) => (
                      <div className="max-w-xs">
                        {r.guide_name ? (
                          <>
                            <div className="text-sm font-semibold text-main">{r.guide_name}</div>
                            <div className="text-xs text-soft">
                              {r.redirected_at ? formatDate(r.redirected_at) : "—"}
                            </div>
                          </>
                        ) : (
                          <span className="text-xs text-soft">Not redirected</span>
                        )}
                        {r.redirect_message ? (
                          <div className="mt-1 text-[11px] text-soft">{r.redirect_message}</div>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: "actions",
                    label: "Actions",
                    render: (r) =>
                      r.status !== "success" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void markSuccess(r.id)}
                        >
                          Mark success
                        </Button>
                      ) : (
                        <span className="text-xs text-soft">—</span>
                      ),
                  },
                ]}
              />
            )}
          </SectionCard>
        </div>
      </div>
    </PageShell>
  );
}
