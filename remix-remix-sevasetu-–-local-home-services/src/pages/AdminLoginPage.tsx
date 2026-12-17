import { useEffect, useState, type FormEvent } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AdminLoginPage() {
  const { navigate, adminLogin, adminBootstrap, loginWithGoogle, pushToast } = useApp();
  const [email, setEmail] = useState('adarshgga1234@gmail.com');
  const [password, setPassword] = useState('');
  const [envConfigured, setEnvConfigured] = useState(false);
  const [claimed, setClaimed] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/admin-status')
      .then((r) => r.json())
      .then((json) => {
        setEnvConfigured(Boolean(json.envConfigured));
        setClaimed(Boolean(json.claimed));
        if (json.adminEmail) setEmail(json.adminEmail);
      })
      .catch(() => {})
      .finally(() => setLoadingStatus(false));
  }, []);

  const isFirstRunSetup = !loadingStatus && !envConfigured && !claimed;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || password.length < 8) {
      setError('Enter admin email and an 8+ character passcode.');
      return;
    }
    setSubmitting(true);
    try {
      if (isFirstRunSetup) {
        await adminBootstrap(email.trim(), password);
        pushToast('success', 'Super Admin passcode configured and signed in.');
      } else {
        await adminLogin(email.trim(), password);
        pushToast('success', 'Signed in to Super Admin dashboard.');
      }
      navigate('/dashboard/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdmin = async () => {
    setError('');
    setSubmitting(true);
    try {
      const profile = await loginWithGoogle();
      if (profile.role !== 'admin') {
        setError('This Google account is not authorized as Super Admin.');
        return;
      }
      pushToast('success', 'Authenticated via Google Super Admin');
      navigate('/dashboard/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 md:py-16">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
        {/* Role Portal Switcher: User Login vs Admin Login */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="min-h-[40px] px-3 py-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            User Login
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin-login')}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold shadow-xs"
          >
            Admin Login
          </button>
        </div>

        <div className="space-y-2 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-blue-700 text-white flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Super Admin Portal
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isFirstRunSetup
              ? 'First-run setup: create your Super Admin passcode to claim city operations.'
              : 'Restricted access for website owners and city operations admins.'}
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleAdmin}
          className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
        >
          Sign in with Owner Google Account
        </button>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          <span className="px-3 text-xs text-slate-500 dark:text-slate-400">or admin passcode</span>
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-passcode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {isFirstRunSetup ? 'Set Initial Admin Passcode (8+ chars)' : 'Admin Passcode'}
            </label>
            <input
              id="admin-passcode"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || loadingStatus}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
          >
            {submitting
              ? 'Verifying...'
              : isFirstRunSetup
              ? 'Claim & Enter Admin Dashboard'
              : 'Sign In as Super Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
