import { act, render, screen, fireEvent, within, waitFor } from '../../test/utils';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExperiencePage from '../../pages/ExperiencePage';
import guidesApi, { type Experience as ApiExperience } from '../../services/guidesApi';
import { useAuthStore } from '../../store/authStore';
import { useBookingStore } from '../../store/bookingStore';
import { useUIStore } from '../../store/uiStore';

// Header and Price read context hooks that normally need providers; mock the
// contexts the same way HomePage.test does so the page renders standalone.
vi.mock('../../contexts/CurrencyContext', () => ({
  CurrencyProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useCurrency: () => ({
    currentCurrency: 'EUR',
    setCurrentCurrency: vi.fn(),
    convertPrice: (amount: number) => amount,
    formatPrice: (amount: number) => `€${amount}`,
    currencyInfo: { code: 'EUR', name: 'Euro', label: 'EUR - €' },
    exchangeRates: { EUR: 1 },
    isLoading: false,
    lastUpdateTime: null,
  }),
}));

vi.mock('../../contexts/CartContext', () => ({
  CartProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useCart: () => ({
    items: [],
    addItem: vi.fn(),
    removeItem: vi.fn(),
    updateQuantity: vi.fn(),
    clearCart: vi.fn(),
    getTotalItems: () => 0,
    getTotalPrice: () => 0,
  }),
}));

// The month grid is exercised in BookingCalendar's own tests. A single fake
// picker drives the page's date state from both the card and the sheet.
vi.mock('../../components/common/BookingCalendar', () => ({
  BookingCalendar: ({ onChange }: { onChange: (ci: string, co: string) => void }) => (
    <button type="button" onClick={() => onChange('2026-06-01', '')}>
      Pick date
    </button>
  ),
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/hike/shivapuri-day-hike']}>
      <Routes>
        <Route path="/hike/:slug" element={<ExperiencePage />} />
        <Route path="/bookings" element={<div>Bookings page</div>} />
      </Routes>
    </MemoryRouter>
  );

const openSheet = () => fireEvent.click(screen.getByRole('button', { name: 'Show dates' }));
const dialog = () => screen.getByRole('dialog', { name: /configure booking/i });
const confirmButton = () => within(dialog()).getByRole('button', { name: 'Book Now' });

describe('ExperiencePage', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: false,
      user: null,
      accessToken: null,
      refreshToken: null,
    });
    useBookingStore.setState({ bookings: [] });
    useUIStore.setState({ isBookingSheetOpen: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders the tour with the sticky mobile footer (price + Book Now)', () => {
    renderPage();
    expect(
      screen.getByRole('heading', { name: 'Shivapuri National Park Hike' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show dates' })).toBeInTheDocument();
    // Card CTA + sticky footer CTA (sheet closed).
    expect(screen.getAllByRole('button', { name: 'Book Now' })).toHaveLength(2);
    expect(screen.getAllByText('€29').length).toBeGreaterThan(0);
  });

  it('opens the configure-booking sheet from the sticky footer and flags the ui store', () => {
    renderPage();
    openSheet();
    expect(dialog()).toBeInTheDocument();
    expect(useUIStore.getState().isBookingSheetOpen).toBe(true);
  });

  it('validates date and login in the sheet, then books and routes to bookings', async () => {
    renderPage();
    openSheet();

    // Date is required first.
    fireEvent.click(confirmButton());
    expect(within(dialog()).getByText('Please select a date')).toBeInTheDocument();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Pick date' }));

    // Then login.
    fireEvent.click(confirmButton());
    expect(within(dialog()).getByText('Please log in to book this experience')).toBeInTheDocument();

    const testAccessToken = process.env.TEST_ACCESS_TOKEN ?? 'test-access-token';
    act(() => {
      useAuthStore.setState({ isAuthenticated: true, accessToken: testAccessToken });
    });
    // addBooking checks availability, quotes the price, then persists the
    // booking through POST /bookings/ with the bearer token.
    const jsonResponse = (body: unknown) =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/bookings/availability/guides')) {
        const ids = new URL(url).searchParams.get('guide_ids')?.split(',').filter(Boolean) ?? [];
        return jsonResponse({ guide_ids: ids });
      }
      if (url.includes('/bookings/availability')) return jsonResponse({ available: true });
      if (url.includes('/bookings/quote')) return jsonResponse({ quote_id: 'quote-1' });
      return jsonResponse({ id: 1 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // A guide must be picked before the booking can go through.
    const guideButton = within(dialog())
      .getAllByRole('button')
      .find((button) => button.getAttribute('aria-pressed') !== null);
    expect(guideButton).toBeDefined();
    fireEvent.click(guideButton!);
    // Picking a guide clears the date, so pick it again before booking.
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Pick date' }));
    fireEvent.click(confirmButton());

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /booking confirmed/i })).toBeInTheDocument()
    );
    expect(screen.getAllByText(/2026-06-01/).length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/bookings\/$/),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: `Bearer ${testAccessToken}` }),
      })
    );

    const bookings = useBookingStore.getState().bookings;
    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({
      date: '2026-06-01',
      experienceTitle: 'Shivapuri National Park Hike',
    });

    fireEvent.click(screen.getByRole('button', { name: /view my bookings/i }));
    expect(screen.getByText('Bookings page')).toBeInTheDocument();
    expect(useUIStore.getState().isBookingSheetOpen).toBe(false);
  });

  it('shows the guide listing category, area, difficulty, meeting point and itinerary', async () => {
    const listing: ApiExperience = {
      id: 200016,
      slug: 'guide-16',
      title: 'Chhapiya Village Walk',
      city: 'Pokhara',
      category: 'Cultural',
      area: 'Lakeside',
      difficulty: 'Moderate',
      meetingPoint: 'Phewa Lake gate',
      itinerary: 'Morning: walk along Phewa Lake.\nAfternoon: visit the old village.',
      heroImage: '/images/guide.jpg',
      description: 'A slow walk through Chhapiya with a local guide.',
      price: 38,
      duration: '3 hours',
      rating: 4.8,
      reviews: 0,
      maxGuests: 8,
      bookedGuests: 2,
      availableSlots: 6,
      host: {
        id: 9,
        name: 'Ram LAang',
        image: '/images/guide.jpg',
        role: 'Experience Guide',
        rating: 4.8,
        reviews: 0,
        bio: '',
        languages: ['English', 'Nepali'],
        verified: false,
        cities: ['Pokhara'],
        gallery: [],
        is_active: true,
      },
      guides: [],
    };
    vi.spyOn(guidesApi, 'getExperiences').mockResolvedValue([listing]);
    const jsonResponse = (body: unknown) =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes('/reviews/')) return jsonResponse([]);
      return jsonResponse({});
    }));

    render(
      <MemoryRouter initialEntries={['/experience/guide-16']}>
        <Routes>
          <Route path="/experience/:id" element={<ExperiencePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Chhapiya Village Walk' })
    ).toBeInTheDocument();
    expect(screen.getByText('Cultural')).toBeInTheDocument();
    expect(screen.getByText('Lakeside')).toBeInTheDocument();
    expect(screen.getByText('Moderate')).toBeInTheDocument();
    expect(screen.getByText('Phewa Lake gate')).toBeInTheDocument();
    expect(screen.getByText(/Morning: walk along Phewa Lake/)).toBeInTheDocument();
  });
});
