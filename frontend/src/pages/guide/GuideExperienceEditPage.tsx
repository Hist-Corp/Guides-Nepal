import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock } from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { useAuthStore } from '../../store/authStore';
import {
  guideExperiencesApi,
  type GuideAssignmentValues,
  type MyListedExperience,
} from '../../services/guideExperiencesApi';

const input =
  'w-full rounded-xl border border-gray-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow';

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
}

function toForm(values: GuideAssignmentValues): FormState {
  return {
    guide_bio: values.guide_bio ?? '',
    languages: joinList(values.languages),
    availability: values.availability ?? '',
    certifications: joinList(values.certifications),
    notes: values.notes ?? '',
  };
}

/**
 * Edit the guide's own contribution to an assigned experience.
 *
 * The form never writes live data: submitting queues a change request that the
 * Regional Manager approves or rejects, and the dashboard shows the outcome.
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
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    guideExperiencesApi
      .listMyExperiences(accessToken)
      .then((rows) => {
        if (!active) return;
        const found = rows.find((row) => row.assignment_id === id) ?? null;
        setAssignment(found);
        if (found) setForm(toForm(found.guide_details));
        else setError('This experience is not assigned to you.');
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : 'Unable to load experience.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [accessToken, id]);

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'guide') return <Navigate to="/bookings" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !form || !assignment) return;
    setSaving(true);
    setError('');
    try {
      await guideExperiencesApi.submitChangeRequest(accessToken, assignment.assignment_id, {
        guide_bio: form.guide_bio,
        languages: splitList(form.languages),
        availability: form.availability,
        certifications: splitList(form.certifications),
        notes: form.notes,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your changes.');
    } finally {
      setSaving(false);
    }
  };

  const pending = assignment?.pending_request;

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
              </p>
              <h1 className="mt-1 text-2xl font-bold text-gray-900">
                {assignment.experience_name}
              </h1>
              <p className="mt-2 text-sm text-gray-600">
                Edit the details you contribute as the assigned guide. Changes are
                sent to your Regional Manager and only appear on the live
                experience after approval.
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
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
                <Clock className="mt-0.5 h-5 w-5" />
                <div>
                  <p className="font-bold">A change request is already awaiting review</p>
                  <p className="text-sm">
                    Submitted{' '}
                    {pending.submitted_at
                      ? new Date(pending.submitted_at).toLocaleString()
                      : 'recently'}
                    . You can submit another edit once it has been decided.
                  </p>
                </div>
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
                  onChange={(e) => setForm({ ...form, guide_bio: e.target.value })}
                  placeholder="Tell travellers about your experience with this activity."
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
                    onChange={(e) => setForm({ ...form, availability: e.target.value })}
                    placeholder="Weekdays, October to November"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Certifications
                </label>
                <input
                  className={input}
                  value={form.certifications}
                  onChange={(e) => setForm({ ...form, certifications: e.target.value })}
                  placeholder="Licensed trekking guide, First aid"
                />
                <p className="mt-1 text-xs text-gray-500">Separate with commas.</p>
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Notes for travellers
                </label>
                <textarea
                  className={`${input} min-h-24`}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Local tips, what to bring, meeting preferences."
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving || Boolean(pending) || submitted}
                  className="rounded-full bg-[#213448] px-6 py-3 text-sm font-bold text-white hover:bg-[#1a2a3a] disabled:opacity-60"
                >
                  {saving ? 'Submitting...' : 'Submit for approval'}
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
