import { useEffect, useState } from "react";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import Table from "../components/Table";
import Badge from "../components/Badge";
import Loading from "../components/Loading";
import Button from "../components/Button";
import { HBarList } from "../components/charts";
import { getOperationAgencyPerformance, getOperationGuidePerformance } from "../services/api";
import { STATUS_VARIANT, apiErrorMessage, formatMoney } from "./shared";

export default function OperationAnalytics() {
  const [agencies, setAgencies] = useState<any[]>([]);
  const [guides, setGuides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [agencyRows, guideRows] = await Promise.all([
        getOperationAgencyPerformance(),
        getOperationGuidePerformance(),
      ]);
      setAgencies(Array.isArray(agencyRows) ? agencyRows : []);
      setGuides(Array.isArray(guideRows) ? guideRows : []);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load performance analytics."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const agencyChart = agencies.slice(0, 8).map((a) => ({
    label: a.name,
    value: Number(a.revenue ?? 0),
    display: formatMoney(a.revenue, "EUR"),
  }));
  const guideChart = guides.slice(0, 8).map((g) => ({
    label: g.name,
    value: Number(g.bookings_count ?? 0),
    display: `${g.bookings_count} booking${g.bookings_count === 1 ? "" : "s"}`,
  }));

  return (
    <PageShell
      title="Performance Analytics"
      description="Compare agency and guide performance across bookings, revenue, ratings and guests served."
      action={
        <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      }
      noCard
    >
      {loading && agencies.length === 0 && guides.length === 0 ? (
        <div className="py-12">
          <Loading label="Loading analytics…" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SectionCard title="Agency revenue" subtitle="Top agencies by booking value">
              {agencyChart.length ? (
                <HBarList data={agencyChart} color="#2563eb" />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No agencies yet.</p>
              )}
            </SectionCard>
            <SectionCard title="Guide bookings" subtitle="Top guides by assigned bookings">
              {guideChart.length ? (
                <HBarList data={guideChart} color="#ff8a5c" />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No guides yet.</p>
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="Agency performance"
            subtitle="Bookings, experiences, guides and revenue per agency"
            bodyClassName="space-y-4"
          >
            <Table
              rows={agencies}
              rowKey={(r) => r.agency_id}
              emptyMessage="No agencies found."
              columns={[
                {
                  key: "name",
                  label: "Agency",
                  render: (r) => (
                    <div>
                      <div className="font-semibold text-main">{r.name}</div>
                      <div className="text-xs text-soft">{r.email}</div>
                    </div>
                  ),
                },
                { key: "region", label: "Area", render: (r) => r.region || r.city || "—" },
                { key: "guides_count", label: "Guides", render: (r) => r.guides_count },
                {
                  key: "experiences_count",
                  label: "Experiences",
                  render: (r) => `${r.active_experiences}/${r.experiences_count} active`,
                },
                {
                  key: "bookings_count",
                  label: "Bookings",
                  render: (r) => (
                    <span>
                      {r.bookings_count}
                      <span className="text-xs text-soft"> · {r.completed_bookings} done</span>
                    </span>
                  ),
                },
                {
                  key: "revenue",
                  label: "Revenue",
                  render: (r) => (
                    <span className="font-semibold tabular-nums">{formatMoney(r.revenue)}</span>
                  ),
                },
                {
                  key: "rating",
                  label: "Rating",
                  render: (r) =>
                    r.reviews_count ? (
                      <span className="tabular-nums">
                        ★ {Number(r.rating).toFixed(2)}{" "}
                        <span className="text-xs text-soft">({r.reviews_count})</span>
                      </span>
                    ) : (
                      <span className="text-soft">—</span>
                    ),
                },
              ]}
            />
          </SectionCard>

          <SectionCard
            title="Guide performance"
            subtitle="Assigned bookings, completed trips, guests served and revenue per guide"
            bodyClassName="space-y-4"
          >
            <Table
              rows={guides}
              rowKey={(r) => r.guide_user_id}
              emptyMessage="No guides found."
              columns={[
                {
                  key: "name",
                  label: "Guide",
                  render: (r) => (
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-main">
                        {r.name}
                        {r.active === false ? <Badge variant="archived" size="sm">Inactive</Badge> : null}
                      </div>
                      <div className="text-xs text-soft">{r.email}</div>
                    </div>
                  ),
                },
                {
                  key: "cities",
                  label: "Areas",
                  render: (r) => (
                    <div className="text-xs">
                      <div>{(r.cities ?? []).join(", ") || "—"}</div>
                      {r.region ? <div className="text-soft">{r.region}</div> : null}
                    </div>
                  ),
                },
                {
                  key: "bookings_count",
                  label: "Bookings",
                  render: (r) => (
                    <span>
                      {r.bookings_count}
                      <span className="text-xs text-soft">
                        {" "}· {r.completed_bookings} completed
                      </span>
                    </span>
                  ),
                },
                { key: "guests_served", label: "Guests served", render: (r) => r.guests_served },
                {
                  key: "revenue",
                  label: "Revenue",
                  render: (r) => (
                    <span className="font-semibold tabular-nums">{formatMoney(r.revenue)}</span>
                  ),
                },
                {
                  key: "rating",
                  label: "Rating",
                  render: (r) =>
                    r.reviews_count ? (
                      <span className="tabular-nums">
                        ★ {Number(r.rating).toFixed(2)}{" "}
                        <span className="text-xs text-soft">({r.reviews_count})</span>
                      </span>
                    ) : (
                      <span className="text-soft">—</span>
                    ),
                },
                {
                  key: "active",
                  label: "Status",
                  render: (r) => (
                    <Badge variant={r.active ? "success" : "archived"} size="sm">
                      {r.active ? "Active" : "Inactive"}
                    </Badge>
                  ),
                },
              ]}
            />
          </SectionCard>
        </>
      )}
    </PageShell>
  );
}

// Keep the shared status map referenced for consistent badge colours in future
// analytics columns without duplicating the palette here.
export const analyticsStatusVariant = STATUS_VARIANT;
