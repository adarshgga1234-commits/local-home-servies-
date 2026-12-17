import { useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Home,
  Info,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Search,
  Sun,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildWhatsAppLink } from '../utils/validation';
import { withAppBase } from '../utils/routes';
import { AuthModal } from './AuthModal';
import { CitySelectionModal } from './CitySelectionModal';
import { VoiceInputButton } from './VoiceInputButton';

export function Layout({ children }: { children: ReactNode }) {
  const {
    language,
    setLanguage,
    t,
    theme,
    toggleTheme,
    route,
    navigate,
    user,
    logout,
    selectedCity,
    selectedLocation,
    setCityModalOpen,
    openAuthModal,
    inAppNotifications,
    markNotificationRead,
    toasts,
    dismissToast,
  } = useApp();

  const locationDisplay = selectedLocation.pincode
    ? `${selectedLocation.city} · ${selectedLocation.pincode}`
    : selectedCity;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [navSearch, setNavSearch] = useState('');

  const pathname = route.split('?')[0];

  const dashboardPath =
    user?.role === 'admin'
      ? '/dashboard/admin'
      : user?.role === 'provider'
      ? '/dashboard/provider'
      : '/dashboard/customer';

  const unreadCount = inAppNotifications.filter((n) => !n.read).length;

  const handleNav = (to: string) => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    navigate(to);
  };

  const handleNavSearch = (e: FormEvent) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const trimmed = navSearch.trim();
    navigate(trimmed ? `/services?q=${encodeURIComponent(trimmed)}` : '/services');
  };

  const secondaryAuthOrLegalRoutes = new Set([
    '/login',
    '/register',
    '/become-provider',
    '/admin',
    '/admin-login',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/seo-guide',
    '/group-bookings',
    '/emergency',
    '/quotes',
    '/society',
  ]);
  const isMinimalLanding = !user && !secondaryAuthOrLegalRoutes.has(pathname) && !pathname.startsWith('/provider/');

  if (isMinimalLanding) {
    return (
      <div className="h-dvh overflow-hidden flex flex-col bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Minimal Landing Navbar: Brand + City on left, Login / Sign up / Become a Provider on right */}
        <header className="h-16 shrink-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <a
                href={withAppBase('/')}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav('/');
                }}
                className="font-display text-sm sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
              >
                Service Company
              </a>

              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                aria-label={`Selected location: ${locationDisplay}. Click to change location`}
                className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:border-blue-600 dark:hover:border-blue-500 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 max-w-[110px] sm:max-w-[210px] transition-colors shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{locationDisplay}</span>
                <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0 hidden sm:inline" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => handleNav('/become-provider')}
                className="hidden sm:inline-flex items-center min-h-[38px] sm:min-h-[40px] px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Become a Provider
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Sign up
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 flex flex-col">{children}</main>

        <footer className="shrink-0 bg-slate-950 text-slate-400 border-t border-slate-800/80 py-2.5 px-4 flex items-center justify-between gap-4 text-xs">
          <span>© {new Date().getFullYear()} Service Company. All rights reserved.</span>
          <a
            href={withAppBase('/admin')}
            onClick={(e) => {
              e.preventDefault();
              handleNav('/admin');
            }}
            className="text-slate-400 hover:text-white transition-colors whitespace-nowrap"
          >
            Admin Portal
          </a>
        </footer>

        <CitySelectionModal />
        <AuthModal />

        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="fixed bottom-14 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className="flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-sm"
              >
                {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
                {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />}
                {toast.type === 'info' && <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />}
                <p className="flex-1 text-slate-800 dark:text-slate-200">{toast.message}</p>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismissToast(toast.id)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <a
              href={withAppBase(user ? '/home' : '/')}
              onClick={(e) => {
                e.preventDefault();
                handleNav(user ? '/home' : '/');
              }}
              className="font-display text-lg md:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
            >
              Service Company
            </a>

            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              aria-label={`Selected location: ${locationDisplay}. Click to change location`}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:border-blue-600 dark:hover:border-blue-500 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 max-w-[165px] sm:max-w-[230px] transition-colors"
            >
              <MapPin className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span className="truncate">{locationDisplay}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <form
              onSubmit={handleNavSearch}
              role="search"
              aria-label="Navbar service search"
              className="hidden lg:flex items-center gap-1.5 relative w-64 xl:w-72"
            >
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="navbar-search-input" className="sr-only">
                  Search for a service
                </label>
                <input
                  id="navbar-search-input"
                  type="text"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search AC, electrician, salon..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>
              <VoiceInputButton
                compact
                onConfirm={(res) => {
                  setNavSearch(res.transcript);
                  if (res.categoryId) {
                    navigate(`/category/${encodeURIComponent(res.categoryId)}`);
                  } else {
                    navigate(`/services?q=${encodeURIComponent(res.transcript)}`);
                  }
                }}
              />
            </form>

            <div className="hidden lg:flex items-center gap-1.5">
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2 py-1 rounded font-medium ${
                    language === 'en'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('hi')}
                  className={`px-2 py-1 rounded font-medium ${
                    language === 'hi'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  हिंदी
                </button>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 dark:border-slate-800 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            {user ? (
              <div className="hidden md:flex items-center gap-2 relative">
                {user.role === 'customer' && (
                  <button
                    type="button"
                    onClick={() => handleNav('/my-bookings')}
                    className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                      pathname === '/my-bookings' || pathname === '/dashboard/customer'
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    My Bookings
                  </button>
                )}

                {user.role !== 'admin' && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setNotifOpen((v) => !v)}
                      aria-label={`Notifications (${unreadCount} unread)`}
                      aria-expanded={notifOpen}
                      className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 relative"
                    >
                      <Bell className="w-4 h-4" />
                      {unreadCount > 0 && (
                        <span className="ml-1 text-xs font-mono font-bold text-blue-700 dark:text-blue-400">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 top-12 w-80 max-h-96 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-3 space-y-2 z-50">
                        <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-200 dark:border-slate-800">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">Notifications</span>
                          <button
                            type="button"
                            onClick={() => setNotifOpen(false)}
                            className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Close
                          </button>
                        </div>
                        {inAppNotifications.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                            No notifications yet.
                          </p>
                        ) : (
                          inAppNotifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                void markNotificationRead(n.id);
                                if (n.link) handleNav(n.link);
                              }}
                              className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                                n.read
                                  ? 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                                  : 'border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30'
                              }`}
                            >
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">{n.title}</div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{n.message}</p>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleNav(dashboardPath)}
                  className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  {user.role === 'customer' ? 'Account' : t('ctaDashboard')}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="min-h-[40px] px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNav('/become-provider')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Become a Provider
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Sign up
                </button>
              </div>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 space-y-3 z-30">
          <form onSubmit={handleNavSearch} className="relative" role="search">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search AC, electrician, plumber..."
              className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </form>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleNav('/services')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('navServices')}
            </button>
            <button
              type="button"
              onClick={() => handleNav('/book')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('ctaBookNow')}
            </button>
            <button
              type="button"
              onClick={() => handleNav('/become-provider')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Become a Provider
            </button>
            <button
              type="button"
              onClick={() => handleNav('/emergency')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-semibold rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              Emergency Help
            </button>
            <button
              type="button"
              onClick={() => handleNav('/quotes')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Get Quotes
            </button>
            <button
              type="button"
              onClick={() => handleNav('/society')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Society / Mohalla
            </button>
            <button
              type="button"
              onClick={() => handleNav('/group-bookings')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Group Bookings
            </button>
            <button
              type="button"
              onClick={() => handleNav('/about')}
              className="min-h-[42px] px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {t('navAbout')}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${
                  language === 'en'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${
                  language === 'hi'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                हिंदी
              </button>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-2"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          {user ? (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleNav(dashboardPath)}
                className="min-h-[44px] px-4 py-2 bg-blue-700 text-white text-sm font-semibold rounded-xl"
              >
                {t('ctaDashboard')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout();
                }}
                className="min-h-[44px] px-4 py-2 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-xl"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal('login');
                }}
                className="min-h-[44px] px-4 py-2 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-xl"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openAuthModal('signup');
                }}
                className="min-h-[44px] px-4 py-2 bg-blue-700 text-white text-sm font-semibold rounded-xl"
              >
                Sign up
              </button>
            </div>
          )}
        </div>
      )}

      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      <footer className="bg-slate-900 dark:bg-slate-950 text-slate-300 border-t border-slate-800 pb-20 md:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="font-display text-lg font-bold text-white">Service Company</div>
            <p className="text-sm text-slate-400 leading-relaxed">{t('footerTagline')}</p>
            <p className="text-xs text-slate-400 font-mono">
              Serving {selectedCity} & major Indian cities · 7 AM – 9 PM
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">Company</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <a
                  href={withAppBase('/about')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/about');
                  }}
                  className="hover:text-white transition-colors"
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/terms')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/terms');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Terms & Conditions
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/privacy')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/privacy');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/contact')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/contact');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Contact Support
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">For Customers</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <a
                  href={withAppBase('/services')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/services');
                  }}
                  className="hover:text-white transition-colors"
                >
                  All Home Services
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/book')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/book');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Book a Service
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/my-bookings')}
                  onClick={(e) => {
                    e.preventDefault();
                    if (user) handleNav('/my-bookings');
                    else openAuthModal('login');
                  }}
                  className="hover:text-white transition-colors"
                >
                  My Bookings & Live Status
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/emergency')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/emergency');
                  }}
                  className="text-red-400 hover:text-red-300 font-semibold transition-colors"
                >
                  Emergency Service
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/quotes')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/quotes');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Get Competitive Quotes
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/society')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/society');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Society / Mohalla Mode
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/group-bookings')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/group-bookings');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Group Bookings
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(true)}
                  className="hover:text-white transition-colors text-left"
                >
                  Change City ({selectedCity})
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">For Professionals & Social</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <a
                  href={withAppBase('/become-provider')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/become-provider');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Become a Provider
                </a>
              </li>
              <li>
                <a
                  href={withAppBase('/admin')}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav('/admin');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Admin Portal
                </a>
              </li>
              <li className="pt-2 flex items-center gap-3">
                <a
                  href={buildWhatsAppLink('9826000000', 'Hi Service Company Support, I need assistance.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp Support"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                >
                  WhatsApp
                </a>
                <a
                  href="https://instagram.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                >
                  Instagram
                </a>
                <a
                  href="https://youtube.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                >
                  YouTube
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400 md:pr-44">
            <span>© {new Date().getFullYear()} Service Company. All rights reserved.</span>
            <span>Support: +91 98260-00000 · support@servicecompany.in</span>
          </div>
        </div>
      </footer>

      <a
        href={buildWhatsAppLink('9826000000', 'Hi Service Company Support, I need help booking a home service.')}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with Service Company support on WhatsApp"
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 h-12 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center gap-2 text-sm font-semibold transition-transform active:scale-95"
      >
        <MessageCircle className="w-5 h-5" aria-hidden="true" />
        <span className="hidden sm:inline">WhatsApp Help</span>
      </a>

      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => handleNav(user ? '/home' : '/')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            pathname === '/' || pathname === '/home'
              ? 'text-blue-700 dark:text-blue-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" aria-hidden="true" />
          <span>Home</span>
        </button>
        <button
          type="button"
          onClick={() => handleNav('/services')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            pathname === '/services' || pathname.startsWith('/category/')
              ? 'text-blue-700 dark:text-blue-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          <span>Services</span>
        </button>
        <button
          type="button"
          onClick={() => handleNav('/book')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            pathname.startsWith('/book') ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Wrench className="w-5 h-5" aria-hidden="true" />
          <span>Book</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (user) handleNav(dashboardPath);
            else openAuthModal('login');
          }}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            pathname.startsWith('/dashboard') || pathname === '/my-bookings'
              ? 'text-blue-700 dark:text-blue-400 font-semibold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {user?.role === 'provider' ? (
            <Briefcase className="w-5 h-5" aria-hidden="true" />
          ) : (
            <User className="w-5 h-5" aria-hidden="true" />
          )}
          <span>{user ? 'Account' : 'Login'}</span>
        </button>
      </nav>

      <CitySelectionModal />
      <AuthModal />

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-36 right-4 md:bottom-22 md:right-6 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-start gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-sm"
            >
              {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
              {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />}
              {toast.type === 'info' && <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />}
              <p className="flex-1 text-slate-800 dark:text-slate-200">{toast.message}</p>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
