import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, Undo2 } from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import {
  guideExperiencesApi,
  type GuideAssignmentValues,
  type MyListedExperience,
} from '../../services/guideExperiencesApi';

const input =
  'w-full rounded-xl border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow disabled:bg-gray-100 disabled:text-gray-500';

function joinList(values: string[]) {
  return (values ?? []).join(', ');
}

function splitList(value: string) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

interface FormState {
  guide_bio: string;
  languages: string;
  availability: string;
  certifications: string;
  notes: string;
  max_guests: string;
}

function toForm(values: GuideAssignmentValues): FormState {
  return {
    guide_bio: values.guide_bio ?? '',
    languages: joinList(values.languages),
    availability: values.availability ?? '',
    certifications: joinList(values.certifications),
    notes: values.notes ?? '',
    max_guests: values.max_guests == null ? '' : String(values.max_guests),
  };
}

/**
 * Edit the guide's own contribution to an assigned experience.
 *
 * The form never writes live data: saving creates (or resumes) a change
 * request that the Regional Manager approves or rejects. Drafts live on the
 * server, so closing the tab never loses work.
 */
const GuideExperienceEditPage: React.FC = () => {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const id = Number(assignmentId);
  const { accessToken, isAuthenticated, user } = useAuthStore();

  const [assignment, setAssignment] = useState<MyListedExperience | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    guideExperiencesApi
      .getMyExperience(accessToken, id)
      .then((row) => {
        if (!active) return;
        setAssignment(row);
        setForm(toForm(row.guide_details));
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Unable to load experience.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [accessToken, id]);

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  const pending = assignment?.pending_request ?? null;
  const locked = pending?.status === 'pending';
  const resumable = pending && (pending.status === 'draft' || pending.status === 'changes_requested');
  const lastDecision = assignment?.last_decision;

  const payload = (): GuideAssignmentValues => ({
    guide_bio: form?.guide_bio || null,
    languages: splitList(form?.languages ?? ''),
    availability: form?.availability || null,
    certifications: splitList(form?.certifications ?? ''),
    notes: form?.notes || null,
    max_guests: form?.max_guests ? Number(form.max_guests) : null,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !form || !assignment) return;
    setSaving(true);
    setError('');
    try {
      if (resumable && pending) {
        await guideExperiencesApi.updateChangeRequest(accessToken, pending.id, payload());
        await guideExperiencesApi.submitDraft(accessToken, pending.id);
      } else {
        await guideExperiencesApi.createChangeRequest(accessToken, assignment.assignment_id, payload(), true);
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your changes.');
    } finally {
      setSaving(false);
    }
  };

  const withdraw = async () => {
    if (!accessToken || !pending) return;
    if (!window.confirm('Withdraw this change request? It will not be reviewed.')) return;
    setWithdrawing(true);
    setError('');
    try {
      await guideExperiencesApi.withdrawChangeRequest(accessToken, pending.id);
      const refreshed = await guideExperiencesApi.getMyExperience(accessToken, assignment!.assignment_id);
      setAssignment(refreshed);
      setForm(toForm(refreshed.guide_details));
      setSubmitted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to withdraw this request.');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 font-sans">
      <Header />
      <main id="main-content" className="container mx-auto max-w-3xl flex-grow px-4 py-10">
        <Link
          to="/guide/dashboard"
          className="inline-flex items-center gap-1 text-sm font-bold text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>

        {loading ? (
          <p className="mt-8 text-gray-500">Loading...</p>
        ) : !assignment || !form ? (
          <p className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-red-600">
            {error || 'Experience not found.'}
          </p>
        ) : (
          <>
            <header className="mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                {assignment.experience_type} · {assignment.location}
                {assignment.province ? ` · ${assignment.province}` : ''}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-gray-900">
                {assignment.experience_name}
              </h1>
              <p className="mt-2 text-sm text-gray-600">
                Edit the details you contribute as the assigned guide. Changes are reviewed by
                your Regional Manager and only appear on the live experience after approval.
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Assigned guide: {assignment.assigned_guide.name ?? '—'}
                {assignment.assigned_guide.email ? ` · ${assignment.assigned_guide.email}` : ''}
              </p>
            </header>

            {submitted && (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-5 w-5" />
                <div>
                  <p className="font-bold">Submitted for review</p>
                  <p className="text-sm">
                    Your Regional Manager will approve or reject these changes. The live
                    experience stays unchanged until then.
                  </p>
                  <Link
                    to="/guide/dashboard"
                    className="mt-2 inline-block text-sm font-bold text-emerald-900 hover:underline"
                  >
                    Return to dashboard
                  </Link>
                </div>
              </div>
            )}

            {pending && !submitted && (
              <div
                className={`mt-6 flex items-start gap-3 rounded-xl border p-4 ${
                  locked
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-sky-200 bg-sky-50 text-sky-800'
                }`}
              >
                <Clock className="mt-0.5 h-5 w-5" />
                <div className="flex-1">
                  <p className="font-bold">
                    {locked
                      ? `Pending review${pending.reference ? ` · ${pending.reference}` : ''}`
                      : 'Changes requested — update and resubmit'}
                  </p>
                  <p className="text-sm">
                    {locked
                      ? 'You have a change awaiting review. Withdraw it to edit again.'
                      : pending.decision_notes || 'Your Regional Manager asked for a revision.'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={withdraw}
                      disabled={withdrawing}
                      className="inline-flex items-center gap-1 rounded-full border border-current px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      {withdrawing ? 'Withdrawing...' : 'Withdraw request'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {!pending && lastDecision?.status === 'rejected' && (
              <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
                <p className="font-bold">Your last edit was rejected</p>
                {lastDecision.decision_notes && (
                  <p className="mt-1 text-sm">{lastDecision.decision_notes}</p>
                )}
                <p className="mt-1 text-xs">Live data is unchanged. You can submit a new edit below.</p>
              </div>
            )}

            {error && (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
                <AlertCircle className="mt-0.5 h-5 w-5" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            <form
              onSubmit={submit}
              className="mt-6 space-y-5 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
            >
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Your introduction (bio)
                </label>
                <textarea
                  className={`${input} min-h-28`}
                  value={form.guide_bio}
                  disabled={locked || submitted}
                  onChange={(e) => setForm({ ...form, guide_bio: e.target.value })}
                  placeholder="Tell travellers about your experience with this activity."
                  maxLength={5000}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-bold text-gray-700">
                    Languages you guide in
                  </label>
                  <input
                    className={input}
                    value={form.languages}
                    disabled={locked || submitted}
                    onChange={(e) => setForm({ ...form, languages: e.target.value })}
                    placeholder="English, Nepali"
                  />
                  <p className="mt-1 text-xs text-gray-500">Separate with commas.</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-bold text-gray-700">
                    Availability
                  </label>
                  <input
                    className={input}
                    value={form.availability}
                    disabled={locked || submitted}
                    onChange={(e) => setForm({ ...form, availability: e.target.value })}
                    placeholder="Weekdays, October to November"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-bold text-gray-700">
                    Certifications
                  </label>
                  <input
                    className={input}
                    value={form.certifications}
                    disabled={locked || submitted}
                    onChange={(e) => setForm({ ...form, certifications: e.target.value })}
                    placeholder="Licensed trekking guide, First aid"
                  />
                  <p className="mt-1 text-xs text-gray-500">Separate with commas.</p>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-bold text-gray-700">
                    Maximum guests
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    className={input}
                    value={form.max_guests}
                    disabled={locked || submitted}
                    onChange={(e) => setForm({ ...form, max_guests: e.target.value })}
                    placeholder="8"
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    How many guests you can guide for this experience (1–100).
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Notes for travellers
                </label>
                <textarea
                  className={`${input} min-h-24`}
                  value={form.notes}
                  disabled={locked || submitted}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Local tips, what to bring, meeting preferences."
                  maxLength={5000}
                />
              </div>

              <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
                <p className="font-bold text-gray-700">What you cannot change here</p>
                <p className="mt-1">
                  The experience title, price, host, assignment and region are managed by the
                  host and your Regional Manager. Ask them if one of those needs to change.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || locked || Boolean(submitted)}
                  className="rounded-full bg-[#213448] px-6 py-3 text-sm font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-60"
                >
                  {saving ? 'Submitting...' : resumable ? 'Resubmit for approval' : 'Submit for approval'}
                </button>
                <Link
                  to="/guide/dashboard"
                  className="rounded-full border border-gray-300 px-6 py-3 text-sm font-bold text-gray-800 hover:bg-gray-100"
                >
                  Cancel
                </Link>
              </div>
            </form>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default GuideExperienceEditPage;
