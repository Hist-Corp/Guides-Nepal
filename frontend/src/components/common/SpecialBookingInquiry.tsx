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
    <section id="booking" className="bg-gray-100 py-16">
      <div className="container mx-auto px-4 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <CalendarDays className="w-5 h-5 text-primary" />
              <h2 className="text-4xl font-bold text-gray-900">Plan Your Custom Trip</h2>
            </div>
            <p className="text-gray-500 mb-8 max-w-md">
              Tell us your budget, group size, and preferred dates. Our
              operations team will match you with the right guide or agency
              and get back to you with a personalized quote.
            </p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-name">
                    Full name *
                  </label>
                  <input
                    id="sbi-name"
                    type="text"
                    required
                    value={travelerName}
                    onChange={(e) => setTravelerName(e.target.value)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                    placeholder="Your name"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-email">
                    Email *
                  </label>
                  <input
                    id="sbi-email"
                    type="email"
                    required
                    value={travelerEmail}
                    onChange={(e) => setTravelerEmail(e.target.value)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                    placeholder="you@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-phone">
                    Phone (optional)
                  </label>
                  <input
                    id="sbi-phone"
                    type="tel"
                    value={travelerPhone}
                    onChange={(e) => setTravelerPhone(e.target.value)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                    placeholder="+977…"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-date">
                    Preferred date
                  </label>
                  <input
                    id="sbi-date"
                    type="date"
                    value={inquiryDate}
                    onChange={(e) => setInquiryDate(e.target.value)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    Independent from the Book Now cart — changing this does
                    not affect your instant booking dates.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-guests">
                    Group size *
                  </label>
                  <input
                    id="sbi-guests"
                    type="number"
                    min={1}
                    max={50}
                    value={guests}
                    onChange={(e) => setGuests(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-budget">
                    Budget per person (optional)
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="sbi-currency"
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-16 p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all text-sm"
                    >
                      <option value="EUR">EUR</option>
                      <option value="USD">USD</option>
                      <option value="NPR">NPR</option>
                    </select>
                    <input
                      id="sbi-budget"
                      type="number"
                      min={0}
                      step="1"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="flex-1 p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
                      placeholder="0"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-provider">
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
                    className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all"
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
                  <p className="text-[10px] text-gray-400 mt-1">
                    Optional — we will assign the best match if you leave this blank.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-500 uppercase" htmlFor="sbi-message">
                  Tell us more (optional)
                </label>
                <textarea
                  id="sbi-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  className="w-full p-3 bg-white border border-gray-200 rounded-lg focus:ring-1 focus:ring-primary focus:border-transparent outline-none transition-all resize-none"
                  placeholder="Interests, duration, dietary needs, accessibility requirements, mobility concerns…"
                />
                <p className="text-[10px] text-gray-400 mt-1">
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
                className="w-full bg-primary text-white py-3.5 rounded-lg font-bold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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

          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100">
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                How it works
              </h3>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Operations review</p>
                    <p className="text-sm text-gray-600">
                      Our team studies your budget, dates, and group size.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Guide assignment</p>
                    <p className="text-sm text-gray-600">
                      We match you with an available guide or agency — or use your preferred choice.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-primary">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">Quote & payment</p>
                    <p className="text-sm text-gray-600">
                      Receive a personalized quote and pay securely online.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {sent && (
              <div className="bg-green-50 border border-green-200 rounded-2xl p-6">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 text-green-600">
                    <Send className="w-4 h-4" />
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
