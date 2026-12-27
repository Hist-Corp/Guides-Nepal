import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  User,
} from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import { useGoBack } from '../../utils/backNavigation';
import { guideDashboardApi, type GuideListing } from '../../services/guideDashboardApi';
import { useCurrency } from '../../contexts/CurrencyContext';
import { getGuideListedExperiences } from '../../data/guideListedExperiences';
import { experienceSlugPath } from '../../utils/canonicalExperience';
import { kathmanduRichData } from '../../data/kathmanduRichData';
import { pokharaRichData } from '../../data/pokharaRichData';
import { lalitpurRichData } from '../../data/lalitpurRichData';
import { bhaktapurRichData } from '../../data/bhaktapurRichData';
import { bharatpurRichData } from '../../data/bharatpurRichData';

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
  const goBack = useGoBack('/guide/dashboard');
  const { formatPrice } = useCurrency();
  const [listings, setListings] = useState<GuideListing[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  /** Slugs the guide has removed from their catalogue view (client-side). */
  const [removedIds, setRemovedIds] = useState<Set<number>>(new Set());
  /** Search query for filtering catalogue experiences. */
  const [searchQuery, setSearchQuery] = useState('');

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

  const assigned = listings.filter((listing) => listing.source === 'assigned');

  // City catalogue pages list their guides in static data, so those
  // experiences are read here rather than coming from the API.
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const listedExperiences = getGuideListedExperiences([user?.firstName, fullName]);
  const listedSlugs = new Set(
    listings.map((listing) => listing.public_slug).filter((slug): slug is string => Boolean(slug))
  );
  const catalogue = listedExperiences.filter((experience) => !listedSlugs.has(experience.slug));

  // Hero images for catalogue cards, keyed by slug.
  const allRichData = useMemo(
    () => [
      ...kathmanduRichData,
      ...pokharaRichData,
      ...lalitpurRichData,
      ...bhaktapurRichData,
      ...bharatpurRichData,
    ],
    []
  );
  const imageBySlug = useMemo(
    () => new Map(allRichData.map((r) => [r.slug, r.heroImage])),
    [allRichData]
  );

  // Catalogue experiences filtered by search query.
  const filteredCatalogue = useMemo(
    () =>
      catalogue.filter(
        (experience) =>
          !removedIds.has(experience.id) &&
          experience.title.toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [catalogue, removedIds, searchQuery]
  );

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  const handleRemove = (id: number) => {
    if (!window.confirm('Remove this experience from your catalogue view?')) return;
    setRemovedIds((prev) => new Set(prev).add(id));
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <main id="main-content" className="container mx-auto max-w-6xl flex-grow px-4 py-10">
        <button
          onClick={goBack}
          className="mb-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 shadow-sm text-gray-700 font-medium text-sm transition-all duration-200 hover:bg-gray-50 hover:border-gray-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-1 focus:ring-primary focus:ring-offset-2"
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
                      Approved by your Regional Manager. To propose edits to an assigned experience,
                      use Edit below — changes go to your Regional Manager for approval before going live.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    Auto-synced
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  {assigned.map((l) => (
                    <article
                      key={l.id}
                      className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm hover:border-emerald-200 hover:shadow-md transition-all duration-200"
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
                            to={experienceSlugPath(l.public_slug)}
                            className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 hover:border-gray-400 transition-colors"
                          >
                            <ExternalLink className="h-3 w-3" /> View public page
                          </Link>
                        )}
                        <Link
                          to={`/guide/listings/${l.id}/propose-change`}
                          className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 hover:border-gray-400 transition-colors"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </Link>
                      </div>
                      <p className="mt-3 text-xs font-medium text-emerald-700 flex items-center gap-1">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        Assigned by {l.managed_by ?? 'Regional Manager'}
                        {l.is_primary ? ' as the primary guide' : ''}.
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {filteredCatalogue.length > 0 && (
              <section>
                <div className="flex items-center gap-3 mb-5">
                  <h2 className="text-xl font-bold text-gray-900">Catalogue experiences</h2>
                  <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                    {filteredCatalogue.length} listed
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-4">
                  You are listed as the guide on these experiences. Use Edit below to propose
                  changes — they go to your Regional Manager for approval before going live.
                </p>

                {/* Search / filter bar */}
                <div className="relative mb-6">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Filter experiences by title…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-primary focus:border-transparent transition-all"
                  />
                </div>

                <div className="space-y-3">
                  {filteredCatalogue.map((experience) => {
                    const image = imageBySlug.get(experience.slug);
                    return (
                      <article
                        key={experience.key}
                        className="rounded-2xl border border-gray-200 bg-white shadow-sm hover:border-gray-300 hover:shadow-md transition-all duration-200 overflow-hidden"
                      >
                        {image && (
                          <img
                            src={image}
                            alt={experience.title}
                            className="w-full h-40 object-cover bg-gray-100"
                          />
                        )}
                        <div className="p-5">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="min-w-0">
                              <p className="text-xs font-bold uppercase text-gray-500">
                                {experience.category} - {experience.city}
                              </p>
                              <h3 className="mt-1 text-lg font-bold text-gray-900">
                                {experience.title}
                              </h3>
                              <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                                <span className="flex items-center gap-1">
                                  <Users className="h-4 w-4" />
                                  {experience.bookedGuests}/{experience.maxGuests ?? '—'} guests
                                </span>
                                {experience.duration && <span>{experience.duration}</span>}
                                {experience.price > 0 && (
                                  <span>{formatPrice(experience.price, 'USD')}</span>
                                )}
                              </p>
                              {/* Restored metadata: Guest listed & Assigned by */}
                              {(experience.listedGuideName || experience.assignedBy) && (
                                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                  {experience.listedGuideName && (
                                    <span className="inline-flex items-center gap-1 bg-gray-50 px-2 py-0.5 rounded-full text-gray-600">
                                      <User className="h-3 w-3" />
                                      Listed as: {experience.listedGuideName}
                                    </span>
                                  )}
                                  {experience.assignedBy && (
                                    <span className="inline-flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-full text-emerald-700 font-medium">
                                      <BadgeCheck className="h-3 w-3" />
                                      Assigned by: {experience.assignedBy}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <Link
                                to={experience.path}
                                className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 hover:border-gray-400 transition-colors"
                              >
                                <ExternalLink className="h-3 w-3" /> View public page
                              </Link>
                              <Link
                                to={`/guide/listings/${experience.id}/propose-change`}
                                className="flex items-center gap-1 rounded-full border border-gray-300 px-4 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100 hover:border-gray-400 transition-colors"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </Link>
                              <button
                                onClick={() => handleRemove(experience.id)}
                                className="flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 hover:border-red-300 transition-colors"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {searchQuery && filteredCatalogue.length === 0 && (
              <section>
                <div className="rounded-2xl border border-gray-100 bg-white p-12 text-center">
                  <p className="text-gray-500">No experiences match your search.</p>
                  <button
                    onClick={() => setSearchQuery('')}
                    className="mt-4 text-sm font-medium text-primary hover:underline"
                  >
                    Clear filter
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default GuideListingsPage;
