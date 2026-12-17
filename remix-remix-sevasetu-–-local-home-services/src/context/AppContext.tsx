import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError } from '../lib/firebase';
import {
  getCityCoordinates,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import {
  INITIAL_CATEGORIES,
  INITIAL_PROVIDERS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
} from '../data/seedCatalog';
import { COPY } from '../data/translations';
import type {
  AddressType,
  AdminActivityLog,
  Booking,
  BookingLocationBroadcast,
  BookingStage,
  BookingStatus,
  BusinessProviderType,
  Category,
  EmergencyRequest,
  InAppNotification,
  Language,
  NotificationDispatchRecord,
  PaymentMethod,
  PaymentStatus,
  PlatformSettings,
  PriceEstimateResult,
  ProviderApprovalStatus,
  ProviderCustomService,
  ProviderPublic,
  Review,
  SavedAddress,
  SelectedLocation,
  ServiceItem,
  Society,
  UserProfile,
} from '../types';
import {
  computeUpdatedRating,
  generateBookingCode,
  normalizeIndianPhone,
  sanitizeText,
} from '../utils/validation';
import { getAppRoute, withAppBase } from '../utils/routes';

const ADMIN_EMAIL = 'adarshgga1234@gmail.com';
const SC_ACCESS_TOKEN_KEY = 'sc_access_token';
const SC_REFRESH_TOKEN_KEY = 'sc_refresh_token';

function readStoredToken(key: string): string | null {
  try {
    const val = window.localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredToken(key: string, value: string | null) {
  try {
    if (value && value.trim()) {
      window.localStorage.setItem(key, value.trim());
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface RegisterPayload {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  houseNo: string;
  buildingName?: string;
  street?: string;
  area: string;
  landmark?: string;
  state?: string;
  city: string;
  pincode: string;
  lat?: number;
  lng?: number;
  isProvider: boolean;
  businessType?: BusinessProviderType;
  photoUrl?: string;
  workGallery?: string[];
  languages?: string[];
  categories?: string[];
  skills?: string;
  bio?: string;
  experienceYears?: number;
  pricePerVisit?: number;
  cities?: string[];
  areas?: string[];
  servicePincodes?: string[];
  workingDays?: string[];
  workingHours?: string;
  customServices?: Array<{
    categoryId: string;
    title: string;
    description: string;
    price: number;
    durationMins: number;
    imageUrl?: string;
  }>;
  aadhaarLast4?: string;
  aadhaarFrontImage?: string;
  aadhaarBackImage?: string;
  selfieImage?: string;
  consentAccepted?: boolean;
  idProofType?: string;
  idProofRef?: string;
  acceptedTerms?: boolean;
}

export interface CreateBookingInput {
  providerId: string;
  serviceId: string;
  serviceTitle: string;
  packageName?: string;
  categoryId: string;
  price: number;
  date: string;
  timeSlot: string;
  state?: string;
  city?: string;
  pincode?: string;
  address: string;
  area: string;
  buildingName?: string;
  street?: string;
  landmark?: string;
  addressType?: AddressType;
  instructions?: string;
  customerLat?: number;
  customerLng?: number;
  notes: string;
  customerName: string;
  customerPhone: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paidAt?: string;
  estimateData?: PriceEstimateResult;
  estimatePhotos?: string[];
  societyId?: string;
}

export interface AdminStatsSummary {
  totalCustomers: number;
  totalProviders: number;
  approvedProviders: number;
  pendingApplications: number;
  bookingsToday: number;
  totalBookings: number;
  totalRevenue: number;
}

export interface ProviderDocumentsDecrypted {
  uid: string;
  idProofType: string;
  maskedAadhaar: string;
  consentAccepted: boolean;
  consentTimestamp: string;
  submittedAt: string;
  aadhaarFrontImage: string;
  aadhaarBackImage: string;
  selfieImage: string;
}

interface AppContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  route: string;
  navigate: (to: string) => void;
  loading: boolean;
  authReady: boolean;
  authMode: 'firebase' | 'server' | null;
  user: UserProfile | null;
  providerProfile: ProviderPublic | null;
  categories: Category[];
  services: ServiceItem[];
  providers: ProviderPublic[];
  allProviders: ProviderPublic[];
  allUsers: UserProfile[];
  bookings: Booking[];
  reviews: Review[];
  inAppNotifications: InAppNotification[];
  notificationLogs: NotificationDispatchRecord[];
  adminStats: AdminStatsSummary | null;
  adminActivityLogs: AdminActivityLog[];
  platformSettings: PlatformSettings;
  toasts: ToastItem[];
  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  selectedLocation: SelectedLocation;
  setSelectedLocation: (loc: SelectedLocation) => void;
  cityModalOpen: boolean;
  setCityModalOpen: (open: boolean) => void;
  authModalMode: 'login' | 'signup' | null;
  openAuthModal: (mode: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  loginWithGoogle: (preferredRole?: 'customer' | 'provider') => Promise<UserProfile>;
  loginWithCredentials: (identifier: string, password: string) => Promise<UserProfile>;
  loginWithOtp: (phone: string, code: string) => Promise<UserProfile>;
  registerAccount: (payload: RegisterPayload) => Promise<{ user: UserProfile; providerProfile?: ProviderPublic }>;
  linkPhoneWithOtp: (phone: string, code: string) => Promise<UserProfile>;
  linkEmailAndPassword: (email: string, password?: string) => Promise<UserProfile>;
  adminLogin: (email: string, password: string) => Promise<UserProfile>;
  adminBootstrap: (email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshData: () => Promise<void>;
  authorizedFetch: (url: string, init?: RequestInit) => Promise<Response>;
  getAdminHeaders: () => Promise<Record<string, string>>;
  uploadMediaFile: (file: File, scope?: 'public' | 'kyc' | 'certificate') => Promise<{ url?: string; dataUrl?: string }>;
  markNotificationRead: (id: string) => Promise<void>;
  societies: Society[];
  societyStatsByProvider: Record<string, { bookedCount: number; recommendedCount: number }>;
  liveEmergencyAlerts: EmergencyRequest[];
  refreshSocieties: () => Promise<void>;
  setUserSociety: (societyId: string | null, joinCode?: string) => Promise<void>;
  recommendProviderToSociety: (providerId: string) => Promise<void>;
  toggleWhatsappOptIn: (optIn: boolean) => Promise<void>;
  toggleEmergencyAvailability: (available: boolean) => Promise<void>;
  createBooking: (input: CreateBookingInput) => Promise<{ booking: Booking; notification?: NotificationDispatchRecord }>;
  updateBookingStatus: (bookingId: string, status: BookingStatus, otp?: string) => Promise<void>;
  rescheduleBooking: (bookingId: string, date: string, timeSlot: string) => Promise<Booking>;
  updateBookingStage: (bookingId: string, stage: BookingStage) => Promise<Booking>;
  completeBookingWithOtp: (bookingId: string, otp: string, professionalVerificationDemo?: boolean) => Promise<Booking>;
  markBookingPaid: (
    bookingId: string,
    payment: { paymentMethod: PaymentMethod; paymentRef: string; paidAt: string }
  ) => Promise<Booking>;
  submitReview: (bookingId: string, rating: number, comment: string) => Promise<void>;
  updateUserProfile: (
    updates: Partial<
      Pick<
        UserProfile,
        'fullName' | 'houseNo' | 'buildingName' | 'street' | 'area' | 'landmark' | 'state' | 'city' | 'pincode' | 'lat' | 'lng' | 'phone'
      >
    >
  ) => Promise<void>;
  addSavedAddress: (addr: Omit<SavedAddress, 'id' | 'createdAt' | 'updatedAt'>) => Promise<SavedAddress>;
  updateSavedAddress: (id: string, updates: Partial<SavedAddress>) => Promise<SavedAddress>;
  deleteSavedAddress: (id: string) => Promise<void>;
  shareBookingLocation: (bookingId: string, lat: number, lng: number) => Promise<BookingLocationBroadcast>;
  stopBookingLocation: (bookingId: string) => Promise<void>;
  joinAreaWaitlist: (payload: { state: string; city: string; pincode?: string; contact: string; categorySlug?: string }) => Promise<void>;
  updateOwnProviderProfile: (updates: Partial<ProviderPublic>) => Promise<void>;
  providerUpdateSchedule: (schedule: { workingDays: string[]; workingHours: string; holidays: string[]; availability?: 'Today' | 'Tomorrow' }) => Promise<void>;
  providerAddService: (svc: { categoryId: string; title: string; description: string; price: number; durationMins: number; imageUrl?: string }) => Promise<ProviderCustomService>;
  providerUpdateService: (serviceId: string, updates: Partial<ProviderCustomService>) => Promise<void>;
  providerDeleteService: (serviceId: string) => Promise<void>;
  adminFetchProviderDocuments: (uid: string) => Promise<ProviderDocumentsDecrypted>;
  adminReviewApplication: (uid: string, action: 'approve' | 'reject' | 'request_info', note?: string) => Promise<void>;
  adminUpdateProviderStatus: (uid: string, status: ProviderApprovalStatus) => Promise<void>;
  adminDeleteProvider: (uid: string) => Promise<void>;
  adminToggleUserBlocked: (uid: string, blocked: boolean) => Promise<void>;
  adminManageBooking: (bookingId: string, action: 'approve' | 'cancel' | 'reassign' | 'complete', providerId?: string) => Promise<void>;
  adminDeleteReview: (reviewId: string) => Promise<void>;
  adminUpdateSettings: (settings: Partial<PlatformSettings>) => Promise<void>;
  adminDeleteDemoData: () => Promise<{ deletedProviders: number; deletedBookings: number; deletedReviews: number }>;
  adminReseedDemoData: () => Promise<{ addedProviders: number; addedReviews: number }>;
  adminReviewProviderService: (providerUid: string, serviceId: string, approvalStatus: 'approved' | 'rejected') => Promise<void>;
  adminUpsertCategory: (cat: Partial<Category> & { nameEn: string }) => Promise<void>;
  adminDeleteCategory: (id: string) => Promise<void>;
  adminUpsertService: (svc: Partial<ServiceItem> & { titleEn: string; categoryId: string }) => Promise<void>;
  adminDeleteService: (id: string) => Promise<void>;
  seedFirestoreCatalog: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('citycare_lang');
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('citycare_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  const [route, setRoute] = useState<string>(getAppRoute);
  const [loading, setLoading] = useState<boolean>(true);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'firebase' | 'server' | null>(() =>
    readStoredToken(SC_ACCESS_TOKEN_KEY) || readStoredToken(SC_REFRESH_TOKEN_KEY) ? 'server' : null
  );
  const [sessionToken, setSessionToken] = useState<string | null>(() => readStoredToken(SC_ACCESS_TOKEN_KEY));
  const refreshTokenRef = useRef<string | null>(readStoredToken(SC_REFRESH_TOKEN_KEY));
  const activeAuthModeRef = useRef<'firebase' | 'server' | null>(authMode);
  activeAuthModeRef.current = authMode;

  const persistSessionTokens = useCallback((token: string | null, refreshToken?: string | null) => {
    setSessionToken(token);
    writeStoredToken(SC_ACCESS_TOKEN_KEY, token);
    if (refreshToken !== undefined) {
      refreshTokenRef.current = refreshToken;
      writeStoredToken(SC_REFRESH_TOKEN_KEY, refreshToken);
    }
  }, []);

  const clearSessionTokens = useCallback(() => {
    setSessionToken(null);
    refreshTokenRef.current = null;
    writeStoredToken(SC_ACCESS_TOKEN_KEY, null);
    writeStoredToken(SC_REFRESH_TOKEN_KEY, null);
  }, []);

  const [selectedCity, setSelectedCityState] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('sc_selected_city');
      return saved && saved.trim() ? saved.trim() : 'Delhi';
    } catch {
      return 'Delhi';
    }
  });
  const [selectedLocation, setSelectedLocationState] = useState<SelectedLocation>(() => {
    try {
      const savedJson = window.localStorage.getItem('sc_selected_location');
      if (savedJson) {
        const parsed = JSON.parse(savedJson) as SelectedLocation;
        if (parsed?.city) return parsed;
      }
      const savedCity = window.localStorage.getItem('sc_selected_city') || 'Delhi';
      const st = getStateForCity(savedCity) || 'Delhi (NCT)';
      const coords = getCityCoordinates(savedCity, st);
      return { state: st, city: savedCity, lat: coords.lat, lng: coords.lng };
    } catch {
      return { state: 'Delhi (NCT)', city: 'Delhi', lat: 28.6139, lng: 77.209 };
    }
  });
  const [cityModalOpen, setCityModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [providerProfile, setProviderProfile] = useState<ProviderPublic | null>(null);
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [services, setServices] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [providers, setProviders] = useState<ProviderPublic[]>(INITIAL_PROVIDERS);
  const [allProviders, setAllProviders] = useState<ProviderPublic[]>(INITIAL_PROVIDERS);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviews, setReviews] = useState<Review[]>(INITIAL_REVIEWS);
  const [inAppNotifications, setInAppNotifications] = useState<InAppNotification[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationDispatchRecord[]>([]);
  const [adminStats, setAdminStats] = useState<AdminStatsSummary | null>(null);
  const [adminActivityLogs, setAdminActivityLogs] = useState<AdminActivityLog[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    requireServiceApproval: false,
    demoMode: true,
  });
  const [societies, setSocieties] = useState<Society[]>([]);
  const [societyStatsByProvider, setSocietyStatsByProvider] = useState<Record<string, { bookedCount: number; recommendedCount: number }>>({});
  const [liveEmergencyAlerts, setLiveEmergencyAlerts] = useState<EmergencyRequest[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const activeUserRef = useRef<UserProfile | null>(null);
  activeUserRef.current = user;

  const setSelectedLocation = useCallback((loc: SelectedLocation) => {
    const cleanCity = normalizeIndianCityName(loc.city || 'Delhi', loc.state);
    const cleanState = normalizeIndianStateName(loc.state) || getStateForCity(cleanCity) || 'Delhi (NCT)';
    const fallbackCoords = getCityCoordinates(cleanCity, cleanState);
    const nextLoc: SelectedLocation = {
      state: cleanState,
      city: cleanCity,
      pincode: loc.pincode?.trim() || undefined,
      area: loc.area?.trim() || undefined,
      lat: typeof loc.lat === 'number' && Number.isFinite(loc.lat) ? loc.lat : fallbackCoords.lat,
      lng: typeof loc.lng === 'number' && Number.isFinite(loc.lng) ? loc.lng : fallbackCoords.lng,
    };
    setSelectedLocationState(nextLoc);
    setSelectedCityState(nextLoc.city);
    try {
      window.localStorage.setItem('sc_selected_city', nextLoc.city);
      window.localStorage.setItem('sc_selected_location', JSON.stringify(nextLoc));
      window.localStorage.setItem('sc_city_prompted', '1');
    } catch {
      // ignore
    }
  }, []);

  const setSelectedCity = useCallback(
    (city: string) => {
      const clean = city.trim() || 'Delhi';
      const st = getStateForCity(clean) || 'Delhi (NCT)';
      const coords = getCityCoordinates(clean, st);
      setSelectedLocation({ state: st, city: clean, lat: coords.lat, lng: coords.lng });
    },
    [setSelectedLocation]
  );

  const handleSetCityModalOpen = useCallback((open: boolean) => {
    setCityModalOpen(open);
    if (!open) {
      try {
        window.localStorage.setItem('sc_city_prompted', '1');
      } catch {
        // ignore
      }
    }
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalMode(null);
  }, []);

  const pushToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-1), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('citycare_lang', lang);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem('citycare_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const navigate = useCallback((to: string) => {
    const appPath = withAppBase(to);
    if (appPath !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', appPath);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getAppRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Helper with automatic refresh-token retry for protected server requests
  const authorizedFetch = useCallback(
    async (url: string, init: RequestInit = {}): Promise<Response> => {
      const tokenToUse = sessionToken || readStoredToken(SC_ACCESS_TOKEN_KEY);
      const headers = new Headers(init.headers || {});
      if (tokenToUse && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${tokenToUse}`);
      }
      let resp = await fetch(url, { ...init, headers, credentials: 'include' });
      if (resp.status === 401) {
        const refToken = refreshTokenRef.current || readStoredToken(SC_REFRESH_TOKEN_KEY);
        const refResp = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(refToken ? { refreshToken: refToken } : {}),
        });
        if (refResp.ok) {
          const refJson = await refResp.json();
          if (refJson.token) {
            persistSessionTokens(refJson.token, refJson.refreshToken || refToken || null);
            headers.set('Authorization', `Bearer ${refJson.token}`);
            resp = await fetch(url, { ...init, headers, credentials: 'include' });
          }
        }
      }
      return resp;
    },
    [persistSessionTokens, sessionToken]
  );

  // SEO title & meta updates
  useEffect(() => {
    const pathname = route.split('?')[0];
    const seoMap: Record<string, { title: string; desc: string }> = {
      '/': {
        title: `Service Company – Home Services at Your Doorstep in ${selectedCity}`,
        desc: 'Book verified professionals for home repairs, cleaning, salon, and personal care with transparent pricing and a 30-day warranty.',
      },
      '/services': {
        title: `Browse Home Services & Verified Pros | Service Company`,
        desc: `Filter verified professionals in ${selectedCity} by category, area, visit charge, and customer rating.`,
      },
      '/become-provider': {
        title: 'Become a Service Provider | Service Company',
        desc: 'Apply online in minutes to join Service Company as a verified home service or beauty professional.',
      },
      '/admin': {
        title: 'Admin Operations Portal | Service Company',
        desc: 'Manage provider applications, categories, services, bookings, customers, and reviews.',
      },
      '/admin-login': {
        title: 'Admin Portal Login | Service Company',
        desc: 'Operations portal for approving providers and managing service catalogs.',
      },
    };
    const match = seoMap[pathname] || {
      title: 'Service Company – Home Services at Your Doorstep',
      desc: 'Trusted home services across India with transparent pricing and a 30-day service warranty.',
    };
    document.title = match.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', match.desc);
  }, [route, selectedCity]);

  const t = useCallback(
    (key: string) => COPY[language][key] || COPY.en[key] || key,
    [language]
  );

  const playAlertChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [880, 1175].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.08, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.2);
      });
    } catch {
      // ignore autoplay audio errors
    }
  }, []);

  const refreshSocieties = useCallback(async () => {
    try {
      const includeAll = activeUserRef.current?.role === 'admin' ? '?includeAll=1' : '';
      const resp = await fetch(`/api/societies${includeAll}`);
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.societies)) setSocieties(json.societies);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const socId = user?.societyId;
    if (!socId) {
      setSocietyStatsByProvider({});
      return;
    }
    let cancelled = false;
    fetch(`/api/societies/${encodeURIComponent(socId)}/providers`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.statsByProvider) {
          setSocietyStatsByProvider(json.statsByProvider);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.societyId, bookings.length]);

  const loadPublicData = useCallback(async () => {
    setLoading(true);
    try {
      const serverResp = await fetch('/api/store/public');
      if (serverResp.ok) {
        const json = await serverResp.json();
        const srvCategories = Array.isArray(json.categories) ? (json.categories as Category[]) : INITIAL_CATEGORIES;
        const srvServices = Array.isArray(json.services) ? (json.services as ServiceItem[]) : INITIAL_SERVICES;
        const srvProviders = Array.isArray(json.providers) ? (json.providers as ProviderPublic[]) : INITIAL_PROVIDERS;
        const srvReviews = Array.isArray(json.reviews) ? (json.reviews as Review[]) : INITIAL_REVIEWS;
        const resolvedSettings: PlatformSettings = {
          requireServiceApproval: Boolean(json.settings?.requireServiceApproval),
          demoMode: json.settings?.demoMode !== false,
        };

        setCategories([...srvCategories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)));
        setServices(srvServices);
        setProviders(
          srvProviders.filter((p) => p.status === 'approved' && (resolvedSettings.demoMode !== false || !p.isDemo))
        );
        if (activeUserRef.current?.role !== 'admin') {
          setAllProviders(srvProviders);
        }
        setReviews(srvReviews);
        setPlatformSettings(resolvedSettings);
      } else {
        setCategories(INITIAL_CATEGORIES);
        setServices(INITIAL_SERVICES);
        setProviders(INITIAL_PROVIDERS);
        setAllProviders(INITIAL_PROVIDERS);
        setReviews(INITIAL_REVIEWS);
      }
    } finally {
      setLoading(false);
    }
    void refreshSocieties();
  }, [refreshSocieties]);

  const loadRoleScopedData = useCallback(
    async (currentUser: UserProfile | null, mode: 'firebase' | 'server' | null, token: string | null) => {
      if (!currentUser || !mode) {
        setBookings([]);
        setAllUsers([]);
        setInAppNotifications([]);
        setAdminStats(null);
        return;
      }

      if (mode === 'server' && token) {
        const headers = { Authorization: `Bearer ${token}` };
        const [bkResp, logResp, notifResp, meResp] = await Promise.all([
          fetch('/api/store/bookings', { headers }),
          fetch('/api/notifications/logs'),
          fetch('/api/notifications/me', { headers }),
          fetch('/api/auth/me', { headers }),
        ]);
        if (bkResp.ok) {
          const bkJson = await bkResp.json();
          setBookings(Array.isArray(bkJson.bookings) ? bkJson.bookings : []);
        }
        if (logResp.ok) {
          const logJson = await logResp.json();
          setNotificationLogs(logJson.logs || []);
        }
        if (notifResp.ok) {
          const notifJson = await notifResp.json();
          setInAppNotifications(notifJson.notifications || []);
        }
        if (meResp.ok) {
          const meJson = await meResp.json();
          if (meJson.providerProfile) setProviderProfile(meJson.providerProfile);
        }
        if (currentUser.role === 'admin') {
          const admResp = await fetch('/api/store/admin/overview', { headers });
          if (admResp.ok) {
            const admJson = await admResp.json();
            if (admJson.stats) setAdminStats(admJson.stats);
            setAllUsers(admJson.users || []);
            setAllProviders(admJson.providers || []);
            const isDemoEnabled = admJson.settings?.demoMode !== false;
            setProviders(
              (admJson.providers || []).filter(
                (p: ProviderPublic) => p.status === 'approved' && (isDemoEnabled || !p.isDemo)
              )
            );
            setBookings(admJson.bookings || []);
            if (Array.isArray(admJson.categories)) setCategories(admJson.categories);
            if (Array.isArray(admJson.services)) setServices(admJson.services);
            if (Array.isArray(admJson.reviews)) setReviews(admJson.reviews);
            if (admJson.settings) {
              setPlatformSettings({
                requireServiceApproval: Boolean(admJson.settings.requireServiceApproval),
                demoMode: admJson.settings.demoMode !== false,
              });
            }
            if (Array.isArray(admJson.activityLogs)) setAdminActivityLogs(admJson.activityLogs);
            if (Array.isArray(admJson.notificationLogs)) setNotificationLogs(admJson.notificationLogs);
          }
        }
        return;
      }

      if (mode === 'firebase') {
        try {
          let fsBookings: Booking[] = [];
          if (currentUser.role === 'admin') {
            const idToken = await auth.currentUser?.getIdToken().catch(() => null);
            const [usrSnap, provSnap, bkSnap, srvAdminResp] = await Promise.all([
              getDocs(query(collection(db, 'users'), limit(100))),
              getDocs(query(collection(db, 'providers_public'), limit(100))),
              getDocs(query(collection(db, 'bookings'), limit(100))),
              idToken
                ? fetch('/api/store/firebase-admin/overview', {
                    headers: { Authorization: `Bearer ${idToken}` },
                  }).catch(() => null)
                : Promise.resolve(null),
            ]);

            const srvOverview = srvAdminResp && srvAdminResp.ok ? await srvAdminResp.json() : null;
            if (srvOverview?.stats) setAdminStats(srvOverview.stats);
            if (Array.isArray(srvOverview?.activityLogs)) setAdminActivityLogs(srvOverview.activityLogs);
            if (srvOverview?.settings) setPlatformSettings(srvOverview.settings);

            const fsUsers = usrSnap.docs.map((d) => ({
              ...(d.data() as UserProfile),
              uid: d.id,
              createdAt: tsToIso(d.data().createdAt),
              updatedAt: tsToIso(d.data().updatedAt),
            }));
            const userMap = new Map<string, UserProfile>();
            for (const u of (srvOverview?.users || []) as UserProfile[]) userMap.set(u.uid, u);
            for (const u of fsUsers) userMap.set(u.uid, u);
            setAllUsers(Array.from(userMap.values()));

            const fsProvList = provSnap.docs.map((d) => ({
              ...(d.data() as ProviderPublic),
              uid: d.id,
              createdAt: tsToIso(d.data().createdAt),
              updatedAt: tsToIso(d.data().updatedAt),
            }));
            const provMap = new Map<string, ProviderPublic>();
            for (const p of (srvOverview?.providers || INITIAL_PROVIDERS) as ProviderPublic[]) provMap.set(p.uid, p);
            for (const p of fsProvList) provMap.set(p.uid, p);
            const mergedProvs = Array.from(provMap.values());
            setAllProviders(mergedProvs);
            setProviders(mergedProvs.filter((p) => p.status === 'approved'));

            fsBookings = bkSnap.docs.map((d) => ({
              ...(d.data() as Booking),
              id: d.id,
              paymentMethod: (d.data().paymentMethod as PaymentMethod) || 'pay_after_service',
              paymentStatus: (d.data().paymentStatus as PaymentStatus) || 'Pay on Visit',
              createdAt: tsToIso(d.data().createdAt),
              updatedAt: tsToIso(d.data().updatedAt),
            }));

            const bkMap = new Map<string, Booking>();
            for (const b of fsBookings) bkMap.set(b.id, b);
            for (const b of (srvOverview?.bookings || []) as Booking[]) {
              const prev = bkMap.get(b.id);
              bkMap.set(b.id, prev ? { ...prev, ...b } : b);
            }
            setBookings(Array.from(bkMap.values()));
            if (Array.isArray(srvOverview?.notificationLogs)) {
              setNotificationLogs(srvOverview.notificationLogs);
            }
            return;
          } else {
            const bkSnap = await getDocs(
              query(
                collection(db, 'bookings'),
                where(currentUser.role === 'provider' ? 'providerId' : 'customerId', '==', currentUser.uid),
                limit(50)
              )
            );
            fsBookings = bkSnap.docs.map((d) => ({
              ...(d.data() as Booking),
              id: d.id,
              paymentMethod: (d.data().paymentMethod as PaymentMethod) || 'pay_after_service',
              paymentStatus: (d.data().paymentStatus as PaymentStatus) || 'Pay on Visit',
              createdAt: tsToIso(d.data().createdAt),
              updatedAt: tsToIso(d.data().updatedAt),
            }));
          }

          try {
            const fbResp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(currentUser.uid)}`);
            if (fbResp.ok) {
              const fbJson = await fbResp.json();
              const srvFallback: Booking[] = Array.isArray(fbJson.bookings) ? fbJson.bookings : [];
              const merged = new Map<string, Booking>();
              for (const b of fsBookings) merged.set(b.id, b);
              for (const b of srvFallback) {
                const prev = merged.get(b.id);
                merged.set(b.id, prev ? { ...prev, ...b } : b);
              }
              fsBookings = Array.from(merged.values());
            }
          } catch {
            // ignore
          }
          setBookings(fsBookings);
        } catch (err) {
          handleFirestoreError(err, 'list', 'bookings');
        }
      }
    },
    []
  );

  const refreshData = useCallback(async () => {
    await loadPublicData();
    await loadRoleScopedData(user, authMode, sessionToken);
  }, [loadPublicData, loadRoleScopedData, user, authMode, sessionToken]);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Real-time Socket.io connection
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    socketRef.current = socket;

    const subscribeUserRoom = () => {
      const u = activeUserRef.current;
      if (u?.uid) {
        socket.emit('subscribe:user', { uid: u.uid, role: u.role });
      }
    };

    const mergeBookingUpdate = (incoming: Booking) => {
      if (!incoming?.id) return;
      setBookings((prev) => {
        const existing = prev.find((b) => b.id === incoming.id);
        const merged = existing
          ? { ...existing, ...incoming, completionOtp: incoming.completionOtp || existing.completionOtp }
          : incoming;
        if (!existing) return [merged, ...prev];
        return prev.map((item) => (item.id === merged.id ? merged : item));
      });
    };

    socket.on('connect', subscribeUserRoom);
    socket.on('booking:created', mergeBookingUpdate);
    socket.on('booking:updated', mergeBookingUpdate);
    socket.on('booking:location', (loc: BookingLocationBroadcast) => {
      if (!loc?.bookingId) return;
      setBookings((prev) =>
        prev.map((b) =>
          b.id === loc.bookingId
            ? {
                ...b,
                providerLat: loc.providerLat,
                providerLng: loc.providerLng,
                providerLocationUpdatedAt: loc.updatedAt,
                distanceKm: loc.distanceKm,
                etaMinutes: loc.etaMinutes,
                trackingActive: true,
              }
            : b
        )
      );
    });
    socket.on('booking:location_stop', (payload: { bookingId?: string }) => {
      if (!payload?.bookingId) return;
      setBookings((prev) =>
        prev.map((b) => (b.id === payload.bookingId ? { ...b, trackingActive: false } : b))
      );
    });
    socket.on('notification:new', (notif: InAppNotification) => {
      if (notif?.id) {
        setInAppNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)]);
        pushToast('info', `${notif.title}: ${notif.message}`);
      }
    });
    socket.on('catalog:updated', () => {
      void loadPublicData();
    });
    socket.on('provider:updated', () => {
      void loadPublicData();
    });
    socket.on('review:created', (payload: { review?: Review; provider?: ProviderPublic }) => {
      if (payload?.review?.id) {
        const rev = payload.review;
        setReviews((prev) => (prev.some((r) => r.id === rev.id) ? prev : [rev, ...prev]));
      }
      if (payload?.provider?.uid) {
        const updatedProv = payload.provider;
        setProviders((prev) => prev.map((p) => (p.uid === updatedProv.uid ? updatedProv : p)));
        setAllProviders((prev) => prev.map((p) => (p.uid === updatedProv.uid ? updatedProv : p)));
      }
    });
    socket.on('emergency:alert', (payload: { emergency?: EmergencyRequest; distanceKm?: number }) => {
      if (payload?.emergency?.id) {
        const emg = payload.emergency;
        setLiveEmergencyAlerts((prev) => [emg, ...prev.filter((e) => e.id !== emg.id)]);
        playAlertChime();
        pushToast(
          'error',
          `EMERGENCY (${emg.emergencyCode}): ${emg.problemType} in ${emg.city} (~${payload.distanceKm ?? 3} km)`
        );
      }
    });
    socket.on('emergency:updated', (emg: EmergencyRequest) => {
      if (!emg?.id) return;
      setLiveEmergencyAlerts((prev) => {
        if (emg.status !== 'searching') {
          return prev.filter((item) => item.id !== emg.id);
        }
        return prev.some((item) => item.id === emg.id)
          ? prev.map((item) => (item.id === emg.id ? emg : item))
          : [emg, ...prev];
      });
    });
    socket.on('emergency:locked', (payload: { id?: string }) => {
      if (!payload?.id) return;
      setLiveEmergencyAlerts((prev) => prev.filter((item) => item.id !== payload.id));
    });
    socket.on('society:updated', () => {
      void refreshSocieties();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [loadPublicData, playAlertChime, pushToast, refreshSocieties]);

  useEffect(() => {
    if (user?.uid && socketRef.current?.connected) {
      socketRef.current.emit('subscribe:user', { uid: user.uid, role: user.role });
    }
  }, [user?.uid, user?.role]);

  useEffect(() => {
    const sock = socketRef.current;
    if (!sock) return;
    bookings
      .filter((b) => b.status === 'Accepted')
      .forEach((b) => sock.emit('subscribe:booking', b.id));
  }, [bookings]);

  // Restore persistent server JWT / httpOnly cookie session on page reload
  useEffect(() => {
    let cancelled = false;
    const restoreServerSession = async () => {
      let activeToken = readStoredToken(SC_ACCESS_TOKEN_KEY);
      const storedRefresh = readStoredToken(SC_REFRESH_TOKEN_KEY);

      try {
        const headers: Record<string, string> = {};
        if (activeToken) headers.Authorization = `Bearer ${activeToken}`;
        const sessResp = await fetch('/api/auth/session', {
          headers,
          credentials: 'include',
        });
        if (sessResp.ok) {
          const sessJson = await sessResp.json();
          if (sessJson?.authenticated && sessJson?.user?.uid) {
            activeToken = sessJson.token || activeToken;
            if (!cancelled && activeToken) {
              persistSessionTokens(activeToken, sessJson.refreshToken || storedRefresh || null);
              setAuthMode('server');
              setUser(sessJson.user);
              setProviderProfile(sessJson.providerProfile || null);
              await loadRoleScopedData(sessJson.user, 'server', activeToken);
              setAuthReady(true);
            }
            return;
          }
        }

        if (storedRefresh) {
          const refResp = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ refreshToken: storedRefresh }),
          });
          if (refResp.ok) {
            const refJson = await refResp.json();
            if (refJson.token && refJson.user?.uid && !cancelled) {
              persistSessionTokens(refJson.token, refJson.refreshToken || storedRefresh);
              setAuthMode('server');
              setUser(refJson.user);
              setProviderProfile(refJson.providerProfile || null);
              await loadRoleScopedData(refJson.user, 'server', refJson.token);
              setAuthReady(true);
              return;
            }
          }
        }

        if (!cancelled && (activeToken || storedRefresh)) {
          clearSessionTokens();
          setAuthMode(null);
        }
      } catch {
        // Offline or transient network error; do not destroy valid offline hint silently
      }
      if (!cancelled) {
        setAuthReady(true);
      }
    };

    void restoreServerSession();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Firebase Auth Gate (only applies when not using a persisted server session)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (activeAuthModeRef.current === 'server') {
        setAuthReady(true);
        return;
      }
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          const serverGoogleResp = await fetch('/api/auth/google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ idToken, city: selectedCity }),
          });
          if (serverGoogleResp.ok) {
            const json = await serverGoogleResp.json();
            persistSessionTokens(json.token, json.refreshToken || null);
            setAuthMode('server');
            setUser(json.user);
            setProviderProfile(json.providerProfile || null);
            await loadRoleScopedData(json.user, 'server', json.token);
            setAuthReady(true);
            return;
          }

          const userRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userRef);
          const isSuperAdminEmail = fbUser.email?.toLowerCase() === ADMIN_EMAIL && fbUser.emailVerified;
          if (snap.exists()) {
            const data = snap.data();
            const profile: UserProfile = {
              uid: fbUser.uid,
              role: isSuperAdminEmail ? 'admin' : (data.role || 'customer'),
              fullName: data.fullName || fbUser.displayName || 'Service Company User',
              phone: data.phone || '',
              email: data.email || fbUser.email || '',
              phoneVerified: Boolean(data.phoneVerified),
              houseNo: data.houseNo || 'Flat 101',
              area: data.area || 'Central Locality',
              city: data.city || 'Delhi',
              pincode: data.pincode || '110001',
              createdAt: tsToIso(data.createdAt),
              updatedAt: tsToIso(data.updatedAt),
            };
            setUser(profile);
            setAuthMode('firebase');
            await loadRoleScopedData(profile, 'firebase', null);
          }
        } catch (err) {
          console.error('Auth profile sync error:', err);
        }
      } else if (activeAuthModeRef.current === 'firebase') {
        setUser(null);
        setProviderProfile(null);
        setAuthMode(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadRoleScopedData, persistSessionTokens, selectedCity]);

  const loginWithGoogle = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    const fbUser = result.user;
    const idToken = await fbUser.getIdToken();

    // Unify Google sign-in with normalized server account store (prevents duplicate accounts)
    const googleResp = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ idToken, city: selectedCity }),
    });
    const googleJson = await googleResp.json();
    if (googleResp.ok && googleJson?.user && googleJson?.token) {
      persistSessionTokens(googleJson.token, googleJson.refreshToken || null);
      setAuthMode('server');
      setUser(googleJson.user);
      setProviderProfile(googleJson.providerProfile || null);
      await loadRoleScopedData(googleJson.user, 'server', googleJson.token);
      // Mirror profile lightly in Firestore without overriding server UID role
      setDoc(
        doc(db, 'users', fbUser.uid),
        {
          ...googleJson.user,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
      return googleJson.user as UserProfile;
    }

    const isSuperAdminEmail = fbUser.email?.toLowerCase() === ADMIN_EMAIL && fbUser.emailVerified;
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    let profile: UserProfile;
    if (snap.exists()) {
      const data = snap.data();
      profile = {
        uid: fbUser.uid,
        role: isSuperAdminEmail ? 'admin' : data.role,
        fullName: data.fullName,
        phone: data.phone,
        email: data.email,
        phoneVerified: Boolean(data.phoneVerified),
        houseNo: data.houseNo,
        area: data.area,
        city: data.city,
        pincode: data.pincode,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    } else {
      profile = {
        uid: fbUser.uid,
        role: isSuperAdminEmail ? 'admin' : 'customer',
        fullName: fbUser.displayName || 'Service Company User',
        phone: '',
        email: fbUser.email || '',
        phoneVerified: false,
        houseNo: 'House 1',
        area: 'Central Locality',
        city: selectedCity,
        pincode: '110001',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setUser(profile);
    setAuthMode('firebase');
    clearSessionTokens();
    await loadRoleScopedData(profile, 'firebase', null);
    return profile;
  }, [clearSessionTokens, loadRoleScopedData, persistSessionTokens, selectedCity]);

  const loginWithCredentials = useCallback(
    async (identifier: string, password: string) => {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ identifier, password }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Login failed');
      persistSessionTokens(json.token, json.refreshToken || null);
      setAuthMode('server');
      setUser(json.user);
      setProviderProfile(json.providerProfile || null);
      await loadRoleScopedData(json.user, 'server', json.token);
      return json.user as UserProfile;
    },
    [loadRoleScopedData, persistSessionTokens]
  );

  const loginWithOtp = useCallback(
    async (phone: string, code: string) => {
      const resp = await fetch('/api/auth/otp-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone, code, city: selectedCity }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'OTP login failed');
      persistSessionTokens(json.token, json.refreshToken || null);
      setAuthMode('server');
      setUser(json.user);
      setProviderProfile(json.providerProfile || null);
      await loadRoleScopedData(json.user, 'server', json.token);
      return json.user as UserProfile;
    },
    [loadRoleScopedData, persistSessionTokens, selectedCity]
  );

  const registerAccount = useCallback(
    async (payload: RegisterPayload) => {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const json = await resp.json();
      if (!resp.ok) {
        const err = new Error(json.error || 'Registration failed') as Error & { code?: string };
        err.code = json.code;
        throw err;
      }
      persistSessionTokens(json.token, json.refreshToken || null);
      setAuthMode('server');
      setUser(json.user);
      setProviderProfile(json.providerProfile || null);
      await loadPublicData();
      await loadRoleScopedData(json.user, 'server', json.token);
      return { user: json.user as UserProfile, providerProfile: json.providerProfile as ProviderPublic | undefined };
    },
    [loadPublicData, loadRoleScopedData, persistSessionTokens]
  );

  const linkPhoneWithOtp = useCallback(
    async (phone: string, code: string): Promise<UserProfile> => {
      const resp = await authorizedFetch('/api/auth/link-phone/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not link mobile number');
      setUser(json.user);
      return json.user as UserProfile;
    },
    [authorizedFetch]
  );

  const linkEmailAndPassword = useCallback(
    async (email: string, password?: string): Promise<UserProfile> => {
      const resp = await authorizedFetch('/api/auth/link-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not link email');
      if (json.token) {
        persistSessionTokens(json.token, json.refreshToken || undefined);
      }
      setUser(json.user);
      return json.user as UserProfile;
    },
    [authorizedFetch, persistSessionTokens]
  );

  const adminLogin = useCallback(
    async (email: string, password: string) => {
      const resp = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Admin login failed');
      persistSessionTokens(json.token, json.refreshToken || null);
      setAuthMode('server');
      setUser(json.user);
      setProviderProfile(null);
      await loadRoleScopedData(json.user, 'server', json.token);
      return json.user as UserProfile;
    },
    [loadRoleScopedData, persistSessionTokens]
  );

  const adminBootstrap = useCallback(
    async (email: string, password: string) => {
      const resp = await fetch('/api/auth/admin-bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Admin setup failed');
      persistSessionTokens(json.token, json.refreshToken || null);
      setAuthMode('server');
      setUser(json.user);
      setProviderProfile(null);
      await loadRoleScopedData(json.user, 'server', json.token);
      return json.user as UserProfile;
    },
    [loadRoleScopedData, persistSessionTokens]
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    clearSessionTokens();
    setAuthMode(null);
    setUser(null);
    setProviderProfile(null);
    setBookings([]);
    setAllUsers([]);
    setInAppNotifications([]);
    setAdminStats(null);
    navigate('/');
  }, [clearSessionTokens, navigate]);

  const uploadMediaFile = useCallback(async (file: File, scope: 'public' | 'kyc' | 'certificate' = 'public') => {
    const formData = new FormData();
    formData.append('file', file);
    const resp = await fetch(`/api/uploads?scope=${scope}`, {
      method: 'POST',
      body: formData,
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.error || 'Upload failed');
    return { url: json.url as string | undefined, dataUrl: json.dataUrl as string | undefined };
  }, []);

  const markNotificationRead = useCallback(
    async (id: string) => {
      setInAppNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      if (authMode === 'server' && sessionToken) {
        await authorizedFetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }).catch(() => {});
      }
    },
    [authMode, authorizedFetch, sessionToken]
  );

  const createBooking = useCallback(
    async (input: CreateBookingInput) => {
      if (!user) throw new Error('Please sign in to confirm your booking.');

      const provider =
        allProviders.find((p) => p.uid === input.providerId) ||
        providers.find((p) => p.uid === input.providerId);
      if (!provider) throw new Error('Selected provider was not found.');

      const paymentMethod: PaymentMethod = input.paymentMethod || 'pay_after_service';
      const paymentStatus: PaymentStatus =
        input.paymentStatus ||
        (paymentMethod !== 'pay_after_service' && input.paymentRef ? 'Paid' : 'Pay on Visit');

      if (authMode === 'firebase') {
        const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const bookingCode = generateBookingCode();
        const safePhone = normalizeIndianPhone(input.customerPhone || user.phone || '9826000000');

        const fbResp = await fetch('/api/store/firebase-bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: bookingId,
            bookingCode,
            customerId: user.uid,
            customerName: sanitizeText(input.customerName || user.fullName || 'Customer', 100),
            customerPhone: safePhone,
            providerId: provider.uid,
            providerName: provider.fullName,
            providerPhone: normalizeIndianPhone(provider.whatsappPhone),
            serviceId: input.serviceId,
            serviceTitle: sanitizeText(input.serviceTitle, 120),
            packageName: input.packageName ? sanitizeText(input.packageName, 120) : undefined,
            categoryId: input.categoryId,
            price: Number(input.price),
            date: input.date,
            timeSlot: input.timeSlot,
            state: input.state || selectedLocation.state,
            city: input.city || selectedCity,
            pincode: input.pincode,
            address: sanitizeText(input.address, 300),
            area: sanitizeText(input.area, 80),
            buildingName: input.buildingName,
            street: input.street,
            landmark: input.landmark,
            addressType: input.addressType,
            instructions: input.instructions,
            customerLat: input.customerLat ?? selectedLocation.lat,
            customerLng: input.customerLng ?? selectedLocation.lng,
            notes: sanitizeText(input.notes, 500),
            paymentMethod,
            paymentStatus,
            paymentRef: input.paymentRef,
            paidAt: input.paidAt,
          }),
        });
        const fbJson = await fbResp.json();
        if (!fbResp.ok) throw new Error(fbJson.error || 'Could not save booking');
        const createdBk = fbJson.booking as Booking;
        setBookings((prev) => (prev.some((b) => b.id === createdBk.id) ? prev : [createdBk, ...prev]));
        if (fbJson.notification) setNotificationLogs((prev) => [fbJson.notification, ...prev]);
        return {
          booking: createdBk,
          notification: fbJson.notification as NotificationDispatchRecord | undefined,
        };
      }

      const resp = await authorizedFetch('/api/store/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...input,
          city: input.city || selectedCity,
          providerName: provider.fullName,
          providerPhone: normalizeIndianPhone(provider.whatsappPhone),
          paymentMethod: input.paymentMethod || 'pay_after_service',
          paymentStatus,
          estimateData: input.estimateData,
          estimatePhotos: input.estimatePhotos,
          societyId: input.societyId ?? user.societyId,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not create booking');
      const createdBk = json.booking as Booking;
      setBookings((prev) => (prev.some((b) => b.id === createdBk.id) ? prev : [createdBk, ...prev]));
      if (json.notification) setNotificationLogs((prev) => [json.notification, ...prev]);
      return { booking: createdBk, notification: json.notification as NotificationDispatchRecord | undefined };
    },
    [allProviders, authMode, authorizedFetch, providers, selectedCity, selectedLocation.lat, selectedLocation.lng, selectedLocation.state, user]
  );

  const updateBookingStatus = useCallback(
    async (bookingId: string, status: BookingStatus, otp?: string) => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const idToken = user.role === 'admin' ? await auth.currentUser?.getIdToken().catch(() => null) : null;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/status`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ actorUid: user.uid, status, otp }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Failed to update booking status');
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? (json.booking as Booking) : b)));
        if (json.notification) setNotificationLogs((prev) => [json.notification, ...prev]);
        return;
      }

      const resp = await authorizedFetch(`/api/store/bookings/${encodeURIComponent(bookingId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, otp }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to update booking');
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? json.booking : b)));
      if (json.notification) setNotificationLogs((prev) => [json.notification, ...prev]);
    },
    [authMode, authorizedFetch, user]
  );

  const rescheduleBooking = useCallback(
    async (bookingId: string, date: string, timeSlot: string): Promise<Booking> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/reschedule`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid, date, timeSlot }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Could not reschedule booking');
        const updated = json.booking as Booking;
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updated } : b)));
        return updated;
      }

      const resp = await authorizedFetch(`/api/store/bookings/${encodeURIComponent(bookingId)}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, timeSlot }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not reschedule booking');
      const updated = json.booking as Booking;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updated } : b)));
      return updated;
    },
    [authMode, authorizedFetch, user]
  );

  const updateBookingStage = useCallback(
    async (bookingId: string, stage: BookingStage): Promise<Booking> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/stage`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid, stage }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Could not advance booking stage');
        const updated = json.booking as Booking;
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updated } : b)));
        return updated;
      }

      const resp = await authorizedFetch(`/api/store/bookings/${encodeURIComponent(bookingId)}/stage`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not advance booking stage');
      const updated = json.booking as Booking;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updated } : b)));
      return updated;
    },
    [authMode, authorizedFetch, user]
  );

  const completeBookingWithOtp = useCallback(
    async (bookingId: string, otp: string, professionalVerificationDemo = false): Promise<Booking> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/complete-with-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid, otp, professionalVerificationDemo }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'OTP verification failed');
        const updatedBooking = json.booking as Booking;
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updatedBooking } : b)));
        return updatedBooking;
      }

      const resp = await authorizedFetch(`/api/store/bookings/${encodeURIComponent(bookingId)}/complete-with-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp, professionalVerificationDemo }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'OTP verification failed');
      const updatedBooking = json.booking as Booking;
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...updatedBooking } : b)));
      return updatedBooking;
    },
    [authMode, authorizedFetch, user]
  );

  const markBookingPaid = useCallback(
    async (
      bookingId: string,
      payment: { paymentMethod: PaymentMethod; paymentRef: string; paidAt: string }
    ): Promise<Booking> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/payment`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid, ...payment }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Failed to update payment status');
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? (json.booking as Booking) : b)));
        return json.booking as Booking;
      }

      const resp = await authorizedFetch(`/api/store/bookings/${encodeURIComponent(bookingId)}/payment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payment),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to record payment');
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? (json.booking as Booking) : b)));
      return json.booking as Booking;
    },
    [authMode, authorizedFetch, user]
  );

  const submitReview = useCallback(
    async (bookingId: string, rating: number, comment: string) => {
      if (!user) throw new Error('Authentication required');
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) throw new Error('Booking not found');

      if (authMode === 'firebase') {
        const provider = allProviders.find((p) => p.uid === target.providerId);
        const nextStats = computeUpdatedRating(provider?.ratingAvg || 0, provider?.reviewCount || 0, rating);
        const newReview: Review = {
          id: bookingId,
          bookingId,
          providerId: target.providerId,
          customerId: user.uid,
          customerName: `${user.fullName} · ${target.area}`,
          rating,
          comment: sanitizeText(comment, 600),
          createdAt: new Date().toISOString(),
        };
        setReviews((prev) => [newReview, ...prev]);
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, reviewed: true } : b)));
        setProviders((prev) => prev.map((p) => (p.uid === target.providerId ? { ...p, ...nextStats } : p)));
        return;
      }

      const resp = await authorizedFetch('/api/store/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, rating, comment }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not submit review');
      setReviews((prev) => [json.review, ...prev]);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, reviewed: true } : b)));
      if (json.provider) {
        setProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
        setAllProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
      }
    },
    [allProviders, authMode, authorizedFetch, bookings, user]
  );

  const updateUserProfile = useCallback(
    async (
      updates: Partial<
        Pick<
          UserProfile,
          'fullName' | 'houseNo' | 'buildingName' | 'street' | 'area' | 'landmark' | 'state' | 'city' | 'pincode' | 'lat' | 'lng' | 'phone'
        >
      >
    ) => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        await updateDoc(doc(db, 'users', user.uid), { ...updates, updatedAt: serverTimestamp() }).catch(() => {});
        setUser((prev) => (prev ? { ...prev, ...updates, updatedAt: new Date().toISOString() } : prev));
        return;
      }

      const resp = await authorizedFetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Profile update failed');
      setUser(json.user);
    },
    [authMode, authorizedFetch, user]
  );

  const addSavedAddress = useCallback(
    async (addr: Omit<SavedAddress, 'id' | 'createdAt' | 'updatedAt'>): Promise<SavedAddress> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const now = new Date().toISOString();
        const created: SavedAddress = {
          ...addr,
          id: `addr_${Date.now()}`,
          createdAt: now,
          updatedAt: now,
        };
        const current = Array.isArray(user.savedAddresses) ? [...user.savedAddresses] : [];
        const makeDef = addr.isDefault || current.length === 0;
        const nextList = [created, ...current.map((a) => (makeDef ? { ...a, isDefault: false } : a))];
        await updateDoc(doc(db, 'users', user.uid), {
          savedAddresses: nextList,
          ...(makeDef
            ? {
                houseNo: created.houseNo,
                area: created.area,
                state: created.state,
                city: created.city,
                pincode: created.pincode,
                lat: created.lat,
                lng: created.lng,
              }
            : {}),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setUser((prev) =>
          prev ? { ...prev, savedAddresses: nextList, updatedAt: now } : prev
        );
        return created;
      }

      const resp = await authorizedFetch('/api/user/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addr),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not save address');
      if (json.user) setUser(json.user);
      return json.address as SavedAddress;
    },
    [authMode, authorizedFetch, user]
  );

  const updateSavedAddress = useCallback(
    async (id: string, updates: Partial<SavedAddress>): Promise<SavedAddress> => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const now = new Date().toISOString();
        const current = Array.isArray(user.savedAddresses) ? [...user.savedAddresses] : [];
        let updatedItem: SavedAddress | undefined;
        const nextList = current.map((a) => {
          if (a.id === id) {
            updatedItem = { ...a, ...updates, updatedAt: now };
            return updatedItem;
          }
          return updates.isDefault ? { ...a, isDefault: false } : a;
        });
        if (!updatedItem) throw new Error('Address not found');
        await updateDoc(doc(db, 'users', user.uid), {
          savedAddresses: nextList,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setUser((prev) => (prev ? { ...prev, savedAddresses: nextList, updatedAt: now } : prev));
        return updatedItem;
      }

      const resp = await authorizedFetch(`/api/user/addresses/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update address');
      if (json.user) setUser(json.user);
      return json.address as SavedAddress;
    },
    [authMode, authorizedFetch, user]
  );

  const deleteSavedAddress = useCallback(
    async (id: string) => {
      if (!user) throw new Error('Authentication required');
      if (authMode === 'firebase') {
        const current = Array.isArray(user.savedAddresses) ? user.savedAddresses : [];
        const nextList = current.filter((a) => a.id !== id);
        if (nextList.length > 0 && !nextList.some((a) => a.isDefault)) {
          nextList[0] = { ...nextList[0], isDefault: true };
        }
        await updateDoc(doc(db, 'users', user.uid), {
          savedAddresses: nextList,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        setUser((prev) => (prev ? { ...prev, savedAddresses: nextList } : prev));
        return;
      }

      const resp = await authorizedFetch(`/api/user/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not delete address');
      if (json.user) setUser(json.user);
    },
    [authMode, authorizedFetch, user]
  );

  const shareBookingLocation = useCallback(
    async (bookingId: string, lat: number, lng: number): Promise<BookingLocationBroadcast> => {
      if (!user) throw new Error('Authentication required');
      socketRef.current?.emit('provider:location_update', {
        bookingId,
        providerId: user.uid,
        lat,
        lng,
      });
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/location`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid, lat, lng }),
        });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.error || 'Could not update live location');
        if (json.booking) {
          setBookings((prev) => prev.map((b) => (b.id === bookingId ? (json.booking as Booking) : b)));
        }
        return json.tracking as BookingLocationBroadcast;
      }

      const resp = await authorizedFetch(`/api/bookings/${encodeURIComponent(bookingId)}/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not share live location');
      if (json.booking) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? (json.booking as Booking) : b)));
      }
      return json.tracking as BookingLocationBroadcast;
    },
    [authMode, authorizedFetch, user]
  );

  const stopBookingLocation = useCallback(
    async (bookingId: string) => {
      if (!user) return;
      if (authMode === 'firebase') {
        const resp = await fetch(`/api/store/firebase-bookings/${encodeURIComponent(bookingId)}/location/stop`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ actorUid: user.uid }),
        });
        if (resp.ok) {
          setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, trackingActive: false } : b)));
        }
        return;
      }

      const resp = await authorizedFetch(`/api/bookings/${encodeURIComponent(bookingId)}/location/stop`, {
        method: 'POST',
      });
      if (resp.ok) {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, trackingActive: false } : b)));
      }
    },
    [authMode, authorizedFetch, user]
  );

  const joinAreaWaitlist = useCallback(
    async (payload: { state: string; city: string; pincode?: string; contact: string; categorySlug?: string }) => {
      const resp = await fetch('/api/location-waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not submit waitlist request');
    },
    []
  );

  const updateOwnProviderProfile = useCallback(
    async (updates: Partial<ProviderPublic>) => {
      if (!user) throw new Error('Authentication required');
      const resp = await authorizedFetch('/api/store/providers/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Provider update failed');
      setProviderProfile(json.provider);
      setAllProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
      setProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
    },
    [authorizedFetch, user]
  );

  const providerUpdateSchedule = useCallback(
    async (schedule: { workingDays: string[]; workingHours: string; holidays: string[]; availability?: 'Today' | 'Tomorrow' }) => {
      const resp = await authorizedFetch('/api/provider/schedule', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(schedule),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Schedule update failed');
      setProviderProfile(json.provider);
      setAllProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
      setProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
    },
    [authorizedFetch]
  );

  const providerAddService = useCallback(
    async (svc: { categoryId: string; title: string; description: string; price: number; durationMins: number; imageUrl?: string }) => {
      const resp = await authorizedFetch('/api/provider/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(svc),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not add service');
      setProviderProfile(json.provider);
      await loadPublicData();
      return json.service as ProviderCustomService;
    },
    [authorizedFetch, loadPublicData]
  );

  const providerUpdateService = useCallback(
    async (serviceId: string, updates: Partial<ProviderCustomService>) => {
      const resp = await authorizedFetch(`/api/provider/services/${encodeURIComponent(serviceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update service');
      setProviderProfile(json.provider);
      await loadPublicData();
    },
    [authorizedFetch, loadPublicData]
  );

  const providerDeleteService = useCallback(
    async (serviceId: string) => {
      const resp = await authorizedFetch(`/api/provider/services/${encodeURIComponent(serviceId)}`, {
        method: 'DELETE',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not delete service');
      setProviderProfile(json.provider);
      await loadPublicData();
    },
    [authorizedFetch, loadPublicData]
  );

  // Admin headers helper supporting both JWT and Firebase Admin
  const getAdminHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (authMode === 'firebase') {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      return idToken ? { Authorization: `Bearer ${idToken}` } : {};
    }
    return sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {};
  }, [authMode, sessionToken]);

  const setUserSociety = useCallback(
    async (societyId: string | null, joinCode?: string) => {
      const resp = await authorizedFetch('/api/users/me/society', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ societyId: societyId || '', joinCode }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update your society');
      if (json.user) setUser(json.user);
      await refreshSocieties();
    },
    [authorizedFetch, refreshSocieties]
  );

  const recommendProviderToSociety = useCallback(
    async (providerId: string) => {
      const resp = await authorizedFetch(`/api/providers/${encodeURIComponent(providerId)}/recommend`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not recommend professional');
      if (user?.societyId) {
        const statResp = await fetch(`/api/societies/${encodeURIComponent(user.societyId)}/providers`);
        if (statResp.ok) {
          const statJson = await statResp.json();
          if (statJson?.statsByProvider) setSocietyStatsByProvider(statJson.statsByProvider);
        }
      }
    },
    [authorizedFetch, user?.societyId]
  );

  const toggleWhatsappOptIn = useCallback(
    async (optIn: boolean) => {
      const resp = await authorizedFetch('/api/user/whatsapp-optin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ whatsappOptIn: optIn }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update WhatsApp preference');
      if (json.user) setUser(json.user);
    },
    [authorizedFetch]
  );

  const toggleEmergencyAvailability = useCallback(
    async (available: boolean) => {
      const resp = await authorizedFetch('/api/provider/emergency-toggle', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ availableForEmergency: available }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update emergency availability');
      if (json.provider) {
        setProviderProfile(json.provider);
        setAllProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
        setProviders((prev) => prev.map((p) => (p.uid === json.provider.uid ? json.provider : p)));
      }
    },
    [authorizedFetch]
  );

  const adminFetchProviderDocuments = useCallback(
    async (uid: string): Promise<ProviderDocumentsDecrypted> => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/providers/${encodeURIComponent(uid)}/documents`, { headers });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not retrieve verification documents');
      return json as ProviderDocumentsDecrypted;
    },
    [getAdminHeaders]
  );

  const adminReviewApplication = useCallback(
    async (uid: string, action: 'approve' | 'reject' | 'request_info', note?: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/providers/${encodeURIComponent(uid)}/application`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Application review failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminUpdateProviderStatus = useCallback(
    async (uid: string, status: ProviderApprovalStatus) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/store/providers/${encodeURIComponent(uid)}/status`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to update provider status');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminDeleteProvider = useCallback(
    async (uid: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/providers/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
        headers,
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to delete provider');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminToggleUserBlocked = useCallback(
    async (uid: string, blocked: boolean) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/users/${encodeURIComponent(uid)}/block`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocked }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update user status');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminManageBooking = useCallback(
    async (bookingId: string, action: 'approve' | 'cancel' | 'reassign' | 'complete', providerId?: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, providerId }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Booking admin update failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminDeleteReview = useCallback(
    async (reviewId: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'DELETE',
        headers,
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not delete review');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminUpdateSettings = useCallback(
    async (settings: Partial<PlatformSettings>) => {
      const headers = await getAdminHeaders();
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not update settings');
      setPlatformSettings(json.settings);
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminDeleteDemoData = useCallback(async () => {
    const headers = await getAdminHeaders();
    const resp = await fetch('/api/admin/demo-data', {
      method: 'DELETE',
      headers,
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.error || 'Could not delete demo data');
    await refreshData();
    return {
      deletedProviders: Number(json.deletedProviders || 0),
      deletedBookings: Number(json.deletedBookings || 0),
      deletedReviews: Number(json.deletedReviews || 0),
    };
  }, [getAdminHeaders, refreshData]);

  const adminReseedDemoData = useCallback(async () => {
    const headers = await getAdminHeaders();
    const resp = await fetch('/api/admin/demo-data/reseed', {
      method: 'POST',
      headers,
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.error || 'Could not restore demo data');
    await refreshData();
    return {
      addedProviders: Number(json.addedProviders || 0),
      addedReviews: Number(json.addedReviews || 0),
    };
  }, [getAdminHeaders, refreshData]);

  const adminReviewProviderService = useCallback(
    async (providerUid: string, serviceId: string, approvalStatus: 'approved' | 'rejected') => {
      const headers = await getAdminHeaders();
      const resp = await fetch(
        `/api/admin/provider-services/${encodeURIComponent(providerUid)}/${encodeURIComponent(serviceId)}`,
        {
          method: 'PATCH',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalStatus }),
        }
      );
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not review provider service');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminUpsertCategory = useCallback(
    async (cat: Partial<Category> & { nameEn: string }) => {
      const headers = await getAdminHeaders();
      const resp = await fetch('/api/store/categories', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(cat),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Category save failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminDeleteCategory = useCallback(
    async (id: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/store/categories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
      if (!resp.ok) throw new Error('Category delete failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminUpsertService = useCallback(
    async (svc: Partial<ServiceItem> & { titleEn: string; categoryId: string }) => {
      const headers = await getAdminHeaders();
      const resp = await fetch('/api/store/services', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(svc),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Service save failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const adminDeleteService = useCallback(
    async (id: string) => {
      const headers = await getAdminHeaders();
      const resp = await fetch(`/api/store/services/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
      if (!resp.ok) throw new Error('Service delete failed');
      await refreshData();
    },
    [getAdminHeaders, refreshData]
  );

  const seedFirestoreCatalog = useCallback(async () => {
    if (!user || user.role !== 'admin' || authMode !== 'firebase') {
      throw new Error('Sign in with your Google Super Admin account to seed Firestore directly.');
    }
    const batch = writeBatch(db);
    for (const cat of INITIAL_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const svc of INITIAL_SERVICES) {
      batch.set(doc(db, 'services', svc.id), {
        ...svc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const prov of INITIAL_PROVIDERS) {
      batch.set(doc(db, 'providers_public', prov.uid), {
        ...prov,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      await loadPublicData();
    } catch (err) {
      handleFirestoreError(err, 'write', 'seed_catalog_batch');
    }
  }, [authMode, loadPublicData, user]);

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      theme,
      toggleTheme,
      route,
      navigate,
      loading,
      authReady,
      authMode,
      user,
      providerProfile,
      categories,
      services,
      providers,
      allProviders,
      allUsers,
      bookings,
      reviews,
      inAppNotifications,
      notificationLogs,
      adminStats,
      adminActivityLogs,
      platformSettings,
      societies,
      societyStatsByProvider,
      liveEmergencyAlerts,
      toasts,
      pushToast,
      dismissToast,
      selectedCity,
      setSelectedCity,
      selectedLocation,
      setSelectedLocation,
      cityModalOpen,
      setCityModalOpen: handleSetCityModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      loginWithCredentials,
      loginWithOtp,
      registerAccount,
      linkPhoneWithOtp,
      linkEmailAndPassword,
      adminLogin,
      adminBootstrap,
      logout,
      refreshData,
      authorizedFetch,
      getAdminHeaders,
      uploadMediaFile,
      markNotificationRead,
      refreshSocieties,
      setUserSociety,
      recommendProviderToSociety,
      toggleWhatsappOptIn,
      toggleEmergencyAvailability,
      createBooking,
      updateBookingStatus,
      rescheduleBooking,
      updateBookingStage,
      completeBookingWithOtp,
      markBookingPaid,
      submitReview,
      updateUserProfile,
      addSavedAddress,
      updateSavedAddress,
      deleteSavedAddress,
      shareBookingLocation,
      stopBookingLocation,
      joinAreaWaitlist,
      updateOwnProviderProfile,
      providerUpdateSchedule,
      providerAddService,
      providerUpdateService,
      providerDeleteService,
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
    }),
    [
      language,
      setLanguage,
      t,
      theme,
      toggleTheme,
      route,
      navigate,
      loading,
      authReady,
      authMode,
      user,
      providerProfile,
      categories,
      services,
      providers,
      allProviders,
      allUsers,
      bookings,
      reviews,
      inAppNotifications,
      notificationLogs,
      adminStats,
      adminActivityLogs,
      platformSettings,
      societies,
      societyStatsByProvider,
      liveEmergencyAlerts,
      toasts,
      pushToast,
      dismissToast,
      selectedCity,
      setSelectedCity,
      selectedLocation,
      setSelectedLocation,
      cityModalOpen,
      handleSetCityModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      loginWithGoogle,
      loginWithCredentials,
      loginWithOtp,
      registerAccount,
      linkPhoneWithOtp,
      linkEmailAndPassword,
      adminLogin,
      adminBootstrap,
      logout,
      refreshData,
      authorizedFetch,
      getAdminHeaders,
      uploadMediaFile,
      markNotificationRead,
      refreshSocieties,
      setUserSociety,
      recommendProviderToSociety,
      toggleWhatsappOptIn,
      toggleEmergencyAvailability,
      createBooking,
      updateBookingStatus,
      rescheduleBooking,
      updateBookingStage,
      completeBookingWithOtp,
      markBookingPaid,
      submitReview,
      updateUserProfile,
      addSavedAddress,
      updateSavedAddress,
      deleteSavedAddress,
      shareBookingLocation,
      stopBookingLocation,
      joinAreaWaitlist,
      updateOwnProviderProfile,
      providerUpdateSchedule,
      providerAddService,
      providerUpdateService,
      providerDeleteService,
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
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
