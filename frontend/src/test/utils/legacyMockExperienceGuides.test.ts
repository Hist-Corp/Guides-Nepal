import { describe, expect, it, vi } from 'vitest';

vi.mock('../../services/guidesApi', () => {
  const guide = {
    id: 901,
    name: 'Assigned Guide',
    image: '/images/guide.jpg',
    role: 'Local Guide',
    rating: 4.9,
    reviews: 12,
    bio: 'Leads the old mock experience.',
    languages: ['English'],
    verified: true,
    cities: ['Kathmandu'],
    gallery: [],
    is_active: true,
  };
  return {
    default: {
      getExperiences: vi.fn().mockResolvedValue([
        {
          id: 2,
          slug: 'kathmandu-hidden-gems',
          title: 'Hidden Gems of Kathmandu',
          city: 'Kathmandu',
          heroImage: '/images/hero.jpg',
          description: 'Old mock experience.',
          host: guide,
          guides: [guide],
        },
      ]),
    },
  };
});

import {
  experienceSlugPath,
  getCanonicalExperienceBySlug,
  getExperienceCity,
} from '../../utils/canonicalExperience';
import { fetchAssignedGuides } from '../../utils/approvedGuides';

const oldMockSlugs = [
  ['kathmandu-hidden-gems', '/experience/kathmandu-hidden-gems', 'highlights-hidden-gems-kathmandu'],
  ['pokhara-sunrise-trek', '/trek/pokhara-sunrise-trek', 'sarangkot-sunrise-hike'],
  ['lalitpur-art-walk', '/experience/lalitpur-art-walk', 'patans-hidden-courtyards'],
  ['chitwan-wildlife-safari', '/experience/chitwan-wildlife-safari', 'chitwan-jungle-safari'],
  ['tharu-cultural-experience', '/experience/tharu-cultural-experience', 'tharu-village-culture-tour'],
  ['kathmandu-street-food', '/experience/kathmandu-street-food', 'taste-of-kathmandu-street-food'],
  ['bhaktapur-pottery-workshop', '/experience/bhaktapur-pottery-workshop', 'pottery-making-class'],
] as const;

describe('legacy mock experience guides', () => {
  it('keeps old mock slugs on the legacy page instead of redirecting to a different city page', () => {
    for (const [slug, legacyPath, citySlug] of oldMockSlugs) {
      expect(getCanonicalExperienceBySlug(slug)).toBeUndefined();
      expect(getExperienceCity(slug)).toBeUndefined();
      expect(experienceSlugPath(slug)).toBe(legacyPath);
      expect(experienceSlugPath(slug)).not.toBe(experienceSlugPath(citySlug));
    }
  });

  it('finds the guide assigned to the old mock experience', async () => {
    const guides = await fetchAssignedGuides(
      'kathmandu-hidden-gems',
      'Hidden Gems of Kathmandu'
    );
    expect(guides.map((guide) => guide.name)).toEqual(['Assigned Guide']);
  });
});
