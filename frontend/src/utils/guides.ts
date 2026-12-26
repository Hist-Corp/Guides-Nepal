import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiUrl } from '../config/api';
import { toDayKey, toIsoDate } from './date';
import { useAuthStore } from '../store/authStore';

interface GuideLike {
  id: number | string;
  name?: string;
  rating?: number;
  reviews?: number;
  /** Login account id of the guide, set on backend catalog payloads. */
  userId?: number | null;
}

/** Account id encoded in a session token's `sub` claim. */
const userIdFromToken = (token?: string | null): number | null => {
  if (!token) return null;
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const claims = JSON.parse(atob(padded));
    const id = Number(claims?.sub);
    return Number.isFinite(id) ? id : null;
  } catch {
    return null;
  }
};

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

/**
 * Id of the signed-in user's account (null when signed out).
 *
 * Guides must not appear in their own "Who you'll meet" list or book
 * themselves, so the guide lists filter out the card whose `userId` is this.
 */
export function useViewerGuideId(): number | null {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const refreshToken = useAuthStore((s) => s.refreshToken);
  if (!isAuthenticated) return null;
  return userIdFromToken(accessToken) ?? userIdFromToken(refreshToken);
}

/** True when this guide card belongs to the signed-in account. */
export function isOwnGuide(guide: GuideLike, viewerGuideId: number | null | undefined): boolean {
  return (
    viewerGuideId !== null &&
    viewerGuideId !== undefined &&
    guide.userId !== null &&
    guide.userId !== undefined &&
    Number(guide.userId) === Number(viewerGuideId)
  );
}

export interface GuideAvailabilityQuery {
  accessToken?: string | null;
  experienceId?: number | string | null;
  date?: string | null;
  checkout?: string | null;
  /** Catalog guide ids to check; the response only names the available ones. */
  guideIds: (number | string)[];
}

/**
 * Catalog guide ids with every night of the stay open for this experience.
 *
 * `null` when there is nothing to check (no token, date or guides) or the
 * request could not be answered, so callers fall through to the server's own
 * validation. A returned set is the server's answer, and may be empty.
 */
export async function fetchAvailableGuideIds({
  accessToken,
  experienceId,
  date,
  checkout,
  guideIds,
}: GuideAvailabilityQuery): Promise<Set<string> | null> {
  const first = toIsoDate(date);
  if (
    !accessToken ||
    !first ||
    experienceId === null ||
    experienceId === undefined ||
    !guideIds.length
  ) {
    return null;
  }
  const params = new URLSearchParams({
    date: first,
    experience_id: String(experienceId),
    guide_ids: guideIds.map(String).join(','),
  });
  const last = toIsoDate(checkout);
  if (last) params.set('checkout', last);

  const request = (token: string) =>
    fetchWithTimeout(getApiUrl(`/bookings/availability/guides?${params.toString()}`), 8000, {
      headers: { Authorization: `Bearer ${token}` },
    });
  try {
    let response = await request(accessToken);
    if (response.status === 401) {
      const refreshed = await useAuthStore.getState().refreshTokens();
      const nextToken = useAuthStore.getState().accessToken;
      if (refreshed && nextToken) response = await request(nextToken);
    }
    if (!response.ok) return null;
    const data = await response.json();
    const ids = Array.isArray(data?.guide_ids) ? data.guide_ids : [];
    return new Set(ids.map(String));
  } catch {
    return null;
  }
}

/** First open date (YYYY-MM-DD, today or later) in the next 12 months. */
async function fetchNearestAvailableDate(
  guideId: number | string,
  experienceId?: number | string | null
): Promise<string | null> {
  const today = new Date();
  const todayKey = toDayKey(today);
  for (let offset = 0; offset < 12; offset += 1) {
    const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const params = new URLSearchParams({
      year: String(month.getFullYear()),
      month: String(month.getMonth() + 1),
    });
    if (experienceId !== null && experienceId !== undefined && experienceId !== '') {
      params.set('experience_ids', String(experienceId));
    }
    try {
      const response = await fetch(
        getApiUrl(`/guides/${guideId}/availability?${params.toString()}`)
      );
      if (!response.ok) return null;
      const data = await response.json();
      const openDates = (Array.isArray(data?.days) ? data.days : [])
        .filter(
          (day: { date?: string; status?: string }) =>
            day?.status === 'available' && typeof day.date === 'string' && day.date >= todayKey
        )
        .map((day: { date: string }) => day.date)
        .sort();
      if (openDates.length > 0) return openDates[0];
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Picks the nearest open date for a guide picked in "Who you'll meet".
 * Answers that arrive after a newer guide click are ignored.
 */
export function useNearestGuideDate(
  experienceId?: number | string | null
): (guideId: number | string, onPick: (date: string) => void) => Promise<void> {
  const requestRef = useRef(0);
  return useCallback(
    async (guideId, onPick) => {
      const request = ++requestRef.current;
      const date = await fetchNearestAvailableDate(guideId, experienceId);
      if (request === requestRef.current && date) onPick(date);
    },
    [experienceId]
  );
}

export type GuideAvailabilityStatus = 'no-date' | 'unfiltered' | 'checking' | 'verified' | 'failed';

/** What the "Who you'll meet" list knows about the selected dates. */
export interface GuideAvailabilityState {
  /**
   * The last answer: the verified ids, or the ids that were verified before a
   * new date started checking (empty when the check failed). `null` when there
   * is no date or no answer to filter by.
   */
  ids: Set<string> | null;
  status: GuideAvailabilityStatus;
  /** Re-runs the check after `status: 'failed'`. */
  retry: () => void;
}

/**
 * The guides (from `guideIds`) still bookable for the selected date or stay,
 * re-read whenever the date, the stay or the guide list changes.
 *
 * A date with no open guides (`verified`, empty) is a different answer from a
 * check that could not be completed (`failed`): the first hides the list, the
 * second offers a retry. Before a date is picked the state is `no-date`, so no
 * guide is offered until the traveller chooses one. Availability is never
 * assumed.
 */
export function useGuidesAvailableOnDate(query: GuideAvailabilityQuery): GuideAvailabilityState {
  const { accessToken, experienceId, date, checkout } = query;
  const idsKey = query.guideIds.map(String).join(',');
  const [state, setState] = useState<{
    status: GuideAvailabilityStatus;
    ids: Set<string> | null;
  }>({ status: 'unfiltered', ids: null });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!date) {
      setState({ status: 'no-date', ids: null });
      return;
    }
    if (!accessToken || !idsKey) {
      setState({ status: 'unfiltered', ids: null });
      return;
    }
    // Keep the answer already on screen while the new date is checked: a
    // pending check is not an answer, so it must not blank the picker or drop
    // the traveller's choice.
    setState((previous) => ({ status: 'checking', ids: previous.ids }));
    void fetchAvailableGuideIds({
      accessToken,
      experienceId,
      date,
      checkout,
      guideIds: idsKey.split(','),
    }).then((ids) => {
      if (cancelled) return;
      setState(ids === null ? { status: 'failed', ids: new Set() } : { status: 'verified', ids });
    });
    return () => {
      cancelled = true;
    };
  }, [accessToken, experienceId, date, checkout, idsKey, attempt]);

  // An empty date has no answer yet; never return the previous date's ids.
  return { ...(date ? state : { status: 'no-date' as const, ids: null }), retry };
}

/**
 * The guide the picker keeps selected after an availability answer.
 *
 * A check that is still running or could not be completed is not an answer:
 * the traveller keeps the guide they picked. Once the server answers, a guide
 * who is still listed stays selected and one who dropped out falls back to the
 * first available guide (or to nothing when nobody is open). `keepId` pins a
 * guide that must survive the fallback, such as the one just booked.
 */
export function keepSelectedGuide<T extends { id: number | string }>(
  available: T[],
  current: T | null,
  status: GuideAvailabilityStatus,
  keepId?: number | string | null
): T | null {
  if (status === 'checking' || status === 'failed') return current;
  const pinned = keepId !== null && keepId !== undefined ? String(keepId) : null;
  const stays =
    current !== null &&
    (available.some((g) => g.id === current.id) ||
      (pinned !== null && String(current.id) === pinned));
  return stays ? current : (available[0] ?? null);
}

/**
 * Guides that can be shown in the "Who you'll meet" section.
 *
 * - Hides the signed-in guide: a guide cannot meet or book themselves.
 * - Hides a guide whose `availableSlots` is 0.
 * - Keeps a guide the traveller already booked: a booking does not close a
 *   date with slots left. The server's availability check decides who is open.
 * - Orders the remaining guides by rating, then by number of reviews.
 */
export function getAvailableGuides<T extends GuideLike>(
  guides: T[],
  viewerGuideId: number | null = null
): T[] {
  return guides
    .filter((guide) => {
      const slots = (guide as any).availableSlots;
      return !isOwnGuide(guide, viewerGuideId) && (typeof slots === 'number' ? slots > 0 : true);
    })
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.reviews ?? 0) - (a.reviews ?? 0));
}

/**
 * Profile link for a guide card, or `null` when there is no profile to open.
 *
 * Only a catalog profile gets a slug; a guide who lists from an account alone
 * has none, and linking her account id would land on a 404.
 */
export function guideProfileHref(guide: { slug?: string | null }): string | null {
  return guide.slug ? `/guidesprofile/${guide.slug}` : null;
}
