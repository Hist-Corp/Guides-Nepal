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
  city?: string | null;
  region?: string | null;
  verified: boolean;
  rating: number;
  reviews: number;
  guide_count: number;
  guide_ids: number[];
  guides: AgencyGuide[];
}

export async function fetchExperienceAgencies(
  experienceId?: number | string | null
): Promise<ExperienceAgency[]> {
  if (experienceId === null || experienceId === undefined || experienceId === '') return [];
  try {
    const response = await fetch(
      getApiUrl(`/agencies?experience_id=${encodeURIComponent(String(experienceId))}`)
    );
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? (data as ExperienceAgency[]) : [];
  } catch {
    return [];
  }
}
