import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Users, MapPin, Send, Clock, Tag, ChevronDown, Star } from 'lucide-react';
import { submitSpecialBookingRequest } from '../../services/publicApi';
import { BookingCalendar } from './BookingCalendar';
import { formatDate } from '../../utils/date';
import { guidesApi } from '../../services/guidesApi';
import { fetchExperienceAgencies } from '../../services/agenciesApi';

interface SpecialBookingInquiryProps {
  experienceId: number;
  experienceTitle: string;
  city: string;
  region?: string;
  /** Experience slug; used to match the backend catalog when ids differ. */
  experienceSlug?: string;
  /** Guides explicitly assigned to this experience page (authoritative source). */
  guides?: DropdownGuide[];
}

interface ProviderOption {
  id: number;
  name: string;
  subtitle: string;
  rating: number;
  image: string;
}

/** Shape of a guide offered in the "Select guide or agency" dropdown.
 * `is_active` is optional so page catalogues (data/types.Guide) and the API
 * catalogue (services/guidesApi.Guide) are both assignable. */
interface DropdownGuide {
  id: number;
  name: string;
  image: string;
  role: string;
  rating: number;
  livesIn?: string;
  is_active?: boolean;
}

const normalize = (value?: string | null) => (value ?? '').trim().toLowerCase();

const SpecialBookingInquiry: React.FC<SpecialBookingInquiryProps> = ({
  experienceId,
  experienceTitle,
  city,
  region,
  experienceSlug,
  guides: pageGuidesProp,
}) => {
  const [travelerName, setTravelerName] = useState('');
  const [travelerEmail, setTravelerEmail] = useState('');
  const [travelerPhone, setTravelerPhone] = useState('');
  const [inquiryDate, setInquiryDate] = useState('');
  const [preferredProviderId, setPreferredProviderId] = useState<number | null>(null);
  const [providerType, setProviderType] = useState<'guide' | 'agency' | null>(null);
  const [message, setMessage] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const dateTriggerRef = useRef<HTMLButtonElement>(null);
  const [providerDropdownOpen, setProviderDropdownOpen] = useState(false);
  const [providerTab, setProviderTab] = useState<'guide' | 'agency'>('guide');
  const providerTriggerRef = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guideOptions, setGuideOptions] = useState<ProviderOption[]>([]);
  const [agencyOptions, setAgencyOptions] = useState<ProviderOption[]>([]);
  const [providersLoading, setProvidersLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setProvidersLoading(true);
      try {
        // Authoritative source: the guides explicitly listed on this experience page,
        // passed by the parent page from its page-specific guide registry ("MyList").
        // Only fall back to fetching the global catalog when no page guides are provided.
        let pageGuides: DropdownGuide[] = pageGuidesProp ?? [];
        const experienceGuideIds = new Set(pageGuides.map((g) => g.id));

        if (pageGuides.length === 0) {
          const experiences = await guidesApi.getExperiences();
          if (!cancelled) {
            const wantedSlug = normalize(experienceSlug);
            const wantedTitle = normalize(experienceTitle);
            const match = experiences.find((exp) => {
              const byId = Number(exp.id) === Number(experienceId);
              const bySlug = wantedSlug && normalize(exp.slug) === wantedSlug;
              const byTitle = wantedTitle && normalize(exp.title) === wantedTitle;
              return byId || bySlug || byTitle;
            });
            pageGuides = match?.guides ?? [];
          }
        }

        if (cancelled) return;

        // Only guides explicitly associated with this experience (page registry / catalog).
        const guides = pageGuides
          .filter((g) => g.is_active !== false)
          .map((g) => ({
            id: g.id,
            name: g.name,
            subtitle: g.role || g.livesIn || city || 'Guide',
            rating: typeof g.rating === 'number' ? g.rating : 0,
            image: g.image || '/images/placeholder.svg',
          }));

        const dedupedGuides = guides.filter(
          (g, i, arr) => arr.findIndex((x) => x.id === g.id) === i
        );

        // Agencies are scoped by experience_id from the backend. Cross-reference every
        // agency against this experience's guide registry so only agencies that actually
        // staff this experience are offered (data validation).
        const agencyRows = await fetchExperienceAgencies(experienceId);
        const agencies = agencyRows
          .filter(
            (a) =>
              Array.isArray(a.guides) &&
              a.guides.length > 0 &&
              // Data validation: at least one of the agency's guides must be assigned to
              // this experience page, otherwise the agency is irrelevant here.
              a.guides.some((ag) => experienceGuideIds.has(ag.id))
          )
          .map((a) => ({
            id: a.id,
            name: a.name,
            subtitle: a.city || a.region || city || 'Agency',
            rating: typeof a.rating === 'number' ? a.rating : 0,
            image: a.image || a.guides?.[0]?.image || '/images/placeholder.svg',
          }));

        setGuideOptions(dedupedGuides);
        setAgencyOptions(agencies);
      } catch {
        if (!cancelled) {
          setGuideOptions([]);
          setAgencyOptions([]);
        }
      } finally {
        if (!cancelled) setProvidersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pageGuidesProp, experienceId, experienceSlug, experienceTitle, city]);

  useEffect(() => {
    if (preferredProviderId == null || providerType == null) return;
    const list = providerType === 'guide' ? guideOptions : agencyOptions;
    if (!list.some((item) => item.id === preferredProviderId)) {
      setPreferredProviderId(null);
      setProviderType(null);
    }
  }, [guideOptions, agencyOptions, preferredProviderId, providerType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!travelerName.trim() || !travelerEmail.trim()) {
      setError('Please enter your name and email.');
      return;
    }
    if (inquiryDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (new Date(`${inquiryDate}T00:00:00`) < today) {
        setError('Preferred date cannot be in the past.');
        return;
      }
    }

    const selectedProvider =
      preferredProviderId != null && providerType != null
        ? (providerType === 'guide' ? guideOptions : agencyOptions).find((item) => item.id === preferredProviderId) ?? null
        : null;

    setSubmitting(true);
    try {
      const payload: Parameters<typeof submitSpecialBookingRequest>[0] = {
        traveler_name: travelerName.trim(),
        traveler_email: travelerEmail.trim(),
        experience_id: experienceId,
        experience_title: experienceTitle,
        city,
        region: region ?? undefined,
        preferred_date: inquiryDate || undefined,
        guests: 1,
      };
      if (travelerPhone.trim()) payload.traveler_phone = travelerPhone.trim();
      if (selectedProvider && providerType) {
        payload.message =
          (payload.message ?? '') +
          `\nPreferred provider: ${providerType === 'guide' ? 'Guide' : 'Agency'}: ${selectedProvider.name} (#${selectedProvider.id})`;
      }
      if (message.trim()) payload.message = (payload.message ?? '') +
        (payload.message ? '\n' : '') + message.trim();

      const result = await submitSpecialBookingRequest(payload);
      setSent(true);
      setTravelerName('');
      setTravelerEmail('');
      setTravelerPhone('');
      setInquiryDate('');
      setPreferredProviderId(null);
      setProviderType(null);
      setMessage('');
    } catch {
      setError('Could not submit your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="booking" className="relative bg-blue-50 py-20 overflow-hidden">
      <div className="absolute top-0 left-1/4 -translate-x-1/4 w-[600px] h-[600px] bg-blue-200/30 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 translate-x-1/4 w-[500px] h-[500px] bg-blue-100/40 rounded-full blur-[100px] pointer-events-none" />

      <div className="container mx-auto px-4 max-w-6xl relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <div className="relative">
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/80 backdrop-blur-sm border border-[#213448]/20 mb-6">
              <CalendarDays className="w-5 h-5 text-[#213448]" />
              <span className="text-xs font-bold text-[#213448] uppercase tracking-wider">
                Custom Inquiry
              </span>
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              Plan Your Custom Trip
            </h2>
            <p className="text-left text-[#213448] mb-8 max-w-md leading-relaxed">
              Tell us your preferred date and describe your custom trip. Our
              operations team will match you with the right guide or agency and
              get back to you with a personalized quote.
            </p>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Preferred guide or agency — at the top */}
              <div className="space-y-2">
                <div className="relative">
                  <button
                    ref={providerTriggerRef}
                    type="button"
                    onClick={() => setProviderDropdownOpen((o) => !o)}
                    className="w-full flex items-center justify-between p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all text-left"
                  >
                    <div className="flex-1 min-w-0 text-left">
                      {preferredProviderId && providerType ? (
                        (() => {
                          const selected = (providerType === 'guide' ? guideOptions : agencyOptions).find((item) => item.id === preferredProviderId);
                          return selected ? (
                            <div className="flex min-w-0 items-center gap-2.5">
                              <img
                                src={selected.image}
                                alt={selected.name}
                                className="h-8 w-8 rounded-full object-cover shrink-0 ring-1 ring-gray-100"
                                onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-[13px] font-semibold leading-4 text-gray-900">{selected.name}</span>
                                  <span className="inline-flex shrink-0 items-center gap-1 text-[11px] leading-4 text-gray-500">
                                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                                    <span className="font-medium text-gray-700">{selected.rating.toFixed(1)}</span>
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-500">{selected.subtitle}</div>
                              </div>
                            </div>
                          ) : null;
                        })()
                      ) : (
                        <>
                          <span className="block text-left text-gray-500 text-base truncate">Select guide or agency</span>
                          <p className="text-left text-[10px] text-gray-400 mt-0.5">Optional</p>
                        </>
                      )}
                    </div>
                    <ChevronDown className={`w-4 h-4 ${providerDropdownOpen ? 'rotate-180' : ''} text-gray-400 transition-transform duration-200`} />
                  </button>

                  {/* Dropdown menu */}
                  {providerDropdownOpen && (
                    <div className="relative">
                      {createPortal(
                        <div className="fixed inset-0 z-50" onClick={() => setProviderDropdownOpen(false)} />,
                        document.body
                      )}
                      {createPortal(
                        <div
                          className="absolute top-full left-0 mt-2 rounded-2xl border border-gray-200 bg-white shadow-2xl p-4 z-50"
                          style={{
                            top: providerTriggerRef.current
                              ? providerTriggerRef.current.getBoundingClientRect().bottom + window.scrollY + 8
                              : 0,
                            left: providerTriggerRef.current
                              ? providerTriggerRef.current.getBoundingClientRect().left + window.scrollX
                              : 0,
                            width: providerTriggerRef.current?.getBoundingClientRect().width ?? 360,
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="space-y-4">
                            <div>
                              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-[0.08em] mb-3">
                                Preferred guide or agency
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setProviderTab('guide')}
                                  className={`w-full px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${providerTab === 'guide' ? 'bg-[#213448] text-white shadow-sm' : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200'}`}
                                >
                                  Guides
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProviderTab('agency')}
                                  className={`w-full px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${providerTab === 'agency' ? 'bg-[#213448] text-white shadow-sm' : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200'}`}
                                >
                                  Agencies
                                </button>
                              </div>
                            </div>

                            <div className="max-h-[320px] overflow-y-auto pr-1">
                              <div className="space-y-1.5">
                                {(() => {
                                  const list = providerTab === 'guide' ? guideOptions : agencyOptions;
                                  if (providersLoading) {
                                    return <p className="px-2 py-3 text-sm text-gray-500">Loading options…</p>;
                                  }
                                  if (list.length === 0) {
                                    return (
                                      <p className="px-2 py-3 text-sm text-gray-500">
                                        No {providerTab === 'guide' ? 'guides' : 'agencies'} are assigned to this experience yet.
                                      </p>
                                    );
                                  }
                                  return list.map((item) => {
                                  const active = providerType === providerTab && preferredProviderId === item.id;
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => {
                                        setPreferredProviderId(item.id);
                                        setProviderType(providerTab);
                                        setProviderDropdownOpen(false);
                                      }}
                                      className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150 ${active ? 'border-[#213448] bg-[#213448]/10 ring-1 ring-[#213448]' : 'border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50'}`}
                                    >
                                      <img
                                        src={item.image}
                                        alt={item.name}
                                        className="h-8 w-8 rounded-full object-cover shrink-0 ring-1 ring-gray-100"
                                        onError={(e) => (e.currentTarget.src = '/images/placeholder.svg')}
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                          <span className="truncate text-[13px] font-semibold leading-4 text-gray-900">{item.name}</span>
                                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] leading-4 text-gray-500">
                                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                                            <span className="font-medium text-gray-700">{item.rating.toFixed(1)}</span>
                                          </span>
                                        </div>
                                        <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-500">{item.subtitle}</div>
                                      </div>

                                      <span
                                        role="link"
                                        tabIndex={0}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
                                        }}
                                        className="shrink-0 text-[11px] font-medium text-[#213448] underline underline-offset-2 hover:text-[#213448]"
                                      >
                                        View profile
                                      </span>

                                      <span className="flex w-5 shrink-0 justify-end">
                                        {active ? (
                                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#213448] text-white">
                                            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                                            </svg>
                                          </span>
                                        ) : (
                                          <span className="h-5 w-5 rounded-full border border-gray-300 bg-white" aria-hidden="true" />
                                        )}
                                      </span>
                                    </button>
                                  );
                                  });
                                })()}
                              </div>
                            </div>

                            <div className="border-t border-gray-100 pt-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setPreferredProviderId(null);
                                  setProviderType(null);
                                  setProviderDropdownOpen(false);
                                }}
                                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${preferredProviderId === null ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                              >
                                <span>Select none</span>
                                {preferredProviderId === null ? (
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gray-700 text-white">
                                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                                    </svg>
                                  </span>
                                ) : (
                                  <span className="text-xs text-gray-400">Clear selection</span>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>,
                        document.body
                      )}
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-[#213448] mt-1">
                  Optional — we will assign the best match if you leave this blank.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#213448] uppercase tracking-wider" htmlFor="sbi-name">
                    Full name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sbi-name"
                    type="text"
                    required
                    value={travelerName}
                    onChange={(e) => setTravelerName(e.target.value)}
                    className="w-full p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all"
                    placeholder="Your name"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#213448] uppercase tracking-wider" htmlFor="sbi-email">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sbi-email"
                    type="email"
                    required
                    value={travelerEmail}
                    onChange={(e) => setTravelerEmail(e.target.value)}
                    className="w-full p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#213448] uppercase tracking-wider" htmlFor="sbi-phone">
                    Phone (optional)
                  </label>
                  <input
                    id="sbi-phone"
                    type="tel"
                    value={travelerPhone}
                    onChange={(e) => setTravelerPhone(e.target.value)}
                    className="w-full p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all"
                    placeholder="+977…"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-[#213448] uppercase tracking-wider" id="sbi-date-label">
                    Preferred Date
                  </label>
                  <div className="relative">
                    <button
                      ref={dateTriggerRef}
                      id="sbi-date"
                      type="button"
                      aria-labelledby="sbi-date-label"
                      aria-expanded={calendarOpen}
                      aria-haspopup="dialog"
                      onClick={() => setCalendarOpen((open) => !open)}
                      className="w-full flex items-center justify-start gap-3 p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all text-left"
                    >
                      <span className={`text-left text-base ${inquiryDate ? 'text-gray-900' : 'text-gray-500'}`}>
                        {inquiryDate
                          ? formatDate(inquiryDate, 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
                          : 'Select date'}
                      </span>
                      <CalendarDays className="w-4 h-4 text-[#213448] shrink-0 ml-auto" aria-hidden="true" />
                    </button>
                    {calendarOpen && (
                      <div>
                        <BookingCalendar
                          checkIn={inquiryDate}
                          checkOut=""
                          onChange={(ci) => {
                            setInquiryDate(ci);
                            setCalendarOpen(false);
                          }}
                          idPrefix="inquiry"
                          single
                          showTrigger={false}
                          showPanelInputs
                          open={calendarOpen}
                          onClose={() => setCalendarOpen(false)}
                          anchorRef={dateTriggerRef}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#213448] uppercase tracking-wider" htmlFor="sbi-message">
                  Tell us more (optional)
                </label>
                <textarea
                  id="sbi-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={5}
                  className="w-full p-3.5 bg-white border border-[#213448]/20 rounded-xl focus:ring-2 focus:ring-[#213448] focus:border-transparent outline-none transition-all resize-none"
                  placeholder="Group size, budget per person, preferred guide or agency, duration, dietary needs, accessibility requirements, mobility concerns, or any other details…"
                />
                <p className="text-[10px] text-[#213448] mt-1">
                  {message.length}/2000 characters
                </p>
              </div>

              {error && (
                <p role="alert" className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#213448] text-white py-4 rounded-xl font-bold hover:bg-[#1a2a3a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-[#213448]/20"
              >
                {submitting ? (
                  <>
                    <Send className="w-4 h-4 animate-spin" /> Sending…
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Send inquiry
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="space-y-8">
            <div className="bg-white p-8 rounded-2xl shadow-xl border border-blue-100 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-blue-200" />
              <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-3">
                <Users className="w-5 h-5 text-blue-600" />
                How it works
              </h3>
              <div className="space-y-5">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 text-blue-600">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Operations review</p>
                    <p className="text-sm text-blue-600">
                      Our team studies your preferred date and trip details.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 text-blue-600">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Guide assignment</p>
                    <p className="text-sm text-blue-600">
                      We match you with the best available guide or agency.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 text-blue-600">
                    <Tag className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Quote &amp; payment</p>
                    <p className="text-sm text-blue-600">
                      Receive a personalized quote and pay securely online.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {sent && (
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-blue-200/50 rounded-full blur-[60px] -mt-6 -mr-6 pointer-events-none" />
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 text-green-600">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">Request sent</h3>
                    <p className="text-sm text-green-700">
                      Our operations team will review your custom trip request
                      and get back to you shortly.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default SpecialBookingInquiry;
