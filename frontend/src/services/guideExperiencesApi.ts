import { API_BASE_URL } from '../config/api';
import { useAuthStore } from '../store/authStore';

/** The guide-managed part of an assignment. */
export interface GuideAssignmentValues {
  guide_bio: string | null;
  languages: string[];
  notes: string | null;
  availability: string | null;
  certifications: string[];
}

export interface GuideAssignmentRequest {
  id: number;
  assignment_id: number;
  guide_user_id: number;
  previous_values: Partial<GuideAssignmentValues>;
  proposed_values: Partial<GuideAssignmentValues>;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string | null;
  decided_at: string | null;
  decided_by_user_id: number | null;
  decided_by_role: string | null;
  decision_notes: string | null;
  created_at: string | null;
  experience_name?: string | null;
  experience_id?: number | null;
}

export interface AssignedGuide {
  user_id: number;
  name: string | null;
  email: string | null;
  region: string | null;
}

/** One experience a Regional Manager assigned to the signed-in guide. */
export interface MyListedExperience {
  assignment_id: number;
  guide_user_id: number;
  experience_id: number;
  experience_name: string;
  /** Wording stored on the source record, e.g. "Cooking Class". */
  experience_type: string;
  category: 'trekking' | 'tour' | 'specialized';
  location: string;
  status: string;
  status_label: string;
  public_slug: string | null;
  is_primary: boolean;
  assigned_at: string | null;
  assigned_guide: AssignedGuide;
  guide_details: GuideAssignmentValues;
  guide_details_updated_at: string | null;
  pending_request: GuideAssignmentRequest | null;
  last_decision: GuideAssignmentRequest | null;
  can_edit: boolean;
}

export type GuideAssignmentUpdate = Partial<GuideAssignmentValues>;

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

async function readError(res: Response, fallback: string) {
  const body = await res.json().catch(() => ({}));
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: string };
    if (first?.msg) return first.msg;
  }
  return fallback;
}

export const guideExperiencesApi = {
  listMyExperiences: async (token: string): Promise<MyListedExperience[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/my-experiences`);
    if (!res.ok) throw new Error(await readError(res, 'Unable to load your experiences.'));
    return res.json();
  },

  listMyRequests: async (token: string): Promise<GuideAssignmentRequest[]> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/my-experiences/requests`);
    if (!res.ok) throw new Error(await readError(res, 'Unable to load your change requests.'));
    return res.json();
  },

  /**
   * Submit an edit for review. Nothing goes live until a Regional Manager
   * approves it, so the response is a pending change request.
   */
  submitChangeRequest: async (
    token: string,
    assignmentId: number,
    payload: GuideAssignmentUpdate,
  ): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/my-experiences/${assignmentId}/change-requests`,
      { method: 'POST', body: JSON.stringify(payload) },
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to submit your changes.'));
    return res.json();
  },
};
