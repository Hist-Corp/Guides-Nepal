import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import guidesApi, { type GuideAvailabilityDay } from '../../services/guidesApi';
import { formatMonthYear, toDayKey } from '../../utils/date';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type DayState = 'past' | 'available' | 'limited' | 'booked' | 'unavailable';

const DAY_STYLE: Record<DayState, string> = {
  past: 'border-transparent bg-gray-50/70 text-gray-300',
  available: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  limited: 'border-amber-300 bg-amber-50 text-amber-900',
  booked: 'border-rose-200 bg-rose-50 text-rose-900',
  unavailable: 'border-gray-100 bg-gray-50 text-gray-400',
};

const STATE_LABEL: Record<DayState, string> = {
  past: '',
  available: 'Available',
  limited: 'Limited',
  booked: 'Booked',
  unavailable: '',
};

const LEGEND: { label: string; swatch: string }[] = [
  { label: 'Available', swatch: 'border-emerald-300 bg-emerald-100' },
  { label: 'Limited availability', swatch: 'border-amber-300 bg-amber-100' },
  { label: 'Booked', swatch: 'border-rose-300 bg-rose-100' },
  { label: 'Unavailable', swatch: 'border-gray-300 bg-gray-100' },
];

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);

const dayState = (
  day: GuideAvailabilityDay | undefined,
  date: string,
  todayKey: string,
): DayState => {
  if (date < todayKey) return 'past';
  if (!day) return 'unavailable';
  if (
    day.status === 'available' ||
    day.status === 'limited' ||
    day.status === 'booked'
  ) {
    return day.status;
  }
  return 'unavailable';
};

interface GuideAvailabilityCalendarProps {
  guideId: number | null;
  /** Offer ids shown on this profile; keeps the calendar in step with them. */
  experienceIds?: number[];
  isPreview?: boolean;
  selectedDate?: string | null;
  onSelectDate?: (date: string) => void;
  onMonthChange?: () => void;
}

/** Public month calendar driven by the guide's real booking availability. */
const GuideAvailabilityCalendar: React.FC<GuideAvailabilityCalendarProps> = ({
  guideId,
  experienceIds,
  isPreview = false,
  selectedDate = null,
  onSelectDate,
  onMonthChange,
}) => {
  const today = useMemo(() => new Date(), []);
  const [anchor, setAnchor] = useState(() => startOfMonth(new Date()));
  const [days, setDays] = useState<Record<string, GuideAvailabilityDay>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // A profile restored from the browser back-forward cache must fetch fresh
  // availability instead of showing the snapshot from the earlier visit.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setReloadKey((key) => key + 1);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const experienceIdsKey = (experienceIds ?? []).join(',');
  const year = anchor.getFullYear();
  const month = anchor.getMonth() + 1;
  const todayKey = toDayKey(today);
  const atCurrentMonth = anchor.getTime() <= startOfMonth(today).getTime();

  // One query per guide + month. Changing month clears the old grid at once,
  // so stale days never flash as unavailable before the new response arrives.
  useEffect(() => {
    if (!guideId) return;
    let cancelled = false;
    setDays({});
    setLoading(true);
    setError('');
    guidesApi
      .getGuideAvailability(guideId, year, month, experienceIds)
      .then((data) => {
        if (cancelled) return;
        const map: Record<string, GuideAvailabilityDay> = {};
        (data.days ?? []).forEach((day) => {
          map[day.date] = day;
        });
        setDays(map);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load availability right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, year, month, experienceIdsKey, reloadKey]);

  const cells = useMemo(() => {
    const first = new Date(year, month - 1, 1);
    // Monday-first week, like the reference guide calendar.
    const offset = (first.getDay() + 6) % 7;
    const total = new Date(year, month, 0).getDate();
    const out: (string | null)[] = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= total; day += 1) {
      out.push(toDayKey(new Date(year, month - 1, day)));
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [year, month]);

  if (!guideId) return null;

  const shiftMonth = (delta: number) => {
    setDays({});
    setLoading(true);
    setError('');
    onMonthChange?.();
    setAnchor((current) => {
      const next = new Date(current.getFullYear(), current.getMonth() + delta, 1);
      return delta < 0 && next.getTime() < startOfMonth(today).getTime()
        ? startOfMonth(today)
        : next;
    });
  };

  const openDays = Object.values(days).filter(
    (day) =>
      day.date >= todayKey &&
      (day.status === 'available' || day.status === 'limited'),
  ).length;

  return (
    <section aria-labelledby="guide-calendar-heading">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h2 id="guide-calendar-heading" className="text-2xl font-bold text-[#213448]">
          Availability Calendar
        </h2>
        <span className="text-xs font-medium text-gray-500">
          Updated from the guide&apos;s calendar
        </span>
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            disabled={atCurrentMonth}
            aria-label="Previous month"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h3 aria-live="polite" className="text-lg font-bold text-gray-900">
            {formatMonthYear(anchor)}
          </h3>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-red-100 bg-red-50/50 p-6 text-center text-sm text-red-700"
          >
            <p className="font-bold">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="rounded-full border border-red-200 bg-white px-4 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="mt-3 px-1 sm:px-2">
            <div
              className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-gray-500 sm:text-sm"
              aria-hidden="true"
            >
              {WEEKDAYS.map((weekday) => (
                <span key={weekday} className="py-2">
                  {weekday}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {cells.map((key, index) => {
                if (!key) {
                  return (
                    <div
                      key={`pad-${index}`}
                      className="min-h-[64px] rounded-lg border border-transparent bg-gray-50/40 sm:min-h-[80px]"
                    />
                  );
                }
                if (loading) {
                  return (
                    <div
                      key={key}
                      className="min-h-[64px] animate-pulse rounded-lg border border-gray-100 bg-gray-50 sm:min-h-[80px]"
                    />
                  );
                }
                const state = dayState(days[key], key, todayKey);
                const label = STATE_LABEL[state];
                const selectable = state === 'available' || state === 'limited';
                const selected = selectedDate === key;
                const cellClass = `flex min-h-[64px] w-full flex-col items-start justify-between rounded-lg border p-1.5 text-left sm:min-h-[80px] sm:p-2 ${
                  DAY_STYLE[state]
                }${selectable ? ' cursor-pointer hover:brightness-95' : ''}${
                  selected ? ' ring-2 ring-[#213448] ring-offset-1' : ''
                }`;
                const body = (
                  <>
                    <span className="sr-only">
                      {key}
                      {label ? `, ${label}` : ''}
                    </span>
                    <span className="text-xs font-semibold sm:text-sm">
                      {Number(key.slice(8, 10))}
                    </span>
                    {label && (
                      <span className="text-[9px] font-bold uppercase leading-none tracking-wide sm:text-[10px]">
                        {label}
                      </span>
                    )}
                  </>
                );

                if (selectable && onSelectDate) {
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onSelectDate(key)}
                      aria-pressed={selected}
                      aria-label={`${key}, ${label}. Show offers for this date.`}
                      title={`${key}: ${label}`}
                      className={cellClass}
                    >
                      {body}
                    </button>
                  );
                }
                return (
                  <div key={key} title={label ? `${key}: ${label}` : key} className={cellClass}>
                    {body}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!error && !loading && openDays === 0 && (
          <p className="mt-4 text-xs text-gray-500">
            No open dates in {formatMonthYear(anchor)}. Try the next month or contact the guide.
          </p>
        )}

        {!error && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-gray-600">
            {LEGEND.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span className={`h-3 w-3 rounded border ${item.swatch}`} />
                {item.label}
              </span>
            ))}
          </div>
        )}

        <p className="mt-4 text-xs text-gray-500">
          Click an available date to see the offers open that day and their date prices below.
        </p>
        {isPreview && (
          <p className="mt-2 text-xs text-amber-800">
            Dates come from your availability calendar.{' '}
            <Link
              to="/guide/availability"
              target="_blank"
              rel="noreferrer"
              className="font-bold underline"
            >
              Manage availability
            </Link>
          </p>
        )}
      </div>
    </section>
  );
};

export default GuideAvailabilityCalendar;
