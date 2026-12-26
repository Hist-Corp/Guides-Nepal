import { getApiUrl } from '../config/api';

/** One guide an agency will put on the experience. */
export interface AgencyGuide {
  id: number;
  name: string;
  image: string;
  role?: string | null;
}

/** A host/agency that offers the experience (GET /agencies). */
export interface ExperienceAgency {
  id: number;
  name: string;
  image: string;
  bio?: string | null;
  phone?: string | null;
  city?: string | null;
  region?: string | null;
  verified: boolean;
  rating: number;
  reviews: number;
  guide_count: number;
  guide_ids: number[];
  guides: AgencyGuide[];
  /** Whether the agency opened the requested date on its own calendar. */
  available?: boolean;
}

/** Fetch with an abort timeout so a slow backend cannot leave loading states stuck. */
const fetchWithTimeout = async (url: string, ms: number, init?: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

export async function fetchExperienceAgencies(
  experienceId?: number | string | null,
  options?: { date?: string | null; checkout?: string | null }
): Promise<ExperienceAgency[]> {
  if (experienceId === null || experienceId === undefined || experienceId === '') return [];
  const params = new URLSearchParams({ experience_id: String(experienceId) });
  if (options?.date) params.set('date', options.date);
  if (options?.checkout) params.set('checkout', options.checkout);
  try {
    const response = await fetchWithTimeout(getApiUrl(`/agencies?${params.toString()}`), 8000);
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? (data as ExperienceAgency[]) : [];
  } catch {
    return [];
  }
}

/**
 * Fresh public profile of one agency, read when the traveler opens it from an
 * experience page. "no-store" makes a saved agency profile change show at once.
 */
export async function fetchAgencyProfile(
  agencyId: number | string,
  experienceId?: number | string | null
): Promise<ExperienceAgency | null> {
  const params = new URLSearchParams();
  if (experienceId !== null && experienceId !== undefined && experienceId !== '') {
    params.set('experience_id', String(experienceId));
  }
  const query = params.toString();
  try {
    const response = await fetchWithTimeout(
      getApiUrl(`/agencies/${encodeURIComponent(String(agencyId))}${query ? `?${query}` : ''}`),
      8000,
      {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      }
    );
    if (!response.ok) return null;
    return (await response.json()) as ExperienceAgency;
  } catch {
    return null;
  }
}
