import React, { useState } from 'react';
import { CalendarDays, Users, MapPin, Send, Clock, Tag } from 'lucide-react';
import { submitSpecialBookingRequest } from '../../services/publicApi';

interface SpecialBookingInquiryProps {
  experienceId: number;
  experienceTitle: string;
  city: string;
  region?: string;
}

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
  const [guests, setGuests] = useState(1);
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [preferredProviderId, setPreferredProviderId] = useState<number | null>(null);
  const [providerType, setProviderType] = useState<'guide' | 'agency' | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!travelerName.trim() || !travelerEmail.trim()) {
      setError('Please enter your name and email.');
      return;
    }
    if (guests < 1 || guests > 50) {
      setError('Group size must be between 1 and 50.');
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
    if (budget && Number(budget) < 0) {
      setError('Budget must be a positive number.');
      return;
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
        guests,
        currency,
      };
      if (travelerPhone.trim()) payload.traveler_phone = travelerPhone.trim();
      if (budget.trim()) payload.budget = Number(budget);
      if (message.trim()) payload.message = message.trim();
      if (preferredProviderId && providerType) {
        payload.message = (payload.message ?? '') +
          `\nPreferred provider: ${providerType === 'guide' ? 'Guide' : 'Agency'} #${preferredProviderId}`;
      }

      const result = await submitSpecialBookingRequest(payload);
      setSent(true);
      setTravelerName('');
      setTravelerEmail('');
      setTravelerPhone('');
      setInquiryDate('');
      setGuests(1);
      setBudget('');
      setCurrency('EUR');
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
              Tell us your budget, group size, and preferred dates. Our operations
              team will match you with the right guide or agency and get back to
              you with a personalized quote.
            </p>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-name">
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
                  <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-email">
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
                  <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-phone">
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
                  <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-date">
                    Preferred date
                  </label>
                  <input
                    id="sbi-date"
                    type="date"
                    value={inquiryDate}
                    onChange={(e) => setInquiryDate(e.target.value)}
                    className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                  />
                  <p className="text-[10px] text-blue-500 mt-1">
                    Independent from the Book Now cart — changing this does not affect
                    your instant booking dates.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-guests">
                  Group size <span className="text-red-500">*</span>
                </label>
                <input
                  id="sbi-guests"
                  type="number"
                  min={1}
                  max={50}
                  value={guests}
                  onChange={(e) => setGuests(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                />
                <p className="text-[10px] text-blue-400 mt-1 text-right">Total travelers</p>
              </div>

              {/* Budget per person — currency + amount side by side */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-budget">
                  Budget per person (optional)
                </label>
                <div className="flex items-end gap-3">
                  <div className="flex-1 min-w-0">
                    <select
                      id="sbi-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all text-sm"
                    >
                      <option value="EUR">EUR</option>
                      <option value="USD">USD</option>
                      <option value="NPR">NPR</option>
                    </select>
                    <p className="text-[10px] text-blue-400 mt-1 text-right">Currency</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      id="sbi-budget"
                      type="number"
                      min={0}
                      step="1"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                      placeholder="0"
                    />
                    <p className="text-[10px] text-blue-400 mt-1 text-right">Amount per person</p>
                  </div>
                </div>
              </div>

              {/* Preferred guide or agency — full width */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-provider">
                  Preferred guide or agency
                </label>
                <select
                  id="sbi-provider"
                  value={preferredProviderId ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setPreferredProviderId(null);
                      setProviderType(null);
                    } else {
                      const [type, id] = val.split(':');
                      setProviderType(type as 'guide' | 'agency');
                      setPreferredProviderId(Number(id));
                    }
                  }}
                  className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                >
                  <option value="">None — let operations assign</option>
                  <optgroup label="Guides">
                    <option value="guide:203">Sujal — Kathmandu Cultural Guide</option>
                    <option value="guide:204">Anjali — Pokhara Trek Guide</option>
                  </optgroup>
                  <optgroup label="Agencies">
                    <option value="agency:101">Himalayan Trails Collective — Kathmandu</option>
                    <option value="agency:102">Pokhara Mountain Guides — Pokhara</option>
                  </optgroup>
                </select>
                <p className="text-[10px] text-blue-500 mt-1">
                  Optional — we will assign the best match if you leave this blank.
                </p>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-blue-600 uppercase tracking-wider" htmlFor="sbi-message">
                  Tell us more (optional)
                </label>
                <textarea
                  id="sbi-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  className="w-full p-3.5 bg-white border border-blue-100 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-none"
                  placeholder="Interests, duration, dietary needs, accessibility requirements, mobility concerns…"
                />
                <p className="text-[10px] text-blue-500 mt-1">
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
                      Our team studies your budget, dates, and group size.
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
                      We match you with an available guide or agency — or use your preferred choice.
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
