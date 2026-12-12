import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getCookieConsent, saveCookieConsent } from '../../utils/analytics';
import { Checkbox } from './Checkbox';

export default function CookieConsent() {
  const [open, setOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);
  useEffect(() => {
    if (!getCookieConsent()) setOpen(true);
  }, []);
  if (!open) return null;
  const save = () => {
    saveCookieConsent({ analytics, marketing });
    setOpen(false);
  };
  return (
    <aside
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed z-[100] inset-x-0 bottom-0 p-4 sm:p-6 bg-slate-950 text-white shadow-2xl"
    >
      <div className="mx-auto max-w-5xl flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex-1 text-sm">
          <strong className="block text-base">Your privacy choices</strong>
          <p className="mt-1 text-slate-300">
            We use necessary cookies to run the site. With permission, analytics and marketing
            cookies help us improve Guides Nepal.{' '}
            <Link to="/privacy" className="underline">
              Privacy Policy
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-baseline gap-4 text-sm">
          <Checkbox
            checked
            disabled
            className="!bg-transparent !border-slate-600 peer-checked:!bg-transparent peer-checked:!border-slate-600 peer-disabled:!bg-transparent peer-disabled:!border-slate-600"
            wrapperClassName="cursor-default"
          />
          <span className="text-slate-300">Necessary</span>
          <Checkbox
            checked={analytics}
            onChange={(e) => setAnalytics(e.target.checked)}
            className="bg-slate-800 border-slate-700"
          />
          <span className="text-slate-300">Analytics</span>
          <Checkbox
            checked={marketing}
            onChange={(e) => setMarketing(e.target.checked)}
            className="bg-slate-800 border-slate-700"
          />
          <span className="text-slate-300">Marketing</span>
          <button
            onClick={save}
            className="rounded-full bg-brand-yellow px-4 py-2 font-semibold text-slate-950"
          >
            Save choices
          </button>
          <Link
            to="/consent"
            className="underline ml-4"
          >
            Manage
          </Link>
        </div>
      </div>
    </aside>
  );
}
