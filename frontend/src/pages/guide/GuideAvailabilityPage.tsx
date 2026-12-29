import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Lock,
  Unlock,
} from 'lucide-react';
import { Header } from '../../components/common/Header';
import { ExperienceSelect } from '../../components/common/ExperienceSelect';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import {
  guideDashboardApi,
  type GuideAvailabilityDay,
  type GuideListing,
  type GuideLockupInfo,
  type GuideLockupRequest,
} from '../../services/guideDashboardApi';
import {
  getCatalogueExperienceIdBySlug,
  getGuideListedExperiences,
} from '../../data/guideListedExperiences';
import hostApi, { type HostExperience } from '../../services/hostApi';
import { formatMonthYear, toDayKey } from '../../utils/date';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);

const emptyDay = (date: string): GuideAvailabilityDay => ({
  date,
  status: 'unavailable',
  bookings: 0,
  remaining: null,
});

/**
 * Guide availability calendar.
 *
 * Availability is opt-in: every date starts closed, and only dates the guide
 * opens here become bookable on the public experience pages. Clicking a date
 * stages a change locally (shift-click stages the range from the last click) —
 * nothing is saved until the guide presses Confirm, which sends the staged
 * opens and closes in one pass and then reloads the month. Closing a date that
 * still holds a booking is refused by the API with the reason, surfaced inline.
 *
 * The calendar is scoped to one listing experience at a time (its id lives in
 * the URL); the dates opened here are only bookable for that experience.
 */
const GuideAvailabilityPage: React.FC = () => {
  const { accessToken, isAuthenticated, user } = useAuthStore();
  const isHost = user?.role === 'host';
  const navigate = useNavigate();
  const { experienceId: routeExperienceId } = useParams<{ experienceId: string }>();
  const selectedExperienceId = Number(routeExperienceId) || 0;
  const [listings, setListings] = useState<GuideListing[]>([]);
  const [hostExperiences, setHostExperiences] = useState<HostExperience[]>([]);
  const [anchor, setAnchor] = useState(() => startOfMonth(new Date()));
  const [days, setDays] = useState<Record<string, GuideAvailabilityDay>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastClicked, setLastClicked] = useState<string | null>(null);
  // Slots and price are the guide's offer, set before opening dates.
  const [slots, setSlots] = useState(10);
  const [price, setPrice] = useState('');
  // Dates clicked here are only staged; the confirm button writes them.
  const [pending, setPending] = useState<Record<string, 'available' | 'unavailable'>>({});
  // Lockup period for the selected experience, plus the guide's own
  // exception requests (submitted for Content Manager review).
  const [lockupInfo, setLockupInfo] = useState<GuideLockupInfo | null>(null);
  const [lockupRequests, setLockupRequests] = useState<GuideLockupRequest[]>([]);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestStart, setRequestStart] = useState('');
  const [requestEnd, setRequestEnd] = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [requestError, setRequestError] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);

  // Legacy assigned catalogue ids collide with city catalogue ids; resolve
  // them by slug and drop the ones with no city catalogue page.
  const listingExperienceId = (listing: GuideListing): number | null => {
    const legacyCatalogue =
      listing.source === 'assigned' &&
      typeof listing.experience_id === 'number' &&
      listing.experience_id < 100_000;
    if (legacyCatalogue) {
      return getCatalogueExperienceIdBySlug(listing.public_slug) ?? null;
    }
    return listing.experience_id ?? 200_000 + listing.id;
  };
  const availableListings = listings.flatMap((listing) => {
    const id = listingExperienceId(listing);
    return id === null ? [] : [{ listing, id }];
  });
  // Owned listings are addressed publicly as 200000 + row id; assignments
  // already carry the experience id they point at.
  const listingSlugs = new Set(
    listings.map((listing) => listing.public_slug).filter((slug): slug is string => Boolean(slug))
  );
  // City catalogue pages list their guides in static data, so those
  // experiences are not in the API response and are read here instead.
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ');
  const catalogueExperiences =
    user?.role === 'guide'
      ? getGuideListedExperiences([user?.firstName, fullName])
          .filter((experience) => !listingSlugs.has(experience.slug))
          .map((experience) => ({
            id: experience.id,
            label: `${experience.title} · ${experience.city}`,
          }))
      : [];
  // Agency experiences are the ones the agency owns or is assigned to.
  // Host experiences use the public id (100000 + row id), matching the id
  // travellers book against.
  const scopedHostExperiences = hostExperiences.filter((experience) => {
    if (experience.is_participant === false) return false;
    const agencyId = user?.id;
    if (agencyId === undefined || agencyId === null) return false;
    const participants = [
      ...(experience.participant_host_ids ?? []),
      ...(experience.host_id !== undefined && experience.host_id !== null
        ? [experience.host_id]
        : []),
    ];
    return participants.includes(agencyId);
  });
  const hostExperienceOptions = isHost
    ? scopedHostExperiences.map((experience) => ({
        id: 100000 + experience.id,
        label: `${experience.title} · ${experience.city}`,
      }))
    : [];
  const experiences = [
    ...availableListings.map(({ listing, id }) => ({
      id,
      label: `${listing.title} · ${listing.city}`,
    })),
    ...catalogueExperiences,
    ...hostExperienceOptions,
  ].filter(
    (experience, index, all) => all.findIndex((item) => item.id === experience.id) === index
  );
  const selectedExperience = experiences.find((item) => item.id === selectedExperienceId);
  // The guide's own offer for the selected experience pre-fills the form; any
  // experience can still be opened at whatever slots and price they choose.
  const selectedListing = availableListings.find(({ id }) => id === selectedExperienceId)?.listing;
  const selectedHostExperience = scopedHostExperiences.find(
    (experience) => 100000 + experience.id === selectedExperienceId
  );
  const priceValue = Number(price);

  const monthStart = toDayKey(startOfMonth(anchor));
  const monthEnd = toDayKey(endOfMonth(anchor));
  const today = toDayKey(new Date());

  const load = useCallback(
    async (start: string, end: string, quiet = false) => {
      if (!accessToken) return;
      if (!quiet) setLoading(true);
      setError('');
      try {
        const data = isHost
          ? await hostApi.getAvailability(
              accessToken,
              start,
              end,
              selectedExperienceId || undefined
            )
          : await guideDashboardApi.getAvailability(
              accessToken,
              start,
              end,
              selectedExperienceId || undefined
            );
        const map: Record<string, GuideAvailabilityDay> = {};
        data.days.forEach((day) => {
          map[day.date] = day;
        });
        setDays(map);
        setLockupInfo(data.lockup ?? null);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load your calendar.');
      } finally {
        setLoading(false);
      }
    },
    [accessToken, selectedExperienceId, isHost]
  );

  useEffect(() => {
    if (accessToken && (user?.role === 'guide' || user?.role === 'host')) {
      void load(monthStart, monthEnd);
    }
  }, [accessToken, user?.role, monthStart, monthEnd, load]);

  // Staged dates belong to the view they were picked in.
  useEffect(() => {
    setPending({});
  }, [selectedExperienceId, monthStart]);

  // Each experience has its own natural defaults: its guest limit and price.
  useEffect(() => {
    setSlots(selectedListing?.max_guests ?? 10);
    const hostPrice = selectedHostExperience?.price;
    setPrice(
      selectedListing
        ? String(selectedListing.price)
        : hostPrice !== undefined
          ? String(hostPrice)
          : ''
    );
  }, [
    selectedExperienceId,
    selectedListing?.id,
    selectedListing?.max_guests,
    selectedListing?.price,
    selectedHostExperience?.id,
    selectedHostExperience?.price,
  ]);

  const loadLockupRequests = useCallback(async () => {
    if (!accessToken || user?.role !== 'guide') return;
    try {
      setLockupRequests(await guideDashboardApi.listLockupRequests(accessToken));
    } catch {
      setLockupRequests([]);
    }
  }, [accessToken, user?.role]);

  useEffect(() => {
    if (!accessToken || user?.role !== 'guide') return;
    guideDashboardApi
      .listListings(accessToken)
      .then(setListings)
      .catch(() => setListings([]));
  }, [accessToken, user?.role]);

  useEffect(() => {
    if (!accessToken || user?.role !== 'host') return;
    hostApi
      .getExperiences(accessToken)
      .then((rows) => setHostExperiences(Array.isArray(rows) ? rows : []))
      .catch(() => setHostExperiences([]));
  }, [accessToken, user?.role]);

  useEffect(() => {
    void loadLockupRequests();
  }, [loadLockupRequests, selectedExperienceId]);

  const openRequestModal = (date?: string) => {
    const windowStart = lockupInfo?.window_start || today;
    const windowEnd = lockupInfo?.window_end || today;
    const preferred = date && date >= windowStart && date <= windowEnd ? date : windowStart;
    setRequestStart(preferred);
    setRequestEnd(preferred);
    setRequestReason('');
    setRequestError('');
    setRequestOpen(true);
  };

  const submitLockupRequest = async () => {
    if (!accessToken || !selectedExperienceId) {
      setRequestError('Pick a listing experience first.');
      return;
    }
    if (!requestStart || !requestEnd) {
      setRequestError('Choose the first and last date to request.');
      return;
    }
    if (requestEnd < requestStart) {
      setRequestError('The last date must be on or after the first date.');
      return;
    }
    if (requestReason.trim().length < 10) {
      setRequestError('Write a formal reason of at least 10 characters.');
      return;
    }
    setRequestBusy(true);
    setRequestError('');
    try {
      await guideDashboardApi.createLockupRequest(accessToken, {
        experience_id: selectedExperienceId,
        interval_start: requestStart,
        interval_end: requestEnd,
        reason: requestReason.trim(),
      });
      setRequestOpen(false);
      setRequestReason('');
      setError('');
      setNotice('Lockup exception request submitted. A Content Manager will review it.');
      await loadLockupRequests();
    } catch (submitError) {
      setRequestError(
        submitError instanceof Error ? submitError.message : 'Unable to submit the request.'
      );
    } finally {
      setRequestBusy(false);
    }
  };

  const cancelLockupRequest = async (requestId: number) => {
    if (!accessToken) return;
    try {
      await guideDashboardApi.cancelLockupRequest(accessToken, requestId);
      setNotice('Lockup exception request cancelled.');
      await loadLockupRequests();
    } catch (cancelError) {
      setError(
        cancelError instanceof Error ? cancelError.message : 'Unable to cancel the request.'
      );
    }
  };

  const confirmPending = async () => {
    const entries = Object.entries(pending);
    if (!accessToken || entries.length === 0) return;
    const toOpen = entries.filter(([, status]) => status === 'available').map(([date]) => date);
    const toClose = entries.filter(([, status]) => status === 'unavailable').map(([date]) => date);
    if (toOpen.length > 0 && (!Number.isFinite(priceValue) || priceValue <= 0)) {
      setError('Set a price per person greater than 0 before opening dates.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const save = (
      dates: string[],
      status: 'available' | 'unavailable',
      maxSlots?: number,
      pricePerPerson?: number
    ) =>
      isHost
        ? hostApi.setAvailability(
            accessToken,
            dates,
            status,
            selectedExperienceId || undefined,
            maxSlots,
            pricePerPerson
          )
        : guideDashboardApi.setAvailability(
            accessToken,
            dates,
            status,
            selectedExperienceId || undefined,
            maxSlots,
            pricePerPerson
          );
    try {
      const messages: string[] = [];
      if (toOpen.length > 0) {
        const result = await save(toOpen, 'available', slots, priceValue);
        messages.push(
          `${result.dates.length} date${result.dates.length === 1 ? '' : 's'} opened with ${slots} slot${slots === 1 ? '' : 's'} at ${priceValue.toFixed(2)} per person.`
        );
      }
      if (toClose.length > 0) {
        const result = await save(toClose, 'unavailable');
        messages.push(`${result.dates.length} date${result.dates.length === 1 ? '' : 's'} closed.`);
      }
      setPending({});
      setNotice(messages.join(' '));
      await load(monthStart, monthEnd, true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save availability.');
    } finally {
      setSaving(false);
    }
  };

  const stageAll = (dates: string[], status: 'available' | 'unavailable') =>
    setPending((current) => {
      const next = { ...current };
      dates.forEach((date) => {
        next[date] = status;
      });
      return next;
    });

  const toggle = (day: GuideAvailabilityDay, shiftKey: boolean) => {
    if (saving) return;
    if (day.date < today) {
      setError('Past dates cannot be changed.');
      return;
    }
    if (day.locked) {
      setError(
        'This date is inside a lockup period. Submit an exception request for the Content Manager to open it.'
      );
      openRequestModal(day.date);
      return;
    }
    const target: 'available' | 'unavailable' =
      (pending[day.date] ?? day.status) === 'available' ? 'unavailable' : 'available';
    let dates = [day.date];
    if (shiftKey && lastClicked && lastClicked !== day.date) {
      const [from, to] = [lastClicked, day.date].sort();
      const inRange = Object.values(days).filter(
        (entry) => entry.date >= from && entry.date <= to && entry.date >= today
      );
      // Closing a date with bookings is refused by the API; leaving those out
      // keeps the rest of the range from failing with them.
      dates = inRange
        .filter((entry) => (pending[entry.date] ?? entry.status) !== target)
        .filter((entry) => target === 'unavailable' || !entry.locked)
        .filter((entry) => target === 'available' || entry.bookings === 0)
        .map((entry) => entry.date);
      if (dates.length === 0) {
        setError(
          target === 'available'
            ? 'Those dates are locked or already booked. Request a lockup exception to open locked dates.'
            : 'Those dates still have active bookings. Cancel them before closing the dates.'
        );
        return;
      }
    }
    setLastClicked(day.date);
    setError('');
    // Clicking a staged date again cancels that particular change.
    setPending((current) => {
      const next = { ...current };
      dates.forEach((date) => {
        if (current[date] === target) delete next[date];
        else next[date] = target;
      });
      return next;
    });
  };

  const openRemaining = () => {
    const dates = Object.values(days)
      .filter((day) => day.date >= today && day.status === 'unavailable' && !day.locked)
      .map((day) => day.date);
    stageAll(dates, 'available');
  };

  const closeOpenDays = () => {
    const dates = Object.values(days)
      .filter((day) => day.date >= today && day.status === 'available' && day.bookings === 0)
      .map((day) => day.date);
    stageAll(dates, 'unavailable');
  };

  const openWeekends = () => {
    const dates = Object.values(days)
      .filter((day) => {
        if (day.date < today || day.status !== 'unavailable' || day.locked) return false;
        const d = new Date(day.date + 'T00:00:00').getDay();
        return d === 0 || d === 6;
      })
      .map((day) => day.date);
    stageAll(dates, 'available');
  };

  const openWeekdays = () => {
    const dates = Object.values(days)
      .filter((day) => {
        if (day.date < today || day.status !== 'unavailable' || day.locked) return false;
        const d = new Date(day.date + 'T00:00:00').getDay();
        return d >= 1 && d <= 5;
      })
      .map((day) => day.date);
    stageAll(dates, 'available');
  };

  const cells = useMemo(() => {
    const offset = startOfMonth(anchor).getDay();
    const total = endOfMonth(anchor).getDate();
    const out: (GuideAvailabilityDay | null)[] = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= total; day += 1) {
      const key = toDayKey(new Date(anchor.getFullYear(), anchor.getMonth(), day));
      out.push(days[key] ?? emptyDay(key));
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [anchor, days]);

  const stats = useMemo(() => {
    const counts = { available: 0, unavailable: 0, booked: 0, locked: 0 };
    Object.values(days).forEach((day) => {
      if (day.date < today) return;
      if (day.locked) {
        counts.locked += 1;
        return;
      }
      counts[day.status] += 1;
    });
    return counts;
  }, [days, today]);

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide' && user?.role !== 'host') return <Navigate to="/bookings" replace />;

  const isCurrentMonth =
    anchor.getFullYear() === new Date().getFullYear() &&
    anchor.getMonth() === new Date().getMonth();

  const shiftMonth = (delta: number) =>
    setAnchor((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  const cellClass = (day: GuideAvailabilityDay, status: string, isPending: boolean) => {
    if (day.date < today) return 'border-gray-100 bg-gray-50 text-gray-300 cursor-not-allowed';
    if (day.locked) return 'border-rose-200 bg-rose-50 text-rose-800 hover:border-rose-400';
    const base =
      status === 'available'
        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-400'
        : status === 'booked'
          ? 'border-amber-300 bg-amber-50 text-amber-900 cursor-not-allowed'
          : 'border-gray-200 bg-white text-gray-500 hover:border-[#213448] hover:text-[#213448]';
    return isPending ? `${base} ring-2 ring-[#213448] ring-offset-1` : base;
  };

  const pendingCount = Object.keys(pending).length;

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <div className="mx-auto flex w-full max-w-5xl items-center gap-4 px-4 pt-6">
        <Link
          to={isHost ? '/agency/dashboard' : '/guide/dashboard'}
          className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition-all hover:border-[#213448] hover:text-[#213448]"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-grow px-4 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold text-gray-900">
              <CalendarDays className="h-7 w-7" />{' '}
              {isHost ? 'Agency availability calendar' : 'Availability calendar'}
            </h1>
            <p className="mt-2 max-w-2xl text-gray-600">
              Travellers can only book dates you open here. Every new date stays closed until you
              mark it available, and a date is locked once its bookings fill your capacity.
            </p>
          </div>
          <Link
            to={isHost ? '/agency/bookings' : '/guide/bookings'}
            className="rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-bold text-gray-800 hover:bg-gray-100"
          >
            Booking requests
          </Link>
        </div>

        <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="mt-1 text-xs text-gray-500">
            Pick the experience first — the dates you open below are bookable for that experience
            only.
          </p>
          <div className="relative w-full group max-w-xl">
            <ExperienceSelect
              value={routeExperienceId ?? ''}
              options={experiences.map((experience) => ({
                id: experience.id,
                label: experience.label,
              }))}
              onChange={(id) =>
                navigate(
                  id
                    ? `${isHost ? '/agency/availability' : '/guide/availability'}/${id}`
                    : isHost
                      ? '/agency/availability'
                      : '/guide/availability'
                )
              }
              label={isHost ? 'Agency experience' : 'Listing experience'}
              placeholder="All experiences (shared dates)"
            />
          </div>
          {experiences.length === 0 && (
            <p className="mt-2 text-xs text-gray-500">
              {isHost
                ? 'You have no listed or assigned experiences yet.'
                : 'You have no listing experiences yet.'}
            </p>
          )}
        </div>

        {!isHost &&
          selectedExperienceId > 0 &&
          ((lockupInfo && lockupInfo.is_active && lockupInfo.lockup_days > 0) ||
            lockupRequests.some((item) => item.experience_id === selectedExperienceId)) && (
            <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-sm font-bold text-rose-800">
                    <Lock className="h-4 w-4" /> Lockup period
                  </p>
                  {lockupInfo && lockupInfo.is_active && lockupInfo.lockup_days > 0 ? (
                    <p className="mt-1 max-w-2xl text-xs text-rose-700">
                      A {lockupInfo.lockup_days}-day lockup applies to this experience. Guides
                      cannot open dates inside the locked window
                      {lockupInfo.window_start && lockupInfo.window_end
                        ? ` (${lockupInfo.window_start} to ${lockupInfo.window_end})`
                        : ''}
                      . Click a locked date, or the button, to request an exception with a formal
                      reason.
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-rose-700">
                      Your exception requests for this experience.
                    </p>
                  )}
                </div>
                {lockupInfo && lockupInfo.is_active && lockupInfo.lockup_days > 0 && (
                  <button
                    type="button"
                    onClick={() => openRequestModal()}
                    className="rounded-full bg-rose-700 px-4 py-2 text-sm font-bold text-white hover:bg-rose-800"
                  >
                    Request exception
                  </button>
                )}
              </div>
              {lockupRequests.filter((item) => item.experience_id === selectedExperienceId).length >
                0 && (
                <div className="mt-3 space-y-2">
                  {lockupRequests
                    .filter((item) => item.experience_id === selectedExperienceId)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-rose-200 bg-white p-3 text-xs text-gray-700"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-gray-900">
                            {item.interval_start} to {item.interval_end}
                          </span>
                          <span className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                item.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : item.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : item.status === 'rejected'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-gray-200 text-gray-600'
                              }`}
                            >
                              {item.status}
                            </span>
                            {item.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void cancelLockupRequest(item.id)}
                                className="rounded-full border border-gray-300 px-2 py-0.5 font-semibold text-gray-600 hover:bg-gray-50"
                              >
                                Cancel
                              </button>
                            )}
                          </span>
                        </div>
                        <p className="mt-1">
                          <span className="font-semibold">Reason:</span> {item.reason}
                        </p>
                        {item.approved_start && item.approved_end && (
                          <p className="mt-1 text-emerald-700">
                            <span className="font-semibold">Opened:</span> {item.approved_start} to{' '}
                            {item.approved_end}
                          </p>
                        )}
                        {item.decision_notes && (
                          <p className="mt-1 text-gray-600">
                            <span className="font-semibold">Manager note:</span>{' '}
                            {item.decision_notes}
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

        <div className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-bold text-gray-900">What travellers get</h2>
          <p className="mt-1 text-xs text-gray-500">
            Set these before opening dates: every date you open takes this many guests and is sold
            at this price per person. Bookings on the date use both.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label
              htmlFor="availability-slots"
              className="block text-sm font-semibold text-gray-800"
            >
              Slots per date
              <input
                id="availability-slots"
                type="number"
                min={1}
                max={100}
                value={slots}
                onChange={(event) => setSlots(Math.max(1, Number(event.target.value) || 1))}
                className="mt-2 w-full rounded-xl border border-gray-300 p-2.5 text-sm font-semibold text-gray-800 focus:border-[#213448] focus:outline-none"
              />
              <span className="mt-1 block text-xs font-normal text-gray-500">
                Guests you can take on each opened date. Bookings beyond this are refused.
              </span>
            </label>
            <label
              htmlFor="availability-price"
              className="block text-sm font-semibold text-gray-800"
            >
              Price per person (USD)
              <input
                id="availability-price"
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className="mt-2 w-full rounded-xl border border-gray-300 p-2.5 text-sm font-semibold text-gray-800 focus:border-[#213448] focus:outline-none"
              />
              <span className="mt-1 block text-xs font-normal text-gray-500">
                {selectedListing || selectedHostExperience
                  ? 'Pre-filled from this experience’s price. Change it to sell these dates for more or less.'
                  : 'The price travellers pay per person on the dates you open.'}
              </span>
            </label>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              disabled={isCurrentMonth}
              aria-label="Previous month"
              className="rounded-xl border border-gray-200 p-2 text-gray-600 hover:border-[#213448] hover:text-[#213448] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="min-w-44 text-center text-lg font-bold text-gray-900">
              {formatMonthYear(anchor)}
            </p>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded-xl border border-gray-200 p-2 text-gray-600 hover:border-[#213448] hover:text-[#213448]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              type="button"
              onClick={() => void confirmPending()}
              disabled={saving || pendingCount === 0}
              className="inline-flex items-center gap-2 rounded-full bg-[#213448] px-4 py-2 font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> Confirm changes
              {pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
            <button
              type="button"
              onClick={openRemaining}
              disabled={saving || stats.unavailable === 0}
              className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" /> Open all remaining dates
            </button>
            <button
              type="button"
              onClick={closeOpenDays}
              disabled={saving || stats.available === 0}
              className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" /> Close open dates
            </button>
            <button
              type="button"
              onClick={openWeekends}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" /> Open weekends
            </button>
            <button
              type="button"
              onClick={openWeekdays}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" /> Open weekdays
            </button>
            {saving && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        {notice && !error && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          >
            {notice}
          </p>
        )}

        <section className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <p className="mb-3 text-sm font-bold text-gray-800">
            {selectedExperience ? selectedExperience.label : 'Shared dates (all experiences)'}
          </p>
          {loading ? (
            <p className="flex items-center gap-2 py-16 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading your calendar…
            </p>
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold uppercase tracking-wide text-gray-400">
                {WEEKDAYS.map((label) => (
                  <div key={label} className="py-2">
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {cells.map((day, index) => {
                  if (!day) return <div key={`pad-${index}`} className="min-h-24 rounded-xl" />;
                  const isPast = day.date < today;
                  const pendingStatus = pending[day.date];
                  const status = pendingStatus ?? day.status;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={(event) => toggle(day, event.shiftKey)}
                      disabled={isPast || saving}
                      aria-pressed={status === 'available'}
                      aria-label={`${day.date}: ${day.locked ? 'locked by lockup period' : status}${day.bookings ? `, ${day.bookings} booking(s)` : ''}${pendingStatus ? ' (not saved yet)' : ''}`}
                      className={`flex min-h-24 flex-col items-start gap-1 rounded-xl border p-2 text-left transition-colors ${cellClass(day, status, Boolean(pendingStatus))}`}
                    >
                      <span className="text-sm font-bold">{Number(day.date.slice(-2))}</span>
                      {day.locked && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      )}
                      {!day.locked && status === 'available' && (
                        <span className="text-[11px] font-semibold">
                          {day.bookings > 0 && day.remaining !== null && day.remaining > 0
                            ? `Open · ${day.remaining} left`
                            : day.max_slots != null
                              ? `Open · ${day.max_slots} slot${day.max_slots === 1 ? '' : 's'}`
                              : 'Open'}
                        </span>
                      )}
                      {!day.locked && status === 'booked' && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold">
                          <Lock className="h-3 w-3" /> Booked
                        </span>
                      )}
                      {!day.locked && status === 'unavailable' && !isPast && (
                        <span className="text-[11px] text-gray-400">Closed</span>
                      )}
                      {day.locked && (
                        <span className="text-[10px] text-rose-600">Click to request</span>
                      )}
                      {pendingStatus && (
                        <span className="text-[10px] font-bold uppercase tracking-wide text-[#213448]">
                          Unsaved
                        </span>
                      )}
                      {day.bookings > 0 && (
                        <span className="mt-auto text-[11px] text-gray-500">
                          {day.bookings} booking{day.bookings === 1 ? '' : 's'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-sm text-gray-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full border border-emerald-300 bg-emerald-50" />{' '}
              Available ({stats.available})
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full border border-amber-300 bg-amber-50" /> Booked (
              {stats.booked})
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full border border-gray-300 bg-white" /> Unavailable
              ({stats.unavailable})
            </span>
            {stats.locked > 0 && (
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full border border-rose-300 bg-rose-50" /> Locked
                by lockup ({stats.locked})
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-2 text-xs text-gray-500">
            <Info className="h-4 w-4" /> Tip: click dates to stage changes, then press Confirm.
            Shift-click a second date to stage the range.
          </span>
        </div>
      </main>
      {requestOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setRequestOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-gray-100 bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                  <Lock className="h-4 w-4" /> Request lockup exception
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Choose the dates inside the locked window and give a formal reason. A Content
                  Manager will approve or deny the request.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRequestOpen(false)}
                className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-gray-800">
                  From
                  <input
                    type="date"
                    value={requestStart}
                    min={lockupInfo?.window_start || today}
                    max={lockupInfo?.window_end || undefined}
                    onChange={(event) => setRequestStart(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm text-gray-800 focus:border-[#213448] focus:outline-none"
                  />
                </label>
                <label className="block text-sm font-semibold text-gray-800">
                  To
                  <input
                    type="date"
                    value={requestEnd}
                    min={lockupInfo?.window_start || today}
                    max={lockupInfo?.window_end || undefined}
                    onChange={(event) => setRequestEnd(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm text-gray-800 focus:border-[#213448] focus:outline-none"
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold text-gray-800">
                Formal reason (required)
                <textarea
                  rows={4}
                  value={requestReason}
                  onChange={(event) => setRequestReason(event.target.value)}
                  placeholder="Explain why these locked dates must be opened. At least 10 characters."
                  className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm text-gray-800 focus:border-[#213448] focus:outline-none"
                />
              </label>
              {requestError && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {requestError}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRequestOpen(false)}
                  disabled={requestBusy}
                  className="rounded-full border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void submitLockupRequest()}
                  disabled={requestBusy}
                  className="rounded-full bg-[#213448] px-4 py-2 text-sm font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-50"
                >
                  {requestBusy ? 'Submitting…' : 'Submit request'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default GuideAvailabilityPage;
