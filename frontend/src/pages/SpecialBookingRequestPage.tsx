import React, { useState } from 'react';
import { Header } from '../components/common/Header';
import { Footer } from '../components/common/Footer';
import { PageBackButton } from '../components/common/PageBackButton';
import { Compass, CalendarDays, MapPin, Users } from 'lucide-react';
import { useSeoMeta } from '../hooks/useCms';
import { submitSpecialBookingRequest } from '../services/publicApi';

const SpecialBookingRequestPage: React.FC = () => {
  useSeoMeta('special-booking-request', 'Special Booking Request | Guides Nepal');
  const [travelerName, setTravelerName] = useState('');
  const [travelerEmail, setTravelerEmail] = useState('');
  const [travelerPhone, setTravelerPhone] = useState('');
  const [experienceTitle, setExperienceTitle] = useState('');
  const [city, setCity] = useState('');
  const [region, setRegion] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [guests, setGuests] = useState(1);
  const [budget, setBudget] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(null);
    if (!travelerName.trim() || !travelerEmail.trim()) {
      setError('Please enter your name and email.');
      return;
    }
    if (preferredDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (new Date(`${preferredDate}T00:00:00`) < today) {
        setError('Preferred date cannot be in the past.');
        return;
      }
    }
    setSending(true);
    try {
      const payload: Parameters<typeof submitSpecialBookingRequest>[0] = {
        traveler_name: travelerName.trim(),
        traveler_email: travelerEmail.trim(),
        guests: Number(guests) || 1,
        currency: currency || 'EUR',
      };
      if (travelerPhone.trim()) payload.traveler_phone = travelerPhone.trim();
      if (experienceTitle.trim()) payload.experience_title = experienceTitle.trim();
      if (city.trim()) payload.city = city.trim();
      if (region.trim()) payload.region = region.trim();
      if (preferredDate) payload.preferred_date = preferredDate;
      if (budget.trim()) payload.budget = Number(budget);
      if (message.trim()) payload.message = message.trim();
      const result = await submitSpecialBookingRequest(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSent(
        result.synced
          ? 'Your special booking request was sent! Our operations team will assign a guide and get back to you.'
          : 'Your request is saved and will be delivered once the connection is restored.'
      );
      setTravelerName('');
      setTravelerEmail('');
      setTravelerPhone('');
      setExperienceTitle('');
      setCity('');
      setRegion('');
      setPreferredDate('');
      setGuests(1);
      setBudget('');
      setMessage('');
    } catch {
      setError('Could not submit your request. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <PageBackButton />
      <main id="main-content" className="flex-grow">
        <section className="bg-primary py-20 text-white">
          <div className="container mx-auto px-4 text-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-4">Special Booking Request</h1>
            <p className="text-xl text-white/80 max-w-2xl mx-auto">
              Tell us what you want to experience in Nepal and our operations team will match
              you with an available local guide.
            </p>
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-10">
              <div className="lg:col-span-2 space-y-5">
                <h2 className="text-2xl font-bold text-slate-900">How it works</h2>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Compass className="w-5 h-5 text-primary" />
                  </span>
                  <p className="text-sm text-slate-600">
                    Describe your ideal trip, preferred date and group size.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <CalendarDays className="w-5 h-5 text-primary" />
                  </span>
                  <p className="text-sm text-slate-600">
                    Operations checks guide availability on your preferred date.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <MapPin className="w-5 h-5 text-primary" />
                  </span>
                  <p className="text-sm text-slate-600">
                    We assign the best available guide for your destination and dates.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Users className="w-5 h-5 text-primary" />
                  </span>
                  <p className="text-sm text-slate-600">
                    Your guide is notified and will coordinate the details with you.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-3">
                <h2 className="text-2xl font-bold text-slate-900 mb-6">Submit your request</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-name">
                        Full name *
                      </label>
                      <input
                        id="sbr-name"
                        type="text"
                        required
                        value={travelerName}
                        onChange={(e) => setTravelerName(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="Your name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-email">
                        Email *
                      </label>
                      <input
                        id="sbr-email"
                        type="email"
                        required
                        value={travelerEmail}
                        onChange={(e) => setTravelerEmail(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="your@email.com"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-phone">
                        Phone (optional)
                      </label>
                      <input
                        id="sbr-phone"
                        type="tel"
                        value={travelerPhone}
                        onChange={(e) => setTravelerPhone(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="+977…"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-experience">
                        Experience or trip idea (optional)
                      </label>
                      <input
                        id="sbr-experience"
                        type="text"
                        value={experienceTitle}
                        onChange={(e) => setExperienceTitle(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="e.g. Annapurna trek, cooking class"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-city">
                        City / area
                      </label>
                      <input
                        id="sbr-city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="e.g. Pokhara"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-region">
                        Region (optional)
                      </label>
                      <input
                        id="sbr-region"
                        type="text"
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="e.g. Gandaki"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-date">
                        Preferred date (optional)
                      </label>
                      <input
                        id="sbr-date"
                        type="date"
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-guests">
                        Guests
                      </label>
                      <input
                        id="sbr-guests"
                        type="number"
                        min={1}
                        max={50}
                        value={guests}
                        onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-budget">
                        Budget per person (optional)
                      </label>
                      <div className="flex gap-2">
                        <select
                          aria-label="Currency"
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value)}
                          className="border border-slate-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                        >
                          <option value="EUR">EUR</option>
                          <option value="USD">USD</option>
                          <option value="NPR">NPR</option>
                        </select>
                        <input
                          id="sbr-budget"
                          type="number"
                          min={0}
                          step="1"
                          value={budget}
                          onChange={(e) => setBudget(e.target.value)}
                          className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="sbr-message">
                      Tell us more (optional)
                    </label>
                    <textarea
                      id="sbr-message"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      maxLength={2000}
                      className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-1 focus:ring-primary h-32 resize-none"
                      placeholder="Interests, duration, dietary needs, accessibility requirements…"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3">
                      {error}
                    </p>
                  )}
                  {sent && (
                    <p role="status" className="text-sm bg-green-50 border border-green-200 text-green-700 rounded-lg px-4 py-3">
                      {sent}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={sending}
                    className="w-full bg-primary text-white py-3 rounded-lg font-bold hover:bg-primary-hover transition-colors disabled:opacity-50"
                  >
                    {sending ? 'Sending…' : 'Submit special request'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
};

export default SpecialBookingRequestPage;
