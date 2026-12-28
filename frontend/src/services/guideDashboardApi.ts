import { API_BASE_URL } from '../config/api';
import { useAuthStore } from '../store/authStore';

export type GuideCategory = 'trekking' | 'tour' | 'specialized';
export type GuideUpdateType = 'availability' | 'capacity' | 'booking' | 'schedule' | 'announcement';
export type GuideExperienceRequestType = 'experience' | 'booking';
export type GuideExperienceRequestStatus = 'pending' | 'approved' | 'rejected';

export interface GuideExperienceRequest {
  id: number;
  guide_user_id: number;
  experience_id: number | null;
  booking_id: number | null;
  request_type: GuideExperienceRequestType;
  price_per_person?: number | null;
  slots?: number | null;
  meeting_point?: string | null;
  status: GuideExperienceRequestStatus;
  reviewed_by: number | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_at: string | null;
  updated_at: string | null;
  guide_name?: string;
  guide_email?: string;
  guide_region?: string;
  /** Name resolved from the experience the request targets. */
  experience_title?: string | null;
  booking_title?: string;
  booking_date?: string;
}

export interface GuideExperienceRequestCreate {
  request_type: GuideExperienceRequestType;
  experience_id?: number;
  booking_id?: number;
  price_per_person?: number;
  slots?: number;
  meeting_point?: string;
}

export interface GuideExperienceRequestReview {
  status: GuideExperienceRequestStatus;
  review_notes?: string;
}

/** Human labels for the three built-in activity types. */
export const GUIDE_CATEGORY_LABELS: Record<GuideCategory, string> = {
  trekking: 'Hike / Trek',
  tour: 'Experience / Tour',
  specialized: 'Cooking / Workshop',
};

export interface GuideExperienceOption {
  id: number;
  title: string;
  city: string;
  price: number;
  /** Normalised activity type, used for display labels. */
  category: GuideCategory;
  /**
   * Raw category stored on the experience. It can be any type, not just the
   * three built-in ones, so the new-listing dropdown can show every option.
   */
  experience_type?: string;
}

export interface GuideBookingOption {
  id: number;
  experience_title: string;
  city: string;
  date: string;
  guests: number;
  price: number;
  status: string;
  traveler_name: string;
  traveler_email: string;
  traveler_phone: string | null;
  image?: string | null;
  checkout?: string | null;
  experience_id?: number | null;
}

export interface GuideListing {
  id: number;
  title: string;
  category: GuideCategory;
  city: string;
  area?: string | null;
  description: string;
  itinerary?: string | null;
  meeting_point?: string | null;
  duration: string;
  difficulty: string;
  price: number;
  max_guests: number | null;
  is_active: boolean;
  booked_guests: number;
  available_spots: number | null;
  occupancy_pct: number;
  /** "owned" rows are editable here; "assigned" rows come from a Regional Manager. */
  source?: 'owned' | 'assigned';
  can_edit?: boolean;
  can_delete?: boolean;
  assignment_id?: number;
  experience_id?: number;
  public_slug?: string;
  is_primary?: boolean;
  assigned_at?: string | null;
  managed_by?: string;
}

export interface GuideStatusItem {
  id: number;
  update_type: GuideUpdateType;
  message: string;
  listing_id?: number | null;
  area?: string | null;
  event_date?: string | null;
  current_capacity?: number | null;
  max_capacity?: number | null;
  is_active: boolean;
  created_at?: string | null;
}

export type GuideDayStatus = 'available' | 'unavailable' | 'booked';

export interface GuideAvailabilityDay {
  date: string;
  status: GuideDayStatus;
  bookings: number;
  /** Null until the day has a capacity row (i.e. before its first booking). */
  remaining: number | null;
  /** Guest slots the guide chose when opening the date; null if not set. */
  max_slots?: number | null;
  /** Price per person the guide set for the date; null if not set. */
  price_per_person?: number | null;
  /** Bookable slots for the date (the chosen slots, else the capacity row). */
  capacity?: number | null;
  /** True when an active lockup period blocks opening this date. */
  locked?: boolean;
}

export interface GuideLockupInfo {
  id: number;
  experience_id: number;
  experience_title: string | null;
  lockup_days: number;
  experience_start_date: string | null;
  is_active: boolean;
  window_start: string | null;
  window_end: string | null;
}

export type GuideLockupRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface GuideLockupRequest {
  id: number;
  lockup_id: number;
  experience_id: number;
  experience_title?: string | null;
  guide_user_id: number;
  interval_start: string;
  interval_end: string;
  reason: string;
  status: GuideLockupRequestStatus;
  approved_start?: string | null;
  approved_end?: string | null;
  decided_by_role?: string | null;
  decided_at?: string | null;
  decision_notes?: string | null;
  created_at?: string | null;
}

export interface GuideAvailabilityCalendar {
  start: string;
  end: string;
  days: GuideAvailabilityDay[];
  /** Lockup rule for the selected experience, when one is configured. */
  lockup?: GuideLockupInfo | null;
}

export interface GuideOpenedDate {
  date: string;
  /** Null for a whole-date opening shared by every experience. */
  experience_id: number | null;
  excluded_ids: number[];
  slots: number | null;
  price_per_person: number | null;
}

export interface GuideAvailabilitySummary {
  available_days: number;
  booked_days: number;
}

export interface GuideOnboarding {
  guide_user_id?: number;
  display_name?: string | null;
  expertise_areas: string[];
  cities: string[];
  languages: string[];
  bio?: string | null;
  years_experience?: string | null;
  default_max_guests: number;
  onboarding_completed: boolean;
}

export interface GuideDashboardPayload {
  guide: { id: number; email: string; firstName?: string; lastName?: string; role: string };
  stats: {
    listings: number;
    owned_listings?: number;
    assigned_listings?: number;
    upcoming_bookings: number;
    total_guests: number;
    total_capacity: number;
    booked_capacity: number;
    available_spots: number;
  };
  listings: GuideListing[];
  recent_status: GuideStatusItem[];
  /** Next-30-days availability snapshot driving the dashboard cards. */
  availability?: GuideAvailabilitySummary;
}

function authHeaders(token: string) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

async function authenticatedFetch(token: string, input: RequestInfo | URL, init?: RequestInit) {
  const fetchWithToken = (accessToken: string) =>
    fetch(input, { ...init, headers: authHeaders(accessToken) });
  const response = await fetchWithToken(token);
  if (response.status !== 401) return response;

  const refreshed = await useAuthStore.getState().refreshTokens();
  const nextToken = useAuthStore.getState().accessToken;
  if (!refreshed || !nextToken) return response;

  return fetchWithToken(nextToken);
}

export const guideDashboardApi = {
  getDashboard: async (token: string): Promise<GuideDashboardPayload> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/dashboard`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load dashboard.');
    return res.json();
  },
  getOnboarding: async (token: string) => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/onboarding`);
    if (!res.ok) throw new Error('Unable to load onboarding.');
    return res.json() as Promise<{ onboarding: GuideOnboarding | null; completed: boolean }>;
  },
  listExperienceOptions: async (token: string): Promise<GuideExperienceOption[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/experience-options`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load experiences.');
    return res.json();
  },
  listBookings: async (token: string): Promise<GuideBookingOption[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/bookings`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load bookings.');
    return res.json();
  },
  saveOnboarding: async (token: string, payload: Partial<GuideOnboarding>) => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/onboarding`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to save onboarding.');
    return res.json();
  },
  listListings: async (token: string): Promise<GuideListing[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/listings`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load listings.');
    return res.json();
  },
  listPublicListings: async (): Promise<GuideListing[]> => {
    const res = await fetch(`${API_BASE_URL}/guide/listings/public`);
    if (!res.ok) throw new Error('Unable to load listings.');
    return res.json();
  },
  createListing: async (token: string, payload: Record<string, unknown>): Promise<GuideListing> => {
    const res = await fetch(`${API_BASE_URL}/guide/listings`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to create listing.');
    return res.json();
  },
  updateListing: async (token: string, id: number, payload: Record<string, unknown>): Promise<GuideListing> => {
    const res = await fetch(`${API_BASE_URL}/guide/listings/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to update listing.');
    return res.json();
  },
  deleteListing: async (token: string, id: number) => {
    const res = await fetch(`${API_BASE_URL}/guide/listings/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    if (!res.ok) throw new Error('Unable to delete listing.');
  },
  updateCapacity: async (
    token: string,
    id: number,
    payload: { max_guests?: number; booked_delta?: number },
  ): Promise<GuideListing> => {
    const res = await fetch(`${API_BASE_URL}/guide/listings/${id}/capacity`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to update capacity.');
    return res.json();
  },
  listStatus: async (token: string): Promise<GuideStatusItem[]> => {
    const res = await fetch(`${API_BASE_URL}/guide/status`, { headers: authHeaders(token) });
    if (!res.ok) throw new Error('Unable to load updates.');
    return res.json();
  },
  postStatus: async (token: string, payload: Record<string, unknown>): Promise<GuideStatusItem> => {
    const res = await fetch(`${API_BASE_URL}/guide/status`, {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to post update.');
    return res.json();
  },
  deleteStatus: async (token: string, id: number) => {
    const res = await fetch(`${API_BASE_URL}/guide/status/${id}`, {
      method: 'DELETE',
      headers: authHeaders(token),
    });
    if (!res.ok) throw new Error('Unable to delete update.');
  },
  getAvailability: async (
    token: string,
    start: string,
    end: string,
    experienceId?: number,
  ): Promise<GuideAvailabilityCalendar> => {
    const scope = experienceId ? `&experience_id=${experienceId}` : '';
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/availability?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${scope}`,
    );
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load availability.');
    return res.json();
  },
  listLockupRequests: async (token: string): Promise<GuideLockupRequest[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/lockups/guide/requests`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load lockup requests.');
    return res.json();
  },
  createLockupRequest: async (
    token: string,
    payload: { experience_id: number; interval_start: string; interval_end: string; reason: string },
  ): Promise<GuideLockupRequest> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/lockups/guide/requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const detail = (await res.json().catch(() => ({}))).detail;
      const message = Array.isArray(detail)
        ? detail.map((item: any) => item?.msg || JSON.stringify(item)).join(' ')
        : detail;
      throw new Error(message || 'Unable to submit the lockup exception request.');
    }
    return res.json();
  },
  cancelLockupRequest: async (token: string, id: number): Promise<GuideLockupRequest> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/lockups/guide/requests/${id}/cancel`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to cancel the request.');
    return res.json();
  },
  getOpenedDates: async (token: string): Promise<GuideOpenedDate[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/opened-dates`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to load opened dates.');
    const data = await res.json();
    return data.dates ?? [];
  },
  setAvailability: async (
    token: string,
    dates: string[],
    status: 'available' | 'unavailable',
    experienceId?: number,
    maxSlots?: number,
    pricePerPerson?: number,
  ): Promise<{ status: string; dates: string[]; changed: number }> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/availability`, {
      method: 'PUT',
      body: JSON.stringify({
        dates,
        status,
        experience_id: experienceId ?? null,
        max_slots: maxSlots ?? null,
        price_per_person: pricePerPerson ?? null,
      }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to update availability.');
    return res.json();
  },
  decideBooking: async (token: string, id: number, status: string) => {
    const res = await fetch(`${API_BASE_URL}/guide/bookings/${id}`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to update booking.');
    return res.json();
  },

  createExperienceRequest: async (
    token: string,
    payload: GuideExperienceRequestCreate,
  ): Promise<GuideExperienceRequest> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/experience-requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to create request.');
    return res.json();
  },

  listExperienceRequests: async (token: string): Promise<GuideExperienceRequest[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/experience-requests`);
    if (!res.ok) throw new Error('Unable to load requests.');
    return res.json();
  },

  listExperienceRequestsForReview: async (
    token: string,
    statusFilter?: string,
  ): Promise<GuideExperienceRequest[]> => {
    const url = statusFilter
      ? `${API_BASE_URL}/operations/guide-experience-requests?status_filter=${encodeURIComponent(statusFilter)}`
      : `${API_BASE_URL}/operations/guide-experience-requests`;
    const res = await fetch(url, { headers: authHeaders(token) });
    if (!res.ok) throw new Error('Unable to load review queue.');
    return res.json();
  },

  reviewExperienceRequest: async (
    token: string,
    requestId: number,
    payload: GuideExperienceRequestReview,
  ): Promise<GuideExperienceRequest> => {
    const res = await fetch(`${API_BASE_URL}/operations/guide-experience-requests/${requestId}/review`, {
      method: 'PATCH',
      headers: authHeaders(token),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Unable to review request.');
    return res.json();
  },
};
