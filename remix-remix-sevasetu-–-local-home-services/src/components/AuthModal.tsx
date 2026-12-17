import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { PasswordField } from './PasswordField';
import { useApp } from '../context/AppContext';
import {
  isValidEmail,
  isValidMobileNumber,
  normalizeIndianPhone,
  validateLoginIdentifier,
} from '../utils/validation';
import { withAppBase } from '../utils/routes';

export function AuthModal() {
  const {
    authModalMode,
    openAuthModal,
    closeAuthModal,
    selectedCity,
    loginWithOtp,
    loginWithCredentials,
    loginWithGoogle,
    registerAccount,
    navigate,
    pushToast,
  } = useApp();

  const [visible, setVisible] = useState(false);

  // Login tab state
  const [loginMethod, setLoginMethod] = useState<'otp' | 'password'>('otp');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpStage, setOtpStage] = useState<'phone' | 'code'>('phone');
  const [otpCode, setOtpCode] = useState('');
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);

  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot password inline flow
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStage, setForgotStage] = useState<'request' | 'reset'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetPreviewCode, setResetPreviewCode] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  // Sign up tab state
  const [fullName, setFullName] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!authModalMode) {
      setVisible(false);
      return;
    }
    setError('');
    setForgotMode(false);
    const raf = window.requestAnimationFrame(() => setVisible(true));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [authModalMode, closeAuthModal]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  if (!authModalMode) return null;

  const isLogin = authModalMode === 'login';

  const handleSuccessRoute = (role: string) => {
    closeAuthModal();
    if (role === 'admin') navigate('/dashboard/admin');
    else if (role === 'provider') navigate('/dashboard/provider');
    else navigate('/home');
  };

  const handleSendOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    if (!isValidMobileNumber(otpPhone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizeIndianPhone(otpPhone) }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not send OTP.');
      setOtpStage('code');
      setPreviewOtpHint(json.previewOtp || null);
      setResendSeconds(30);
      pushToast(
        'info',
        json.previewOtp
          ? `OTP sent (preview code: ${json.previewOtp})`
          : '6-digit OTP sent to your mobile number.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtpLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (otpCode.trim().length !== 6) {
      setError('Enter the 6-digit OTP code sent to +91 ' + normalizeIndianPhone(otpPhone));
      return;
    }
    setSubmitting(true);
    try {
      const profile = await loginWithOtp(normalizeIndianPhone(otpPhone), otpCode.trim());
      pushToast('success', `Welcome back, ${profile.fullName}`);
      handleSuccessRoute(profile.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const checked = validateLoginIdentifier(emailOrPhone);
    if (checked.error) {
      setError(checked.error);
      return;
    }
    if (!loginPassword) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      const profile = await loginWithCredentials(checked.normalized, loginPassword);
      pushToast('success', `Welcome back, ${profile.fullName}`);
      handleSuccessRoute(profile.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestResetCode = async (e: FormEvent) => {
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
      pushToast(
        'info',
        json.previewCode
          ? `Reset code ready (demo code: ${json.previewCode})`
          : 'Password reset code sent.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!resetCode.trim() || resetCode.trim().length !== 6) {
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
      setEmailOrPhone(cleanEmail);
      setLoginPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    const trimmedPhone = signupPhone.trim();
    if (trimmedPhone && !isValidMobileNumber(trimmedPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!isValidEmail(signupEmail)) {
      setError('Please enter a valid email');
      return;
    }
    if (signupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const { user } = await registerAccount({
        fullName: fullName.trim(),
        phone: trimmedPhone ? normalizeIndianPhone(trimmedPhone) : '',
        email: signupEmail.trim().toLowerCase(),
        password: signupPassword,
        houseNo: 'House 1',
        area: selectedCity,
        city: selectedCity,
        pincode: '110001',
        isProvider: false,
        acceptedTerms: true,
      });
      pushToast('success', `Welcome to Service Company, ${user.fullName}!`);
      handleSuccessRoute(user.role);
    } catch (err) {
      const code = (err as Error & { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Could not create your account.';
      setError(msg);
      if (code === 'EMAIL_EXISTS' || code === 'PHONE_EXISTS') {
        setEmailOrPhone(signupEmail.trim().toLowerCase() || normalizeIndianPhone(signupPhone));
      }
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
      handleSuccessRoute(profile.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto transition-opacity duration-200 motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className={`w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto transition-all duration-200 motion-reduce:transition-none ${
          visible ? 'scale-100 translate-y-0 opacity-100' : 'scale-95 translate-y-2 opacity-0'
        }`}
      >
        {/* Top Bar */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="auth-modal-heading" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {isLogin ? 'Login to Service Company' : 'Create your account'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isLogin ? 'Fast OTP or email access to manage your bookings' : 'Join Service Company to book trusted doorstep pros'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close login dialog"
            className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Login / Sign up Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setError('');
                setForgotMode(false);
                openAuthModal('login');
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                isLogin
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setForgotMode(false);
                openAuthModal('signup');
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
                !isLogin
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign up
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {isLogin ? (
            <div className="space-y-4">
              {/* Sub-toggle: Phone OTP vs Email & Password */}
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('otp');
                    setForgotMode(false);
                    setError('');
                  }}
                  className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg border font-semibold transition-colors ${
                    loginMethod === 'otp'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Phone Number (+91 OTP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('password');
                    setForgotMode(false);
                    setError('');
                  }}
                  className={`flex-1 min-h-[36px] px-3 py-1.5 rounded-lg border font-semibold transition-colors ${
                    loginMethod === 'password'
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Email & Password
                </button>
              </div>

              {loginMethod === 'otp' ? (
                otpStage === 'phone' ? (
                  <form onSubmit={handleSendOtp} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="modal-otp-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Mobile Number
                      </label>
                      <div className="flex items-stretch rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden focus-within:ring-2 focus-within:ring-blue-700">
                        <span className="px-3.5 flex items-center text-sm font-mono font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 border-r border-slate-300 dark:border-slate-700">
                          +91
                        </span>
                        <input
                          id="modal-otp-phone"
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={otpPhone}
                          onChange={(e) => setOtpPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="Enter 10-digit mobile number"
                          className="flex-1 min-h-[46px] px-3.5 bg-transparent text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Sending OTP...' : 'Send OTP'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtpLogin} className="space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                      <span>
                        OTP sent to <strong className="font-mono text-slate-900 dark:text-white">+91 {otpPhone}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStage('phone');
                          setOtpCode('');
                          setError('');
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Change</span>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="modal-otp-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Enter 6-digit OTP
                      </label>
                      <input
                        id="modal-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••••"
                        className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-center text-lg font-mono tracking-[0.35em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                      />
                    </div>

                    {previewOtpHint && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                        Verification code preview:{' '}
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{previewOtpHint}</span>
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        {resendSeconds > 0 ? `Resend OTP in ${resendSeconds}s` : 'Did not receive the code?'}
                      </span>
                      <button
                        type="button"
                        disabled={resendSeconds > 0 || submitting}
                        onClick={() => handleSendOtp()}
                        className="font-semibold text-blue-700 dark:text-blue-400 disabled:text-slate-400 hover:underline"
                      >
                        Resend OTP
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Verifying...' : 'Verify & Login'}</span>
                    </button>
                  </form>
                )
              ) : forgotMode ? (
                forgotStage === 'request' ? (
                  <form onSubmit={handleRequestResetCode} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Reset your password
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
                        <span>Back to login</span>
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="modal-forgot-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Registered Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                        <input
                          id="modal-forgot-email"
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
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Sending Reset Code...' : 'Send Reset Code'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmResetPassword} className="space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 truncate">
                        Resetting <strong className="text-slate-900 dark:text-white">{forgotEmail.trim().toLowerCase()}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotStage('request');
                          setResetCode('');
                          setError('');
                        }}
                        className="font-semibold text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Change email
                      </button>
                    </div>
                    {resetPreviewCode && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                        Reset verification code:{' '}
                        <span className="font-mono font-bold text-slate-900 dark:text-white" data-testid="modal-reset-preview-code">
                          {resetPreviewCode}
                        </span>
                      </p>
                    )}
                    <div className="space-y-1.5">
                      <label htmlFor="modal-reset-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        6-Digit Reset Code
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                        <input
                          id="modal-reset-code"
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
                      <label htmlFor="modal-reset-newpass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        New Password (min 8 characters)
                      </label>
                      <PasswordField
                        id="modal-reset-newpass"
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
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      <span>{submitting ? 'Updating Password...' : 'Reset Password'}</span>
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handlePasswordLogin} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label htmlFor="modal-login-id" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Email or Mobile Number
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="modal-login-id"
                        type="text"
                        value={emailOrPhone}
                        onChange={(e) => setEmailOrPhone(e.target.value)}
                        placeholder="you@example.com or 9826011223"
                        autoComplete="username"
                        className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="modal-login-pass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setForgotMode(true);
                          setForgotStage('request');
                          if (emailOrPhone.includes('@')) setForgotEmail(emailOrPhone.trim());
                        }}
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <PasswordField
                      id="modal-login-pass"
                      value={loginPassword}
                      onChange={setLoginPassword}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>{submitting ? 'Signing in...' : 'Login'}</span>
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={handleSignup} className="space-y-3.5" noValidate>
              <div className="space-y-1">
                <label htmlFor="modal-signup-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="modal-signup-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rahul Sharma"
                    autoComplete="name"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="modal-signup-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="modal-signup-email"
                    type="email"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="rahul@example.com"
                    autoComplete="email"
                    className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="modal-signup-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Phone Number <span className="font-normal text-slate-400">(Optional — links OTP login)</span>
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden focus-within:ring-2 focus-within:ring-blue-700">
                  <span className="px-3 flex items-center text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 border-r border-slate-300 dark:border-slate-700">
                    +91
                  </span>
                  <div className="relative flex-1 flex items-center">
                    <Phone className="w-4 h-4 text-slate-400 ml-3 shrink-0" aria-hidden="true" />
                    <input
                      id="modal-signup-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={signupPhone}
                      onChange={(e) => setSignupPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="9826012345 (optional)"
                      className="w-full min-h-[44px] px-2.5 bg-transparent text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="modal-signup-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password (min 8 characters) *
                </label>
                <PasswordField
                  id="modal-signup-password"
                  value={signupPassword}
                  onChange={setSignupPassword}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  showStrength
                  leftIcon={<Lock className="w-4 h-4" aria-hidden="true" />}
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-blue-700 shrink-0"
                />
                <span>
                  I agree to the{' '}
                  <a
                    href={withAppBase('/terms')}
                    onClick={(e) => {
                      e.preventDefault();
                      closeAuthModal();
                      navigate('/terms');
                    }}
                    className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a
                    href={withAppBase('/privacy')}
                    onClick={(e) => {
                      e.preventDefault();
                      closeAuthModal();
                      navigate('/privacy');
                    }}
                    className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Privacy Policy
                  </a>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
              </button>
            </form>
          )}

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            <span className="px-3 text-xs text-slate-500 dark:text-slate-400">or</span>
            <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogle}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
          >
            <span className="w-5 h-5 rounded-full bg-blue-700 text-white text-xs font-bold flex items-center justify-center">
              G
            </span>
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>100% Secure Access</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  closeAuthModal();
                  navigate('/register?pro=1');
                }}
                className="font-medium hover:text-slate-900 dark:hover:text-white"
              >
                Partner Sign Up
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAuthModal();
                  navigate('/admin-login');
                }}
                className="font-medium hover:text-slate-900 dark:hover:text-white"
              >
                Admin Login
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
