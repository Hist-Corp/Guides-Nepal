import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Check, Star } from 'lucide-react';
import { ExperienceAgency, fetchExperienceAgencies } from '../../services/agenciesApi';
import type { GuideAvailabilityStatus } from '../../utils/guides';
import { GuideAvailabilityNotice } from './GuideAvailabilityNotice';

interface WhoYoullMeetProps {
  /** Public experience id the agencies are read for. */
  experienceId?: number | string | null;
  /** Selected check-in date and optional check-out, used for agency availability. */
  date?: string | null;
  checkout?: string | null;
  /** What the page knows about the selected date; agencies follow the same rule as guides. */
  availabilityStatus: GuideAvailabilityStatus;
  onRetryAvailability?: () => void;
  guideCount: number;
  guideHint?: string;
  selectedAgencyId?: number | null;
  onSelectAgency?: (agency: ExperienceAgency | null) => void;
  /** The page's own guide selection markup. */
  children: ReactNode;
}

/**
 * "Who you'll meet" with a Guide / Agency switch.
 *
 * Guides keep the page's existing cards (passed as children). Agencies are the
 * hosts that staffed this experience; choosing one selects the agency and the
 * page then books through that agency's own guide.
 */
export function WhoYoullMeet({
  experienceId,
  date,
  checkout,
  availabilityStatus,
  onRetryAvailability,
  guideCount,
  guideHint,
  selectedAgencyId,
  onSelectAgency,
  children,
}: WhoYoullMeetProps) {
  const [tab, setTab] = useState<'guides' | 'agencies'>('guides');
  const [agencies, setAgencies] = useState<ExperienceAgency[]>([]);
  const [agenciesLoading, setAgenciesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setAgenciesLoading(true);
    fetchExperienceAgencies(experienceId, { date, checkout }).then((rows) => {
      if (cancelled) return;
      setAgencies(rows);
      setAgenciesLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [experienceId, date, checkout]);

  const selectedAgency = useMemo(
    () => agencies.find((agency) => agency.id === selectedAgencyId) ?? null,
    [agencies, selectedAgencyId]
  );

  // An agency's availability comes from its own calendar, returned per date.
  const isAgencyAvailable = (agency: ExperienceAgency) => agency.available !== false;
  const normalizedStatus =
    availabilityStatus === 'no-date' ? 'verified' : availabilityStatus;
  const agencyStatus: GuideAvailabilityStatus = agenciesLoading
    ? 'checking'
    : normalizedStatus;
  const showAgencies = agencyStatus === 'verified' || agencyStatus === 'unfiltered';

  const choose = (agency: ExperienceAgency) => {
    if (!isAgencyAvailable(agency)) return;
    onSelectAgency?.(selectedAgencyId === agency.id ? null : agency);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Who you'll meet</h2>
          <p className="mt-1 text-sm text-slate-500">
            {tab === 'guides'
              ? guideHint || 'Pick your guide — each one sets their own price.'
              : 'Pick an agency — its own guides will lead the experience.'}
          </p>
        </div>
        <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setTab('guides')}
            aria-pressed={tab === 'guides'}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'guides' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Guides{guideCount ? ` (${guideCount})` : ''}
          </button>
          {agencies.length > 0 && (
            <button
              type="button"
              onClick={() => setTab('agencies')}
              aria-pressed={tab === 'agencies'}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                tab === 'agencies' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Agencies ({agencies.length})
            </button>
          )}
        </div>
      </div>

      {selectedAgency && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
          <span className="font-semibold text-slate-800">
            Booking with {selectedAgency.name}
          </span>
          <button
            type="button"
            onClick={() => onSelectAgency?.(null)}
            className="text-xs font-bold text-primary hover:underline"
          >
            Choose an individual guide instead
          </button>
        </div>
      )}

      {tab === 'guides' ? (
        children
      ) : !showAgencies ? (
        <GuideAvailabilityNotice
          status={agencyStatus}
          onRetry={onRetryAvailability ?? (() => {})}
          noDateMessage="Select Date to see available Agency"
        />
      ) : (
        <div className="flex flex-wrap gap-4">
          {agencies.map((agency) => {
            const isSelected = selectedAgencyId === agency.id;
            const available = isAgencyAvailable(agency);
            return (
              <div
                key={agency.id}
                className={`flex w-56 flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-colors ${
                  isSelected
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : available
                      ? 'border-slate-200 hover:border-slate-400'
                      : 'border-slate-100 bg-slate-50 opacity-70'
                }`}
              >
                <button
                  type="button"
                  disabled={!available}
                  aria-pressed={isSelected}
                  aria-label={`Select agency ${agency.name}`}
                  onClick={() => choose(agency)}
                  className="flex w-full flex-col items-center gap-2"
                >
                  <img
                    src={agency.image || '/images/placeholder.svg'}
                    alt={agency.name}
                    className="h-20 w-20 rounded-2xl border-4 border-white object-cover shadow-md"
                    onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
                  />
                  <div className="font-bold text-gray-900">{agency.name}</div>
                  <div className="text-xs text-gray-500">
                    {agency.city || agency.region || 'Nepal'}
                  </div>
                  <div className="flex items-center gap-1 text-sm text-gray-600">
                    {agency.reviews > 0 ? (
                      <>
                        <Star className="h-3 w-3 fill-current" />
                        {agency.rating.toFixed(2)} ({agency.reviews})
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">No reviews yet</span>
                    )}
                  </div>
                  <div className="flex items-center -space-x-2">
                    {agency.guides.slice(0, 4).map((guide) => (
                      <img
                        key={guide.id}
                        src={guide.image || '/images/placeholder.svg'}
                        alt={guide.name}
                        title={guide.name}
                        className="h-7 w-7 rounded-full border-2 border-white object-cover"
                        onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    {agency.guide_count} guide{agency.guide_count === 1 ? '' : 's'}
                    {agency.guides.length
                      ? ` · ${agency.guides.map((guide) => guide.name).join(', ')}`
                      : ''}
                  </div>
                  {!available && (
                    <span className="text-[11px] font-semibold text-red-600">
                      Agency is not open on this date
                    </span>
                  )}
                </button>
                {isSelected ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary">
                    <Check className="h-3 w-3" /> Selected
                  </span>
                ) : (
                  available && (
                    <button
                      type="button"
                      onClick={() => choose(agency)}
                      className="text-xs font-bold uppercase tracking-wider text-primary hover:underline"
                    >
                      Choose agency
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
