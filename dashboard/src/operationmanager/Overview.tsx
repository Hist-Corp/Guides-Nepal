import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import KPICard from "../components/KPICard";
import Loading from "../components/Loading";
import Button from "../components/Button";
import { HBarList } from "../components/charts";
import { getOperationOverview } from "../services/api";
import { apiErrorMessage } from "./shared";

type Overview = {
  agencies: number;
  guides: number;
  bookings: number;
  revenue: number;
  paid_revenue: number;
  paid_bookings: number;
  pending_payments: number;
  special_requests_total: number;
  special_requests_pending: number;
  payment_events_total: number;
  payment_events_success: number;
  top_areas: { area: string; count: number }[];
};

export default function OperationOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await getOperationOverview());
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load the operations overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <PageShell
      title="Operation Manager"
      description="Analytics, payments, special requests and guide availability in one console."
      action={
        <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      }
      noCard
    >
      {loading && !data ? (
        <div className="py-12">
          <Loading label="Loading operations overview…" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPICard title="Agencies" value={data.agencies} sub="Registered host agencies" accent="#2563eb" />
            <KPICard title="Active guides" value={data.guides} sub="Guide accounts" accent="#34d399" />
            <KPICard title="Bookings" value={data.bookings} sub={`${data.paid_bookings} paid`} accent="#ff8a5c" />
            <KPICard
              title="Booking value"
              value={formatEuro(data.revenue)}
              sub={`${formatEuro(data.paid_revenue)} collected`}
              accent="#f472b6"
            />
            <KPICard
              title="Pending payments"
              value={data.pending_payments}
              sub={`${data.payment_events_success} successful events / ${data.payment_events_total} total`}
              accent="#f59e0b"
            />
            <KPICard
              title="Special requests"
              value={data.special_requests_pending}
              sub={`${data.special_requests_total} total requests`}
              accent="#38bdf8"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <SectionCard
              title="Bookings by area"
              subtitle="Where travellers are booking across Nepal"
              className="lg:col-span-2"
            >
              {data.top_areas.length ? (
                <HBarList
                  data={data.top_areas.map((row) => ({
                    label: row.area,
                    value: row.count,
                    display: `${row.count} booking${row.count === 1 ? "" : "s"}`,
                  }))}
                />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No bookings yet.</p>
              )}
            </SectionCard>
            <SectionCard title="Quick actions" subtitle="Jump into operational tools">
              <div className="space-y-2">
                {[
                  { to: "/dashboard/operation-manager/analytics", label: "Agency & guide performance" },
                  { to: "/dashboard/operation-manager/booking-map", label: "Traveller → guide booking map" },
                  { to: "/dashboard/operation-manager/payments", label: "Payment events & redirects" },
                  { to: "/dashboard/operation-manager/special-requests", label: "Special booking requests" },
                  { to: "/dashboard/operation-manager/availability", label: "Guide availability monitor" },
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="block rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm font-semibold text-main transition hover:border-brand-400 hover:text-brand-600"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </SectionCard>
          </div>
        </>
      ) : null}
    </PageShell>
  );
}

function formatEuro(value: number): string {
  return `€${Number(value ?? 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}
