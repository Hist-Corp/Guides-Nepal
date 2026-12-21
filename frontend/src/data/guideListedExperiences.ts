import { kathmanduRichData } from './kathmanduRichData';
import { pokharaRichData } from './pokharaRichData';
import { lalitpurRichData } from './lalitpurRichData';
import { bhaktapurRichData } from './bhaktapurRichData';
import { bharatpurRichData } from './bharatpurRichData';

export interface ListedExperience {
  /** Public experience id the booking form sends for this catalogue entry. */
  id: number;
  key: string;
  slug: string;
  title: string;
  category: string;
  city: string;
  duration: string;
  price: number;
  /** Maximum guests the guide can take (default 10). */
  maxGuests: number;
  /** Currently booked guests. */
  bookedGuests: number;
  path: string;
  /** The guide's name as listed on the experience page. */
  listedGuideName?: string;
  /** The regional manager who assigned this experience. */
  assignedBy?: string;
}

const allRichData = [
  ...kathmanduRichData,
  ...pokharaRichData,
  ...lalitpurRichData,
  ...bhaktapurRichData,
  ...bharatpurRichData,
];

const norm = (s: string) => s.trim().toLowerCase();

// Assigned catalogue listings carry legacy backend ids that can collide with a
// city catalogue id, so resolve the real id by the public slug instead.
const catalogueIdBySlug = new Map<string, number>();
const catalogueTitleById = new Map<number, string>();
for (const exp of allRichData) {
  if (exp.slug && !catalogueIdBySlug.has(exp.slug)) catalogueIdBySlug.set(exp.slug, exp.id);
  if (exp.title && !catalogueTitleById.has(exp.id)) catalogueTitleById.set(exp.id, exp.title);
}

/** City catalogue id for a public experience slug, if the slug is in a catalogue. */
export function getCatalogueExperienceIdBySlug(slug?: string | null): number | undefined {
  return slug ? catalogueIdBySlug.get(slug) : undefined;
}

/** Title of a city catalogue experience by its public id. */
export function getCatalogueExperienceTitleById(id?: number | null): string | undefined {
  return id == null ? undefined : catalogueTitleById.get(id);
}

export function getGuideListedExperiences(names: (string | undefined | null)[]): ListedExperience[] {
  const provided = names.map((n) => norm(n ?? '')).filter(Boolean);
  if (provided.length === 0) return [];

  const seen = new Set<string>();
  const result: ListedExperience[] = [];

  for (const exp of allRichData) {
    const guides = exp.guides ?? [];
    // Which guide in this experience's guide list matches the logged-in guide?
    // That name is what we show under "Listed as:" on the catalogue card — not
    // the first guide in the static array, which may be a different person.
    let matchedGuideName: string | undefined;
    for (const g of guides) {
      const guideName = norm(g.name);
      const guideFirst = guideName.split(/\s+/)[0];
      if (provided.some((n) => n === guideName || n === guideFirst)) {
        matchedGuideName = g.name;
        break;
      }
    }
    if (!matchedGuideName) continue;

    const key = `${exp.city ?? ''}-${exp.slug}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const city = exp.city ?? '';
    // Catalogue experiences are static data — assigned generically by Regional Manager
    const assignedBy = 'Regional Manager';

    result.push({
      id: exp.id,
      key,
      slug: exp.slug,
      title: exp.title,
      category: exp.type ?? '',
      city,
      duration: exp.duration ?? '',
      price: exp.price ?? 0,
      maxGuests: exp.maxGuests ?? 10,
      bookedGuests: exp.bookedGuests ?? 0,
      path: `/city/${city.toLowerCase()}/experience/${exp.slug}`,
      listedGuideName: matchedGuideName,
      assignedBy,
    });
  }

  return result;
}
