import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBookingStore, type Booking } from '../../store/bookingStore';
import { useAuthStore } from '../../store/authStore';

interface RequestCall {
  url: string;
  method?: string;
  body: Record<string, unknown> | null;
}

const json = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => data,
});

describe('booking through an agency', () => {
  let calls: RequestCall[] = [];

  beforeEach(() => {
    calls = [];
    useAuthStore.setState({ accessToken: 'test-token', isAuthenticated: true });
    useBookingStore.setState({ bookings: [] });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
        calls.push({ url, method: init?.method, body });
        if (url.includes('/bookings/availability/guides')) return json({ guide_ids: [2] });
        if (url.endsWith('/bookings/quote')) return json({ quote_id: 'quote-1' });
        if (url.endsWith('/bookings/')) return json({ id: 501 });
        throw new Error(`Unexpected request: ${url}`);
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the chosen agency with the quote and the booking', async () => {
    const booking: Booking = {
      id: 'local-1',
      experienceId: 200016,
      experienceTitle: '10 Tastings: Kathmandu Street Food',
      city: 'Kathmandu',
      date: '2026-12-20',
      guests: 2,
      price: 45,
      image: '/food.jpg',
      status: 'upcoming',
      guideId: 2,
      guideName: 'Sujal',
      agencyId: 62,
      agencyName: 'Himalayan Trails Collective',
    };

    const saved = await useBookingStore.getState().addBooking(booking);

    expect(saved?.id).toBe('501');
    const quote = calls.find((call) => call.url.endsWith('/bookings/quote'));
    const create = calls.find(
      (call) => call.method === 'POST' && call.url.endsWith('/bookings/')
    );
    expect(quote?.body).toMatchObject({ agency_id: 62, guide_id: 2 });
    expect(create?.body).toMatchObject({ agency_id: 62, guide_id: 2 });
    expect(useBookingStore.getState().bookings).toHaveLength(1);
  });
});
