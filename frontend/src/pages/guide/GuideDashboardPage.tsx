import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Calendar,
  CalendarDays,
  ExternalLink,
  LayoutDashboard,
  BadgeCheck,
  Lock,
  MapPin,
  Megaphone,
  Plus,
  Users,
  Compass,
  Sparkles,
  Pencil,
  Clock,
  ChevronDown,
  X,
} from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import { formatDate, toDayKey } from '../../utils/date';
import {
  guideDashboardApi,
  type GuideDashboardPayload,
  type GuideOpenedDate,
  type GuideStatusItem,
} from '../../services/guideDashboardApi';
import {
  getCatalogueExperienceIdBySlug,
  getCatalogueExperienceTitleById,
  getGuideListedExperiences,
} from '../../data/guideListedExperiences';
import {
  guideExperiencesApi,
  type MyListedExperience,
} from '../../services/guideExperiencesApi';

interface GuideBooking {
  id: number;
  experience_title: string;
  city: string;
  date: string;
  guests: number;
  price: number;
  status: string;
  traveler_name: string;
  traveler_email: string;
  traveler_phone: string | null;
}

const UPDATE_TYPES = ['availability', 'capacity', 'booking', 'schedule', 'announcement'] as const;

/** Post-login home for guides: stats, live bookings, capacity + status feed. */
const GuideDashboardPage: React.FC = () => {
  const { accessToken, isAuthenticated, user, clearAuth } = useAuthStore();
  const [data, setData] = useState<GuideDashboardPayload | null>(null);
  const [bookings, setBookings] = useState<GuideBooking[]>([]);
  // Keyed by assignment id so each assigned card can show its review state.
  const [assignments, setAssignments] = useState<Record<number, MyListedExperience>>({});
  const [statusText, setStatusText] = useState('');
  const [statusType, setStatusType] = useState<string>('availability');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [openedOpen, setOpenedOpen] = useState(false);
  const [openedDates, setOpenedDates] = useState<GuideOpenedDate[]>([]);
  const [openedLoading, setOpenedLoading] = useState(false);
  const [openedError, setOpenedError] = useState('');
  const navigate = useNavigate();

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError('');
    try {
      const [dash, rows, assigned] = await Promise.all([
        guideDashboardApi.getDashboard(accessToken),
        guideDashboardApi.listBookings(accessToken),
        guideExperiencesApi.listMyExperiences(accessToken).catch(() => []),
      ]);
      setData(dash);
      setBookings(rows);
      setAssignments(
        Object.fromEntries(assigned.map((item) => [item.assignment_id, item]))
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unable to load dashboard.';
      if (msg === 'Invalid token') {
        clearAuth(() => navigate('/'));
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (accessToken && user?.role === 'guide') load();
  }, [accessToken, user?.role, load]);

  useEffect(() => {
    if (!accessToken || user?.role !== 'guide') return;
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, [accessToken, user?.role, load]);

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  const postUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !statusText.trim()) return;
    setPosting(true);
    try {
      await guideDashboardApi.postStatus(accessToken, {
        update_type: statusType,
        message: statusText.trim(),
      });
      setStatusText('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post update.');
    } finally {
      setPosting(false);
    }
  };

  const decide = async (id: number, status: string) => {
    if (!accessToken) return;
    try {
      await guideDashboardApi.decideBooking(accessToken, id, status);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking.');
    }
  };

  const openOpenedDates = async () => {
    if (!accessToken) return;
    setOpenedOpen(true);
    setOpenedLoading(true);
    setOpenedError('');
    try {
      setOpenedDates(await guideDashboardApi.getOpenedDates(accessToken));
    } catch (err) {
      setOpenedError(err instanceof Error ? err.message : 'Unable to load opened dates.');
    } finally {
      setOpenedLoading(false);
    }
  };

  const stats = data?.stats;

  // City catalogue pages (treks, hikes, tours…) list their guides in static
  // data, which the backend never sees.  They are merged here so My List shows
  // every experience the guide is publicly listed on.
  const backendListings = data?.listings ?? [];
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const listedExperiences = getGuideListedExperiences([user?.firstName, fullName]);
  const backendSlugs = new Set(
    backendListings
      .map((listing) => listing.public_slug)
      .filter((slug): slug is string => Boolean(slug))
  );
  const backendTitles = new Set(
    backendListings.map((listing) => listing.title.trim().toLowerCase())
  );
  const extraExperiences = listedExperiences.filter(
    (experience) =>
      !backendSlugs.has(experience.slug) &&
      !backendTitles.has(experience.title.trim().toLowerCase())
  );
  const totalListings = backendListings.length + extraExperiences.length;

  // Experience names for the opened-date list: catalogue offers on the guide's
  // profile plus the guide's own/assigned listings.
  const experienceNames = new Map<number, string>();
  listedExperiences.forEach((experience) =>
    experienceNames.set(experience.id, experience.title)
  );
  backendListings.forEach((listing) => {
    const id =
      listing.source === 'assigned' &&
      typeof listing.experience_id === 'number' &&
      listing.experience_id < 100_000
        ? getCatalogueExperienceIdBySlug(listing.public_slug)
        : listing.experience_id ?? 200_000 + listing.id;
    if (id != null) experienceNames.set(id, listing.title);
  });
  const experienceName = (id: number): string =>
    experienceNames.get(id) ??
    getCatalogueExperienceTitleById(id) ??
    `Experience #${id}`;
  const openedName = (entry: GuideOpenedDate): string => {
    if (entry.experience_id != null) return experienceName(entry.experience_id);
    if (entry.excluded_ids.length > 0) {
      return `All experiences except ${entry.excluded_ids.map(experienceName).join(', ')}`;
    }
    return 'All experiences';
  };

  const cards = [
    {
      label: 'Experience listings',
      value: totalListings,
      icon: LayoutDashboard,
      color: 'bg-blue-50 text-blue-600 border-blue-100',
      iconColor: 'bg-blue-100 text-blue-600',
    },
    {
      label: 'Assigned experiences',
      value: (stats?.assigned_listings ?? 0) + extraExperiences.length,
      icon: BadgeCheck,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      iconColor: 'bg-emerald-100 text-emerald-600',
    },
    {
      label: 'Upcoming bookings',
      value: stats?.upcoming_bookings ?? 0,
      icon: Calendar,
      color: 'bg-amber-50 text-amber-600 border-amber-100',
      iconColor: 'bg-amber-100 text-amber-600',
    },
    {
      label: 'Guests booked',
      value: stats?.total_guests ?? 0,
      icon: Users,
      color: 'bg-purple-50 text-purple-600 border-purple-100',
      iconColor: 'bg-purple-100 text-purple-600',
    },
    {
      label: 'Spots left',
      value: stats?.available_spots ?? 0,
      icon: Sparkles,
      color: 'bg-rose-50 text-rose-600 border-rose-100',
      iconColor: 'bg-rose-100 text-rose-600',
    },
    {
      label: 'Open days (30d)',
      value: data?.availability?.available_days ?? 0,
      icon: CalendarDays,
      color: 'bg-teal-50 text-teal-600 border-teal-100',
      iconColor: 'bg-teal-100 text-teal-600',
    },
    {
      label: 'Booked days (30d)',
      value: data?.availability?.booked_days ?? 0,
      icon: Lock,
      color: 'bg-slate-50 text-slate-600 border-slate-200',
      iconColor: 'bg-slate-200 text-slate-600',
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <main id="main-content" className="container mx-auto max-w-6xl flex-grow px-4 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Namaste, {user?.firstName ?? 'Guide'}
            </h1>
            <p className="mt-2 text-gray-600">
              Post live updates, manage capacity and handle bookings.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void openOpenedDates()}
              className="flex items-center gap-2 rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100"
            >
              <CalendarDays className="h-4 w-4" /> Opened dates
            </button>
            <Link
              to="/guide/availability"
              className="flex items-center gap-2 rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100"
            >
              <CalendarDays className="h-4 w-4" /> Availability
            </Link>
            <Link
              to="/guide/proposals"
              className="rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100"
            >
              Proposals
            </Link>
            <Link
              to="/guide/listings"
              className="rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100"
            >
              My list
            </Link>

            <Link
              to="/guide/listings/new"
              className="flex items-center gap-2 rounded-full bg-[#213448] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a2a3a]"
            >
              <Plus className="h-4 w-4" /> New listing
            </Link>
          </div>
        </div>
        {loading ? (
          <p className="mt-8 text-gray-500">Loading dashboard...</p>
        ) : error ? (
          <p className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-red-600">
            {error}
          </p>
        ) : (
          <>
            <div className="mt-8 grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {cards.map((c) => {
                const Icon = c.icon;
                return (
                  <div
                    key={c.label}
                    className={`rounded-2xl border p-5 shadow-sm transition-all hover:shadow-md hover:-translate-y-0.5 ${c.color}`}
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center ${c.iconColor}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <p className="text-2xl font-bold text-gray-900">{c.value}</p>
                    </div>
                    <p className="mt-3 text-sm font-medium text-gray-600">{c.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-3">
              <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
                    <Calendar className="h-5 w-5" /> Live booking requests
                  </h2>
                  <Link to="/guide/bookings" className=" font-bold text-black hover:underline">
                    View all
                  </Link>
                </div>
                {bookings.length === 0 ? (
                  <p className="mt-4 text-gray-500">No booking requests yet.</p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {bookings.slice(0, 6).map((b) => (
                      <article key={b.id} className="rounded-xl border border-gray-100 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-bold text-gray-900">{b.experience_title}</h3>
                            <p className="mt-1 text-sm text-gray-600">
                              {b.traveler_name} — {b.traveler_email}
                              {b.traveler_phone ? ` · ${b.traveler_phone}` : ''}
                            </p>
                            <p className="mt-2 flex flex-wrap gap-3 text-sm text-gray-500">
                              <span className="flex items-center gap-1">
                                <MapPin className="h-4 w-4" />
                                {b.city}
                              </span>
                              <span>{formatDate(b.date)}</span>
                              <span className="flex items-center gap-1">
                                <Users className="h-4 w-4" />
                                {b.guests}
                              </span>
                            </p>
                          </div>
                          <span className="rounded-full bg-brand-yellow/20 px-3 py-1 text-xs font-bold capitalize text-gray-700">
                            {b.status}
                          </span>
                        </div>
                        {b.status === 'upcoming' && (
                          <div className="mt-3 flex gap-2">
                            <button
                              onClick={() => decide(b.id, 'accepted')}
                              className="rounded-full bg-green-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-green-700"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => decide(b.id, 'rejected')}
                              className="rounded-full bg-red-100 px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-200"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                        {b.status === 'accepted' && (
                          <button
                            onClick={() => decide(b.id, 'completed')}
                            className="mt-3 rounded-full bg-gray-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-black"
                          >
                            Mark completed
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                )}
                <Link
                  to="/guide/bookings"
                  className="mt-4 inline-block text-sm font-bold text-primary hover:underline"
                >
                  View all bookings
                </Link>
              </section>
              <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
                  <Megaphone className="h-5 w-5" /> Post a live update
                </h2>
                <form onSubmit={postUpdate} className="mt-4 space-y-3">
                  <div className="relative w-full group">
                    <select
                      value={statusType}
                      onChange={(e) => setStatusType(e.target.value)}
                      className="appearance-none w-full rounded-xl border border-gray-300 px-3 py-3 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-[#213448] cursor-pointer"
                    >
                      {UPDATE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#213448] pointer-events-none transition-colors" />
                  </div>
                  <textarea
                    value={statusText}
                    onChange={(e) => setStatusText(e.target.value)}
                    placeholder="e.g. 4 spots left for Oct 20!"
                    className="min-h-24 w-full rounded-xl border border-gray-300 p-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={posting || !statusText.trim()}
                    className="w-full rounded-full bg-brand-yellow py-3 text-sm font-bold text-[#213448] hover:bg-[#ffba0a] disabled:opacity-60"
                  >
                    {posting ? 'Posting...' : 'Post update'}
                  </button>
                </form>
                <div className="mt-5 space-y-2">
                  {(data?.recent_status ?? []).map((s: GuideStatusItem) => (
                    <div key={s.id} className="rounded-xl bg-gray-50 p-3 text-sm">
                      <p className="text-xs font-bold uppercase text-gray-500">{s.update_type}</p>
                      <p className="mt-1 text-gray-800">{s.message}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="mt-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
                  <Compass className="h-5 w-5" /> My List
                  {totalListings > 0 && (
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-bold text-gray-600">
                      {totalListings}
                    </span>
                  )}
                </h2>
                <Link
                  to="/guide/listings"
                  className="text-sm font-bold text-primary hover:underline"
                >
                  Manage all
                </Link>
              </div>
              {totalListings === 0 ? (
                <div className="mt-6 text-center py-8">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                    <Compass className="h-8 w-8 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">No listings yet</h3>
                  <p className="mt-2 text-gray-500">
                    Start by creating your first experience listing.
                  </p>
                  <Link
                    to="/guide/listings/new"
                    className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#213448] text-white font-bold text-sm hover:bg-[#1a2a3a] transition-colors"
                  >
                    <Plus className="h-4 w-4" /> List your first experience
                  </Link>
                </div>
              ) : (
                <div className="mt-4 grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-2">
                  {backendListings.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm hover:shadow-md transition-shadow"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase text-gray-500 truncate">
                            {l.category} - {l.city}
                          </p>
                          <h3 className="mt-1 font-bold text-gray-900 truncate">{l.title}</h3>
                        </div>
                        {l.source === 'assigned' && (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                            Assigned
                          </span>
                        )}
                      </div>
                      {l.source === 'assigned' ? (
                        <div className="mt-3 space-y-2">
                          <p className="text-sm text-gray-600">
                            {l.assignment_id && assignments[l.assignment_id]
                              ?.experience_type
                              ? `${assignments[l.assignment_id].experience_type} · assigned by your Regional Manager`
                              : 'Assigned by your Regional Manager'}
                          </p>
                          {l.assignment_id && assignments[l.assignment_id]?.pending_request && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                              <Clock className="h-3 w-3" /> Pending review
                            </span>
                          )}
                          {l.assignment_id &&
                            assignments[l.assignment_id]?.last_decision?.status ===
                              'rejected' && (
                              <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">
                                Last edit rejected
                                {assignments[l.assignment_id].last_decision?.decision_notes
                                  ? `: ${assignments[l.assignment_id].last_decision?.decision_notes}`
                                  : '.'}
                              </p>
                            )}
                          {l.assignment_id && (
                            <Link
                              to={`/guide/my-experiences/${l.assignment_id}/edit`}
                              className="inline-flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-800 hover:bg-gray-100"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit my details
                            </Link>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full bg-brand-yellow transition-all duration-500"
                              style={{ width: `${Math.min(l.occupancy_pct, 100)}%` }}
                            />
                          </div>
                          <div className="mt-3 flex items-center justify-between text-sm">
                            <span className="text-gray-600">
                              {l.booked_guests}/{l.max_guests ?? 0} guests
                            </span>
                            <span className="font-bold text-amber-600">
                              {l.available_spots ?? 0} spots left
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  {extraExperiences.map((experience) => (
                    <div
                      key={experience.key}
                      className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm hover:shadow-md transition-shadow"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase text-gray-500 truncate">
                            {experience.category} - {experience.city}
                          </p>
                          <h3 className="mt-1 font-bold text-gray-900 truncate">
                            {experience.title}
                          </h3>
                        </div>
                        <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                          Listed
                        </span>
                      </div>
                      <p className="mt-3 text-sm text-gray-600">
                        {experience.duration}
                        {experience.price > 0 ? ` · from $${experience.price}` : ''}
                      </p>
                      <Link
                        to={experience.path}
                        className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
                      >
                        View experience <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {openedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Dates you opened"
          onClick={() => setOpenedOpen(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <CalendarDays className="h-5 w-5" /> Dates you opened
              </h2>
              <button
                type="button"
                onClick={() => setOpenedOpen(false)}
                aria-label="Close opened dates"
                className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {openedLoading ? (
              <p className="mt-6 text-sm text-gray-500">Loading opened dates...</p>
            ) : openedError ? (
              <p className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {openedError}
              </p>
            ) : openedDates.length === 0 ? (
              <p className="mt-6 text-sm text-gray-500">
                You have not opened any dates yet. Open dates from the availability calendar.
              </p>
            ) : (
              <table className="mt-4 w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-xs font-bold uppercase tracking-wide text-gray-500">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Experience</th>
                    <th className="py-2 pr-3 text-right">Slots</th>
                    <th className="py-2 text-right">Price per person</th>
                  </tr>
                </thead>
                <tbody>
                  {[...openedDates]
                    .sort((a, b) => {
                      const todayKey = toDayKey(new Date());
                      const aPast = a.date < todayKey;
                      const bPast = b.date < todayKey;
                      if (aPast !== bPast) return aPast ? 1 : -1;
                      // Upcoming dates run soonest first; past dates run newest first.
                      return aPast
                        ? b.date.localeCompare(a.date)
                        : a.date.localeCompare(b.date);
                    })
                    .map((entry, index) => {
                      const isPast = entry.date < toDayKey(new Date());
                      return (
                        <tr
                          key={`${entry.date}-${entry.experience_id ?? 'all'}-${index}`}
                          className={`border-b border-gray-100 ${isPast ? 'bg-gray-50' : ''}`}
                        >
                          <td className="py-2.5 pr-3">
                            <span
                              className={`font-semibold ${
                                isPast ? 'text-gray-400' : 'text-gray-900'
                              }`}
                            >
                              {formatDate(entry.date)}
                            </span>
                            {isPast && (
                              <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-600">
                                Past
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 pr-3 ${isPast ? 'text-gray-400' : 'text-gray-700'}`}
                          >
                            {openedName(entry)}
                          </td>
                          <td
                            className={`py-2.5 pr-3 text-right font-semibold ${
                              isPast ? 'text-gray-400' : 'text-gray-900'
                            }`}
                          >
                            {entry.slots != null ? entry.slots : '—'}
                          </td>
                          <td
                            className={`py-2.5 text-right font-bold ${
                              isPast ? 'text-gray-400' : 'text-gray-900'
                            }`}
                          >
                            {entry.price_per_person != null
                              ? `$${Number(entry.price_per_person).toFixed(2)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default GuideDashboardPage;
