import { getApiUrl } from '../config/api';
import type { GuideAvailabilityCalendar } from './guideDashboardApi';

interface HostExperience {
  id: number;
  slug: string;
  title: string;
  city: string;
  category: string;
  description: string;
  price: number;
  duration: string;
  hero_image: string | null;
  host_id?: number;
  is_active: boolean;
  participant_host_ids?: number[];
  is_participant?: boolean;
  created_at: string;
  updated_at: string;
  bookings_count: number;
  rating: number;
  review_count: number;
}

interface HostGuide {
  id: number;
  host_id: number;
  guide_user_id: number | null;
  guide_id: number | null;
  full_name: string;
  email: string;
  phone: string | null;
  city: string | null;
  region: string | null;
  status: string;
  name?: string | null;
  role_title?: string | null;
  image?: string | null;
  verified?: boolean;
  rating?: number;
  reviews?: number;
  progress_status: string;
  progress_label: string;
  assignment_status: 'assigned' | 'unassigned';
  is_assigned: boolean;
  assigned_experiences: { id: number; title: string }[];
  availability_status: 'free' | 'occupied';
}

interface HostProfile {
  id: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  bio: string | null;
  region: string | null;
  avatarUrl: string | null;
  role?: string;
}

interface HostExperienceCreate {
  title: string;
  city: string;
  category: string;
  description: string;
  price: number;
  duration: string;
  hero_image?: string | null;
}

interface HostBooking {
  id: number;
  experience_id: number;
  experience_title: string;
  experience_city: string;
  guest_id: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string | null;
  date: string;
  guests: number;
  total_price: number;
  notes: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled' | 'upcoming';
  source?: 'host' | 'marketplace';
  created_at: string;
  updated_at: string;
  timeline?: TimelineEvent[];
}

interface TimelineEvent {
  id: number;
  booking_id: number;
  event_type:
    'created' | 'accepted' | 'rejected' | 'cancelled' | 'completed' | 'message' | 'reminder';
  description: string;
  created_at: string;
  actor: 'guest' | 'host' | 'system';
}

interface HostEarnings {
  total_earnings: number;
  pending_earnings: number;
  completed_bookings: number;
  upcoming_bookings: number;
  revenue_this_month: number;
}

interface Payout {
  id: string;
  date: string;
  amount: number;
  status: 'completed' | 'processing' | 'scheduled' | 'failed';
  items: number;
  method: string;
}

interface EarningsSummary {
  total_earnings: number;
  this_period: number;
  best_day: { date: string; amount: number };
  avg_per_booking: number;
  by_experience: { label: string; value: number; display: string }[];
}

interface NotificationSettings {
  email_bookings: boolean;
  email_messages: boolean;
  email_reviews: boolean;
  email_payouts: boolean;
  email_marketing: boolean;
  push_bookings: boolean;
  push_messages: boolean;
  push_reviews: boolean;
}

interface PayoutSettings {
  method: 'bank_transfer' | 'wise' | 'paypal';
  bank_account?: { name: string; account: string; routing: string; swift: string };
  wise_account?: { email: string };
  paypal_account?: { email: string };
  auto_payout: boolean;
  min_payout_amount: number;
  payout_schedule: 'weekly' | 'biweekly' | 'monthly';
}

const hostApi = {
  // Guides owned by this agency
  async getGuides(token: string): Promise<HostGuide[]> {
    const r = await fetch(getApiUrl('/host/guides'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load guides.');
    return r.json();
  },

  // Experiences
  async getExperiences(token: string): Promise<HostExperience[]> {
    const r = await fetch(getApiUrl('/host/experiences'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load experiences.');
    return r.json();
  },

  async createExperience(token: string, payload: HostExperienceCreate): Promise<HostExperience> {
    const r = await fetch(getApiUrl('/host/experiences'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ detail: 'Unable to create experience.' }));
      throw new Error(err.detail || 'Unable to create experience.');
    }
    return r.json();
  },

  async updateExperience(
    token: string,
    id: number,
    payload: HostExperienceCreate
  ): Promise<HostExperience> {
    const r = await fetch(getApiUrl(`/host/experiences/${id}`), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ detail: 'Unable to update experience.' }));
      throw new Error(err.detail || 'Unable to update experience.');
    }
    return r.json();
  },

  async deleteExperience(token: string, id: number): Promise<void> {
    const r = await fetch(getApiUrl(`/host/experiences/${id}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to delete experience.');
  },

  async publishExperience(token: string, id: number): Promise<HostExperience> {
    const r = await fetch(getApiUrl(`/host/experiences/${id}/publish`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to publish experience.');
    return r.json();
  },

  async unpublishExperience(token: string, id: number): Promise<HostExperience> {
    const r = await fetch(getApiUrl(`/host/experiences/${id}/unpublish`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to unpublish experience.');
    return r.json();
  },

  // Bookings
  async getBookings(token: string): Promise<HostBooking[]> {
    const r = await fetch(getApiUrl('/host/bookings'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load bookings.');
    return r.json();
  },

  async getBookingDetail(
    token: string,
    id: number,
    source?: 'host' | 'marketplace'
  ): Promise<HostBooking> {
    const query = source ? `?source=${source}` : '';
    const r = await fetch(getApiUrl(`/host/bookings/${id}${query}`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load booking details.');
    return r.json();
  },

  async decideBooking(
    token: string,
    id: number,
    status: 'accepted' | 'rejected' | 'completed',
    source?: 'host' | 'marketplace'
  ): Promise<{ status: string }> {
    const query = source ? `?source=${source}` : '';
    const r = await fetch(getApiUrl(`/host/bookings/${id}${query}`), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!r.ok) throw new Error('Unable to update booking.');
    return r.json();
  },

  async messageGuest(
    token: string,
    bookingId: number,
    message: string,
    source?: 'host' | 'marketplace'
  ): Promise<void> {
    const query = source ? `?source=${source}` : '';
    const r = await fetch(getApiUrl(`/host/bookings/${bookingId}/message${query}`), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    if (!r.ok) throw new Error('Unable to send message.');
  },

  // Earnings
  async getEarnings(token: string): Promise<HostEarnings> {
    const r = await fetch(getApiUrl('/host/earnings'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load earnings.');
    return r.json();
  },

  async getEarningsSummary(token: string): Promise<EarningsSummary> {
    const r = await fetch(getApiUrl('/host/earnings/summary'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load earnings summary.');
    return r.json();
  },

  async getPayouts(token: string): Promise<Payout[]> {
    const r = await fetch(getApiUrl('/host/payouts'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load payouts.');
    return r.json();
  },

  async requestPayout(token: string, amount: number): Promise<Payout> {
    const r = await fetch(getApiUrl('/host/payouts'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    if (!r.ok) throw new Error('Unable to request payout.');
    return r.json();
  },

  // Availability calendar (the agency's own dates, separate from its guides')
  async getAvailability(
    token: string,
    start: string,
    end: string,
    experienceId?: number
  ): Promise<GuideAvailabilityCalendar> {
    const scope = experienceId ? `&experience_id=${experienceId}` : '';
    const r = await fetch(
      getApiUrl(`/host/availability?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${scope}`),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Unable to load availability.');
    return r.json();
  },

  async setAvailability(
    token: string,
    dates: string[],
    status: 'available' | 'unavailable',
    experienceId?: number,
    maxSlots?: number,
    pricePerPerson?: number
  ): Promise<{ status: string; dates: string[]; changed: number }> {
    const r = await fetch(getApiUrl('/host/availability'), {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dates,
        status,
        experience_id: experienceId ?? null,
        max_slots: maxSlots ?? null,
        price_per_person: pricePerPerson ?? null,
      }),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Unable to update availability.');
    return r.json();
  },

  // Settings
  async getNotificationSettings(token: string): Promise<NotificationSettings> {
    const r = await fetch(getApiUrl('/host/settings/notifications'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load notification settings.');
    return r.json();
  },

  async updateNotificationSettings(
    token: string,
    payload: Partial<NotificationSettings>
  ): Promise<NotificationSettings> {
    const r = await fetch(getApiUrl('/host/settings/notifications'), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error('Unable to update notification settings.');
    return r.json();
  },

  async getPayoutSettings(token: string): Promise<PayoutSettings> {
    const r = await fetch(getApiUrl('/host/settings/payout'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load payout settings.');
    return r.json();
  },

  async updatePayoutSettings(
    token: string,
    payload: Partial<PayoutSettings>
  ): Promise<PayoutSettings> {
    const r = await fetch(getApiUrl('/host/settings/payout'), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error('Unable to update payout settings.');
    return r.json();
  },

  async getProfile(token: string): Promise<HostProfile> {
    const r = await fetch(getApiUrl('/profile/me'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('Unable to load profile.');
    return r.json();
  },

  async updateProfile(
    token: string,
    payload: {
      firstName?: string;
      lastName?: string;
      phone?: string;
      bio?: string;
      region?: string;
    }
  ): Promise<void> {
    const r = await fetch(getApiUrl('/profile/me'), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      throw new Error(data.detail || 'Unable to update profile.');
    }
  },
};

export default hostApi;
export type {
  HostGuide,
  HostExperience,
  HostProfile,
  HostExperienceCreate,
  HostBooking,
  HostEarnings,
  Payout,
  EarningsSummary,
  NotificationSettings,
  PayoutSettings,
  TimelineEvent,
};
