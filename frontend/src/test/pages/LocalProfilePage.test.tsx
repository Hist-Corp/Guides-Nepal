import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LocalProfilePage from '../../pages/LocalProfilePage';

// The page owns the profile thread; Header/Footer only add stores and context
// noise around it.
vi.mock('../../components/common/Header', () => ({ Header: () => null }));
vi.mock('../../components/common/Footer', () => ({ Footer: () => null }));

vi.mock('../../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    formatPrice: (amount: number) => `$${amount}`,
  }),
}));

vi.mock('../../store/authStore', () => {
  const state = {
    user: { email: 'traveler@example.com', firstName: 'Test' },
    accessToken: 'test-token',
    isAuthenticated: true,
  };
  const useAuthStore = (selector?: (value: typeof state) => unknown) =>
    selector ? selector(state) : state;
  return { useAuthStore };
});

// The guide exists in the static catalog, so a failed profile fetch still
// renders the public profile.
vi.mock('../../services/guidesApi', () => ({
  default: {
    getGuideProfileBySlug: vi.fn().mockRejectedValue(new Error('no api')),
    getGuideProfile: vi.fn().mockRejectedValue(new Error('no api')),
  },
}));

const jsonResponse = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

const renderProfile = () =>
  render(
    <MemoryRouter initialEntries={['/guidesprofile/sujal']}>
      <Routes>
        <Route path="/guidesprofile/:slug" element={<LocalProfilePage />} />
      </Routes>
    </MemoryRouter>
  );

const mockReviews = (reviews: unknown[]) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/reviews/can-review')) {
        return jsonResponse({ can_review: false });
      }
      if (url.includes('/reviews/')) {
        return jsonResponse(reviews);
      }
      return jsonResponse({});
    })
  );

describe('LocalProfilePage rating summary', () => {
  beforeEach(() => {
    mockReviews([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('averages the live reviews instead of the seeded catalog rating', async () => {
    mockReviews([
      { id: 1, rating: 4, comment: 'Test Review', user_name: 'Test Traveler' },
      { id: 2, rating: 5, comment: 'Great walk', user_name: 'Second Traveller' },
    ]);

    renderProfile();

    expect((await screen.findAllByText('4.50')).length).toBeGreaterThan(0);
    expect(screen.getByText('(2 reviews)')).toBeInTheDocument();
    expect(screen.getByText('Test Review')).toBeInTheDocument();
    // 4.95 / 89 are the seeded catalog numbers and must not stand in for reviews.
    expect(screen.queryByText('4.95')).toBeNull();
    expect(screen.queryByText('(89 reviews)')).toBeNull();
  });

  it('says "No reviews yet" when the guide has no live reviews', async () => {
    renderProfile();

    expect((await screen.findAllByText('No reviews yet')).length).toBe(2);
    expect(screen.queryByText('0.00')).toBeNull();
    expect(screen.queryByText('4.95')).toBeNull();
  });

  it('offers the review button to a traveller who can review the guide', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/reviews/can-review')) {
          return jsonResponse({ can_review: true, booking_id: 2 });
        }
        return jsonResponse([]);
      })
    );

    renderProfile();

    expect(await screen.findByRole('button', { name: 'Leave a review' })).toBeInTheDocument();
  });

  it('hides the review button when the traveller cannot review the guide', async () => {
    renderProfile();

    expect(
      await screen.findByText(
        'Only travellers who completed a trip with Sujal can leave a review, one per trip.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave a review' })).toBeNull();
  });
});
