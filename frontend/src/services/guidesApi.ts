import axios from 'axios';
import { API_BASE_URL } from '../config/api';

export interface Guide {
  id: number;
  /** Public profile slug, used by ``/guidesprofile/:slug``. */
  slug?: string | null;
  /** Login account id of the guide, when the backend knows it. */
  userId?: number | null;
  name: string;
  image: string;
  role: string;
  rating: number;
  reviews: number;
  bio: string;
  languages: string[];
  /** Specialties shown as capsules on the public profile. */
  specialties?: string[];
  verified: boolean;
  livesIn?: string;
  cities: string[];
  gallery: string[];
  is_active: boolean;
  responseTime?: string | null;
  // Approved assignment terms for an experience, when the backend knows them.
  price?: number | null;
  slots?: number | null;
}

export interface GuideProfileExperience {
  slug: string;
  /** Numeric booking id; links the profile offer to guide availability. */
  experienceId?: number | null;
  title: string;
  city?: string | null;
  category?: string | null;
  heroImage: string;
  price: number;
  duration?: string | null;
  rating: number;
  reviews: number;
  availableSlots?: number | null;
}

/** Everything the public guide profile page renders. */
export interface GuideProfileDocument {
  id: number;
  label: string;
  doc_type: string;
  stored_name: string;
  content_type: string;
  uploaded_at: string;
}

export interface GuideProfile extends Guide {
  memberSince?: string | null;
  region?: string | null;
  stats: {
    experiences: number;
    cities: number;
    languages: number;
    rating: number;
    reviews: number;
  };
  experiences: GuideProfileExperience[];
  profile_documents?: GuideProfileDocument[];
  /** Support the guide offers travellers during a trip, written by the guide. */
  trip_support?: string | null;
}

export interface GuideProfileDocsResponse {
  profile_documents: GuideProfileDocument[];
  trip_support?: string;
  specialties?: string[];
  /** Public `/guidesprofile/:slug` address, used by the live preview. */
  public_slug?: string;
}

export interface GuideAvailabilityDay {
  date: string;
  status: 'available' | 'limited' | 'booked' | 'unavailable' | string;
}

export interface GuideDayOffer {
  experience_id: number;
  price_per_person: number | null;
}

export interface Experience {
  id: number;
  slug: string;
  title: string;
  city: string;
  category?: string;
  heroImage: string;
  description: string;
  price?: number;
  duration?: string;
  rating?: number;
  reviews?: number;
  host: Guide;
  // Guides a Regional Head approved for this experience ("Who you'll meet").
  guides?: Guide[];
  // Live capacity of a published guide listing, used by the booking card.
  maxGuests?: number | null;
  bookedGuests?: number | null;
  availableSlots?: number | null;
}

export const guidesApi = {
  // Get all guides
  getGuides: async (city?: string): Promise<Guide[]> => {
    const params = city ? { city } : {};
    const response = await axios.get(`${API_BASE_URL}/guides`, { params });
    return response.data;
  },

  // Get single guide by ID
  getGuide: async (id: number): Promise<Guide> => {
    const response = await axios.get(`${API_BASE_URL}/guides/${id}`);
    return response.data;
  },

  // Full public guide profile: bio, languages, cities, gallery and the
  // experiences the guide leads.
  getGuideProfile: async (id: number): Promise<GuideProfile> => {
    const response = await axios.get(`${API_BASE_URL}/guides/${id}/profile`);
    return response.data;
  },

  // Same payload, addressed by the public profile slug.
  getGuideProfileBySlug: async (slug: string): Promise<GuideProfile> => {
    const response = await axios.get(
      `${API_BASE_URL}/guides/by-slug/${encodeURIComponent(slug)}`
    );
    return response.data;
  },

  // Public availability calendar for one month of a guide's profile.
  getGuideAvailability: async (
    id: number,
    year: number,
    month: number,
    experienceIds?: number[],
  ): Promise<{ days: GuideAvailabilityDay[] }> => {
    const response = await axios.get(`${API_BASE_URL}/guides/${id}/availability`, {
      // Unique query value and no-cache headers make every profile visit fetch fresh data.
      params: {
        year,
        month,
        ...(experienceIds?.length
          ? { experience_ids: experienceIds.join(',') }
          : {}),
        _t: Date.now(),
      },
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    return response.data;
  },

  // Open offers and their prices for one date on a guide's profile.
  getGuideDayAvailability: async (
    id: number,
    date: string,
    experienceIds?: number[],
  ): Promise<{ date: string; offers: GuideDayOffer[] }> => {
    const response = await axios.get(`${API_BASE_URL}/guides/${id}/availability/day`, {
      params: {
        date,
        ...(experienceIds?.length
          ? { experience_ids: experienceIds.join(',') }
          : {}),
        _t: Date.now(),
      },
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    });
    return response.data;
  },

  // Get all experiences
  getExperiences: async (city?: string, type?: string, search?: string): Promise<Experience[]> => {
    const params: Record<string, string> = {};
    if (city) params.city = city;
    if (type) params.type = type;
    if (search) params.search = search;
    
    const response = await axios.get(`${API_BASE_URL}/experiences`, { params });
    return response.data;
  },

  // Get single experience by slug
  getExperience: async (slug: string): Promise<Experience> => {
    const response = await axios.get(`${API_BASE_URL}/experiences/${slug}`);
    return response.data;
  },

  // Signed-in guide uploaded profile documents (certificates/images).
  getMyProfileDocs: async (token: string): Promise<GuideProfileDocsResponse> => {
    const { data } = await axios.get(`${API_BASE_URL}/guide/profile/`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data;
  },

  uploadCertificate: async (
    token: string,
    form: FormData,
  ): Promise<GuideProfileDocsResponse> => {
    const { data } = await axios.put(`${API_BASE_URL}/guide/profile/`, form, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data;
  },

  // Store an image for the guide's public profile and return its URL.
  uploadProfileImage: async (token: string, file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await axios.post(`${API_BASE_URL}/guide/profile/image`, form, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data.url as string;
  },

  // Save every guide-owned profile field edited in the live preview.
  updateProfileSettings: async (
    token: string,
    payload: Record<string, unknown>,
  ): Promise<{
    status: string;
    public_slug: string;
    firstName?: string | null;
    lastName?: string | null;
    profile: GuideProfile;
  }> => {
    const { data } = await axios.patch(`${API_BASE_URL}/guide/profile/settings`, payload, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data;
  },

  // Save the "Trip Support" text shown on the public profile.
  updateTripSupport: async (
    token: string,
    tripSupport: string,
  ): Promise<{ trip_support: string; public_slug?: string }> => {
    const { data } = await axios.put(
      `${API_BASE_URL}/guide/profile/support`,
      { trip_support: tripSupport },
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return data;
  },

  // Save the "Specialties" list shown as capsules on the public profile.
  updateSpecialties: async (
    token: string,
    specialties: string[],
  ): Promise<{ specialties: string[] }> => {
    const { data } = await axios.put(
      `${API_BASE_URL}/guide/profile/specialties`,
      { specialties },
      { headers: { Authorization: `Bearer ${token}` } },
    );
    return data;
  },

  deleteProfileDocument: async (
    token: string,
    documentId: number,
  ): Promise<{ status: string }> => {
    const { data } = await axios.delete(`${API_BASE_URL}/guide/profile/documents/${documentId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data;
  },
};

export default guidesApi;