import { http } from "./http"

export async function login(payload: { email: string; password: string }) {
  const res = await http.post("/auth/login", payload)
  return res.data
}

export async function registerUser(payload: {
  email: string
  password: string
  role?: "host" | "traveler"
  firstName?: string
  lastName?: string
  phone?: string
}) {
  const res = await http.post("/auth/register", payload)
  return res.data
}

export async function getMe() {
  const res = await http.get("/profile/me")
  return res.data
}

export async function getExperiences() {
  const res = await http.get("/experiences")
  return res.data
}

export async function getExperience(slug: string) {
  const res = await http.get(`/experiences/${slug}`)
  return res.data
}

export async function getGuides(city?: string) {
  const params = city ? { city } : {}
  const res = await http.get("/guides", { params })
  return res.data
}

export async function getGuide(id: number) {
  const res = await http.get(`/guides/${id}`)
  return res.data
}

export async function getBookings() {
  const res = await http.get("/bookings")
  return res.data
}

export async function getHostBookings() {
  const res = await http.get("/host/bookings")
  return res.data
}

export async function createHostBooking(payload: Record<string, unknown>) {
  const res = await http.post("/host/bookings", payload)
  return res.data
}

export async function decideHostBooking(
  id: number,
  status: "accepted" | "rejected" | "completed",
  source?: "host" | "marketplace"
) {
  const res = await http.patch(`/host/bookings/${id}`, { status }, { params: source ? { source } : {} })
  return res.data
}

export async function getHostTours() {
  const res = await http.get("/host/tours")
  return res.data
}

export async function createHostTour(payload: Record<string, unknown>) {
  const res = await http.post("/host/tours", payload)
  return res.data
}

export async function updateHostTour(id: number, payload: Record<string, unknown>) {
  const res = await http.patch(`/host/tours/${id}`, payload)
  return res.data
}

export async function deleteHostTour(id: number) {
  const res = await http.delete(`/host/tours/${id}`)
  return res.data
}

export async function getHostExperiences() {
  const res = await http.get("/host/experiences")
  return res.data
}

export async function createHostExperience(payload: Record<string, unknown>) {
  const res = await http.post("/host/experiences", payload)
  return res.data
}

export async function updateHostExperience(id: number, payload: Record<string, unknown>) {
  const res = await http.patch(`/host/experiences/${id}`, payload)
  return res.data
}

export async function deleteHostExperience(id: number) {
  const res = await http.delete(`/host/experiences/${id}`)
  return res.data
}

export async function publishHostExperience(id: number) {
  const res = await http.post(`/host/experiences/${id}/publish`)
  return res.data
}

export async function unpublishHostExperience(id: number) {
  const res = await http.post(`/host/experiences/${id}/unpublish`)
  return res.data
}

export async function getHostEarnings() {
  const res = await http.get("/host/earnings")
  return res.data
}

export async function getHostEarningsSummary() {
  const res = await http.get("/host/earnings/summary")
  return res.data
}

export async function getHostPayouts() {
  const res = await http.get("/host/payouts")
  return res.data
}

export async function requestPayout(payload: { amount: number }) {
  const res = await http.post("/host/payouts", payload)
  return res.data
}

export async function getHostBookingDetail(id: number, source?: "host" | "marketplace") {
  const res = await http.get(`/host/bookings/${id}`, { params: source ? { source } : {} })
  return res.data
}

export async function messageGuest(
  bookingId: number,
  message: string,
  source?: "host" | "marketplace"
) {
  const res = await http.post(
    `/host/bookings/${bookingId}/message`,
    { message },
    { params: source ? { source } : {} }
  )
  return res.data
}

export async function getNotificationSettings() {
  const res = await http.get("/host/settings/notifications")
  return res.data
}

export async function updateNotificationSettings(payload: any) {
  const res = await http.patch("/host/settings/notifications", payload)
  return res.data
}

export async function getPayoutSettings() {
  const res = await http.get("/host/settings/payout")
  return res.data
}

export async function updatePayoutSettings(payload: any) {
  const res = await http.patch("/host/settings/payout", payload)
  return res.data
}

export async function createBooking(payload: {
  experience_id: number
  date: string
  guests: number
}) {
  const res = await http.post("/bookings", payload)
  return res.data
}

export async function updateBooking(id: number, payload: { status?: string; date?: string; guests?: number }) {
  const res = await http.patch(`/bookings/${id}`, payload)
  return res.data
}

export async function deleteBooking(id: number) {
  const res = await http.delete(`/bookings/${id}`)
  return res.data
}

export async function getProfile() {
  const res = await http.get("/profile/me")
  return res.data
}

export async function updateProfile(payload: {
  firstName?: string
  lastName?: string
  phone?: string
  bio?: string
  region?: string
}) {
  const res = await http.patch("/profile/me", payload)
  return res.data
}

export async function forgotPassword(email: string) {
  const res = await http.post("/auth/forgot-password", { email })
  return res.data
}

export async function resetPassword(payload: {
  supabase_access_token: string
  password: string
}) {
  const res = await http.post("/auth/sync-password", payload)
  return res.data
}

// --- Operations API (host/guide applications & support tickets) ---
export async function getHostApplications(params?: { status?: string; region?: string }) {
  const res = await http.get("/operations/host-applications", { params })
  return res.data
}

export async function reviewHostApplication(id: number, status: "approved" | "rejected" | "pending") {
  const res = await http.patch(`/operations/host-applications/${id}`, { status })
  return res.data
}

export async function getGuideApplications(params?: { status_filter?: string; region?: string }) {
  const res = await http.get("/operations/guide-applications", { params })
  return res.data
}

export async function reviewGuideApplication(id: number, status: "approved" | "rejected" | "pending") {
  const res = await http.patch(`/operations/guide-applications/${id}`, { status })
  return res.data
}

// --- Guide experience requests (Regional Head review queue) ---
export async function getGuideExperienceRequests(params?: { status_filter?: string }) {
  const res = await http.get("/operations/guide-experience-requests", { params })
  return res.data
}

export async function reviewGuideExperienceRequest(
  id: number,
  status: "approved" | "rejected",
  review_notes?: string
) {
  const res = await http.patch(`/operations/guide-experience-requests/${id}/review`, { status, review_notes })
  return res.data
}

export async function getGuideAssignmentRequests(params?: {
  status?: string
  province?: string
  experience_type?: string
  q?: string
  page?: number
  page_size?: number
}) {
  const res = await http.get("/regional-manager/change-requests", { params })
  return res.data
}

export async function reviewGuideAssignmentRequest(
  id: number,
  decision: "approved" | "rejected" | "changes_requested",
  payload?: { note?: string; expected_version?: number; idempotency_key?: string }
) {
  const res = await http.post(`/regional-manager/change-requests/${id}/decision`, {
    decision,
    note: payload?.note,
    expected_version: payload?.expected_version,
    idempotency_key: payload?.idempotency_key,
  })
  return res.data
}

export async function getChangeRequestAudit(id: number) {
  const res = await http.get(`/regional-manager/change-requests/${id}/audit`)
  return res.data
}

export async function getChangeRequestCounts() {
  const res = await http.get("/regional-manager/change-requests/counts")
  return res.data
}

export async function getGuideApplicationDocument(id: number, documentKey: string) {
  const res = await http.get(
    `/operations/guide-applications/${id}/documents/${encodeURIComponent(documentKey)}`,
    { responseType: "blob" },
  )
  return res.data as Blob
}

export async function deleteGuideApplication(id: number) {
  await http.delete(`/operations/guide-applications/${id}`)
}

export async function getSupportTickets(params?: { status?: string }) {
  const res = await http.get("/operations/support-tickets", { params })
  return res.data
}

export async function getSupportTicket(id: number) {
  const res = await http.get(`/operations/support-tickets/${id}`)
  return res.data
}

export async function createSupportTicket(payload: {
  subject: string
  description?: string
  customer_name?: string
  customer_email?: string
  priority?: string
}) {
  const res = await http.post("/operations/support-tickets", payload)
  return res.data
}

export async function updateSupportTicket(
  id: number,
  payload: { status?: string; priority?: string; assigned_to?: string; resolution?: string }
) {
  const res = await http.patch(`/operations/support-tickets/${id}`, payload)
  return res.data
}

// --- Experience workflow API (SOP-GN-EXP-001 new-experience proposals &
// SOP-GN-EXP-002 change requests). The backend enforces the approval gates:
// proposals by Regional Manager OR Content Writer, change requests by
// Regional Manager ONLY (admin passes every guard implicitly).
export async function getProposalQueue(status = "submitted") {
  const res = await http.get("/experience-workflow/queue/proposals", { params: { status } })
  return res.data
}

export async function decideProposal(
  id: number,
  action: "approve" | "request_changes" | "reject",
  notes?: string
) {
  const res = await http.post(`/experience-workflow/proposals/${id}/decision`, { action, notes })
  return res.data
}

/**
 * Content Manager override: edit the details of any (non-published) proposal.
 */
export async function updateProposal(
  id: number,
  payload: Record<string, unknown>
) {
  const res = await http.patch(`/experience-workflow/proposals/${id}/edit`, payload)
  return res.data
}

export async function getChangeRequestQueue(status = "submitted") {
  const res = await http.get("/experience-workflow/queue/change-requests", { params: { status } })
  return res.data
}

export async function decideChangeRequest(
  id: number,
  action: "approve" | "request_changes" | "reject",
  notes?: string
) {
  const res = await http.post(`/experience-workflow/change-requests/${id}/decision`, { action, notes })
  return res.data
}

// --- Lockup periods (Content Manager / Content Writer) ---
export async function getLockupExperiences() {
  const res = await http.get("/lockups/experiences")
  return res.data
}

export async function saveLockupExperience(
  experienceId: number,
  payload: {
    lockup_days: number
    experience_start_date?: string | null
    is_active: boolean
  }
) {
  const res = await http.put(`/lockups/experiences/${experienceId}`, payload)
  return res.data
}

export async function removeLockupExperience(experienceId: number) {
  const res = await http.delete(`/lockups/experiences/${experienceId}`)
  return res.data
}

export async function getLockupRequests(status?: string) {
  const params = status ? { status } : {}
  const res = await http.get("/lockups/requests", { params })
  return res.data
}

export async function decideLockupRequest(
  id: number,
  payload: {
    action: "approve" | "deny"
    notes?: string
    override_start?: string
    override_end?: string
  }
) {
  const res = await http.post(`/lockups/requests/${id}/decision`, payload)
  return res.data
}

export async function revokeLockupOverride(id: number, notes?: string) {
  const res = await http.post(`/lockups/requests/${id}/revoke`, { notes })
  return res.data
}

// --- Admin API functions ---
export async function getAdminStats() {
  const res = await http.get("/admin/stats")
  return res.data
}

export async function getAdminUsers(role?: string) {
  const params = role ? { role } : {}
  const res = await http.get("/admin/users", { params })
  return res.data
}

export async function updateAdminUser(
  userId: number,
  payload: { region?: string | null; role?: string },
) {
  const res = await http.patch(`/admin/users/${userId}`, payload)
  return res.data
}

export async function suspendUser(userId: number) {
  const res = await http.post(`/admin/users/${userId}/suspend`)
  return res.data
}

export async function activateUser(userId: number) {
  const res = await http.post(`/admin/users/${userId}/activate`)
  return res.data
}

export async function deleteUser(userId: number) {
  const res = await http.delete(`/admin/users/${userId}`)
  return res.data
}

export async function getAdminGuides(city?: string) {
  const params = city ? { city } : {}
  const res = await http.get("/admin/guides", { params })
  return res.data
}

export async function updateAdminGuide(guideId: number, payload: any) {
  const res = await http.patch(`/admin/guides/${guideId}`, payload)
  return res.data
}

export async function verifyGuide(guideId: number) {
  const res = await http.post(`/admin/guides/${guideId}/verify`)
  return res.data
}

export async function suspendGuide(guideId: number) {
  const res = await http.post(`/admin/guides/${guideId}/suspend`)
  return res.data
}

export async function deleteGuide(guideId: number) {
  const res = await http.delete(`/admin/guides/${guideId}`)
  return res.data
}

export async function getAdminExperiences(city?: string) {
  const params = city ? { city } : {}
  const res = await http.get("/admin/experiences", { params })
  return res.data
}

export async function createAdminExperience(payload: any) {
  const res = await http.post("/admin/experiences", payload)
  return res.data
}

export async function updateAdminExperience(expId: number, payload: any) {
  const res = await http.patch(`/admin/experiences/${expId}`, payload)
  return res.data
}

export async function deleteAdminExperience(expId: number) {
  const res = await http.delete(`/admin/experiences/${expId}`)
  return res.data
}

export async function getAdminBookings(status?: string) {
  const params = status ? { status } : {}
  const res = await http.get("/admin/bookings", { params })
  return res.data
}

export async function updateAdminBooking(bookingId: number, payload: any) {
  const res = await http.patch(`/admin/bookings/${bookingId}`, payload)
  return res.data
}

export async function cancelAdminBooking(bookingId: number) {
  const res = await http.post(`/admin/bookings/${bookingId}/cancel`)
  return res.data
}

// --- Content Management API ---
export async function getContentPages() {
  const res = await http.get("/content/pages")
  return res.data
}

export async function createContentPage(payload: any) {
  const res = await http.post("/content/pages", payload)
  return res.data
}

export async function updateContentPage(pageId: number, payload: any) {
  const res = await http.patch(`/content/pages/${pageId}`, payload)
  return res.data
}

export async function deleteContentPage(pageId: number) {
  const res = await http.delete(`/content/pages/${pageId}`)
  return res.data
}

export async function getContentBlog() {
  const res = await http.get("/content/blog")
  return res.data
}

export async function createContentBlog(payload: any) {
  const res = await http.post("/content/blog", payload)
  return res.data
}

export async function updateContentBlog(postId: number, payload: any) {
  const res = await http.patch(`/content/blog/${postId}`, payload)
  return res.data
}

export async function deleteContentBlog(postId: number) {
  const res = await http.delete(`/content/blog/${postId}`)
  return res.data
}

export async function getContentGuides() {
  const res = await http.get("/content/guides-content")
  return res.data
}

export async function createContentGuide(payload: any) {
  const res = await http.post("/content/guides-content", payload)
  return res.data
}

export async function updateContentGuide(contentId: number, payload: any) {
  const res = await http.patch(`/content/guides-content/${contentId}`, payload)
  return res.data
}

export async function deleteContentGuide(contentId: number) {
  const res = await http.delete(`/content/guides-content/${contentId}`)
  return res.data
}

// --- Media Library API ---
export async function getMedia() {
  const res = await http.get("/content/media")
  return res.data
}

export async function uploadMedia(file: File, replaceId?: number) {
  const form = new FormData()
  form.append("file", file)
  const res = await http.post("/content/media/upload", form, {
    params: replaceId != null ? { replace_id: replaceId } : undefined,
    headers: { "Content-Type": "multipart/form-data" },
  })
  return res.data
}

export async function uploadMediaFromUrl(url: string) {
  const res = await http.post("/content/media/upload-url", { url })
  return res.data
}

export async function deleteMedia(mediaId: number) {
  const res = await http.delete(`/content/media/${mediaId}`)
  return res.data
}

export async function updateMedia(mediaId: number, payload: any) {
  const res = await http.patch(`/content/media/${mediaId}`, payload)
  return res.data
}

// --- Image Placements API ---
export async function getPlacements() {
  const res = await http.get("/content/placements")
  return res.data as { placements: Record<string, string>; slots: { key: string; label: string }[] }
}

export async function setPlacement(key: string, mediaId: number) {
  const res = await http.put(`/content/placements/${key}`, { media_id: mediaId })
  return res.data
}

export async function clearPlacement(key: string) {
  const res = await http.delete(`/content/placements/${key}`)
  return res.data
}

// --- SEO Management API ---
export async function getSeo() {
  const res = await http.get("/content/seo")
  return res.data
}

export async function createSeo(payload: any) {
  const res = await http.post("/content/seo", payload)
  return res.data
}

export async function updateSeo(seoId: number, payload: any) {
  const res = await http.patch(`/content/seo/${seoId}`, payload)
  return res.data
}

export async function deleteSeo(seoId: number) {
  const res = await http.delete(`/content/seo/${seoId}`)
  return res.data
}

// --- Live Page Editor: Page Sections ---
export async function getPageSections(slug: string) {
  const res = await http.get(`/content/pages/${slug}/sections`)
  return res.data
}

export async function updatePageSection(slug: string, sectionId: string, payload: any) {
  const res = await http.put(`/content/pages/${slug}/sections/${sectionId}`, payload)
  return res.data
}

export async function createPageSection(slug: string, payload: any) {
  const res = await http.post(`/content/pages/${slug}/sections`, payload)
  return res.data
}

export async function updateAllSections(slug: string, sections: any[]) {
  const res = await http.put(`/content/pages/${slug}/sections`, { sections })
  return res.data
}

export async function deletePageSection(slug: string, sectionId: string) {
  const res = await http.delete(`/content/pages/${slug}/sections/${sectionId}`)
  return res.data
}

// --- Operation Manager API ---
export async function getOperationOverview() {
  const res = await http.get("/operation-manager/analytics/overview")
  return res.data
}

export async function getOperationAgencyPerformance() {
  const res = await http.get("/operation-manager/analytics/agency-performance")
  return res.data
}

export async function getOperationGuidePerformance() {
  const res = await http.get("/operation-manager/analytics/guide-performance")
  return res.data
}

export async function getOperationBookingMap(params?: { city?: string; region?: string; status?: string }) {
  const res = await http.get("/operation-manager/analytics/booking-map", { params })
  return res.data
}

export async function getOperationGuides() {
  const res = await http.get("/operation-manager/guides")
  return res.data
}

export async function getOperationGuideAvailability(params?: {
  start?: string
  end?: string
  city?: string
  region?: string
  guide_id?: number
}) {
  const res = await http.get("/operation-manager/guide-availability", { params })
  return res.data
}

export async function getOperationSpecialBookings(status?: string) {
  const res = await http.get("/operation-manager/special-bookings", { params: status ? { status } : undefined })
  return res.data
}

export async function assignOperationSpecialBooking(
  requestId: number,
  payload: { guide_id?: number; note?: string },
) {
  const res = await http.post(`/operation-manager/special-bookings/${requestId}/assign`, payload)
  return res.data
}

export async function updateOperationSpecialBooking(
  requestId: number,
  payload: { status: string; note?: string },
) {
  const res = await http.patch(`/operation-manager/special-bookings/${requestId}`, payload)
  return res.data
}

export async function getOperationPaymentEvents(params?: { status?: string; method?: string }) {
  const res = await http.get("/operation-manager/payments/events", { params })
  return res.data
}

export async function recordOperationPaymentEvent(payload: {
  booking_id: number
  method: string
  status?: string
  amount?: number
  currency?: string
  reference?: string
  payload?: Record<string, unknown>
}) {
  const res = await http.post("/operation-manager/payments/events", payload)
  return res.data
}

export async function updateOperationPaymentEvent(eventId: number, status: string) {
  const res = await http.patch(`/operation-manager/payments/events/${eventId}`, { status })
  return res.data
}
