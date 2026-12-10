import { describe, expect, it } from 'vitest';
import { getAvailableGuides } from '../../utils/guides';
import type { Booking } from '../../store/bookingStore';

const sujal = { id: 2, name: 'Sujal', rating: 4.95, reviews: 89 };
const ram = { id: 9, name: 'Ram LAang', rating: 4.8, reviews: 0 };

const booking = (date: string, guideId: number, checkout?: string): Booking => ({
  id: `b-${date}-${guideId}`,
  experienceId: 200016,
  experienceTitle: 'Chhapiya Village Walk',
  city: 'Kathmandu',
  date,
  checkout,
  guests: 1,
  price: 380,
  image: '',
  status: 'upcoming',
  guideId,
});

const visible = (bookings: Booking[], date: string | null) =>
  getAvailableGuides([sujal, ram], bookings, 200016, 'Kathmandu', null, date);

describe('getAvailableGuides and the selected date', () => {
  it('hides the guide the traveller booked on that date', () => {
    expect(visible([booking('2026-12-11', 2)], '2026-12-11').map((g) => g.id)).toEqual([9]);
  });

  it('keeps the guide for a different date', () => {
    expect(visible([booking('2026-12-11', 2)], '2026-12-12').map((g) => g.id)).toEqual([2, 9]);
  });

  it('hides the guide on every night of a stay', () => {
    const stay = [booking('2026-12-11', 2, '2026-12-13')];
    expect(visible(stay, '2026-12-12').map((g) => g.id)).toEqual([9]);
    expect(visible(stay, '2026-12-14').map((g) => g.id)).toEqual([2, 9]);
  });

  it('hides nothing before a date is picked', () => {
    expect(visible([booking('2026-12-11', 2)], null).map((g) => g.id)).toEqual([2, 9]);
  });
});
