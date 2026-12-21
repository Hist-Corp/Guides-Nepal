import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Users, MapPin, Send, Clock, Tag, ChevronDown } from 'lucide-react';
import { submitSpecialBookingRequest } from '../../services/publicApi';
import { BookingCalendar } from './BookingCalendar';

interface SpecialBookingInquiryProps {
  experienceId: number;
  experienceTitle: string;
  city: string;
  region?: string;
}

const guides = [
  {
    id: 203,
    name: 'Sujal',
    subtitle: 'Kathmandu Cultural Guide',
    image:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fA%3D%3D&auto=format&fit=crop&w=80&h=80&q=80',
  },
  {
    id: 204,
    name: 'Anjali',
    subtitle: 'Pokhara Trek Guide',
    image:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fA%3D%3D&auto=format&fit=crop&w=80&h=80&q=80',
  },
];

const agencies = [
  {
    id: 101,
    name: 'Himalayan Trails Collective',
    subtitle: 'Kathmandu',
    image:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fA%3D%3D&auto=format&fit=crop&w=80&h=80&q=80',
  },
  {
    id: 102,
    name: 'Pokhara Mountain Guides',
    subtitle: 'Pokhara',
    image:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fA%3D%3D&auto=format&fit=crop&w=80&h=80&q=80',
  },
];

const SpecialBookingInquiry: React.FC<SpecialBookingInquiryProps> = ({
  experienceId,
  experienceTitle,
  city,
  region,
}) => {
  const [travelerName, setTravelerName] = useState('');
  const [travelerEmail, setTravelerEmail] = useState('');
  const [travelerPhone, setTravelerPhone] = useState('');
  const [inquiryDate, setInquiryDate] = useState('');
  const [preferredProviderId, setPreferredProviderId] = useState<number | null>(null);
  const [providerType, setProviderType] = useState<'guide' | 'agency' | null>(null);
  const [message, setMessage] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(true);
  const dateTriggerRef = useRef<HTMLButtonElement>(null);
  const [providerDropdownOpen, setProviderDropdownOpen] = useState(false);
  const [providerTab, setProviderTab] = useState<'guide' | 'agency'>('guide');
  const providerTriggerRef = useRef<HTMLButtonElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number } | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!providerDropdownOpen || !providerTriggerRef.current) return;
    const rect = providerTriggerRef.current.getBoundingClientRect();
    setDropdownPosition({
      top: rect.bottom + window.scrollY + 8,
      left: rect.left + window.scrollX,
    });
  }, [providerDropdownOpen]);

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
      if (preferredProviderId && providerType) {
        payload.message =
          (payload.message ?? '') +
          `\nPreferred provider: ${providerType === 'guide' ? 'Guide' : 'Agency'} #${preferredProviderId}`;
      }
      if (message.trim())
        payload.message = (payload.message ?? '') + (payload.message ? '\n' : '') + message.trim();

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
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/80 backdrop-blur-sm border border-blue-100 mb-6">
              <CalendarDays className="w-5 h-5 text-blue-600" />
              <span className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                Custom Inquiry
              </span>
            </div>
            <h2 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              Plan Your Custom Trip
            </h2>
            <p className="text-blue-600 mb-8 max-w-md leading-relaxed">
              Tell us your preferred date and describe your custom trip. Our operations team will
              match you with the right guide or agency and get back to you with a personalized
              quote.
            </p>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Preferred guide or agency — at the top */}
              <div className="space-y-2">
                <div className="relative">
                  <button
                    ref={providerTriggerRef}
                    type="button"
                    onClick={() => setProviderDropdownOpen((o) => !o)}
                    className="w-full flex items-center justify-between p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-left"
                  >
                    <div className="flex-1 min-w-0">
                      {preferredProviderId && providerType ? (
                        <>
                          <span className="text-gray-900 text-sm font-medium truncate">
                            {providerType === 'guide' ? 'Guide: ' : 'Agency: '}
                            {preferredProviderId === 203
                              ? 'Sujal'
                              : preferredProviderId === 204
                                ? 'Anjali'
                                : preferredProviderId === 101
                                  ? 'Himalayan Trails Collective'
                                  : 'Pokhara Mountain Guides'}
                          </span>
                          <p className="text-[10px] text-gray-400 mt-0.5">Preferred provider</p>
                        </>
                      ) : (
                        <>
                          <span className="text-gray-500 text-sm truncate">
                            Select guide or agency
                          </span>
                          <p className="text-[10px] text-gray-400 mt-0.5">Optional</p>
                        </>
                      )}
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 ${providerDropdownOpen ? 'rotate-180' : ''} text-gray-400 transition-transform duration-200`}
                    />
                  </button>

                  {/* Dropdown menu */}
                  {providerDropdownOpen && (
                    <div className="relative">
                      {createPortal(
                        <div
                          className="fixed inset-0 z-50"
                          onClick={() => setProviderDropdownOpen(false)}
                        />,
                        document.body
                      )}
                      {createPortal(
                        <div
                          className="absolute top-full left-0 mt-2 w-[360px] rounded-2xl border border-gray-200 bg-white shadow-2xl p-4 z-50"
                          style={{
                            top: dropdownPosition?.top ?? 0,
                            left: dropdownPosition?.left ?? 0,
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="space-y-3">
                            <div className="px-2">
                              <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">
                                Preferred guide or agency
                              </p>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => setProviderTab('guide')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${providerTab === 'guide' ? 'bg-blue-100 text-blue-600 border border-blue-200' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'}`}
                                >
                                  Guides
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProviderTab('agency')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${providerTab === 'agency' ? 'bg-blue-100 text-blue-600 border border-blue-200' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'}`}
                                >
                                  Agencies
                                </button>
                              </div>
                            </div>

                            <div className="max-h-[300px] overflow-y-auto pr-1">
                              {providerTab === 'guide' ? (
                                <div className="space-y-1">
                                  {guides.map((guide) => {
                                    const active =
                                      providerType === 'guide' && preferredProviderId === guide.id;
                                    return (
                                      <button
                                        key={guide.id}
                                        type="button"
                                        onClick={() => {
                                          setPreferredProviderId(guide.id);
                                          setProviderType('guide');
                                          setProviderDropdownOpen(false);
                                        }}
                                        className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all duration-200 ${active ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600 shadow-sm' : 'border-transparent hover:border-gray-200 hover:bg-gray-50'}`}
                                      >
                                        <img
                                          src={guide.image}
                                          alt={guide.name}
                                          className="w-9 h-9 rounded-xl object-cover shrink-0"
                                          onError={(e) =>
                                            (e.currentTarget.src = '/images/placeholder.svg')
                                          }
                                        />
                                        <div className="flex-1 min-w-0">
                                          <div className="text-sm font-medium text-gray-900 truncate">
                                            {guide.name}
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-gray-500">
                                              {guide.subtitle}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                              }}
                                              className="text-[10px] font-medium text-blue-600 underline hover:text-blue-700 ml-auto"
                                            >
                                              View profile
                                            </button>
                                          </div>
                                        </div>
                                        {active && (
                                          <div className="bg-blue-600 text-white rounded-full p-0.5 shrink-0">
                                            <svg
                                              className="w-3 h-3"
                                              fill="none"
                                              stroke="currentColor"
                                              viewBox="0 0 24 24"
                                            >
                                              <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth="2"
                                                d="M5 13l4 4L19 7"
                                              />
                                            </svg>
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  {agencies.map((agency) => {
                                    const active =
                                      providerType === 'agency' &&
                                      preferredProviderId === agency.id;
                                    return (
                                      <button
                                        key={agency.id}
                                        type="button"
                                        onClick={() => {
                                          setPreferredProviderId(agency.id);
                                          setProviderType('agency');
                                          setProviderDropdownOpen(false);
                                        }}
                                        className={`flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all duration-200 ${active ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600 shadow-sm' : 'border-transparent hover:border-gray-200 hover:bg-gray-50'}`}
                                      >
                                        <img
                                          src={agency.image}
                                          alt={agency.name}
                                          className="w-9 h-9 rounded-xl object-cover shrink-0"
                                          onError={(e) =>
                                            (e.currentTarget.src = '/images/placeholder.svg')
                                          }
                                        />
                                        <div className="flex-1 min-w-0">
                                          <div className="text-sm font-medium text-gray-900 truncate">
                                            {agency.name}
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <span className="text-[10px] text-gray-500">
                                              {agency.subtitle}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                              }}
                                              className="text-[10px] font-medium text-blue-600 underline hover:text-blue-700 ml-auto"
                                            >
                                              View profile
                                            </button>
                                          </div>
                                        </div>
                                        {active && (
                                          <div className="bg-blue-600 text-white rounded-full p-0.5 shrink-0">
                                            <svg
                                              className="w-3 h-3"
                                              fill="none"
                                              stroke="currentColor"
                                              viewBox="0 0 24 24"
                                            >
                                              <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth="2"
                                                d="M5 13l4 4L19 7"
                                              />
                                            </svg>
                                          </div>
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>,
                        document.body
                      )}
                    </div>
                  )}
                </div>
                <p className="text-[10px] text-blue-500 mt-1">
                  Optional — we will assign the best match if you leave this blank.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label
                    className="text-[10px] font-bold text-blue-600 uppercase tracking-wider"
                    htmlFor="sbi-name"
                  >
                    Full name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sbi-name"
                    type="text"
                    required
                    value={travelerName}
                    onChange={(e) => setTravelerName(e.target.value)}
                    className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="Your name"
                  />
                </div>
                <div className="space-y-2">
                  <label
                    className="text-[10px] font-bold text-blue-600 uppercase tracking-wider"
                    htmlFor="sbi-email"
                  >
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sbi-email"
                    type="email"
                    required
                    value={travelerEmail}
                    onChange={(e) => setTravelerEmail(e.target.value)}
                    className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label
                    className="text-[10px] font-bold text-blue-600 uppercase tracking-wider"
                    htmlFor="sbi-phone"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="sbi-phone"
                    type="tel"
                    value={travelerPhone}
                    onChange={(e) => setTravelerPhone(e.target.value)}
                    className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="+977…"
                  />
                </div>
                <div className="space-y-2">
                  <label
                    className="text-[10px] font-bold text-blue-600 uppercase tracking-wider"
                    htmlFor="sbi-date"
                  >
                    Preferred date
                  </label>
                  <div className="relative" ref={dateTriggerRef}>
                    <button
                      type="button"
                      onClick={() => setCalendarOpen(true)}
                      className="w-full flex items-center justify-between p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-left"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="text-sm text-gray-500">Select date</span>
                      </div>
                      <CalendarDays className="w-4 h-4 text-blue-600" />
                    </button>
                    {calendarOpen && (
                      <div
                        className="absolute top-full left-0 mt-2 w-[340px] rounded-2xl border border-gray-200 bg-white shadow-2xl p-4 z-50"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <BookingCalendar
                          checkIn={inquiryDate}
                          checkOut=""
                          onChange={(ci, co) => {
                            setInquiryDate(ci);
                            setCalendarOpen(false);
                          }}
                          idPrefix="inquiry"
                          single
                          disabledDates={[]}
                          availability={{}}
                          onMonthChange={() => {}}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <label
                  className="text-[10px] font-bold text-blue-600 uppercase tracking-wider"
                  htmlFor="sbi-message"
                >
                  Tell us more (optional)
                </label>
                <textarea
                  id="sbi-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={5}
                  className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-none"
                  placeholder="Group size, budget per person, preferred guide or agency, duration, dietary needs, accessibility requirements, mobility concerns, or any other details…"
                />
                <p className="text-[10px] text-blue-500 mt-1">{message.length}/2000 characters</p>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20"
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
                      Our operations team will review your custom trip request and get back to you
                      shortly.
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
