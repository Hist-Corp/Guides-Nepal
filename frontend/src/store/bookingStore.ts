import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getApiUrl } from '../config/api';
import { useAuthStore } from './authStore';
import { emitToast } from '../contexts/ToastContext';
import { toIsoDate } from '../utils/date';
import { fetchAvailableGuideIds } from '../utils/guides';

export interface Booking {
  id: string;
  experienceId: number | string;
  experienceTitle: string;
  city: string;
  date: string;
  /** Check-out day of a multi-night stay; every night in the range must be open. */
  checkout?: string;
  startTime?: string;
  notes?: string;
  contactPhone?: string;
  guests: number;
  price: number;
  totalPrice?: number;
  currency?: string;
  image: string;
  status:
    | 'upcoming'
    | 'accepted'
    | 'rejected'
    | 'completed'
    | 'cancelled'
    | 'archived';
  /** Guide reserved by this booking (hidden from "Who you'll meet" while active) */
  guideId?: number | string;
  guideName?: string;
  /** Agency the booking was made through, when the traveller picked one. */
  agencyId?: number;
  agencyName?: string;
}

/** Shown when a booking was refused before it reached the server. */
export type BookingRefused = (message: string) => void;

interface BookingStore {
  bookings: Booking[];
  loading: boolean;
  error: string | null;
  /** Replaces the local cache with the server's list of bookings. */
  hydrateBookings?: () => Promise<void>;
  /** Persists the booking and returns it as stored, with the server's id;
   * null when the guide/date was rejected or the user is signed out. */
  addBooking: (
    booking: Booking,
    /** `onRefused` shows the refusal inline instead of in an alert. */
    options?: { onRefused?: BookingRefused }
  ) => Promise<Booking | null>;
  /** Cancels the booking on the server (releasing the date's capacity) and
   * marks it cancelled locally; false when the server refused. */
  cancelBooking: (id: string) => Promise<boolean>;
  /** Fully removes the booking record — the cancel step keeps its own status
   * transition, so cancelling and deleting a booking are separate intents. */
  deleteBooking: (id: string) => void;
  archiveBooking: (id: string) => Promise<void>;
}

export const useBookingStore = create<BookingStore>()(
  persist(
    (set) => ({
      bookings: [],
      loading: false,
      error: null,
      hydrateBookings: async () => {
        const { accessToken } = useAuthStore.getState();
        if (!accessToken) {
          set({ error: 'Please sign in to view your bookings.' });
          return;
        }
        set({ loading: true, error: null });
        try {
          const res = await fetch(getApiUrl('/bookings/'), {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!res.ok) {
            const detail = await res.json().catch(() => ({ detail: `Server error (${res.status})` }));
            const msg = detail.detail || `Failed to load bookings (${res.status})`;
            set({ error: msg, loading: false });
            emitToast(msg, 'error');
            return;
          }
          const rows = await res.json();
          const mapped: Booking[] = (rows || []).map((r: any) => ({
            id: String(r.id),
            experienceId: r.experience_id,
            experienceTitle: r.experience_title,
            city: r.city,
            date: typeof r.date === 'string' ? r.date : new Date(r.date).toISOString().slice(0, 10),
            checkout: r.checkout
              ? (typeof r.checkout === 'string' ? r.checkout : new Date(r.checkout).toISOString().slice(0, 10))
              : undefined,
            guests: r.guests,
            price: r.price,
            totalPrice: r.total_price ?? undefined,
            currency: r.currency ?? undefined,
            image: r.image,
            status: r.status,
            guideId: r.guide_id ?? r.guide_user_id,
            guideName: r.guide_portfolio?.name,
            agencyId: r.agency_id ?? undefined,
            startTime: r.start_time ?? undefined,
            notes: r.notes ?? undefined,
            contactPhone: r.contact_phone ?? undefined,
          }));
          set({ bookings: mapped, loading: false, error: null });
        } catch {
          const msg = 'Unable to load bookings. Please check your connection and try again.';
          set({ error: msg, loading: false });
          emitToast(msg, 'error');
        }
      },
      addBooking: async (booking, options) => {
        const { accessToken, refreshTokens } = useAuthStore.getState();
        if (!accessToken) return null;
        const refuse = (message: string) => {
          if (options?.onRefused) options.onRefused(message);
          else emitToast(message, 'error');
        };

        // Re-check the guide right before confirming, because their calendar
        // can change while the form is open (another traveller books, or the
        // guide closes the date). An agency booking uses the agency calendar,
        // so it skips this guide check. An unreachable check falls through:
        // the booking request validates the same night-by-night rules server-side.
        const checkIn = toIsoDate(booking.date);
        if (
          !booking.agencyId &&
          booking.guideId !== undefined &&
          booking.guideId !== null &&
          checkIn
        ) {
          const open = await fetchAvailableGuideIds({
            accessToken,
            experienceId: booking.experienceId,
            date: checkIn,
            checkout: booking.checkout ? toIsoDate(booking.checkout) : null,
            guideIds: [booking.guideId],
          });
          if (open && !open.has(String(booking.guideId))) {
            refuse(
              `This guide is no longer available for the selected ${
                booking.checkout ? 'dates' : 'date'
              }. Please choose another date or guide.`
            );
            return null;
          }
        }

        const attempt = async (token: string) => {
          // Step 1: quote — validates availability/price server-side without writing.
          const quoteRes = await fetch(getApiUrl('/bookings/quote'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              experience_id: Number(booking.experienceId) || 0,
              experience_title: booking.experienceTitle,
              city: booking.city,
              date: booking.date,
              ...(booking.checkout ? { checkout: booking.checkout } : {}),
              guests: booking.guests,
              price: booking.price,
              image: booking.image,
              ...(booking.startTime ? { start_time: booking.startTime } : {}),
              ...(booking.notes ? { notes: booking.notes } : {}),
              ...(booking.contactPhone ? { contact_phone: booking.contactPhone } : {}),
              ...(booking.guideId !== undefined && booking.guideId !== null
                ? { guide_id: Number(booking.guideId) }
                : {}),
              ...(booking.agencyId ? { agency_id: booking.agencyId } : {}),
            }),
          });
          if (quoteRes.status === 401) {
            const refreshed = await refreshTokens();
            if (refreshed) {
              const nextToken = useAuthStore.getState().accessToken;
              if (nextToken) return attempt(nextToken);
            }
          }
          if (!quoteRes.ok) return quoteRes;
          const quote = await quoteRes.json().catch(() => null);

          // Step 2: create — idempotent via client_reference + quote_id.
          const response = await fetch(getApiUrl('/bookings/'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              experience_id: Number(booking.experienceId) || 0,
              experience_title: booking.experienceTitle,
              city: booking.city,
              date: booking.date,
              ...(booking.checkout ? { checkout: booking.checkout } : {}),
              guests: booking.guests,
              price: booking.price,
              image: booking.image,
              client_reference: booking.id,
              ...(quote?.quote_id ? { quote_id: quote.quote_id } : {}),
              ...(booking.startTime ? { start_time: booking.startTime } : {}),
              ...(booking.notes ? { notes: booking.notes } : {}),
              ...(booking.contactPhone ? { contact_phone: booking.contactPhone } : {}),
              ...(booking.guideId !== undefined && booking.guideId !== null
                ? { guide_id: Number(booking.guideId) }
                : {}),
              ...(booking.agencyId ? { agency_id: booking.agencyId } : {}),
            }),
          });
          if (response.status === 401) {
            const refreshed = await refreshTokens();
            if (refreshed) {
              const nextToken = useAuthStore.getState().accessToken;
              if (nextToken) return attempt(nextToken);
            }
          }
          return response;
        };

        // Keep the traveler view responsive, then persist the same booking so
        // the assigned guide can see it from their own account.
        try {
          const response = await attempt(accessToken);
          if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            refuse(
              error.detail ||
                'This guide is unavailable. Please choose another guide or another date.'
            );
            return null;
          }
          // The server assigns the booking id; keep it so the confirmation can
          // show the real reference instead of the local placeholder.
          const saved: { id?: number | string } | null = await response.json().catch(() => null);
          const savedBooking: Booking =
            saved?.id !== undefined && saved?.id !== null
              ? { ...booking, id: String(saved.id) }
              : booking;
          set((state) => ({ bookings: [...state.bookings, savedBooking] }));
          return savedBooking;
        } catch (error) {
          console.error('Failed to save booking:', error);
          refuse('Unable to save your booking. Please choose another guide or another date.');
          return null;
        }
      },
      cancelBooking: async (id) => {
        const { accessToken, refreshTokens } = useAuthStore.getState();
        if (!accessToken) return false;

        const attempt = async (token: string): Promise<Response> => {
          const response = await fetch(getApiUrl(`/bookings/${id}/cancel`), {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.status === 401) {
            const refreshed = await refreshTokens();
            if (refreshed) {
              const nextToken = useAuthStore.getState().accessToken;
              if (nextToken) return attempt(nextToken);
            }
          }
          return response;
        };

        try {
          const response = await attempt(accessToken);
          if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            emitToast(error.detail || 'Unable to cancel this booking. Please try again.', 'error');
            return false;
          }
          set((state) => ({
            bookings: state.bookings.map((b) =>
              b.id === id ? { ...b, status: 'cancelled' } : b
            ),
          }));
          return true;
        } catch (error) {
          console.error('Failed to cancel booking:', error);
          emitToast('Unable to cancel this booking. Please try again.', 'error');
          return false;
        }
      },
      deleteBooking: (id) =>
        set((state) => ({
          bookings: state.bookings.filter((b) => b.id !== id)
        })),
      archiveBooking: async (id) => {
        const { accessToken, refreshTokens } = useAuthStore.getState();
        if (!accessToken) return;
        const attempt = async (token: string): Promise<Response> => {
          const response = await fetch(getApiUrl(`/bookings/${id}/archive`), {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.status === 401) {
            const refreshed = await refreshTokens();
            if (refreshed) {
              const nextToken = useAuthStore.getState().accessToken;
              if (nextToken) return attempt(nextToken);
            }
          }
          return response;
        };
        try {
          const response = await attempt(accessToken);
          if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            emitToast(error.detail || 'Unable to archive this booking.', 'error');
            return;
          }
          set((state) => ({
            bookings: state.bookings.map((b) =>
              b.id === id ? { ...b, status: 'archived' } : b
            ),
          }));
        } catch {
          emitToast('Unable to archive this booking.', 'error');
        }
      }
    }),
    {
      name: 'booking-storage',
    }
  )
);
