import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ChevronDown, Compass, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { cn } from '../utils/cn';
import { login } from '../services/api';
import { normalizeRole, Role } from '../utils/roles';
import { useAuthStore } from '../state/authStore';
import { useTheme } from '../hooks/useTheme';
import ForgotPasswordModal from './ForgotPasswordModal';
import HelpFaqModal from '../components/HelpFaqModal';
import nepalHero from '../assets/nepal-hero.jpg';
import { FRONTEND_URL } from '../config/api';
import logoImg from '../assets/logo.png';

// Role identity shown in the sign-in dropdown — roles only, never real names.
const ROLE_EMOJIS: Record<string, string> = {
  admin: '⚙️',
  'content-manager': '✍️',
  'operation-manager': '🧭',
  'regional-head': '🗺️',
  'customer-support': '🎧',
  host: '🏠',
};

// Dev seed credentials per role (backend/seed_*.py). Picking a role in the
// dropdown pre-fills these so you can sign straight in — the list shows only
// the role you are logging in as.
const ROLE_ACCOUNTS: {
  value: string;
  label: string;
  email: string;
  password: string;
  scope: string;
}[] = [
  {
    value: 'admin',
    label: 'Admin',
    email: 'admin@guides-nepal.com',
    password: import.meta.env.VITE_ADMIN_PASSWORD,
    scope: 'Full system access',
  },
  {
    value: 'content-manager',
    label: 'Content Manager',
    email: 'content@guides-nepal.com',
    password: import.meta.env.VITE_CONTENT_MANAGER_PASSWORD,
    scope: 'Pages · Blog · Media · SEO',
  },
  {
    value: 'operation-manager',
    label: 'Operation Manager',
    email: 'operations@guides-nepal.com',
    password: import.meta.env.VITE_OPERATION_MANAGER_PASSWORD,
    scope: 'Analytics · Payments · Requests · Availability',
  },
  {
    value: 'regional-head',
    label: 'Regional Head',
    email: 'regional@guides-nepal.com',
    password: import.meta.env.VITE_REGIONAL_HEAD_PASSWORD,
    scope: 'Kathmandu Valley',
  },
  {
    value: 'customer-support',
    label: 'Customer Support',
    email: 'support@guides-nepal.com',
    password: import.meta.env.VITE_CUSTOMER_SUPPORT_PASSWORD,
    scope: 'Tickets · FAQ',
  },
  {
    value: 'host',
    label: 'Agency',
    email: 'host@guides-nepal.com',
    password: import.meta.env.VITE_HOST_PASSWORD,
    scope: 'Tours · Bookings · Earnings',
  },
];

/**
 * Full-bleed Nepal photo backdrop with layered legibility veils
 * (dawn-gradient scrim left for the headline, subtle dark vignette)
 * — copied from the reference design.
 */
function FullScenic() {
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden>
      <img
        src={nepalHero}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      {/* dawn-to-blue tint + legibility scrims */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b1c3f]/80 via-[#12306b]/25 to-[#0b1c3f]/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#071230]/60 via-transparent to-[#0b1c3f]/30" />
    </div>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [selectRole, setSelectRole] = useState<Role>('admin');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { token, role, setToken, setRole, setUser, setError, setLoading, error } = useAuthStore();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const dark = theme === 'dark';

  useEffect(() => {
    if (token && role) {
      navigate(`/dashboard/${role}`, { replace: true });
    }
  }, [token, role, navigate]);

  // Close the role dropdown on outside click / Escape, like the reference.
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const selectedAccount = ROLE_ACCOUNTS.find((a) => a.value === selectRole) ?? ROLE_ACCOUNTS[0];

  const pickRole = (value: string) => {
    const acc = ROLE_ACCOUNTS.find((a) => a.value === value);
    if (!acc) return;
    setSelectRole(value as Role);
    setEmail(acc.email);
    setPassword(acc.password);
    setMenuOpen(false);
    setError(null);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (import.meta.env.VITE_DEV_FAKE_LOGIN === '1') {
        const me = {
          id: 1,
          email: 'huhehaha.prakaz@gmail.com',
          firstName: 'Admin',
          lastName: 'User',
          role: selectRole,
        };
        setToken('dev-token');
        setRole(selectRole);
        setUser(me);
        if (remember) {
          try {
            localStorage.setItem('gn_token', 'dev-token');
            localStorage.setItem('gn_role', me.role);
            localStorage.setItem('gn_user', JSON.stringify(me));
          } catch {}
        }
        navigate(`/dashboard/${me.role}`, { replace: true });
        return;
      }
      const res = await login({ email, password });
      const me = res.user;
      const normalized = normalizeRole(me.role);
      if (!normalized || !res.access_token) {
        // Clear any token set earlier so we don't leave a broken half-session
        // that would bounce the user straight back to the login page.
        setToken(null);
        setError('Your account does not have dashboard access');
        return;
      }
      setToken(res.access_token);
      setRole(normalized);
      setUser({ ...me, role: normalized });
      // Persist before navigating so a full page load keeps the session.
      if (remember) {
        try {
          localStorage.setItem('gn_token', res.access_token);
          localStorage.setItem('gn_role', normalized);
          localStorage.setItem('gn_user', JSON.stringify({ ...me, role: normalized }));
        } catch {}
      }
      navigate(`/dashboard/${normalized}`, { replace: true });
    } catch (err: any) {
      // Show the actual error from the API when available. When the backend
      // is unreachable there is no response at all — say so explicitly
      // instead of blaming the credentials (the old generic message sent
      // users resetting passwords for a server that was simply down).
      if (!err?.response) {
        setError('Cannot reach the server. Please check the backend is running and try again.');
      } else {
        const detail = err?.response?.data?.detail;
        // detail can be a string or an array of Pydantic validation errors
        // (objects with {type, loc, msg, input}). Coerce to a readable string.
        let message = 'Login failed. Please check your credentials.';
        if (typeof detail === 'string') {
          message = detail;
        } else if (Array.isArray(detail)) {
          message = detail
            .map((d: any) => (typeof d === 'string' ? d : d?.msg || JSON.stringify(d)))
            .join(' ');
        } else if (detail && typeof detail === 'object') {
          message = detail.msg || JSON.stringify(detail);
        }
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen">
      <FullScenic />

      {/* ---------- Top bar ---------- */}
      <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 shrink-0"
            aria-label="Guides Nepal - Home"
          >
            <img
              src={logoImg}
              alt="Guides Nepal logo"
              className="object-contain shrink-0"
              style={{ maxWidth: '160px', maxHeight: '40px' }}
            />
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="hidden rounded-full px-3 py-1.5 text-xs font-semibold text-white/85 backdrop-blur transition hover:bg-white/15 hover:text-white md:block"
        >
          Help &amp; FAQ
        </button>
      </header>

      {/* ---------- Content ---------- */}
      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-5 pb-14 pt-24 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
        {/* Left: brand statement — copied verbatim from the reference */}
        <div className="animate-fade-up text-white drop-shadow-lg">
          <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-white/85">
            <Compass size={14} /> Travel · Nepal
          </div>
          <h1 className="text-5xl font-black uppercase leading-[0.98] tracking-tight sm:text-6xl xl:text-7xl">
            Explore
            <br />
            <span className="text-accent-300">Nepal</span>
          </h1>
          <p className="mt-5 max-w-sm text-base font-semibold leading-snug text-white/95">
            Where your journey becomes a story — book the person, not just the place.
          </p>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-white/70">
            Dashboard &amp; CMS demo · 6 role consoles · runs fully in your browser, no backend
            connected.
          </p>

          <div className="mt-8 flex flex-wrap gap-2">
            {['🏔️ 5 cities', '🧭 Verified guides', '⭐ 4.8 rating'].map((chip) => (
              <span
                key={chip}
                className="rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/25 backdrop-blur"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        {/* Right: frosted glass sign-in card — copied from the reference */}
        <div className="animate-fade-up">
          <div
            className={cn(
              'relative mx-auto w-full max-w-md rounded-3xl p-6 shadow-2xl backdrop-blur-2xl sm:p-8',
              dark ? 'border border-white/15 bg-[#1b1730]/75' : 'border border-white/60 bg-white/85'
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  className={cn(
                    'text-xl font-black tracking-tight',
                    dark ? 'text-white' : 'text-slate-900'
                  )}
                >
                  Sign in
                </h2>
                <p className={cn('mt-1 text-xs', dark ? 'text-white/60' : 'text-slate-500')}>
                  Choose your role, then enter credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className={cn(
                  'cursor-pointer rounded-full border p-2 transition',
                  dark
                    ? 'border-white/25 text-white hover:bg-white/10'
                    : 'border-slate-200 text-slate-500 hover:border-brand-400 hover:text-brand-600'
                )}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {dark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
            </div>

            {error && (
              <div
                className={cn(
                  'mt-5 rounded-xl px-3 py-2 text-xs ring-1',
                  dark
                    ? 'bg-rose-500/15 text-rose-200 ring-rose-400/30'
                    : 'bg-rose-50 text-rose-600 ring-rose-200'
                )}
              >
                {error}
              </div>
            )}

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              {/* Role dropdown */}
              <div ref={menuRef} className="relative">
                <span
                  className={cn(
                    'mb-1.5 block text-xs font-semibold',
                    dark ? 'text-white/80' : 'text-slate-600'
                  )}
                >
                  Sign in as
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-haspopup="listbox"
                  aria-expanded={menuOpen}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm outline-none transition',
                    dark
                      ? 'border-white/20 bg-white/10 text-white placeholder:text-white/40 focus:border-brand-400 focus:ring-2 focus:ring-brand-400/40'
                      : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="text-base leading-none">{ROLE_EMOJIS[selectRole]}</span>
                    <span className="truncate text-sm font-bold">{selectedAccount.label}</span>
                  </span>
                  <ChevronDown
                    size={15}
                    className={cn(
                      'shrink-0 opacity-60 transition-transform',
                      menuOpen && 'rotate-180'
                    )}
                  />
                </button>

                {menuOpen && (
                  <div
                    role="listbox"
                    className={cn(
                      'absolute left-0 right-0 top-full z-20 mt-2 max-h-72 space-y-1 overflow-y-auto rounded-2xl border p-1.5 shadow-2xl',
                      dark ? 'border-white/15 bg-slate-900' : 'border-slate-200 bg-white'
                    )}
                  >
                    {ROLE_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.value}
                        type="button"
                        role="option"
                        aria-selected={acc.value === selectRole}
                        onClick={() => pickRole(acc.value)}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
                          acc.value === selectRole
                            ? dark
                              ? 'bg-brand-600/20 ring-1 ring-brand-500/40'
                              : 'bg-brand-50 ring-1 ring-brand-200'
                            : dark
                              ? 'hover:bg-white/5'
                              : 'hover:bg-slate-50'
                        )}
                      >
                        <span className="text-lg leading-none">{ROLE_EMOJIS[acc.value]}</span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn(
                              'block truncate text-sm font-semibold',
                              dark ? 'text-white' : 'text-slate-900'
                            )}
                          >
                            {acc.label}
                          </span>
                          <span
                            className={cn(
                              'block truncate text-xs',
                              dark ? 'text-slate-400' : 'text-slate-500'
                            )}
                          >
                            {acc.scope}
                          </span>
                        </span>
                        {acc.value === selectRole && (
                          <span className="text-sm font-bold text-brand-600">✓</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {/* Email */}
              <div>
                <label
                  htmlFor="login-email"
                  className={cn(
                    'mb-1.5 block text-xs font-semibold',
                    dark ? 'text-white/80' : 'text-slate-600'
                  )}
                >
                  Email
                </label>
                <input
                  id="login-email"
                  className={cn(
                    'w-full rounded-xl border px-4 py-2.5 text-sm outline-none transition',
                    dark
                      ? 'border-white/20 bg-white/10 text-white placeholder:text-white/40 focus:border-brand-400 focus:ring-2 focus:ring-brand-400/40'
                      : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25'
                  )}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  autoComplete="username"
                  required
                />
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className={cn(
                      'mb-1.5 block text-xs font-semibold',
                      dark ? 'text-white/80' : 'text-slate-600'
                    )}
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                    className={cn(
                      'mb-1.5 cursor-pointer text-xs font-semibold',
                      dark
                        ? 'text-brand-300 hover:text-brand-200'
                        : 'text-brand-600 hover:underline'
                    )}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    className={cn(
                      'w-full rounded-xl border px-4 py-2.5 pr-11 text-sm outline-none transition',
                      dark
                        ? 'border-white/20 bg-white/10 text-white placeholder:text-white/40 focus:border-brand-400 focus:ring-2 focus:ring-brand-400/40'
                        : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25'
                    )}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className={cn(
                      'absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1 transition',
                      dark
                        ? 'text-white/60 hover:text-white'
                        : 'text-slate-400 hover:text-brand-600'
                    )}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Remember me */}
              <label
                className={cn(
                  'flex cursor-pointer select-none items-center gap-2.5 text-xs',
                  dark ? 'text-white/75' : 'text-slate-600'
                )}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span
                  className="transition-all duration-200 ease-in-out rounded-sm border border-gray-300 bg-gray-50 w-4 h-4 peer-focus:ring-2 peer-focus:ring-brand-600 peer-focus:ring-offset-2 peer-checked:bg-brand-600 peer-checked:border-brand-600"
                >
                  {remember ? (
                    <svg
                      className="w-3 h-3 text-white"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : null}
                </span>
                Remember me &amp; keep me signed in
              </label>

              <button
                type="submit"
                className="w-full cursor-pointer rounded-xl bg-brand-600 py-3 text-xs font-black uppercase tracking-[0.2em] text-white shadow-lg shadow-brand-600/35 transition hover:bg-brand-700 active:scale-[0.99]"
              >
                Sign in
              </button>
            </form>

            <div
              className={cn(
                'mt-5 border-t pt-4 text-center text-[11px]',
                dark ? 'border-white/10 text-white/50' : 'border-slate-200 text-slate-500'
              )}
            >
              Are you new?{' '}
              <a
                href={FRONTEND_URL}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  'font-bold',
                  dark ? 'text-brand-300 hover:text-brand-200' : 'text-brand-600 hover:underline'
                )}
              >
                Explore the platform
              </a>
            </div>
          </div>
        </div>
      </div>

      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        onSwitchToLogin={() => setShowForgotPassword(false)}
      />
      <HelpFaqModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
