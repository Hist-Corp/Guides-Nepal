import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Check, MapPin, Phone, ShieldCheck, Star, UserRound, X } from 'lucide-react';
import {
  ExperienceAgency,
  fetchAgencyProfile,
  fetchExperienceAgencies,
} from '../../services/agenciesApi';

interface WhoYoullMeetProps {
  /** Public experience id the agencies are read for. */
  experienceId?: number | string | null;
  /** Catalog guide ids the server confirmed for the selected dates. */
  availableGuideIds?: Set<string> | null;
  /** Selected dates and guide availability status (kept for page callers). */
  date?: string;
  checkout?: string;
  availabilityStatus?: string;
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
  availableGuideIds,
  guideCount,
  guideHint,
  selectedAgencyId,
  onSelectAgency,
  children,
}: WhoYoullMeetProps) {
  const [tab, setTab] = useState<'guides' | 'agencies'>('guides');
  const [agencies, setAgencies] = useState<ExperienceAgency[]>([]);
  const [profileAgency, setProfileAgency] = useState<ExperienceAgency | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setAgencies([]);
    fetchExperienceAgencies(experienceId).then((rows) => {
      if (!cancelled) setAgencies(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [experienceId]);

  const openAgencyProfile = async (agency: ExperienceAgency) => {
    setProfileAgency(agency);
    setProfileError('');
    setProfileLoading(true);
    const fresh = await fetchAgencyProfile(agency.id, experienceId);
    if (fresh) {
      setProfileAgency(fresh);
      setAgencies((current) =>
        current.map((item) =>
          item.id === fresh.id ? { ...item, ...fresh, available: item.available } : item
        )
      );
    } else {
      setProfileError('Could not load the latest agency profile.');
    }
    setProfileLoading(false);
  };

  const selectedAgency = useMemo(
    () => agencies.find((agency) => agency.id === selectedAgencyId) ?? null,
    [agencies, selectedAgencyId]
  );

  const isAgencyAvailable = (agency: ExperienceAgency) =>
    !availableGuideIds ||
    agency.guide_ids.some((id) => availableGuideIds.has(String(id)));

  const choose = (agency: ExperienceAgency) => {
    if (!isAgencyAvailable(agency)) return;
    onSelectAgency?.(selectedAgencyId === agency.id ? null : agency);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5 max-w-[70%]">
          <UserRound className="h-5 w-5 text-slate-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Who you'll meet</h2>
            <p className="mt-0.5 text-sm text-slate-500 leading-relaxed">
              {tab === 'guides'
                ? guideHint || 'Pick your guide — each one sets their own price.'
                : 'Pick an agency — its own guides will lead the experience.'}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('guides')}
            aria-pressed={tab === 'guides'}
            className={`rounded-lg px-5 py-1.5 text-sm font-semibold transition-colors ${
              tab === 'guides' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Guides{guideCount ? ` (${guideCount})` : ''}
          </button>
          {agencies.length > 0 ? (
            <button
              type="button"
              onClick={() => setTab('agencies')}
              aria-pressed={tab === 'agencies'}
              className={`rounded-lg px-5 py-1.5 text-sm font-semibold transition-colors ${
                tab === 'agencies' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Agencies ({agencies.length})
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="rounded-lg px-5 py-1.5 text-sm font-semibold text-slate-400"
            >
              Agencies (0)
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
      ) : agencies.length > 0 ? (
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
                      No guide open on this date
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
                <button
                  type="button"
                  onClick={() => void openAgencyProfile(agency)}
                  aria-label={`View ${agency.name} profile`}
                  className="text-xs font-bold text-slate-600 hover:text-primary hover:underline"
                >
                  View profile
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-500 text-center">
          No agencies available for this experience.
        </p>
      )}

      {profileAgency && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${profileAgency.name} profile`}
          onClick={() => setProfileAgency(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-4">
                <img
                  src={profileAgency.image || '/images/placeholder.svg'}
                  alt={profileAgency.name}
                  className="h-20 w-20 shrink-0 rounded-2xl border-4 border-white object-cover shadow-md"
                  onError={(event) => (event.currentTarget.src = '/images/placeholder.svg')}
                />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold text-slate-900">
                    {profileAgency.name}
                  </h2>
                  {(profileAgency.city || profileAgency.region) && (
                    <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {profileAgency.city || profileAgency.region}
                    </p>
                  )}
                  {profileAgency.verified && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700">
                      <ShieldCheck className="h-4 w-4" /> Verified agency
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileAgency(null)}
                aria-label="Close agency profile"
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-600">
              <span className="flex items-center gap-1">
                <Star className="h-4 w-4 fill-current text-amber-500" />
                {profileAgency.reviews > 0
                  ? `${profileAgency.rating.toFixed(2)} (${profileAgency.reviews} reviews)`
                  : 'No reviews yet'}
              </span>
              <span>
                {profileAgency.guide_count} guide{profileAgency.guide_count === 1 ? '' : 's'}
              </span>
              {profileAgency.phone && (
                <span className="flex items-center gap-1">
                  <Phone className="h-4 w-4" /> {profileAgency.phone}
                </span>
              )}
            </div>

            {profileLoading ? (
              <p className="mt-5 text-sm text-slate-500">Loading the latest profile…</p>
            ) : (
              <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                {profileAgency.bio || 'This agency has not added a description yet.'}
              </p>
            )}
            {profileError && (
              <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-700">
                {profileError}
              </p>
            )}

            {profileAgency.guides.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-slate-900">Guides from this agency</h3>
                <div className="mt-3 flex flex-wrap gap-3">
                  {profileAgency.guides.map((guide) => (
                    <div
                      key={guide.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2"
                    >
                      <img
                        src={guide.image || '/images/placeholder.svg'}
                        alt={guide.name}
                        className="h-8 w-8 rounded-full object-cover"
                        onError={(event) =>
                          (event.currentTarget.src = '/images/placeholder.svg')
                        }
                      />
                      <div className="text-xs">
                        <div className="font-bold text-slate-800">{guide.name}</div>
                        {guide.role && <div className="text-slate-500">{guide.role}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setProfileAgency(null)}
                className="rounded-full bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
