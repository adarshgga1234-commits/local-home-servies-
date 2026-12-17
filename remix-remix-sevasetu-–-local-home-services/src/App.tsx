import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { BookingPage } from './pages/BookingPage';
import { CategoryProvidersPage } from './pages/CategoryProvidersPage';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { EmergencyPage } from './pages/EmergencyPage';
import { GroupBookingsPage } from './pages/GroupBookingsPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ProviderDashboard } from './pages/ProviderDashboard';
import { ProviderProfilePage } from './pages/ProviderProfilePage';
import { QuotesPage } from './pages/QuotesPage';
import { RegisterPage } from './pages/RegisterPage';
import { ServicesPage } from './pages/ServicesPage';
import { SocietyPage } from './pages/SocietyPage';
import {
  AboutPage,
  ContactPage,
  PrivacyPage,
  SeoGuidePage,
  TermsPage,
} from './pages/StaticPages';

function RouterView() {
  const { route, user } = useApp();
  const pathname = route.split('?')[0];

  // Public & unauthenticated routes (Landing, Login, Signup, Become a Provider, Admin Login, Static info)
  if (!user) {
    if (pathname === '/login') return <LoginPage />;
    if (pathname === '/register') return <RegisterPage />;
    if (pathname === '/become-provider') return <RegisterPage defaultPro />;
    if (pathname === '/admin' || pathname === '/admin-login') return <AdminLoginPage />;
    if (pathname === '/about') return <AboutPage />;
    if (pathname === '/contact') return <ContactPage />;
    if (pathname === '/privacy') return <PrivacyPage />;
    if (pathname === '/terms') return <TermsPage />;
    if (pathname === '/seo-guide') return <SeoGuidePage />;
    if (pathname === '/group-bookings') return <GroupBookingsPage />;
    if (pathname === '/emergency') return <EmergencyPage />;
    if (pathname === '/quotes') return <QuotesPage />;
    if (pathname === '/society') return <SocietyPage />;
    if (pathname.startsWith('/provider/')) {
      const providerId = pathname.replace('/provider/', '');
      return <ProviderProfilePage providerId={providerId} />;
    }
    return <LandingPage />;
  }

  if (pathname === '/' || pathname === '' || pathname === '/home') {
    return <HomePage />;
  }
  if (pathname === '/become-provider') {
    return <RegisterPage defaultPro />;
  }
  if (pathname === '/login') {
    if (user.role === 'admin') return <AdminDashboard />;
    if (user.role === 'provider') return <ProviderDashboard />;
    return <HomePage />;
  }
  if (pathname === '/register') {
    if (route.includes('pro=1')) return <RegisterPage defaultPro />;
    if (user.role === 'admin') return <AdminDashboard />;
    if (user.role === 'provider') return <ProviderDashboard />;
    return <HomePage />;
  }
  if (pathname.startsWith('/category/')) {
    const slug = pathname.replace('/category/', '').split('/')[0] || 'home-repair';
    return <CategoryProvidersPage categorySlug={slug} />;
  }
  if (pathname === '/services') {
    return <ServicesPage />;
  }
  if (pathname.startsWith('/provider/')) {
    const providerId = pathname.replace('/provider/', '');
    return <ProviderProfilePage providerId={providerId} />;
  }
  if (pathname === '/book') {
    return <BookingPage />;
  }
  if (pathname.startsWith('/book/')) {
    const presetProviderId = decodeURIComponent(pathname.replace('/book/', ''));
    return <BookingPage presetProviderId={presetProviderId} />;
  }
  if (pathname === '/admin-login') {
    return user.role === 'admin' ? <AdminDashboard /> : <AdminLoginPage />;
  }
  if (pathname === '/admin' || pathname === '/dashboard/admin') {
    return user.role === 'admin' ? <AdminDashboard /> : <AdminLoginPage />;
  }
  if (
    pathname === '/dashboard/customer' ||
    pathname === '/my-bookings' ||
    pathname === '/bookings'
  ) {
    return <CustomerDashboard />;
  }
  if (pathname === '/dashboard/provider') {
    return <ProviderDashboard />;
  }
  if (pathname === '/emergency') {
    return <EmergencyPage />;
  }
  if (pathname === '/quotes') {
    return <QuotesPage />;
  }
  if (pathname === '/society') {
    return <SocietyPage />;
  }
  if (pathname === '/group-bookings') {
    return <GroupBookingsPage />;
  }
  if (pathname === '/about') {
    return <AboutPage />;
  }
  if (pathname === '/contact') {
    return <ContactPage />;
  }
  if (pathname === '/privacy') {
    return <PrivacyPage />;
  }
  if (pathname === '/terms') {
    return <TermsPage />;
  }
  if (pathname === '/seo-guide') {
    return <SeoGuidePage />;
  }

  return <HomePage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <Layout>
          <RouterView />
        </Layout>
      </AppProvider>
    </ErrorBoundary>
  );
}
