import { bhaktapurRichData } from '../data/bhaktapurRichData';
import { bharatpurRichData } from '../data/bharatpurRichData';
import { kathmanduRichData } from '../data/kathmanduRichData';
import { lalitpurRichData } from '../data/lalitpurRichData';
import { pokharaRichData } from '../data/pokharaRichData';
import { trekRoutes } from '../pages/TrekHikingPage';
import { cookingExperiencesData } from '../pages/cooking/CookingExperiencePage';
import type { GuideCategory } from '../services/guideDashboardApi';

export const LOCAL_EXPERIENCE_ID_OFFSET = 300_000;

export interface LocalExperienceOption {
  id: number;
  title: string;
  city: string;
  price: number;
  category: GuideCategory;
  experience_type: string;
  slug: string;
}

const normalizeCategory = (raw: string | undefined): GuideCategory => {
  const value = (raw || '').trim().toLowerCase();
  if (value === 'trekking' || value === 'tour' || value === 'specialized') {
    return value as GuideCategory;
  }
  if (
    value.includes('trek') ||
    value.includes('hik') ||
    value.includes('climb') ||
    value.includes('summit') ||
    value.includes('expedition')
  ) {
    return 'trekking';
  }
  if (
    value.includes('cook') ||
    value.includes('food') ||
    value.includes('culinary') ||
    value.includes('workshop') ||
    value.includes('craft') ||
    value.includes('class') ||
    value.includes('pottery')
  ) {
    return 'specialized';
  }
  return 'tour';
};

const inferCityFromSlug = (slug: string): string => {
  if (slug.includes('pokhara')) return 'Pokhara';
  if (slug.includes('bhaktapur')) return 'Bhaktapur';
  if (slug.includes('changu')) return 'Bhaktapur';
  if (slug.includes('patan') || slug.includes('lalitpur')) return 'Lalitpur';
  if (slug.includes('chitwan') || slug.includes('bharatpur')) return 'Bharatpur';
  if (slug.includes('everest') || slug.includes('khumbu') || slug.includes('lukla')) return 'Everest Region';
  if (slug.includes('khopra') || slug.includes('mardi') || slug.includes('annapurna') || slug.includes('poon')) {
    return 'Annapurna Region';
  }
  if (slug.includes('langtang')) return 'Langtang Region';
  if (slug.includes('helambu') || slug.includes('gosainkunda')) return 'Helambu & Langtang';
  if (slug.includes('shivapuri')) return 'Shivapuri National Park';
  if (slug.includes('dhulikhel')) return 'Dhulikhel';
  if (slug.includes('nagarkot')) return 'Nagarkot';
  return 'Kathmandu';
};

const hash = (value: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/**
 * Every public-catalogue experience the guide can request to be assigned to,
 * drawn from the three top-level groups: treks/hikes, city experiences and
 * culinary skills. These are not in the database, so they carry namespaced ids
 * (LOCAL_EXPERIENCE_ID_OFFSET + ...) and are accepted by the backend as
 * client-catalogue experiences.
 */
export const getLocalExperienceCatalog = (): LocalExperienceOption[] => {
  const used = new Set<number>();
  const makeId = (slug: string, city: string): number => {
    let id = LOCAL_EXPERIENCE_ID_OFFSET + (hash(`${city.toLowerCase()}|${slug}`) % 90_000);
    while (used.has(id)) id += 1;
    used.add(id);
    return id;
  };

  const seeds: Array<{ slug: string; title: string; city: string; price: number; type: string }> = [];

  for (const arr of [kathmanduRichData, pokharaRichData, bhaktapurRichData, lalitpurRichData, bharatpurRichData]) {
    for (const exp of arr) {
      seeds.push({
        slug: exp.slug,
        title: exp.title,
        city: exp.city || '',
        price: exp.price ?? 0,
        type: exp.type || 'Experience',
      });
    }
  }
  for (const trek of trekRoutes) {
    seeds.push({
      slug: trek.slug,
      title: trek.title,
      city: inferCityFromSlug(trek.slug),
      price: trek.price,
      type: trek.type || 'Trekking',
    });
  }
  for (const cooking of cookingExperiencesData) {
    seeds.push({
      slug: cooking.slug,
      title: cooking.title,
      city: 'Kathmandu',
      price: cooking.price,
      type: cooking.host?.type || 'Cooking Class',
    });
  }

  const seen = new Set<string>();
  const unique: LocalExperienceOption[] = [];
  for (const seed of seeds) {
    const city = (seed.city || '').trim() || 'Kathmandu';
    const key = `${seed.slug}::${city.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({
      id: makeId(seed.slug, city),
      title: seed.title,
      city,
      price: seed.price,
      category: normalizeCategory(seed.type),
      experience_type: seed.type,
      slug: seed.slug,
    });
  }
  return unique;
};
