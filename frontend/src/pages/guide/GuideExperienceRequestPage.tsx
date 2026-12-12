import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useGoBack } from '../../utils/backNavigation';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Loader2, MapPin } from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { Button } from '../../components/common/Button';
import { useAuthStore } from '../../store/authStore';
import {
  GUIDE_CATEGORY_LABELS,
  guideDashboardApi,
  type GuideExperienceOption,
  type GuideExperienceRequest,
} from '../../services/guideDashboardApi';
import { getLocalExperienceCatalog, type LocalExperienceOption } from '../../utils/guideExperienceCatalog';

/** Show the built-in label for normalised types and the raw label for custom ones. */
const optionTypeLabel = (option: GuideExperienceOption): string => {
  const label = GUIDE_CATEGORY_LABELS[option.category];
  const raw = option.experience_type?.trim();
  if (!raw) return label;
  return raw.toLowerCase() === option.category ? label : raw;
};

// Inner component that contains all hooks - only rendered when authenticated
const GuideExperienceRequestPageInner: React.FC = () => {
  const goBack = useGoBack();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { accessToken, isAuthenticated, user } = useAuthStore();
  const [experiences, setExperiences] = useState<GuideExperienceOption[]>([]);
  // Static public catalogue (treks/hikes, city experiences, culinary skills) —
  // merged with the live database options so the guide can request any of them.
  const localCatalog = useMemo(() => getLocalExperienceCatalog(), []);
  const [selectedId, setSelectedId] = useState<number | null>(() => {
    const raw = searchParams.get('experience');
    const id = raw ? Number(raw) : NaN;
    return Number.isFinite(id) ? id : null;
  });
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [requests, setRequests] = useState<GuideExperienceRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(
    Boolean((location.state as { submitted?: boolean } | null)?.submitted)
  );

  const loadOptions = useCallback(
    async (silent = false) => {
      if (!accessToken) return;
      if (!silent) setLoading(true);
      try {
        setExperiences(await guideDashboardApi.listExperienceOptions(accessToken));
      } catch {
        // A background refresh should fail quietly; only the first load shows an error.
        if (!silent) setError('Unable to load experiences.');
      } finally {
        if (!silent) setLoading(false);
        setLoaded(true);
      }
    },
    [accessToken]
  );

  const loadRequests = async () => {
    if (!accessToken) return;
    try {
      setRequests(await guideDashboardApi.listExperienceRequests(accessToken));
    } catch {
      setError('Unable to load your requests.');
    }
  };

  useEffect(() => {
    if (accessToken) {
      void loadOptions();
      void loadRequests();
    }
  }, [accessToken, loadOptions]);

  // Re-read the database whenever the guide comes back to the tab, and when
  // they open the dropdown, so experiences added by the Regional Head show up
  // without a full page reload.
  useEffect(() => {
    if (!accessToken) return;
    const refresh = () => {
      void loadOptions(true);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [accessToken, loadOptions]);

  // Flat list from the live database plus the public catalogue, with duplicate
  // title/city pairs collapsed so the same experience never appears twice.
  const options = useMemo(() => {
    const seen = new Set<string>();
    const unique: GuideExperienceOption[] = [];
    const push = (option: GuideExperienceOption) => {
      const key = `${option.title.trim().toLowerCase()}::${option.city.trim().toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      unique.push(option);
    };
    const sortedDb = [...experiences].sort(
      (a, b) => a.title.localeCompare(b.title) || a.id - b.id
    );
    for (const option of sortedDb) push(option);
    const sortedLocal = [...localCatalog].sort(
      (a, b) => a.title.localeCompare(b.title) || a.id - b.id
    );
    for (const option of sortedLocal) push(option);
    return unique;
  }, [experiences, localCatalog]);

  // Narrow the unified list by the search box (title, city or type).
  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter((option) =>
      `${option.title} ${option.city} ${option.experience_type ?? ''}`.toLowerCase().includes(query)
    );
  }, [options, search]);
  useEffect(() => {
    const raw = searchParams.get('experience');
    const id = raw ? Number(raw) : NaN;
    if (Number.isFinite(id) && options.some((option) => option.id === id)) {
      setSelectedId(id);
    }
  }, [searchParams, options]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (isOpen && dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);
  useEffect(() => {
    if (!loaded) return;
    if (selectedId !== null && !options.some((option) => option.id === selectedId)) {
      setSelectedId(null);
      setSearchParams({}, { replace: true });
    }
  }, [loaded, options, selectedId, setSearchParams]);

  // The success notice is handed over by step 2; drop it from history so a
  // refresh does not show a stale confirmation.
  useEffect(() => {
    if ((location.state as { submitted?: boolean } | null)?.submitted) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const target = options.find((option) => option.id === selectedId);

  const experienceTitleById = useMemo(() => {
    const map = new Map<number, string>();
    for (const option of [...experiences, ...localCatalog]) {
      if (option.id != null && !map.has(option.id)) map.set(option.id, option.title);
    }
    return map;
  }, [experiences, localCatalog]);

  const chooseExperience = (value: string) => {
    const id = value ? Number(value) : null;
    setSelectedId(id);
    setError('');
    setIsOpen(false);
    setSearchParams(id === null ? {} : { experience: String(id) }, { replace: true });
  };

  const continueToDetails = () => {
    if (!selectedId) {
      setError('Please choose an experience to continue.');
      return;
    }
    navigate(`/guide/listings/new/details?experience=${selectedId}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <main id="main-content" className="container mx-auto max-w-4xl flex-grow px-4 py-10 relative z-40">
        <button
          onClick={goBack}
          className="flex items-center gap-2 font-bold text-gray-600 transition-colors hover:text-[#213448] hover:bg-white/20 px-4 py-2 rounded-full text-sm mb-6"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Step 1 of 2</p>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">New Listing</h1>
        <p className="mb-8 text-gray-600">
          Pick the experience you want to be listed on, then set your terms on the next step.
        </p>

        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold mb-1">Choose the experience</h2>
          <p className="mb-4 text-sm text-gray-600">
            Every available experience — treks, tours, workshops and any other type — is in one
            list. The guide's own listings are excluded, since you already own those.
          </p>

          <label className="block text-sm font-medium text-gray-700">
            Search
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, city or type…"
              className="mt-2 w-full rounded-xl border border-gray-300 p-3 text-sm focus:outline-none focus:ring-1 focus:ring-[#213448]"
            />
          </label>

          <label className="mt-4 block text-sm font-medium text-gray-700">
            Experience
            <div className="mt-2 relative w-full group" ref={dropdownRef}>
              <div
                className="appearance-none w-full rounded-xl border border-gray-300 px-3 py-3 pr-11 text-sm focus:outline-none focus:ring-1 focus:ring-[#213448] disabled:bg-gray-100 disabled:text-gray-400 cursor-pointer bg-white"
                onClick={() => setIsOpen(!isOpen)}
              >
                {selectedId ? (
                  <span>{target?.title ?? 'Select an experience'}</span>
                ) : (
                  <span className="text-gray-500">Select an experience</span>
                )}
                <ChevronDown
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#213448] group-hover:text-[#213448]/80 pointer-events-none transition-colors"
                />
              </div>
              {isOpen && (
                <div className="absolute z-50 mt-1 w-full rounded-xl border border-gray-300 bg-white shadow-lg max-h-64 overflow-y-auto">
                  <div
                    className="px-2 py-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className="px-3 py-2 text-sm text-gray-500 cursor-pointer hover:bg-gray-50 hover:text-gray-900"
                      onClick={() => {
                        setSelectedId(null);
                        setSearch('');
                        setIsOpen(false);
                        setSearchParams({}, { replace: true });
                      }}
                    >
                      Clear selection
                    </div>
                    {filteredOptions.map((option) => (
                      <div
                        key={option.id}
                        className={`px-3 py-2 text-sm cursor-pointer ${
                          selectedId === option.id
                            ? 'bg-[#213448] text-white hover:bg-[#16415c]'
                            : 'text-gray-900 hover:bg-[#213448]/10'
                        }`}
                        onClick={() => {
                          chooseExperience(String(option.id));
                          setIsOpen(false);
                        }}
                      >
                        {option.title} — {option.city} ({optionTypeLabel(option)})
                      </div>
                    ))}
                    {filteredOptions.length === 0 && (
                      <div className="px-3 py-2 text-sm text-gray-500">
                        No matching experiences
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </label>

          {loading && (
            <div className="mt-3 flex items-center gap-2 text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading experiences…
            </div>
          )}
          {!loading && options.length > 0 && (
            <p className="mt-2 text-xs text-gray-400">
              {filteredOptions.length} of {options.length} experience{options.length === 1 ? '' : 's'} shown
            </p>
          )}
          {target && (
            <p className="mt-3 text-sm text-gray-600">
              Selected: {target.title} — {target.city}. Next: set your price, slots and meeting
              point.
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={continueToDetails} disabled={!selectedId}>
              Continue <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </div>

        {submitted && (
          <p className="mb-6 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            <CheckCircle2 className="h-4 w-4" /> Request submitted — awaiting Regional Head review.
          </p>
        )}

        {/* Status of existing requests */}
        {requests.length > 0 && (
          <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold mb-4">Your Requests</h2>
            <div className="space-y-3">
              {requests.map((r) => {
                const statusColor =
                  r.status === 'approved'
                    ? 'bg-green-100 text-green-700'
                    : r.status === 'rejected'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-yellow-100 text-yellow-700';
                const badgeClass = `px-3 py-1 rounded-full text-xs font-bold ${statusColor}`;
                return (
                  <div key={r.id} className="p-3 rounded-lg bg-gray-50">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium text-gray-900">
                        {r.experience_title ||
                          (r.experience_id != null
                            ? experienceTitleById.get(r.experience_id)
                            : undefined) ||
                          r.booking_title ||
                          'Request'}{' '}
                        ({r.request_type})
                      </p>
                      <span className={badgeClass}>{r.status}</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      {typeof r.price_per_person === 'number' &&
                        `$${r.price_per_person.toFixed(2)} per person · `}
                      {r.slots ? `${r.slots} slot${r.slots === 1 ? '' : 's'} · ` : ''}
                      Submitted {new Date(r.created_at).toLocaleDateString()}
                    </p>
                    {r.meeting_point && (
                      <p className="mt-1 text-xs text-gray-500">
                        <MapPin className="mr-1 inline h-3 w-3" /> Meets at {r.meeting_point}
                      </p>
                    )}
                    {r.review_notes && (
                      <p className="mt-1 text-sm text-gray-600">{r.review_notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </p>
        )}

        {!isOpen && (
          <p className="mt-8 text-sm text-gray-500">
            Once a Regional Head approves your request, you will appear in the "Who you'll meet"
            section of the corresponding experience or tour page for travellers.
          </p>
        )}
      </main>
      <Footer />
    </div>
  );
};

// Outer component handles auth check before rendering inner component
const GuideExperienceRequestPage: React.FC = () => {
  const { isAuthenticated, user } = useAuthStore();

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  return <GuideExperienceRequestPageInner />;
};

export default GuideExperienceRequestPage;
