import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Calendar, MapPin, Users, ArrowLeft, CheckCircle2, XCircle, PlayCircle } from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { getApiUrl } from '../../config/api';
import { formatDate } from '../../utils/date';
import { useAuthStore } from '../../store/authStore';
import { useGoBack } from '../../utils/backNavigation';
import { useCurrency } from '../../contexts/CurrencyContext';

interface GuideBooking {
  id: number;
  experience_title: string;
  city: string;
  date: string;
  guests: number;
  price: number;
  image?: string;
  status: string;
  traveler_name: string;
  traveler_email: string;
  traveler_phone: string | null;
}

const GuideBookingsPage: React.FC = () => {
  const { accessToken, isAuthenticated, user } = useAuthStore();
  const { formatPrice } = useCurrency();
  const goBack = useGoBack('/guide/dashboard');
  const [bookings, setBookings] = useState<GuideBooking[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<number | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    fetch(getApiUrl('/guide/bookings'), { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(async (response) => {
        if (!response.ok)
          throw new Error((await response.json()).detail || 'Unable to load bookings.');
        return response.json();
      })
      .then(setBookings)
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, [accessToken]);

  const decide = async (bookingId: number, status: string) => {
    if (!accessToken) return;
    setActing(bookingId);
    try {
      const response = await fetch(getApiUrl(`/guide/bookings/${bookingId}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!response.ok)
        throw new Error((await response.json()).detail || 'Unable to update booking.');
      const updated = await response.json();
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: updated.status } : b))
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to update booking.');
    } finally {
      setActing(null);
    }
  };

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Header />
      <div className="flex items-center gap-4 px-4 pt-6">
        <button
          type="button"
          onClick={goBack}
          className="flex items-center gap-2 rounded-xl bg-white border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition-all duration-200 hover:border-[#213448] hover:text-[#213448] hover:shadow-md active:scale-[0.98]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
      </div>
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-grow px-4 py-8">
        <h1 className="text-3xl font-bold text-gray-900">Booking requests</h1>
        <p className="mt-2 text-gray-600">Requests assigned to your guide account.</p>
        {loading ? (
          <p className="mt-8 text-gray-500">Loading bookings…</p>
        ) : error ? (
          <p className="mt-8 text-red-600">{error}</p>
        ) : bookings.length === 0 ? (
          <div className="mt-8 rounded-xl border border-gray-100 bg-white p-10 text-center text-gray-500">
            No booking requests yet.
          </div>
        ) : (
          <div className="mt-8 space-y-4">
            {bookings.map((booking) => (
              <article
                key={booking.id}
                className="flex flex-col gap-4 rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:flex-row"
              >
                {booking.image && (
                  <img
                    src={booking.image}
                    alt=""
                    className="h-24 w-full rounded-lg object-cover sm:w-32"
                  />
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-lg font-bold text-gray-900">{booking.experience_title}</h2>
                    <span className="rounded-full bg-brand-yellow/20 px-3 py-1 text-xs font-bold capitalize text-gray-700">
                      {booking.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-gray-600">
                    {booking.traveler_name} · {booking.traveler_email}
                    {booking.traveler_phone ? ` · ${booking.traveler_phone}` : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-4 text-sm text-gray-500">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {booking.city}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {formatDate(booking.date)}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-4 w-4" />
                      {booking.guests} guests
                    </span>
                    <strong className="text-primary">
                      {formatPrice(booking.price * booking.guests, 'USD')}
                    </strong>
                  </div>
                  {(booking.status === 'upcoming' || booking.status === 'accepted') && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {booking.status === 'upcoming' && (
                        <>
                          <button
                            type="button"
                            disabled={acting === booking.id}
                            onClick={() => void decide(booking.id, 'accepted')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                          </button>
                          <button
                            type="button"
                            disabled={acting === booking.id}
                            onClick={() => void decide(booking.id, 'rejected')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Decline
                          </button>
                        </>
                      )}
                      {booking.status === 'accepted' && (
                        <button
                          type="button"
                          disabled={acting === booking.id}
                          onClick={() => void decide(booking.id, 'completed')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          <PlayCircle className="h-3.5 w-3.5" /> Mark completed
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        <Link to="/" className="mt-8 inline-block text-sm font-bold text-primary hover:underline">
          Back to home
        </Link>
      </main>
      <Footer />
    </div>
  );
};

export default GuideBookingsPage;
