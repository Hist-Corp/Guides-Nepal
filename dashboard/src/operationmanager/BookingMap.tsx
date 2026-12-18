import { useEffect, useState, type FormEvent } from "react";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import Table from "../components/Table";
import Badge from "../components/Badge";
import Loading from "../components/Loading";
import Button from "../components/Button";
import { HBarList } from "../components/charts";
import { getOperationBookingMap } from "../services/api";
import { STATUS_VARIANT, apiErrorMessage, formatDate, formatMoney } from "./shared";

type MapData = {
  total: number;
  mappings: any[];
  area_summary: { area: string; bookings: number }[];
  region_summary: { region: string; bookings: number }[];
};

const EMPTY: MapData = { total: 0, mappings: [], area_summary: [], region_summary: [] };

export default function OperationBookingMap() {
  const [data, setData] = useState<MapData>(EMPTY);
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (filters?: { city?: string; region?: string; status?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      const nextCity = filters?.city ?? city;
      const nextRegion = filters?.region ?? region;
      const nextStatus = filters?.status ?? status;
      if (nextCity.trim()) params.city = nextCity.trim();
      if (nextRegion.trim()) params.region = nextRegion.trim();
      if (nextStatus) params.status = nextStatus;
      const result = await getOperationBookingMap(params);
      setData({
        total: Number(result?.total ?? 0),
        mappings: Array.isArray(result?.mappings) ? result.mappings : [],
        area_summary: Array.isArray(result?.area_summary) ? result.area_summary : [],
        region_summary: Array.isArray(result?.region_summary) ? result.region_summary : [],
      });
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load the booking map."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void load();
  };

  return (
    <PageShell
      title="Traveller → Guide Booking Map"
      description="See how travellers, assigned guides and geographic areas connect for every booking."
      noCard
    >
      <SectionCard title="Filters" subtitle="Narrow the map by area or booking status">
        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            aria-label="City or area"
            placeholder="City or area (e.g. Pokhara)"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
          />
          <input
            aria-label="Region"
            placeholder="Region (e.g. Gandaki)"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
          />
          <select
            aria-label="Booking status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
          >
            <option value="">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="accepted">Accepted</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="rejected">Rejected</option>
          </select>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={loading}>
              Apply filters
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => {
                setCity("");
                setRegion("");
                setStatus("");
                void load({ city: "", region: "", status: "" });
              }}
            >
              Reset
            </Button>
          </div>
        </form>
      </SectionCard>

      {loading && data.mappings.length === 0 ? (
        <div className="py-12">
          <Loading label="Loading booking map…" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <SectionCard title="Bookings by area" subtitle={`${data.total} bookings in view`} className="lg:col-span-2">
              {data.area_summary.length ? (
                <HBarList
                  data={data.area_summary.map((row) => ({
                    label: row.area,
                    value: row.bookings,
                    display: `${row.bookings}`,
                  }))}
                  color="#38bdf8"
                />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No area data for these filters.</p>
              )}
            </SectionCard>
            <SectionCard title="Bookings by region" subtitle="Guide region mapping">
              {data.region_summary.length ? (
                <HBarList
                  data={data.region_summary.map((row) => ({
                    label: row.region,
                    value: row.bookings,
                    display: `${row.bookings}`,
                  }))}
                  color="#2563eb"
                />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No region data.</p>
              )}
            </SectionCard>
          </div>

          <SectionCard
            title="Traveller, guide and area relationships"
            subtitle="Each row links a traveller to their assigned guide and booking location"
            bodyClassName="space-y-4"
          >
            <Table
              rows={data.mappings}
              rowKey={(r) => r.booking_id}
              emptyMessage="No bookings match these filters."
              columns={[
                {
                  key: "traveler",
                  label: "Traveller",
                  render: (r) => (
                    <div>
                      <div className="font-semibold text-main">{r.traveler?.name}</div>
                      <div className="text-xs text-soft">{r.traveler?.email}</div>
                      {r.traveler?.phone ? (
                        <div className="text-xs text-soft">{r.traveler.phone}</div>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: "guide",
                  label: "Assigned guide",
                  render: (r) =>
                    r.guide ? (
                      <div>
                        <div className="font-semibold text-main">{r.guide.name}</div>
                        <div className="text-xs text-soft">{r.guide.email}</div>
                        <div className="text-xs text-soft">
                          {(r.guide.cities ?? []).join(", ") || r.guide.region || "—"}
                        </div>
                      </div>
                    ) : (
                      <Badge variant="warning" size="sm">Unassigned</Badge>
                    ),
                },
                {
                  key: "area",
                  label: "Geographic area",
                  render: (r) => (
                    <div>
                      <div className="font-semibold text-main">{r.area?.city || "—"}</div>
                      <div className="text-xs text-soft">{r.area?.region || "Region not set"}</div>
                      {(r.area?.guide_cities ?? []).length ? (
                        <div className="text-xs text-soft">
                          Guide areas: {r.area.guide_cities.join(", ")}
                        </div>
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: "experience_title",
                  label: "Experience",
                  render: (r) => (
                    <div>
                      <div className="text-sm text-main">{r.experience_title}</div>
                      <div className="text-xs text-soft">
                        {formatDate(r.date)}
                        {r.checkout ? ` → ${formatDate(r.checkout)}` : ""} · {r.guests} guest(s)
                      </div>
                    </div>
                  ),
                },
                {
                  key: "total_price",
                  label: "Value",
                  render: (r) => (
                    <div>
                      <div className="font-semibold tabular-nums">
                        {formatMoney(r.total_price, r.currency)}
                      </div>
                      <Badge
                        variant={STATUS_VARIANT[r.payment_status] ?? "default"}
                        size="sm"
                      >
                        {r.payment_status}
                      </Badge>
                    </div>
                  ),
                },
                {
                  key: "status",
                  label: "Booking status",
                  render: (r) => (
                    <Badge variant={STATUS_VARIANT[r.status] ?? "default"} size="sm">
                      {r.status}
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
