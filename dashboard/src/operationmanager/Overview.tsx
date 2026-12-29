import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell';
import SectionCard from '../components/SectionCard';
import KPICard from '../components/KPICard';
import Loading from '../components/Loading';
import Button from '../components/Button';
import { HBarList } from '../components/charts';
import { getOperationOverview } from '../services/api';
import { apiErrorMessage } from './shared';
import Badge from '../components/Badge';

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

const KPI_ENTRIES = [
  {
    title: 'Agencies',
    valueKey: 'agencies',
    sub: 'Registered host agencies',
    accent: '#2563eb',
    icon: '🏢',
  },
  {
    title: 'Active guides',
    valueKey: 'guides',
    sub: 'Guide accounts',
    accent: '#34d399',
    icon: '👥',
  },
  { title: 'Bookings', valueKey: 'bookings', sub: '', accent: '#ff8a5c', icon: '📅' },
  { title: 'Booking value', valueKey: 'revenue', sub: '', accent: '#f472b6', icon: '💶' },
  {
    title: 'Pending payments',
    valueKey: 'pending_payments',
    sub: '',
    accent: '#f59e0b',
    icon: '⏳',
  },
  {
    title: 'Special requests',
    valueKey: 'special_requests_pending',
    sub: '',
    accent: '#38bdf8',
    icon: '📋',
  },
] as const;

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
      setError(apiErrorMessage(e, 'Could not load the operations overview.'));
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
        <div className="py-12 flex flex-col items-center justify-center">
          <Loading label="Loading operations overview…" />
        </div>
      ) : error ? (
        <div className="py-12 flex flex-col items-center justify-center">
          <div className="gn-card max-w-md w-full border border-red-100 bg-red-50/40 p-6 text-center">
            <Badge variant="danger" text="Error" className="mb-3" />
            <h3 className="font-semibold text-main mb-2">Unable to load operations overview</h3>
            <p className="text-sm text-soft">{error}</p>
            <Button variant="primary" size="sm" onClick={() => void load()} className="mt-4">
              Try again
            </Button>
          </div>
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {KPI_ENTRIES.map((entry) => {
              const raw = data[entry.valueKey as keyof Overview];
              const value =
                entry.valueKey === 'revenue'
                  ? formatEuro(typeof raw === 'number' ? raw : 0)
                  : String(raw);
              const sub =
                entry.title === 'Special requests'
                  ? `${data.payment_events_success} successful / ${data.payment_events_total} total`
                  : entry.title === 'Bookings'
                    ? `${data.paid_bookings} paid`
                    : entry.sub;
              return (
                <KPICard
                  key={entry.title}
                  title={entry.title}
                  value={value}
                  sub={sub}
                  accent={entry.accent}
                  className="group relative overflow-hidden"
                >
                  <div className="absolute right-4 top-4 opacity-0 group-hover:opacity-100 transition-opacity text-3xl">
                    {entry.icon}
                  </div>
                </KPICard>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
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
                    display: `${row.count} booking${row.count === 1 ? '' : 's'}`,
                  }))}
                />
              ) : (
                <p className="py-6 text-center text-sm text-soft">No bookings yet.</p>
              )}
            </SectionCard>
            <SectionCard title="Quick actions" subtitle="Jump into operational tools">
              <div className="space-y-2">
                {[
                  {
                    to: '/dashboard/operation-manager/analytics',
                    label: 'Agency & guide performance',
                  },
                  {
                    to: '/dashboard/operation-manager/booking-map',
                    label: 'Traveller → guide booking map',
                  },
                  {
                    to: '/dashboard/operation-manager/payments',
                    label: 'Payment events & redirects',
                  },
                  {
                    to: '/dashboard/operation-manager/special-requests',
                    label: 'Special booking requests',
                  },
                  {
                    to: '/dashboard/operation-manager/availability',
                    label: 'Guide availability monitor',
                  },
                ].map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="block rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium text-main transition-all hover:bg-brand-50 hover:border-brand-300 hover:text-brand-700"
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
  return `€${Number(value ?? 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}
