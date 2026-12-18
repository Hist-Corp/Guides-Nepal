import { describe, expect, it } from 'vitest';
import { getAvailableGuides } from '../../utils/guides';

const sujal = { id: 2, name: 'Sujal', rating: 4.95, reviews: 89 };
const ram = { id: 9, name: 'Ram LAang', rating: 4.8, reviews: 0 };

describe('getAvailableGuides', () => {
  it('keeps a guide the traveller already booked', () => {
    expect(getAvailableGuides([sujal, ram]).map((g) => g.id)).toEqual([2, 9]);
  });

  it('hides the signed-in guide and guides with no slots left', () => {
    const own = { id: 5, name: 'Own', rating: 5, reviews: 1, userId: 7 };
    const full = { id: 3, name: 'Priya', rating: 4.9, reviews: 10, availableSlots: 0 };
    const list = getAvailableGuides([sujal, own, full, ram], 7);
    expect(list.map((g) => g.id)).toEqual([2, 9]);
  });
});
