import { API_BASE_URL } from '../config/api';
import { useAuthStore } from '../store/authStore';

/** The guide-managed part of an assignment. */
export interface GuideAssignmentValues {
  guide_bio: string | null;
  languages: string[];
  notes: string | null;
  availability: string | null;
  certifications: string[];
  max_guests: number | null;
}

export type ChangeRequestStatus =
  | 'draft'
  | 'pending'
  | 'changes_requested'
  | 'approved'
  | 'applied'
  | 'rejected'
  | 'withdrawn'
  | 'cancelled';

export interface GuideAssignmentRequest {
  id: number;
  reference: string | null;
  assignment_id: number;
  guide_user_id: number;
  province: string | null;
  base_version: number;
  previous_values: Partial<GuideAssignmentValues>;
  proposed_values: Partial<GuideAssignmentValues>;
  changed_fields: string[];
  request_note: string | null;
  status: ChangeRequestStatus;
  submitted_at: string | null;
  decided_at: string | null;
  decided_by_user_id: number | null;
  decided_by_role: string | null;
  decision_notes: string | null;
  applied_at: string | null;
  applied_version: number | null;
  withdrawn_at: string | null;
  created_at: string | null;
  experience_name?: string | null;
  experience_id?: number | null;
  allowed_actions?: string[];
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
  city?: string | null;
  province?: string | null;
  status: string;
  status_label: string;
  public_slug: string | null;
  is_primary: boolean;
  assigned_at: string | null;
  assigned_guide: AssignedGuide;
  guide_details: GuideAssignmentValues;
  guide_details_version: number;
  guide_details_updated_at: string | null;
  pending_request: GuideAssignmentRequest | null;
  pending_change?: GuideAssignmentRequest | null;
  last_decision: GuideAssignmentRequest | null;
  allowed_actions: string[];
  last_updated_at?: string | null;
  can_edit: boolean;
}

export interface ExperienceAssignmentPage {
  items: MyListedExperience[];
  page: number;
  page_size: number;
  total: number;
  server_time: string;
}

export interface GuideExperiencesQuery {
  status?: string;
  experience_type?: string[];
  city?: string;
  province?: string;
  q?: string;
  has_pending?: boolean;
  sort?: 'title' | 'updated_at' | 'submitted_at';
  page?: number;
  page_size?: number;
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
  if (detail && typeof detail === 'object') {
    const record = detail as { message?: string; code?: string };
    if (record.message) return record.message;
    if (record.code) return record.code;
  }
  return fallback;
}

function queryString(query: GuideExperiencesQuery) {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  (query.experience_type ?? []).forEach((value) => params.append('experience_type', value));
  if (query.city) params.set('city', query.city);
  if (query.province) params.set('province', query.province);
  if (query.q) params.set('q', query.q);
  if (query.has_pending !== undefined) params.set('has_pending', String(query.has_pending));
  if (query.sort) params.set('sort', query.sort);
  if (query.page) params.set('page', String(query.page));
  if (query.page_size) params.set('page_size', String(query.page_size));
  const text = params.toString();
  return text ? `?${text}` : '';
}

export const guideExperiencesApi = {
  listExperiences: async (
    token: string,
    query: GuideExperiencesQuery = {},
  ): Promise<ExperienceAssignmentPage> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences${queryString(query)}`,
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to load your experiences.'));
    return res.json();
  },

  listMyExperiences: async (token: string): Promise<MyListedExperience[]> => {
    const page = await guideExperiencesApi.listExperiences(token, { page_size: 100 });
    return page.items;
  },

  getMyExperience: async (token: string, assignmentId: number): Promise<MyListedExperience> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/${assignmentId}`,
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to load this experience.'));
    return res.json();
  },

  getMeta: async (token: string): Promise<Record<string, unknown>> => {
    const res = await authenticatedFetch(token, `${API_BASE_URL}/guide/me/experiences/meta`);
    if (!res.ok) throw new Error(await readError(res, 'Unable to load form options.'));
    return res.json();
  },

  listMyRequests: async (
    token: string,
    status?: string,
  ): Promise<GuideAssignmentRequest[]> => {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/change-requests${suffix}`,
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to load your change requests.'));
    return res.json();
  },

  getRequest: async (token: string, requestId: number): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/change-requests/${requestId}`,
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to load this change request.'));
    return res.json();
  },

  /** Create a draft (submit=false) or submit for approval in one step. */
  createChangeRequest: async (
    token: string,
    assignmentId: number,
    payload: GuideAssignmentUpdate,
    submit = true,
  ): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/${assignmentId}/change-requests`,
      { method: 'POST', body: JSON.stringify({ ...payload, submit }) },
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to submit your changes.'));
    return res.json();
  },

  /** Backwards-compatible alias: create and submit in one request. */
  submitChangeRequest: async (
    token: string,
    assignmentId: number,
    payload: GuideAssignmentUpdate,
  ): Promise<GuideAssignmentRequest> => {
    return guideExperiencesApi.createChangeRequest(token, assignmentId, payload, true);
  },

  updateChangeRequest: async (
    token: string,
    requestId: number,
    payload: GuideAssignmentUpdate,
  ): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/change-requests/${requestId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to save your changes.'));
    return res.json();
  },

  submitDraft: async (token: string, requestId: number): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/change-requests/${requestId}/submit`,
      { method: 'POST' },
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to submit this request.'));
    return res.json();
  },

  withdrawChangeRequest: async (
    token: string,
    requestId: number,
  ): Promise<GuideAssignmentRequest> => {
    const res = await authenticatedFetch(
      token,
      `${API_BASE_URL}/guide/me/experiences/change-requests/${requestId}/withdraw`,
      { method: 'POST' },
    );
    if (!res.ok) throw new Error(await readError(res, 'Unable to withdraw this request.'));
    return res.json();
  },
};
