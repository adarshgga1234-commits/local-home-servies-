import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { PasswordField } from '../components/PasswordField';
import { useApp } from '../context/AppContext';
import { isValidEmail, validateLoginIdentifier } from '../utils/validation';
import { withAppBase } from '../utils/routes';

export function LoginPage() {
  const { route, t, navigate, loginWithCredentials, loginWithGoogle, pushToast } = useApp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot password state
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStage, setForgotStage] = useState<'request' | 'reset'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(route.split('?')[1] || '');
    const emailParam = sp.get('email');
    if (emailParam) {
      setIdentifier(emailParam);
    }
  }, [route]);

  const routeAfterLogin = (role: string) => {
    if (role === 'admin') navigate('/dashboard/admin');
    else if (role === 'provider') navigate('/dashboard/provider');
    else navigate('/home');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const checked = validateLoginIdentifier(identifier);
    if (checked.error) {
      setError(checked.error);
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const profile = await loginWithCredentials(checked.normalized, password);
      pushToast('success', `Welcome back, ${profile.fullName}`);
      routeAfterLogin(profile.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setError('Please enter a valid email');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not send reset code.');
      setForgotStage('reset');
      setResetPreviewCode(json.previewCode || null);
      pushToast('info', '6-digit reset code generated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (resetCode.trim().length !== 6) {
      setError('Enter the 6-digit reset code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          code: resetCode.trim(),
          newPassword,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not reset password.');
      pushToast('success', 'Password updated! Log in with your new password.');
      setForgotMode(false);
      setForgotStage('request');
      setResetCode('');
      setResetPreviewCode(null);
      setNewPassword('');
      setIdentifier(cleanEmail);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      const profile = await loginWithGoogle();
      pushToast('success', `Signed in as ${profile.fullName}`);
      routeAfterLogin(profile.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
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
            className="min-h-[40px] px-3 py-2 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold shadow-xs"
          >
            User Login
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin-login')}
            className="min-h-[40px] px-3 py-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-xs sm:text-sm font-semibold transition-colors"
          >
            Admin Login
          </button>
        </div>

        <div className="space-y-1.5 text-center">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {forgotMode ? 'Reset Your Password' : t('loginTitle')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {forgotMode ? 'Enter your registered email to verify and set a new password.' : t('loginSubtitle')}
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {forgotMode ? (
          forgotStage === 'request' ? (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Forgot password
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError('');
                  }}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Login</span>
                </button>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="page-forgot-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="page-forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Sending Code...' : 'Send Reset Code'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  Email: <strong className="text-slate-900 dark:text-white">{forgotEmail.trim().toLowerCase()}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setForgotStage('request');
                    setResetCode('');
                    setError('');
                  }}
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Change email
                </button>
              </div>
              {resetPreviewCode && (
                <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                  Reset code preview:{' '}
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{resetPreviewCode}</span>
                </p>
              )}
              <div className="space-y-1.5">
                <label htmlFor="page-reset-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  6-Digit Reset Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="page-reset-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit code"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="page-reset-newpass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  New Password (min 8 characters)
                </label>
                <PasswordField
                  id="page-reset-newpass"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="Create a new password"
                  autoComplete="new-password"
                  showStrength
                  leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Updating...' : 'Reset Password'}</span>
              </button>
            </form>
          )
        ) : (
          <>
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogle}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
            >
              <span className="w-5 h-5 rounded-full bg-blue-700 text-white text-xs font-bold flex items-center justify-center">
                G
              </span>
              <span>Continue with Google</span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              <span className="px-3 text-xs text-slate-500 dark:text-slate-400">or sign in with password</span>
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email or 10-digit Mobile Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 9826011223"
                    autoComplete="username"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setForgotMode(true);
                      setForgotStage('request');
                      if (identifier.includes('@')) setForgotEmail(identifier.trim());
                    }}
                    className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <PasswordField
                  id="login-password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          </>
        )}

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          New to Service Company?{' '}
          <a
            href={withAppBase('/register')}
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
            }}
            className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
          >
            Create an account
          </a>
        </p>
      </div>
    </div>
  );
}
