import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Database,
  ExternalLink,
  Eye,
  FileBadge2,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Table2,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useApp, type ProviderDocumentsDecrypted } from '../context/AppContext';
import { LocationSelector, type CascadingLocationValue } from '../components/LocationSelector';
import { AdminBookingsMap } from '../components/AdminBookingsMap';
import type {
  Category,
  PriceTableRule,
  EmergencyRequest,
  EmergencySettings,
  GroupBooking,
  GroupBookingTier,
  ProviderApprovalStatus,
  ProviderPublic,
  QuoteRequest,
  ServiceGroup,
  Society,
  WhatsAppChatMessage,
} from '../types';

type AdminTab =
  | 'overview'
  | 'applications'
  | 'providers'
  | 'catalog'
  | 'bookings'
  | 'customers'
  | 'reviews'
  | 'operations'
  | 'logs';

type OpsSubTab = 'estimator' | 'emergency' | 'quotes' | 'societies' | 'groups' | 'whatsapp';

export function AdminDashboard() {
  const {
    user,
    authMode,
    allUsers,
    allProviders,
    bookings,
    categories,
    services,
    reviews,
    adminStats,
    adminActivityLogs,
    platformSettings,
    notificationLogs,
    authorizedFetch,
    refreshSocieties,
    refreshData,
    adminFetchProviderDocuments,
    adminReviewApplication,
    adminUpdateProviderStatus,
    adminDeleteProvider,
    adminToggleUserBlocked,
    adminManageBooking,
    adminDeleteReview,
    adminUpdateSettings,
    adminDeleteDemoData,
    adminReseedDemoData,
    adminReviewProviderService,
    adminUpsertCategory,
    adminDeleteCategory,
    adminUpsertService,
    adminDeleteService,
    seedFirestoreCatalog,
    logout,
    navigate,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [opsTab, setOpsTab] = useState<OpsSubTab>('estimator');
  const [refreshing, setRefreshing] = useState(false);

  // Operations & Features state
  const [priceRules, setPriceRules] = useState<PriceTableRule[]>([]);
  const [emergencySettings, setEmergencySettings] = useState<EmergencySettings>({
    enabled: true,
    surchargeInr: 199,
    widenIntervalSeconds: 120,
  });
  const [emergencyLogs, setEmergencyLogs] = useState<EmergencyRequest[]>([]);
  const [quoteRequests, setQuoteRequests] = useState<QuoteRequest[]>([]);
  const [quoteExpiryHours, setQuoteExpiryHours] = useState(24);
  const [allSocieties, setAllSocieties] = useState<Society[]>([]);
  const [groupBookings, setGroupBookings] = useState<GroupBooking[]>([]);
  const [groupTiers, setGroupTiers] = useState<GroupBookingTier[]>([
    { minParticipants: 3, discountPercent: 5 },
    { minParticipants: 5, discountPercent: 10 },
    { minParticipants: 10, discountPercent: 15 },
  ]);
  const [waLogs, setWaLogs] = useState<WhatsAppChatMessage[]>([]);
  const [waPhone, setWaPhone] = useState('9826010001');
  const [waMessage, setWaMessage] = useState('Hi');
  const [waSimulating, setWaSimulating] = useState(false);
  const [waConfigured, setWaConfigured] = useState(false);

  // Applications review modal
  const [appFilter, setAppFilter] = useState<'pending' | 'info_requested' | 'approved' | 'rejected' | 'all'>('pending');
  const [reviewingProvider, setReviewingProvider] = useState<ProviderPublic | null>(null);
  const [reviewDocs, setReviewDocs] = useState<ProviderDocumentsDecrypted | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Demo Mode & cleanup state (inline confirmation, never window.confirm)
  const [confirmDeleteDemo, setConfirmDeleteDemo] = useState(false);
  const [demoActionBusy, setDemoActionBusy] = useState(false);

  // Providers search & location filters
  const [proQuery, setProQuery] = useState('');
  const [proLocationFilter, setProLocationFilter] = useState<CascadingLocationValue>({
    state: 'all',
    city: 'all',
    pincode: '',
  });

  // Bookings filters & view mode
  const [bookingFilter, setBookingFilter] = useState<'all' | 'Pending' | 'Accepted' | 'Completed' | 'closed'>('all');
  const [bookingLocationFilter, setBookingLocationFilter] = useState<CascadingLocationValue>({
    state: 'all',
    city: 'all',
    pincode: '',
  });
  const [bookingProviderFilter, setBookingProviderFilter] = useState('all');
  const [bookingQuery, setBookingQuery] = useState('');
  const [bookingViewMode, setBookingViewMode] = useState<'table' | 'map'>('table');

  // Category Form
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameHi, setCatNameHi] = useState('');
  const [catGroup, setCatGroup] = useState<ServiceGroup>('home');
  const [catBasePrice, setCatBasePrice] = useState('249');
  const [catIcon, setCatIcon] = useState('wrench');

  // Service Form
  const [svcTitleEn, setSvcTitleEn] = useState('');
  const [svcTitleHi, setSvcTitleHi] = useState('');
  const [svcCatId, setSvcCatId] = useState(categories[0]?.id || 'carpenter');
  const [svcPrice, setSvcPrice] = useState('299');
  const [svcDuration, setSvcDuration] = useState('45');

  useEffect(() => {
    if (!reviewingProvider) {
      setReviewDocs(null);
      return;
    }
    let cancelled = false;
    setLoadingDocs(true);
    setReviewNote(reviewingProvider.reviewComment || '');
    adminFetchProviderDocuments(reviewingProvider.uid)
      .then((docs) => {
        if (!cancelled) setReviewDocs(docs);
      })
      .catch(() => {
        if (!cancelled) setReviewDocs(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDocs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reviewingProvider?.uid]);

  const loadAdminOpsData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [rRes, eSetRes, eLogRes, qRes, sRes, gRes, wRes] = await Promise.all([
        fetch('/api/estimator/rules'),
        fetch('/api/emergency/settings'),
        authorizedFetch('/api/admin/emergency/logs'),
        authorizedFetch('/api/quotes'),
        fetch('/api/societies?includeAll=1'),
        fetch('/api/group-bookings'),
        authorizedFetch('/api/admin/whatsapp/logs'),
      ]);
      if (rRes.ok) {
        const j = await rRes.json();
        if (Array.isArray(j.rules)) setPriceRules(j.rules);
      }
      if (eSetRes.ok) {
        const j = await eSetRes.json();
        if (j.settings) setEmergencySettings(j.settings);
      }
      if (eLogRes.ok) {
        const j = await eLogRes.json();
        if (Array.isArray(j.logs)) setEmergencyLogs(j.logs);
      }
      if (qRes.ok) {
        const j = await qRes.json();
        if (Array.isArray(j.requests)) setQuoteRequests(j.requests);
        if (j.settings?.expiryHours) setQuoteExpiryHours(j.settings.expiryHours);
      }
      if (sRes.ok) {
        const j = await sRes.json();
        if (Array.isArray(j.societies)) setAllSocieties(j.societies);
      }
      if (gRes.ok) {
        const j = await gRes.json();
        if (Array.isArray(j.groupBookings)) setGroupBookings(j.groupBookings);
        if (Array.isArray(j.settings?.tiers)) setGroupTiers(j.settings.tiers);
      }
      if (wRes.ok) {
        const j = await wRes.json();
        if (Array.isArray(j.chatLogs)) setWaLogs(j.chatLogs);
        setWaConfigured(Boolean(j.configured));
      }
    } catch {
      // non-fatal
    }
  }, [authorizedFetch, user]);

  useEffect(() => {
    void loadAdminOpsData();
  }, [loadAdminOpsData]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Restricted Admin Area
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Please sign in through the Admin portal to manage providers, categories, bookings, and platform settings.
        </p>
        <button
          type="button"
          onClick={() => navigate('/admin')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-700 text-white text-sm font-semibold"
        >
          Go to Admin Login
        </button>
      </div>
    );
  }

  const customersList = useMemo(
    () => allUsers.filter((u) => u.role === 'customer'),
    [allUsers]
  );

  const pendingAppsCount = useMemo(
    () => allProviders.filter((p) => p.status === 'pending' || p.status === 'info_requested').length,
    [allProviders]
  );

  const totalRevenue = useMemo(
    () => bookings.filter((b) => b.status === 'Completed').reduce((sum, b) => sum + b.price, 0),
    [bookings]
  );

  const approvedProviders = useMemo(
    () => allProviders.filter((p) => p.status === 'approved'),
    [allProviders]
  );

  const demoProvidersCount = useMemo(
    () => allProviders.filter((p) => p.isDemo).length,
    [allProviders]
  );

  const demoBookingsCount = useMemo(
    () => bookings.filter((b) => b.isDemo).length,
    [bookings]
  );

  const isDemoMode = platformSettings.demoMode !== false;

  const filteredApplications = useMemo(() => {
    if (appFilter === 'all') return allProviders;
    return allProviders.filter((p) => p.status === appFilter);
  }, [allProviders, appFilter]);

  const filteredProvidersList = useMemo(() => {
    const q = proQuery.trim().toLowerCase();
    const filterState = proLocationFilter.state && proLocationFilter.state !== 'all' ? proLocationFilter.state.toLowerCase() : '';
    const filterCity = proLocationFilter.city && proLocationFilter.city !== 'all' ? proLocationFilter.city.toLowerCase() : '';
    const filterPin = (proLocationFilter.pincode || '').trim();

    return allProviders.filter((p) => {
      if (filterState && (p.state || '').toLowerCase() !== filterState) {
        return false;
      }
      if (filterCity && !(p.cities || []).some((c) => c.toLowerCase() === filterCity)) {
        return false;
      }
      if (filterPin && !(p.servicePincodes || []).some((pin) => pin.startsWith(filterPin))) {
        return false;
      }
      if (q) {
        const hay = `${p.fullName} ${p.businessType || ''} ${p.categories.join(' ')} ${(p.cities || []).join(' ')} ${p.state || ''} ${(p.servicePincodes || []).join(' ')} ${p.whatsappPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allProviders, proQuery, proLocationFilter]);

  const filteredBookings = useMemo(() => {
    const q = bookingQuery.trim().toLowerCase();
    const filterState = bookingLocationFilter.state && bookingLocationFilter.state !== 'all' ? bookingLocationFilter.state.toLowerCase() : '';
    const filterCity = bookingLocationFilter.city && bookingLocationFilter.city !== 'all' ? bookingLocationFilter.city.toLowerCase() : '';
    const filterPin = (bookingLocationFilter.pincode || '').trim();

    return bookings.filter((b) => {
      if (bookingFilter === 'closed') {
        if (b.status !== 'Rejected' && b.status !== 'Cancelled') return false;
      } else if (bookingFilter !== 'all' && b.status !== bookingFilter) {
        return false;
      }
      if (filterState && (b.state || '').toLowerCase() !== filterState) {
        return false;
      }
      if (filterCity) {
        const bCity = (b.city || b.area || '').toLowerCase();
        if (!bCity.includes(filterCity)) return false;
      }
      if (filterPin && !(b.pincode || '').startsWith(filterPin)) {
        return false;
      }
      if (bookingProviderFilter !== 'all' && b.providerId !== bookingProviderFilter) {
        return false;
      }
      if (q) {
        const hay = `${b.bookingCode} ${b.serviceTitle} ${b.customerName} ${b.customerPhone} ${b.providerName} ${b.area} ${b.city || ''} ${b.state || ''} ${b.pincode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, bookingFilter, bookingLocationFilter, bookingProviderFilter, bookingQuery]);

  const providerCustomServicesQueue = useMemo(() => {
    const items: Array<{ provider: ProviderPublic; service: NonNullable<ProviderPublic['customServices']>[number] }> = [];
    for (const p of allProviders) {
      for (const cs of p.customServices || []) {
        items.push({ provider: p, service: cs });
      }
    }
    return items;
  }, [allProviders]);

  const handleApplicationDecision = async (
    action: 'approve' | 'reject' | 'request_info'
  ) => {
    if (!reviewingProvider) return;
    if ((action === 'reject' || action === 'request_info') && reviewNote.trim().length < 3) {
      pushToast('error', 'Please enter a reason or note for the applicant.');
      return;
    }
    setSubmittingReview(true);
    try {
      await adminReviewApplication(reviewingProvider.uid, action, reviewNote.trim());
      pushToast(
        'success',
        action === 'approve'
          ? `${reviewingProvider.fullName} approved and published!`
          : action === 'reject'
          ? 'Application rejected.'
          : 'Requested more information from applicant.'
      );
      setReviewingProvider(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleProviderStatus = async (uid: string, status: ProviderApprovalStatus) => {
    try {
      await adminUpdateProviderStatus(uid, status);
      pushToast('success', `Provider status updated to ${status}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDeleteProvider = async (pro: ProviderPublic) => {
    try {
      await adminDeleteProvider(pro.uid);
      pushToast('info', `${pro.fullName} removed from platform.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catNameEn.trim()) return;
    try {
      await adminUpsertCategory({
        id: editingCatId || undefined,
        nameEn: catNameEn.trim(),
        nameHi: catNameHi.trim() || catNameEn.trim(),
        group: catGroup,
        basePrice: Number(catBasePrice) || 199,
        iconKey: catIcon,
        active: true,
      });
      setEditingCatId(null);
      setCatNameEn('');
      setCatNameHi('');
      pushToast('success', 'Category saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not save category');
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setCatNameEn(cat.nameEn);
    setCatNameHi(cat.nameHi);
    setCatGroup(cat.group || 'home');
    setCatBasePrice(String(cat.basePrice));
    setCatIcon(cat.iconKey || 'wrench');
  };

  const handleAddService = async (e: FormEvent) => {
    e.preventDefault();
    if (!svcTitleEn.trim()) return;
    try {
      await adminUpsertService({
        titleEn: svcTitleEn.trim(),
        titleHi: svcTitleHi.trim() || svcTitleEn.trim(),
        categoryId: svcCatId,
        price: Number(svcPrice) || 299,
        durationMins: Number(svcDuration) || 45,
        popular: true,
      });
      setSvcTitleEn('');
      setSvcTitleHi('');
      pushToast('success', 'Service saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not save service');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshData();
      pushToast('info', 'Admin data refreshed.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Platform Owner Administration · {user.email}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
            Service Company Admin Panel
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={refreshing}
            onClick={handleRefresh}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          {authMode === 'firebase' && (
            <button
              type="button"
              onClick={() => void seedFirestoreCatalog()}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-400 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Database className="w-4 h-4" />
              <span>Sync Catalog</span>
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* 5 Overview KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Total Customers</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {adminStats?.totalCustomers ?? customersList.length}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Total Providers</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {adminStats?.totalProviders ?? allProviders.length}
          </p>
        </div>
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4">
          <p className="text-xs text-amber-800 dark:text-amber-300 font-semibold">Pending Applications</p>
          <p className="font-mono text-2xl font-bold text-amber-900 dark:text-amber-200 mt-1 tabular-nums">
            {pendingAppsCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500">Bookings Today</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {adminStats?.bookingsToday ?? 0}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 col-span-2 md:col-span-1">
          <p className="text-xs text-slate-500">Total Revenue</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            ₹{adminStats?.totalRevenue ?? totalRevenue}
          </p>
        </div>
      </div>

      {/* Admin Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'applications', label: `Applications (${pendingAppsCount})` },
            { id: 'providers', label: `Providers (${allProviders.length})` },
            { id: 'catalog', label: 'Categories & Services' },
            { id: 'bookings', label: `Bookings (${bookings.length})` },
            { id: 'customers', label: `Customers (${customersList.length})` },
            { id: 'reviews', label: `Reviews (${reviews.length})` },
            { id: 'operations', label: 'Operations & Features' },
            { id: 'logs', label: 'Activity Log' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Demo Mode Switch & 1-Click Cleanup Card */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Demo Mode
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    isDemoMode
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isDemoMode ? 'ON — Presentation Mode' : 'OFF — Production Mode'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {isDemoMode
                  ? 'Demo professionals appear for all 26 categories across every city and pincode. Turn OFF before public launch to show only real approved providers and restore waitlist empty states.'
                  : 'Demo professionals are hidden from customers. Only real Admin-approved providers are visible, and unserved locations show the Notify Me waitlist.'}
              </p>
              <p className="text-xs font-mono text-slate-500">
                Active demo data: {demoProvidersCount} demo pros · {demoBookingsCount} demo bookings
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={demoActionBusy}
                onClick={async () => {
                  setDemoActionBusy(true);
                  try {
                    await adminUpdateSettings({ demoMode: !isDemoMode });
                    pushToast(
                      'success',
                      !isDemoMode
                        ? 'Demo Mode turned ON. Every category now shows demo professionals.'
                        : 'Demo Mode turned OFF. Customers now see only real approved providers.'
                    );
                  } catch (err) {
                    pushToast('error', err instanceof Error ? err.message : 'Failed to update Demo Mode');
                  } finally {
                    setDemoActionBusy(false);
                  }
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  isDemoMode
                    ? 'bg-slate-900 dark:bg-blue-700 text-white border-transparent'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white border-transparent'
                }`}
              >
                {isDemoMode ? 'Turn Demo Mode OFF' : 'Turn Demo Mode ON'}
              </button>

              <button
                type="button"
                disabled={demoActionBusy}
                onClick={async () => {
                  setDemoActionBusy(true);
                  setConfirmDeleteDemo(false);
                  try {
                    const res = await adminReseedDemoData();
                    pushToast(
                      'success',
                      `Restored ${res.addedProviders} demo professionals and ${res.addedReviews} reviews, and enabled Demo Mode.`
                    );
                  } catch (err) {
                    pushToast('error', err instanceof Error ? err.message : 'Could not restore demo data');
                  } finally {
                    setDemoActionBusy(false);
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Restore Demo Pros
              </button>

              {demoProvidersCount > 0 || demoBookingsCount > 0 ? (
                confirmDeleteDemo ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={demoActionBusy}
                      onClick={async () => {
                        setDemoActionBusy(true);
                        try {
                          const res = await adminDeleteDemoData();
                          setConfirmDeleteDemo(false);
                          pushToast(
                            'info',
                            `Deleted ${res.deletedProviders} demo pros, ${res.deletedBookings} demo bookings, and ${res.deletedReviews} demo reviews.`
                          );
                        } catch (err) {
                          pushToast('error', err instanceof Error ? err.message : 'Delete demo data failed');
                        } finally {
                          setDemoActionBusy(false);
                        }
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                    >
                      Confirm Delete All
                    </button>
                    <button
                      type="button"
                      disabled={demoActionBusy}
                      onClick={() => setConfirmDeleteDemo(false)}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={demoActionBusy}
                    onClick={() => setConfirmDeleteDemo(true)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete all demo data</span>
                  </button>
                )
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-blue-700" />
                  <span>Pending Provider Applications</span>
                </h2>
              <button
                type="button"
                onClick={() => setTab('applications')}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Open Review Queue →
              </button>
            </div>
            {allProviders.filter((p) => p.status === 'pending' || p.status === 'info_requested').length === 0 ? (
              <p className="text-sm text-slate-500">All provider applications have been reviewed.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {allProviders
                  .filter((p) => p.status === 'pending' || p.status === 'info_requested')
                  .map((p) => (
                    <div key={p.uid} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">{p.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {p.businessType || 'Service Provider'} · {(p.cities || []).join(', ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReviewingProvider(p)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                      >
                        Review Application
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-blue-700" />
                <span>Recent Activity</span>
              </h2>
              <button
                type="button"
                onClick={() => setTab('logs')}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                View All Logs →
              </button>
            </div>
            {adminActivityLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No admin audit events recorded yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {adminActivityLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-white">{log.action}</div>
                    <div className="text-slate-600 dark:text-slate-400 mt-0.5">{log.details}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB: PROVIDER APPLICATIONS */}
      {tab === 'applications' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'pending', label: 'Pending' },
                { id: 'info_requested', label: 'Info Requested' },
                { id: 'approved', label: 'Approved' },
                { id: 'rejected', label: 'Rejected' },
                { id: 'all', label: 'All Applications' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAppFilter(f.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  appFilter === f.id
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredApplications.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No provider applications match this status filter.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredApplications.map((pro) => (
                <div
                  key={pro.uid}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <img
                      src={pro.photoUrl}
                      alt={pro.fullName}
                      className="w-16 h-16 rounded-xl object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                          {pro.fullName}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold uppercase ${
                            pro.status === 'approved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                              : pro.status === 'pending' || pro.status === 'info_requested'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                              : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400'
                          }`}
                        >
                          {pro.status.replace('_', ' ')}
                        </span>
                        {pro.isDemo && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                            Demo
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {pro.businessType || 'Provider'} · {pro.categories.join(', ')} · {pro.experienceYears} yrs · Phone: {pro.whatsappPhone}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Cities: {(pro.cities || ['Indore']).join(', ')} · Areas: {pro.areas.join(', ')} · ID Ref: <span className="font-mono">{pro.aadhaarMasked || 'Submitted'}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewingProvider(pro)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Review Application &amp; Docs</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: MANAGE ALL PROVIDERS */}
      {tab === 'providers' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={proQuery}
                  onChange={(e) => setProQuery(e.target.value)}
                  placeholder="Search providers by name, category, city, or pincode..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                />
              </div>
              {(proLocationFilter.state !== 'all' || proLocationFilter.city !== 'all' || proLocationFilter.pincode) && (
                <button
                  type="button"
                  onClick={() => setProLocationFilter({ state: 'all', city: 'all', pincode: '' })}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 self-start sm:self-auto"
                >
                  Clear Location Filter
                </button>
              )}
            </div>
            <LocationSelector
              allowAllOption
              compact
              pincodeRequired={false}
              enableReversePincode={false}
              value={proLocationFilter}
              onChange={setProLocationFilter}
              stateLabel="Filter by State / UT"
              cityLabel="Filter by City"
              pincodeLabel="Service Pincode"
            />
          </div>

          {filteredProvidersList.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No providers match the selected location or search filter.
            </div>
          ) : (
            filteredProvidersList.map((pro) => (
              <div
                key={pro.uid}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={pro.photoUrl}
                    alt={pro.fullName}
                    className="w-14 h-14 rounded-xl object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                        {pro.fullName}
                      </h2>
                      <span className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
                        Status: {pro.status}
                      </span>
                      {pro.isDemo && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                          Demo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {pro.categories.join(', ')} · ₹{pro.pricePerVisit}/visit · Phone: {pro.whatsappPhone}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 flex-wrap">
                      <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span>
                        {pro.state ? `${pro.state} · ` : ''}{(pro.cities || []).join(', ')}
                        {pro.servicePincodes && pro.servicePincodes.length > 0
                          ? ` · Pincodes: ${pro.servicePincodes.slice(0, 4).join(', ')}${pro.servicePincodes.length > 4 ? ` +${pro.servicePincodes.length - 4}` : ''}`
                          : ''}
                      </span>
                    </p>
                  </div>
                </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setReviewingProvider(pro)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Inspect Docs
                </button>
                {pro.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => void handleProviderStatus(pro.uid, 'approved')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    {pro.status === 'suspended' ? 'Reactivate' : 'Approve'}
                  </button>
                )}
                {pro.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => void handleProviderStatus(pro.uid, 'suspended')}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-400 text-xs font-semibold"
                  >
                    Suspend
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteProvider(pro)}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
            ))
          )}
        </div>
      )}

      {/* TAB: CATEGORIES & SERVICES */}
      {tab === 'catalog' && (
        <div className="space-y-8">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Provider Custom Service Moderation
              </h2>
              <p className="text-xs text-slate-500">
                When enabled, new services added by Service Providers stay Pending until you approve them.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={platformSettings.requireServiceApproval}
                onChange={(e) =>
                  void adminUpdateSettings({ requireServiceApproval: e.target.checked })
                }
                className="w-4 h-4 accent-blue-700"
              />
              <span>Require Service Approval</span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Categories CRUD */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingCatId ? 'Edit Category' : `Manage Categories (${categories.length})`}
              </h2>
              <form onSubmit={handleSaveCategory} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Category Name (EN)"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  placeholder="Category Name (HI)"
                  value={catNameHi}
                  onChange={(e) => setCatNameHi(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <select
                  value={catGroup}
                  onChange={(e) => setCatGroup(e.target.value as ServiceGroup)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="home">Section 1: Home Services</option>
                  <option value="men">Section 2: Men&apos;s Services</option>
                  <option value="women">Section 3: Women&apos;s Services</option>
                </select>
                <input
                  type="number"
                  placeholder="Base Price (₹)"
                  value={catBasePrice}
                  onChange={(e) => setCatBasePrice(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                />
                <select
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="hammer">Hammer (Carpenter)</option>
                  <option value="paintbrush">Paintbrush (Painting)</option>
                  <option value="zap">Zap (Electrician)</option>
                  <option value="wrench">Wrench (Plumber)</option>
                  <option value="wind">Wind (AC Repair)</option>
                  <option value="cpu">CPU (Appliance Repair)</option>
                  <option value="fan">Fan (Fan Repair)</option>
                  <option value="home">Home (Home Cleaning)</option>
                  <option value="bug">Bug (Pest Control)</option>
                  <option value="sparkles">Sparkles (Deep Cleaning / Salon)</option>
                  <option value="shield">Shield (Home Repair)</option>
                  <option value="droplets">Droplets (Water Purifier)</option>
                  <option value="scissors">Scissors (Salon / Hair)</option>
                  <option value="user">User (Beard / Grooming)</option>
                  <option value="smile">Smile (Facial / Skin Care)</option>
                  <option value="activity">Activity (Massage)</option>
                  <option value="flower">Flower (Spa &amp; Therapy)</option>
                  <option value="hand">Hand (Manicure &amp; Pedicure)</option>
                  <option value="heart">Heart (Makeup / Bridal)</option>
                </select>
                <div className="sm:col-span-2 flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold"
                  >
                    {editingCatId ? 'Update Category' : 'Add Category'}
                  </button>
                  {editingCatId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(null);
                        setCatNameEn('');
                        setCatNameHi('');
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {categories.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{c.nameEn}</span>
                      <span className="text-xs text-slate-500 ml-2 uppercase">{c.group || 'home'}</span>
                      <span className="text-xs text-slate-500 ml-2 font-mono">₹{c.basePrice}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditCategory(c)}
                        className="px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-lg"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete category ${c.nameEn}`}
                        onClick={() => void adminDeleteCategory(c.id)}
                        className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Services CRUD */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Manage Services ({services.length})
              </h2>
              <form onSubmit={handleAddService} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Service Title (EN)"
                  value={svcTitleEn}
                  onChange={(e) => setSvcTitleEn(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  placeholder="Service Title (HI)"
                  value={svcTitleHi}
                  onChange={(e) => setSvcTitleHi(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <select
                  value={svcCatId}
                  onChange={(e) => setSvcCatId(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.nameEn}</option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Price (₹)"
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    className="w-1/2 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                  <input
                    type="number"
                    placeholder="Mins"
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="w-1/2 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold"
                >
                  Add Service Package
                </button>
              </form>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {services.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{s.titleEn}</span>
                      <span className="text-xs text-slate-500 ml-2 font-mono">
                        {s.categoryId} · ₹{s.price}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete service ${s.titleEn}`}
                      onClick={() => void adminDeleteService(s.id)}
                      className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Provider Custom Services Approval Queue */}
          {providerCustomServicesQueue.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Provider Custom Services ({providerCustomServicesQueue.length})
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {providerCustomServicesQueue.map(({ provider, service }) => (
                  <div key={`${provider.uid}-${service.id}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {service.title}{' '}
                        <span className="font-mono text-xs text-blue-700 dark:text-blue-400">
                          ₹{service.price}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        By {provider.fullName} · Status: <strong className="uppercase">{service.approvalStatus || 'approved'}</strong>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void adminReviewProviderService(provider.uid, service.id, 'approved')}
                        className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void adminReviewProviderService(provider.uid, service.id, 'rejected')}
                        className="min-h-[34px] px-3 rounded-lg border border-red-300 text-red-600 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: BOOKINGS */}
      {tab === 'bookings' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-[260px]">
                <select
                  value={bookingFilter}
                  onChange={(e) => setBookingFilter(e.target.value as typeof bookingFilter)}
                  aria-label="Filter bookings by status"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                >
                  <option value="all">All Statuses ({bookings.length})</option>
                  <option value="Pending">Pending</option>
                  <option value="Accepted">Accepted</option>
                  <option value="Completed">Completed</option>
                  <option value="closed">Cancelled / Rejected</option>
                </select>

                <select
                  value={bookingProviderFilter}
                  onChange={(e) => setBookingProviderFilter(e.target.value)}
                  aria-label="Filter bookings by provider"
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                >
                  <option value="all">All Providers</option>
                  {allProviders.map((p) => (
                    <option key={p.uid} value={p.uid}>{p.fullName}</option>
                  ))}
                </select>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bookingQuery}
                    onChange={(e) => setBookingQuery(e.target.value)}
                    placeholder="Search code, customer, pincode..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setBookingViewMode('table')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                    bookingViewMode === 'table'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>Table View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBookingViewMode('map')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                    bookingViewMode === 'map'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map View</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div className="flex-1">
                <LocationSelector
                  allowAllOption
                  compact
                  pincodeRequired={false}
                  enableReversePincode={false}
                  value={bookingLocationFilter}
                  onChange={setBookingLocationFilter}
                  stateLabel="Filter by State / UT"
                  cityLabel="Filter by City"
                  pincodeLabel="Filter by Pincode"
                />
              </div>
              {(bookingLocationFilter.state !== 'all' || bookingLocationFilter.city !== 'all' || bookingLocationFilter.pincode) && (
                <button
                  type="button"
                  onClick={() => setBookingLocationFilter({ state: 'all', city: 'all', pincode: '' })}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0"
                >
                  Reset Location
                </button>
              )}
            </div>
          </div>

          {bookingViewMode === 'map' ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
              <AdminBookingsMap bookings={filteredBookings} />
            </div>
          ) : (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="p-4">Booking &amp; Slot</th>
                  <th className="p-4">Service</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Assigned Provider</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Amount</th>
                  <th className="p-4">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      No matching bookings found.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="p-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-semibold">{b.bookingCode}</span>
                          {b.isDemo && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                              Demo
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs text-slate-500">
                          {b.date} · {b.timeSlot}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="font-medium block">{b.serviceTitle}</span>
                        <span className="text-xs text-slate-500">
                          {[b.area, b.city, b.state, b.pincode].filter(Boolean).join(', ')}
                        </span>
                      </td>
                      <td className="p-4">
                        {b.customerName}
                        <span className="block text-xs text-slate-500 font-mono">{b.customerPhone}</span>
                      </td>
                      <td className="p-4">
                        <span className="font-medium block">{b.providerName}</span>
                        <select
                          aria-label={`Reassign provider for ${b.bookingCode}`}
                          value={b.providerId}
                          onChange={(e) =>
                            void adminManageBooking(b.id, 'reassign', e.target.value)
                          }
                          className="mt-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                        >
                          {approvedProviders.map((p) => (
                            <option key={p.uid} value={p.uid}>{p.fullName}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-4 text-xs font-semibold">
                        {b.status}
                        {b.liveStage ? <span className="block text-[11px] text-slate-500">{b.liveStage}</span> : null}
                        {Boolean(b.emergencyId) && (
                          <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                            Emergency
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right font-mono font-semibold tabular-nums">
                        ₹{b.price}
                        {b.overchargeAlert && (
                          <span className="block text-[10px] font-sans font-bold text-red-600 mt-0.5">
                            Overcharge Alert
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="flex flex-wrap gap-1.5">
                          {b.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => void adminManageBooking(b.id, 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                            >
                              Approve
                            </button>
                          )}
                          {(b.status === 'Pending' || b.status === 'Accepted') && (
                            <>
                              <button
                                type="button"
                                onClick={() => void adminManageBooking(b.id, 'complete')}
                                className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                onClick={() => void adminManageBooking(b.id, 'cancel')}
                                className="px-2.5 py-1 rounded-lg border border-red-300 text-red-600 text-xs font-semibold"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* TAB: CUSTOMERS */}
      {tab === 'customers' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="p-4">Customer Name</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Email</th>
                <th className="p-4">City / Area</th>
                <th className="p-4">Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customersList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500">
                    No customer accounts registered yet.
                  </td>
                </tr>
              ) : (
                customersList.map((u) => (
                  <tr key={u.uid}>
                    <td className="p-4 font-semibold">{u.fullName}</td>
                    <td className="p-4 font-mono">{u.phone}</td>
                    <td className="p-4">{u.email}</td>
                    <td className="p-4">{u.area}, {u.city}</td>
                    <td className="p-4 text-xs font-semibold">
                      {u.blocked ? (
                        <span className="text-red-600">Blocked</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                      )}
                    </td>
                    <td className="p-4">
                      <button
                        type="button"
                        onClick={() => void adminToggleUserBlocked(u.uid, !u.blocked)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border ${
                          u.blocked
                            ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                            : 'border-red-300 text-red-700 dark:text-red-400'
                        }`}
                      >
                        {u.blocked ? 'Unblock' : 'Block'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB: REVIEWS MODERATION */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          {reviews.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No reviews found.
            </div>
          ) : (
            reviews.map((rev) => {
              const targetPro = allProviders.find((p) => p.uid === rev.providerId);
              return (
                <div
                  key={rev.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {rev.rating}.0
                      </span>
                      <span className="text-slate-500">
                        {rev.customerName} → {targetPro?.fullName || rev.providerId}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{rev.comment}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void adminDeleteReview(rev.id)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-red-300 text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Review
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: OPERATIONS & 8 FEATURE CONTROLS */}
      {tab === 'operations' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'estimator', label: 'Price Estimator Rules', icon: Calculator },
                { id: 'emergency', label: `Emergency (${emergencyLogs.length})`, icon: ShieldAlert },
                { id: 'quotes', label: `Quotes (${quoteRequests.length})`, icon: MessageSquarePlus },
                { id: 'societies', label: `Societies & Skill Certs (${allSocieties.length})`, icon: Building2 },
                { id: 'groups', label: `Group Bookings (${groupBookings.length})`, icon: Users },
                { id: 'whatsapp', label: 'WhatsApp Simulator & Reminders', icon: MessageCircle },
              ] as const
            ).map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setOpsTab(s.id)}
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                    opsTab === s.id
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {opsTab === 'estimator' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Fair Price Estimator — Category Rate Rules
                </h2>
                <p className="text-xs text-slate-500">
                  Used for the rule-based estimator fallback and overcharge alerts when AI vision keys are unset or unavailable.
                </p>
              </div>
              <div className="space-y-3">
                {priceRules.map((rule) => (
                  <div
                    key={rule.categoryId}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-6 gap-3 items-end text-xs"
                  >
                    <div className="md:col-span-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white block">
                        {rule.categoryName}
                      </span>
                      <span className="text-slate-500">{rule.commonParts.join(', ')}</span>
                    </div>
                    <label className="space-y-1">
                      <span className="block font-semibold">Inspection (₹)</span>
                      <input
                        type="number"
                        value={rule.baseInspectionFee}
                        onChange={(e) =>
                          setPriceRules((prev) =>
                            prev.map((r) =>
                              r.categoryId === rule.categoryId
                                ? { ...r, baseInspectionFee: Number(e.target.value) || 0 }
                                : r
                            )
                          )
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-semibold">Min (₹)</span>
                      <input
                        type="number"
                        value={rule.minPrice}
                        onChange={(e) =>
                          setPriceRules((prev) =>
                            prev.map((r) =>
                              r.categoryId === rule.categoryId ? { ...r, minPrice: Number(e.target.value) || 0 } : r
                            )
                          )
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-semibold">Max (₹)</span>
                      <input
                        type="number"
                        value={rule.maxPrice}
                        onChange={(e) =>
                          setPriceRules((prev) =>
                            prev.map((r) =>
                              r.categoryId === rule.categoryId ? { ...r, maxPrice: Number(e.target.value) || 0 } : r
                            )
                          )
                        }
                        className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        const resp = await authorizedFetch(
                          `/api/admin/estimator/rules/${encodeURIComponent(rule.categoryId)}`,
                          {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(rule),
                          }
                        );
                        if (resp.ok) pushToast('success', `${rule.categoryName} rate rule saved.`);
                        else pushToast('error', 'Failed to save rule');
                      }}
                      className="min-h-[36px] px-3.5 rounded-lg bg-blue-700 text-white font-semibold"
                    >
                      Save Rule
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {opsTab === 'emergency' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Emergency Mode Settings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end text-xs">
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={emergencySettings.enabled}
                      onChange={(e) =>
                        setEmergencySettings((s) => ({ ...s, enabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-red-600"
                    />
                    <span>Emergency Mode Active</span>
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold">Emergency Surcharge (₹)</span>
                    <input
                      type="number"
                      value={emergencySettings.surchargeInr}
                      onChange={(e) =>
                        setEmergencySettings((s) => ({ ...s, surchargeInr: Number(e.target.value) || 0 }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-semibold">Auto-widen Delay (sec)</span>
                    <input
                      type="number"
                      value={emergencySettings.widenIntervalSeconds}
                      onChange={(e) =>
                        setEmergencySettings((s) => ({
                          ...s,
                          widenIntervalSeconds: Number(e.target.value) || 120,
                        }))
                      }
                      className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      const resp = await authorizedFetch('/api/admin/emergency/settings', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(emergencySettings),
                      });
                      if (resp.ok) pushToast('success', 'Emergency settings updated.');
                      else pushToast('error', 'Could not update emergency settings');
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white font-semibold"
                  >
                    Save Emergency Settings
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Emergency Dispatch Log ({emergencyLogs.length})
                </h3>
                {emergencyLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No emergency requests recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {emergencyLogs.map((em) => (
                      <div
                        key={em.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-red-700 dark:text-red-400">
                            {em.emergencyCode}
                          </span>{' '}
                          · <strong>{em.problemType}</strong> · {em.customerName} ({em.city})
                          <p className="text-slate-500">
                            Radius: {em.currentRadiusKm} km · Alerted: {em.alertedProviderUids.length} pros · Status:{' '}
                            <strong className="uppercase">{em.status}</strong>
                            {em.acceptedProviderName ? ` (${em.acceptedProviderName})` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-slate-500">
                          {new Date(em.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {opsTab === 'quotes' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-wrap items-end gap-4">
                <label className="space-y-1 text-xs">
                  <span className="block font-semibold">Quote Expiry Window (hours, default 24)</span>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={quoteExpiryHours}
                    onChange={(e) => setQuoteExpiryHours(Number(e.target.value) || 24)}
                    className="w-40 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const resp = await authorizedFetch('/api/admin/quotes/settings', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ expiryHours: quoteExpiryHours }),
                    });
                    if (resp.ok) pushToast('success', 'Quote expiry setting saved.');
                    else pushToast('error', 'Failed to update quote expiry');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-white text-xs font-semibold"
                >
                  Save Expiry Hours
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  All Quote Requests ({quoteRequests.length})
                </h3>
                {quoteRequests.map((qr) => (
                  <div
                    key={qr.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white">
                        <span className="font-mono">{qr.requestCode}</span> · {qr.categoryName} ·{' '}
                        <span className="uppercase text-blue-700 dark:text-blue-400">{qr.status}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        {qr.customerName} ({qr.city}) — {qr.description}
                      </p>
                      <p className="text-slate-500">
                        {qr.quotes.length} quote(s)
                        {qr.quotes.some((q) => q.overchargeAlert) && (
                          <span className="ml-2 text-red-600 font-semibold inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Includes high-price quote
                          </span>
                        )}
                      </p>
                    </div>
                    {qr.status === 'open' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await authorizedFetch(`/api/admin/quotes/${encodeURIComponent(qr.id)}/cancel`, {
                            method: 'DELETE',
                          });
                          if (resp.ok) {
                            pushToast('info', 'Quote request cancelled.');
                            await loadAdminOpsData();
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-lg border border-red-300 text-red-600 font-semibold shrink-0"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {opsTab === 'societies' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Mohalla / Societies Approval ({allSocieties.length})
                </h2>
                <div className="space-y-2.5 text-xs">
                  {allSocieties.map((soc) => (
                    <div
                      key={soc.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{soc.name}</div>
                        <p className="text-slate-500">
                          {soc.area}, {soc.city} · {soc.pincode} · Code: <span className="font-mono">{soc.joinCode}</span> · Status:{' '}
                          <strong className="uppercase">{soc.status}</strong>
                        </p>
                      </div>
                      {soc.status !== 'approved' && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await authorizedFetch(`/api/admin/societies/${encodeURIComponent(soc.id)}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ status: 'approved' }),
                              });
                              if (resp.ok) {
                                pushToast('success', `${soc.name} approved!`);
                                await Promise.all([loadAdminOpsData(), refreshSocieties()]);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await authorizedFetch(`/api/admin/societies/${encodeURIComponent(soc.id)}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ status: 'rejected' }),
                              });
                              if (resp.ok) {
                                pushToast('info', `${soc.name} rejected.`);
                                await Promise.all([loadAdminOpsData(), refreshSocieties()]);
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-red-300 text-red-600 font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <FileBadge2 className="w-5 h-5 text-blue-700" aria-hidden="true" />
                  <span>Provider Skill &amp; NSDC Certificates</span>
                </h2>
                <div className="space-y-3 text-xs">
                  {allProviders.flatMap((pro) =>
                    (pro.certificates || []).map((cert) => (
                      <div
                        key={cert.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {pro.fullName} — {cert.name} ({cert.year})
                            </div>
                            <p className="text-slate-500">
                              {cert.issuer} · {cert.certificateType}
                              {cert.certificateNumber ? ` · #${cert.certificateNumber}` : ''}
                            </p>
                            <p className="font-semibold text-blue-700 dark:text-blue-400">
                              Status: {cert.verificationStatus}
                            </p>
                          </div>
                          {cert.fileUrl && (
                            <a
                              href={cert.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline shrink-0"
                            >
                              <span>Document</span>
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await authorizedFetch(
                                `/api/admin/providers/${encodeURIComponent(pro.uid)}/certificates/${encodeURIComponent(cert.id)}`,
                                {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ action: 'verify' }),
                                }
                              );
                              if (resp.ok) {
                                pushToast('success', `${cert.name} marked Verified by Admin.`);
                                await refreshData();
                              }
                            }}
                            className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Verify Certificate
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await authorizedFetch(
                                `/api/admin/providers/${encodeURIComponent(pro.uid)}/certificates/${encodeURIComponent(cert.id)}`,
                                {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ action: 'reject' }),
                                }
                              );
                              if (resp.ok) {
                                pushToast('info', `${cert.name} rejected.`);
                                await refreshData();
                              }
                            }}
                            className="px-3 py-1 rounded-lg border border-red-300 text-red-600 font-semibold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {opsTab === 'groups' && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Group Booking Discount Tiers
                </h2>
                <div className="flex flex-wrap gap-3 items-end text-xs">
                  {groupTiers.map((tier, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-2"
                    >
                      <input
                        type="number"
                        min={2}
                        value={tier.minParticipants}
                        onChange={(e) =>
                          setGroupTiers((prev) =>
                            prev.map((t, i) =>
                              i === idx ? { ...t, minParticipants: Number(e.target.value) || 2 } : t
                            )
                          )
                        }
                        className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 font-mono"
                      />
                      <span>+ homes =</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={tier.discountPercent}
                        onChange={(e) =>
                          setGroupTiers((prev) =>
                            prev.map((t, i) =>
                              i === idx ? { ...t, discountPercent: Number(e.target.value) || 5 } : t
                            )
                          )
                        }
                        className="w-16 min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 font-mono"
                      />
                      <span>% off</span>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      const resp = await authorizedFetch('/api/admin/group-bookings/settings', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ tiers: groupTiers }),
                      });
                      if (resp.ok) pushToast('success', 'Group discount tiers saved.');
                      else pushToast('error', 'Failed to save tiers');
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-white font-semibold"
                  >
                    Save Tiers
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  All Group Bookings ({groupBookings.length})
                </h3>
                {groupBookings.map((gb) => (
                  <div
                    key={gb.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        <span className="font-mono">{gb.inviteCode}</span> · {gb.title} ({gb.serviceTitle})
                      </div>
                      <p className="text-slate-500">
                        {gb.participants.length} / {gb.minParticipants} joined · {gb.appliedDiscountPercent}% off ·{' '}
                        <strong className="uppercase">{gb.status}</strong>
                      </p>
                    </div>
                    {gb.status !== 'confirmed' && gb.status !== 'cancelled' && gb.status !== 'expired' && (
                      <div className="flex gap-2">
                        {gb.participants.length >= gb.minParticipants && (
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await authorizedFetch(
                                `/api/group-bookings/${encodeURIComponent(gb.id)}/accept`,
                                { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) }
                              );
                              if (resp.ok) {
                                pushToast('success', 'Group booking confirmed and individual bookings generated!');
                                await Promise.all([loadAdminOpsData(), refreshData()]);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Confirm &amp; Assign Pro
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const resp = await authorizedFetch(
                              `/api/group-bookings/${encodeURIComponent(gb.id)}/cancel`,
                              { method: 'POST' }
                            );
                            if (resp.ok) {
                              pushToast('info', 'Group booking cancelled (₹0 charge).');
                              await loadAdminOpsData();
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-red-300 text-red-600 font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {opsTab === 'whatsapp' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      WhatsApp Booking Bot Simulator
                    </h2>
                    <p className="text-xs text-slate-500">
                      Live webhook: <code>/api/webhooks/whatsapp</code> ·{' '}
                      {waConfigured ? 'Live Cloud/Twilio Keys Active' : 'Sandbox Simulator Mode'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const resp = await authorizedFetch('/api/admin/whatsapp/run-reminders', {
                        method: 'POST',
                      });
                      const json = await resp.json();
                      if (resp.ok) {
                        pushToast(
                          'success',
                          `Reminders processed: ${json.sent24h || 0} (24h) · ${json.sent1h || 0} (1h).`
                        );
                        await loadAdminOpsData();
                      }
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold shrink-0"
                  >
                    Run 24h/1h Reminders
                  </button>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!waMessage.trim()) return;
                    setWaSimulating(true);
                    try {
                      const resp = await authorizedFetch('/api/admin/whatsapp/simulate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ phone: waPhone, text: waMessage.trim() }),
                      });
                      const json = await resp.json();
                      if (resp.ok) {
                        setWaMessage('');
                        if (json.bookingCreated) {
                          pushToast('success', `WhatsApp bot created booking ${json.bookingCreated.bookingCode}!`);
                          await refreshData();
                        }
                        await loadAdminOpsData();
                      } else {
                        pushToast('error', json.error || 'Simulation failed');
                      }
                    } finally {
                      setWaSimulating(false);
                    }
                  }}
                  className="space-y-3"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="Customer 10-digit phone"
                      className="w-40 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={waMessage}
                      onChange={(e) => setWaMessage(e.target.value)}
                      placeholder="Type Hi / AC / 1 / STOP..."
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={waSimulating}
                      className="min-h-[40px] px-4 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {['Hi', 'Plumber', '1', 'Tomorrow 11 AM', 'Flat 402 Vasant Kunj', 'YES', 'STOP'].map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        onClick={() => setWaMessage(quick)}
                        className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
                      >
                        {quick}
                      </button>
                    ))}
                  </div>
                </form>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  WhatsApp Bot &amp; Reminder Transcript ({waLogs.length})
                </h3>
                <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
                  {waLogs.length === 0 ? (
                    <p className="text-slate-500">No WhatsApp messages logged yet.</p>
                  ) : (
                    waLogs.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-xl border ${
                          msg.direction === 'inbound'
                            ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                            : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                          <span>
                            {msg.direction === 'inbound' ? `FROM +91 ${msg.phone}` : `BOT → +91 ${msg.phone}`} ({msg.channel})
                          </span>
                          <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-slate-900 dark:text-white whitespace-pre-line mt-1">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: ACTIVITY LOG & DISPATCHES */}
      {tab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Admin Audit Log
            </h2>
            {adminActivityLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No actions recorded yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {adminActivityLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{log.action}</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mt-1">{log.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Notification Dispatches
            </h2>
            {notificationLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No notifications dispatched yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {notificationLogs.slice(0, 10).map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">
                      {log.bookingCode} · {log.event}
                    </div>
                    <p className="text-slate-500 mt-0.5">{new Date(log.timestamp).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* APPLICATION REVIEW & KYC DOCUMENT INSPECTION MODAL */}
      {reviewingProvider && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Review ${reviewingProvider.fullName}`}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Provider Application Review · {reviewingProvider.fullName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {reviewingProvider.businessType || 'Service Provider'} · Status: <strong className="uppercase">{reviewingProvider.status}</strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close application review"
                onClick={() => setReviewingProvider(null)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-500 uppercase">Business &amp; Coverage</p>
                <p>Categories: {reviewingProvider.categories.join(', ')}</p>
                <p>Cities: {(reviewingProvider.cities || []).join(', ')}</p>
                <p>Areas: {reviewingProvider.areas.join(', ')}</p>
                <p>Experience: {reviewingProvider.experienceYears} yrs · Base ₹{reviewingProvider.pricePerVisit}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-500 uppercase">Skills &amp; Custom Services</p>
                <p>{reviewingProvider.skills}</p>
                <p className="font-semibold pt-1">
                  Added Services ({reviewingProvider.customServices?.length || 0}):{' '}
                  {(reviewingProvider.customServices || [])
                    .map((s) => `${s.title} (₹${s.price})`)
                    .join(', ') || 'None'}
                </p>
              </div>
            </div>

            {/* Work Gallery */}
            {reviewingProvider.workGallery && reviewingProvider.workGallery.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Submitted Work / Shop Photos ({reviewingProvider.workGallery.length})
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {reviewingProvider.workGallery.map((url, idx) => (
                    <img
                      key={`${url}-${idx}`}
                      src={url}
                      alt={`Work sample ${idx + 1}`}
                      className="aspect-square w-full rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Encrypted Identity Verification Documents */}
            <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-950 dark:text-blue-200 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  Identity Verification Documents (Admin-Only Access)
                </span>
                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {reviewDocs?.maskedAadhaar || reviewingProvider.aadhaarMasked || 'XXXX XXXX XXXX'}
                </span>
              </div>

              {loadingDocs ? (
                <p className="text-xs text-slate-500">Decrypting verification documents...</p>
              ) : reviewDocs ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold">Aadhaar Front</p>
                    {reviewDocs.aadhaarFrontImage ? (
                      <img
                        src={reviewDocs.aadhaarFrontImage}
                        alt="Aadhaar front"
                        className="h-28 w-full object-cover rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="h-28 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                        Not uploaded
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold">Aadhaar Back</p>
                    {reviewDocs.aadhaarBackImage ? (
                      <img
                        src={reviewDocs.aadhaarBackImage}
                        alt="Aadhaar back"
                        className="h-28 w-full object-cover rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="h-28 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                        Not uploaded
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold">Live Selfie</p>
                    {reviewDocs.selfieImage ? (
                      <img
                        src={reviewDocs.selfieImage}
                        alt="Live selfie"
                        className="h-28 w-full object-cover rounded-lg border border-slate-200"
                      />
                    ) : (
                      <div className="h-28 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 flex items-center justify-center text-xs text-slate-400">
                        Not uploaded
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No uploaded image files attached to this record.
                </p>
              )}
            </div>

            {/* Uploaded Skill / Training Certificates */}
            {reviewingProvider.certificates && reviewingProvider.certificates.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <FileBadge2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
                  <span>Skill Certificates ({reviewingProvider.certificates.length})</span>
                </p>
                {reviewingProvider.certificates.map((cert) => (
                  <div
                    key={cert.id}
                    className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{cert.name}</span> ({cert.year}) ·{' '}
                      {cert.issuer} · <span className="font-semibold">{cert.verificationStatus}</span>
                      {cert.fileUrl && (
                        <a
                          href={cert.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 text-blue-600 hover:underline inline-flex items-center gap-0.5"
                        >
                          View <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await authorizedFetch(
                            `/api/admin/providers/${encodeURIComponent(reviewingProvider.uid)}/certificates/${encodeURIComponent(cert.id)}`,
                            {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'verify' }),
                            }
                          );
                          if (resp.ok) {
                            pushToast('success', `${cert.name} verified.`);
                            await refreshData();
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await authorizedFetch(
                            `/api/admin/providers/${encodeURIComponent(reviewingProvider.uid)}/certificates/${encodeURIComponent(cert.id)}`,
                            {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'reject' }),
                            }
                          );
                          if (resp.ok) {
                            pushToast('info', `${cert.name} rejected.`);
                            await refreshData();
                          }
                        }}
                        className="px-2.5 py-1 rounded border border-red-300 text-red-600 font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="admin-review-note" className="block text-xs font-semibold">
                Reviewer Note / Rejection Reason (required for Reject or Request Info)
              </label>
              <textarea
                id="admin-review-note"
                rows={2}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="e.g. Verified documents, or please upload a clearer shop photo..."
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={submittingReview}
                onClick={() => void handleApplicationDecision('reject')}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button
                type="button"
                disabled={submittingReview}
                onClick={() => void handleApplicationDecision('request_info')}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-amber-400 text-amber-800 dark:text-amber-300 text-xs font-semibold"
              >
                Request More Info
              </button>
              <button
                type="button"
                disabled={submittingReview}
                onClick={() => void handleApplicationDecision('approve')}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Approve Provider
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
