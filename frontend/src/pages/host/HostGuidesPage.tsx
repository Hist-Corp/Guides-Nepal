import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Users, CheckCircle2, Clock, AlertCircle, UserCheck, UserX } from 'lucide-react';
import { Header } from '../../components/common/Header';
import { Footer } from '../../components/common/Footer';
import { PageBackButton } from '../../components/common/PageBackButton';
import { useAuthStore } from '../../store/authStore';
import hostApi, { type HostGuide } from '../../services/hostApi';

const progressStyle = (status: string) => {
  switch (status) {
    case 'verified':
      return { bg: 'bg-emerald-100', text: 'text-emerald-700', Icon: CheckCircle2 };
    case 'suspended':
      return { bg: 'bg-red-100', text: 'text-red-700', Icon: AlertCircle };
    case 'profile_pending':
      return { bg: 'bg-amber-100', text: 'text-amber-700', Icon: Clock };
    default:
      return { bg: 'bg-blue-100', text: 'text-blue-700', Icon: Clock };
  }
};

const HostGuidesPage: React.FC = () => {
  const { isAuthenticated, user, accessToken } = useAuthStore();
  const [guides, setGuides] = useState<HostGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError('');
    try {
      const data = await hostApi.getGuides(accessToken);
      setGuides(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load your guides.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (accessToken && user?.role === 'host') {
      load();
    }
  }, [accessToken, user?.role, load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!isAuthenticated) return <Navigate to="/" replace />;
  if (user?.role !== 'host') return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Header />
      <main id="main-content" className="flex-grow container mx-auto max-w-6xl px-4 py-8">
        <PageBackButton fallback="/agency/dashboard" />
        <div className="mb-8">
          <h1 className="flex items-center gap-2 text-3xl font-bold text-gray-900">
            <Users className="h-7 w-7" /> My Guides
          </h1>
          <p className="mt-1 text-gray-600 text-sm">
            Guides linked to your agency, with their current progress, assignment, and availability.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-600 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-20 text-center text-gray-500 text-sm">Loading guides...</div>
        ) : guides.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50">
            <Users className="w-12 h-12 text-gray-300 mb-3" />
            <h3 className="text-lg font-bold text-gray-900 mb-1">No guides yet</h3>
            <p className="text-gray-500 text-sm">
              Guides created for or assigned to your agency will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {guides.map((guide) => {
              const progress = progressStyle(guide.progress_status || 'pending');
              const ProgressIcon = progress.Icon;
              return (
                <article
                  key={guide.id}
                  className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      {guide.image ? (
                        <img
                          src={guide.image}
                          alt={guide.full_name}
                          className="h-12 w-12 rounded-full object-cover flex-shrink-0"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                          <Users className="h-5 w-5 text-gray-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 truncate">{guide.full_name}</h3>
                        <p className="text-sm text-gray-500 truncate">
                          {guide.role_title || 'Guide'}
                          {guide.city ? ` · ${guide.city}` : ''}
                        </p>
                        <p className="text-xs text-gray-400 truncate">{guide.email}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${progress.bg} ${progress.text}`}
                      >
                        <ProgressIcon className="h-3.5 w-3.5" />
                        {guide.progress_label || 'Pending'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          guide.is_assigned
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {guide.is_assigned ? (
                          <UserCheck className="h-3.5 w-3.5" />
                        ) : (
                          <UserX className="h-3.5 w-3.5" />
                        )}
                        {guide.is_assigned ? 'Assigned' : 'Not assigned'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                          guide.availability_status === 'occupied'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {guide.availability_status === 'occupied' ? 'Occupied' : 'Free'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <span className="block text-xs font-semibold uppercase text-gray-400">
                        Progress
                      </span>
                      <span className="font-medium text-gray-800">{guide.progress_label}</span>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <span className="block text-xs font-semibold uppercase text-gray-400">
                        Assignment
                      </span>
                      <span className="font-medium text-gray-800">
                        {guide.is_assigned
                          ? (guide.assigned_experiences ?? []).map((exp) => exp.title).join(', ')
                          : 'Not assigned to an experience'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-gray-50 px-3 py-2">
                      <span className="block text-xs font-semibold uppercase text-gray-400">
                        Availability
                      </span>
                      <span className="font-medium text-gray-800">
                        {guide.availability_status === 'occupied' ? 'Occupied' : 'Free'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default HostGuidesPage;
