import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  // Pencil,
  Plus,
  RefreshCw,
  // Trash2,
  Users,
} from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import { useGoBack } from '../../utils/backNavigation';
import { guideDashboardApi, type GuideListing } from '../../services/guideDashboardApi';
import { useCurrency } from '../../contexts/CurrencyContext';
import { getGuideListedExperiences } from '../../data/guideListedExperiences';

/**
 * My Listings for a guide.
 *
 * Two sources are merged by the API on every request:
 *  - `owned`: listings the guide created and can edit/remove.
 *  - `assigned`: experiences a Regional Manager assigned to the guide's catalog
 *    profile. These are read-only here and appear automatically after approval.
 */
const GuideListingsPage: React.FC = () => {
  const { accessToken, isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();
  const goBack = useGoBack('/guide/dashboard');
  const { formatPrice } = useCurrency();
  const [listings, setListings] = useState<GuideListing[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // "Your listings" is hidden for now; restore this state with the section.
  // const [capEdits, setCapEdits] = useState<Record<number, string>>({});
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      setListings(await guideDashboardApi.listListings(accessToken));
      setError('');
      setLastSynced(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load listings.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (accessToken && user?.role === 'guide') {
      setLoading(true);
      void load();
    }
  }, [accessToken, user?.role, load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Assignments are approved in the staff dashboard, so keep this page in step
  // with the backend without forcing the guide to reload.
  useEffect(() => {
    if (!accessToken || user?.role !== 'guide') return;
    const id = setInterval(() => void load(), 30_000);
    return () => clearInterval(id);
  }, [accessToken, user?.role, load]);

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  // "Your listings" is hidden for now; these helpers support that section.
  // const owned = listings.filter((listing) => (listing.source ?? 'owned') === 'owned');
  const assigned = listings.filter((listing) => listing.source === 'assigned');

  // City catalogue pages list their guides in static data, so those
  // experiences are read here rather than coming from the API.
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const listedExperiences = getGuideListedExperiences([user?.firstName, fullName]);
  const listedSlugs = new Set(
    listings.map((listing) => listing.public_slug).filter((slug): slug is string => Boolean(slug))
  );
  const catalogue = listedExperiences.filter((experience) => !listedSlugs.has(experience.slug));

  // "Your listings" is hidden for now; these handlers support that section.
  // const remove = async (id: number) => {
  //   if (!accessToken || !window.confirm('Remove this listing?')) return;
  //   try {
  //     await guideDashboardApi.deleteListing(accessToken, id);
  //     await load();
  //   } catch (e) {
  //     setError(e instanceof Error ? e.message : 'Unable to delete listing.');
  //   }
  // };

  // const saveCapacity = async (id: number) => {
  //   if (!accessToken) return;
  //   const raw = capEdits[id];
  //   const max = Number(raw);
  //   if (!Number.isInteger(max) || max < 1 || max > 100) {
  //     setError('Max guests must be a whole number between 1 and 100.');
  //     return;
  //   }
  //   try {
  //     await guideDashboardApi.updateCapacity(accessToken, id, { max_guests: max });
  //     setCapEdits((c) => ({ ...c, [id]: '' }));
  //     await load();
  //   } catch (e) {
  //     setError(e instanceof Error ? e.message : 'Unable to update capacity.');
  //   }
  // };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <main id="main-content" className="container mx-auto max-w-6xl flex-grow px-4 py-10">
        <button
          onClick={goBack}
          className="mb-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 shadow-sm text-gray-700 font-medium text-sm transition-all duration-200 hover:bg-gray-50 hover:border-gray-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Your experiences</h1>
            <p className="mt-2 text-gray-600">
              Your own listings sit alongside the experiences your Regional Manager has assigned to
              you. Assignments are read-only and sync automatically.
            </p>
            {lastSynced && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-gray-500">
                <RefreshCw className="h-3.5 w-3.5" />
                Last synced {lastSynced.toLocaleTimeString()} · refreshes every 30 seconds
              </p>
            )}
          </div>
          <Link
            to="/guide/listings/new"
            className="flex items-center gap-2 rounded-full bg-[#213448] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1a2a3a]"
          >
            <Plus className="h-4 w-4" /> New listing
          </Link>
        </div>

        {loading ? (
          <p className="mt-8 text-gray-500">Loading listings...</p>
        ) : error ? (
          <p className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-red-600">
            {error}
          </p>
        ) : listings.length === 0 && catalogue.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-gray-100 bg-white p-10 text-center text-gray-500">
            No listings yet. Create your first trek, tour or specialized activity.
          </div>
        ) : (
          <div className="mt-8 space-y-8">
            {assigned.length > 0 && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Assigned experiences</h2>
                    <p className="mt-1 text-sm text-gray-600">
                      Approved by your Regional Manager. These appear automatically and cannot be
                      edited here.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    Auto-synced
                  </span>
                </div>
                <div className="mt-4 space-y-4">
                  {assigned.map((l) => (
                    <article
                      key={l.id}
                      className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase text-gray-500">
                            {l.category} - {l.city}
                            {l.area ? ` - ${l.area}` : ''}
                          </p>
                          <h3 className="mt-1 flex items-center gap-2 text-lg font-bold text-gray-900">
                            {l.title}
                            {l.is_primary && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-brand-yellow/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-700">
                                <BadgeCheck className="h-3 w-3" /> Primary
                              </span>
                            )}
                          </h3>
                          <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                            <span className="flex items-center gap-1">
                              <Users className="h-4 w-4" />
                              {l.booked_guests}/{l.max_guests ?? '—'} guests
                            </span>
                            <span>{formatPrice(l.price, 'USD')}</span>
                            {l.duration && <span>{l.duration}</span>}
                          </p>
                        </div>
                        {l.public_slug && (
                          <Link
                            to={`/experience/${l.public_slug}`}
                            className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100"
                          >
                            <ExternalLink className="h-3 w-3" /> View public page
                          </Link>
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-emerald-700">
                        Assigned by {l.managed_by ?? 'Regional Manager'}
                        {l.is_primary ? ' as the primary guide' : ''}.
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {catalogue.length > 0 && (
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Catalogue experiences</h2>
                    <p className="mt-1 text-sm text-gray-600">
                      You are listed as the guide on these experiences. They live on the city pages
                      and are read-only here.
                    </p>
                  </div>
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                    {catalogue.length} listed
                  </span>
                </div>
                <div className="mt-4 space-y-4">
                  {catalogue.map((experience) => (
                    <article
                      key={experience.key}
                      className="rounded-2xl border border-sky-100 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase text-gray-500">
                            {experience.category} - {experience.city}
                          </p>
                          <h3 className="mt-1 text-lg font-bold text-gray-900">
                            {experience.title}
                          </h3>
                          <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                            {experience.duration && <span>{experience.duration}</span>}
                            {experience.price > 0 && (
                              <span>{formatPrice(experience.price, 'USD')}</span>
                            )}
                          </p>
                        </div>
                        <Link
                          to={experience.path}
                          className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100"
                        >
                          <ExternalLink className="h-3 w-3" /> View public page
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* "Your listings" section hidden for now.
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Your listings</h2>
                  <p className="mt-1 text-sm text-gray-600">
                    List treks, tours and activities — each with its own max guest capacity.
                  </p>
                </div>
                <span className="text-xs font-bold uppercase tracking-wide text-gray-400">
                  {owned.length} owned
                </span>
              </div>

              {owned.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-gray-500">
                  You have no owned listings yet.{' '}
                  <Link to="/guide/listings/new" className="font-bold text-primary hover:underline">
                    Create one
                  </Link>
                  .
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {owned.map((l) => (
                    <article
                      key={l.id}
                      className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase text-gray-500">
                            {l.category} - {l.city}
                            {l.area ? ` - ${l.area}` : ''}
                          </p>
                          <h3 className="mt-1 text-lg font-bold text-gray-900">{l.title}</h3>
                          <p className="mt-1 flex items-center gap-1 text-sm text-gray-600">
                            <Users className="h-4 w-4" />
                            {l.booked_guests}/{l.max_guests ?? 0} guests - {l.available_spots ?? 0}{' '}
                            spots left - {formatPrice(l.price, 'USD')}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Link
                            to={`/guide/listings/${l.id}/edit`}
                            className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </Link>
                          <Link
                            to={`/guide/listings/${l.id}/propose-change`}
                            className="flex items-center gap-1 rounded-full bg-amber-50 px-4 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-100"
                          >
                            Propose change
                          </Link>
                          <button
                            onClick={() => remove(l.id)}
                            className="flex items-center gap-1 rounded-full bg-red-50 px-4 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" /> Remove
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          placeholder={`Max guests (now ${l.max_guests ?? 0})`}
                          value={capEdits[l.id] ?? ''}
                          onChange={(e) => setCapEdits((c) => ({ ...c, [l.id]: e.target.value }))}
                          className="w-48 rounded-xl border border-gray-300 p-2 text-sm"
                        />
                        <button
                          onClick={() => saveCapacity(l.id)}
                          className="rounded-full bg-brand-yellow px-4 py-2 text-xs font-bold text-[#213448] hover:bg-[#ffba0a]"
                        >
                          Save capacity
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            */}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default GuideListingsPage;
