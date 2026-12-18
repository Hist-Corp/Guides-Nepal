import { useEffect, useState, type FormEvent } from "react";
import PageShell from "../components/PageShell";
import SectionCard from "../components/SectionCard";
import Table from "../components/Table";
import Badge from "../components/Badge";
import Loading from "../components/Loading";
import Button from "../components/Button";
import { getOperationGuideAvailability, getOperationGuides } from "../services/api";
import { STATUS_VARIANT, apiErrorMessage, formatDate, formatMoney } from "./shared";

type AvailabilityData = {
  start: string;
  end: string;
  guides: any[];
};

export default function OperationAvailability() {
  const [data, setData] = useState<AvailabilityData | null>(null);
  const [guides, setGuides] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [guideId, setGuideId] = useState("");

  const load = async (filters?: {
    start?: string;
    end?: string;
    city?: string;
    region?: string;
    guideId?: string;
  }) => {
    setLoading(true);
    setError(null);
    try {
      const nextStart = filters?.start ?? start;
      const nextEnd = filters?.end ?? end;
      const nextCity = filters?.city ?? city;
      const nextRegion = filters?.region ?? region;
      const nextGuideId = filters?.guideId ?? guideId;
      const params: {
        start?: string;
        end?: string;
        city?: string;
        region?: string;
        guide_id?: number;
      } = {};
      if (nextStart) params.start = nextStart;
      if (nextEnd) params.end = nextEnd;
      if (nextCity.trim()) params.city = nextCity.trim();
      if (nextRegion.trim()) params.region = nextRegion.trim();
      if (nextGuideId) params.guide_id = Number(nextGuideId);
      const [availability, guideRows] = await Promise.all([
        getOperationGuideAvailability(params),
        guides.length ? Promise.resolve(guides) : getOperationGuides(),
      ]);
      setData({
        start: availability?.start || "",
        end: availability?.end || "",
        guides: Array.isArray(availability?.guides) ? availability.guides : [],
      });
      if (!guides.length) setGuides(Array.isArray(guideRows) ? guideRows : []);
    } catch (e) {
      setError(apiErrorMessage(e, "Could not load guide availability."));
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
      title="Guide Availability Monitor"
      description="Open slots and availability by date for every guide, read from the same opt-in calendar used when travellers book."
      noCard
    >
      <SectionCard
        title="Availability range & filters"
        subtitle={
          data?.start && data?.end
            ? `Showing ${formatDate(data.start)} → ${formatDate(data.end)}`
            : "Defaults to today and the next 14 days"
        }
      >
        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-soft" htmlFor="av-start">
              From
            </label>
            <input
              id="av-start"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-soft" htmlFor="av-end">
              To
            </label>
            <input
              id="av-end"
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-soft" htmlFor="av-city">
              City
            </label>
            <input
              id="av-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Pokhara"
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-soft" htmlFor="av-region">
              Region
            </label>
            <input
              id="av-region"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="e.g. Gandaki"
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-soft" htmlFor="av-guide">
              Guide
            </label>
            <select
              id="av-guide"
              value={guideId}
              onChange={(e) => setGuideId(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-main"
            >
              <option value="">All guides</option>
              {guides.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" size="sm" disabled={loading}>
              Apply
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => {
                setStart("");
                setEnd("");
                setCity("");
                setRegion("");
                setGuideId("");
                void load({ start: "", end: "", city: "", region: "", guideId: "" });
              }}
            >
              Reset
            </Button>
          </div>
        </form>
      </SectionCard>

      {loading && !data ? (
        <div className="py-12">
          <Loading label="Loading guide availability…" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-600">{error}</p>
      ) : data ? (
        <>
          {data.guides.length === 0 ? (
            <SectionCard title="No guides match" subtitle="Try a wider range or clear the filters">
              <p className="py-6 text-center text-sm text-soft">
                No active guides are available for the selected filters.
              </p>
            </SectionCard>
          ) : (
            <div className="space-y-4">
              {data.guides.map((guide) => (
                <SectionCard
                  key={guide.guide_user_id}
                  title={guide.name}
                  subtitle={`${guide.email} · ${(guide.cities ?? []).join(", ") || "No cities set"}${
                    guide.region ? ` · ${guide.region}` : ""
                  }`}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success" size="sm">
                        {guide.open_days_count} open day{guide.open_days_count === 1 ? "" : "s"}
                      </Badge>
                      <Badge variant="info" size="sm">
                        {guide.remaining_slots_total} slot{guide.remaining_slots_total === 1 ? "" : "s"} left
                      </Badge>
                      {guide.rating ? (
                        <Badge variant="warning" size="sm">
                          ★ {Number(guide.rating).toFixed(2)}
                        </Badge>
                      ) : null}
                      {guide.active === false ? (
                        <Badge variant="archived" size="sm">Inactive</Badge>
                      ) : null}
                    </div>
                  }
                >
                  {guide.open_slots.length === 0 ? (
                    <p className="py-4 text-center text-sm text-soft">
                      No open slots in this range.
                    </p>
                  ) : (
                    <Table<any>
                      rows={guide.open_slots}
                      rowKey={(r) => `${guide.guide_user_id}-${r.date}`}
                      columns={[
                        {
                          key: "date",
                          label: "Date",
                          render: (r) => (
                            <span className="font-semibold text-main">{formatDate(r.date)}</span>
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
                          key: "capacity",
                          label: "Capacity",
                          render: (r) => (
                            <span className="tabular-nums">{r.capacity ?? "Open"}</span>
                          ),
                        },
                        {
                          key: "remaining",
                          label: "Remaining",
                          render: (r) => (
                            <span className="tabular-nums font-semibold">
                              {r.remaining ?? "—"}
                            </span>
                          ),
                        },
                        {
                          key: "price_per_person",
                          label: "Price / person",
                          render: (r) =>
                            r.price_per_person != null ? (
                              <span className="tabular-nums">
                                {formatMoney(r.price_per_person, "EUR")}
                              </span>
                            ) : (
                              <span className="text-soft">—</span>
                            ),
                        },
                        {
                          key: "bookings",
                          label: "Bookings / guests",
                          render: (r) => (
                            <span className="tabular-nums">
                              {r.bookings} booking{r.bookings === 1 ? "" : "s"} · {r.guests} guest
                              {r.guests === 1 ? "" : "s"}
                            </span>
                          ),
                        },
                      ]}
                    />
                  )}
                </SectionCard>
              ))}
            </div>
          )}
        </>
      ) : null}
    </PageShell>
  );
}
