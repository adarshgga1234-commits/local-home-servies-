import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import {
  INDIAN_CITIES,
  getCitiesByState,
  getDefaultSamplePincodeForCity,
  getCityCoordinates,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from './src/data/indianCities.ts';
import {
  INITIAL_CATEGORIES,
  INITIAL_PROVIDERS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
  TIME_SLOTS,
} from './src/data/seedCatalog.ts';
import type {
  AddressType,
  AdminActivityLog,
  AreaWaitlistEntry,
  Booking,
  BookingStage,
  BookingStatus,
  BusinessProviderType,
  Category,
  InAppNotification,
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
  ServiceGroup,
  ServiceItem,
  UserProfile,
} from './src/types.ts';
import {
  createDefaultExtendedStores,
  registerExtendedFeatureRoutes,
  seedExtendedFeatureDemoData,
  type ExtendedFeatureStores,
} from './serverFeatureRoutes.ts';
import {
  calculateHaversineKm,
  estimateEtaMinutes,
  isValidIndianPincode,
  validateAddressFields,
  type GeoSearchSuggestion,
  type PincodeLookupResult,
  type ReverseGeocodeResult,
} from './src/utils/location.ts';
import {
  canCustomerCancelBooking,
  filterProviders,
  generateServiceOtp,
  getLocalDateString,
  isValidAadhaarLast4,
  maskAadhaarLast4,
  verifyServiceOtpMatch,
  type ProviderSortOption,
} from './src/utils/validation.ts';

dotenv.config();

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'citycare-store.json');
const PRIVATE_DOCS_FILE = path.join(DATA_DIR, 'private-docs.json');
const SECRETS_FILE = path.join(DATA_DIR, '.jwt-secrets.json');
const PUBLIC_UPLOAD_DIR = path.join(DATA_DIR, 'uploads', 'public');
fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });

function loadOrCreateJwtSecrets(): { jwtSecret: string; jwtRefreshSecret: string } {
  const envJwt = process.env.JWT_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  const envRefresh = process.env.JWT_REFRESH_SECRET?.trim();
  if (envJwt && envRefresh) {
    return { jwtSecret: envJwt, jwtRefreshSecret: envRefresh };
  }
  try {
    if (fs.existsSync(SECRETS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8')) as {
        jwtSecret?: string;
        jwtRefreshSecret?: string;
      };
      if (parsed.jwtSecret && parsed.jwtRefreshSecret) {
        return {
          jwtSecret: envJwt || parsed.jwtSecret,
          jwtRefreshSecret: envRefresh || parsed.jwtRefreshSecret,
        };
      }
    }
  } catch {
    // regenerate below if corrupted
  }
  const generated = {
    jwtSecret: envJwt || crypto.randomBytes(32).toString('hex'),
    jwtRefreshSecret: envRefresh || crypto.randomBytes(32).toString('hex'),
  };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SECRETS_FILE, JSON.stringify(generated, null, 2), 'utf8');
  } catch {
    // non-fatal
  }
  return generated;
}

const RUNTIME_SECRETS = loadOrCreateJwtSecrets();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = RUNTIME_SECRETS.jwtSecret;
const JWT_REFRESH_SECRET = RUNTIME_SECRETS.jwtRefreshSecret;
const DOC_KEY_RAW = process.env.DOC_ENCRYPTION_KEY?.trim() || JWT_SECRET;
const DOC_KEY = crypto.createHash('sha256').update(DOC_KEY_RAW).digest();
const ADMIN_EMAIL_ENV = (process.env.ADMIN_EMAIL || 'adarshgga1234@gmail.com').trim().toLowerCase();
const CATALOG_SEED_VERSION = 4;

interface StoredAccount {
  user: UserProfile;
  passwordHash: string;
  passwordSalt?: string;
  passwordAlgo?: 'bcrypt' | 'scrypt';
  googleUid?: string;
  idProofType?: string;
  idProofRef?: string;
}

interface EncryptedVerificationDocs {
  uid: string;
  idProofType: 'Aadhaar';
  aadhaarLast4: string;
  maskedAadhaar: string;
  consentAccepted: boolean;
  consentTimestamp: string;
  submittedAt: string;
  encryptedPayload: string; // AES-256-GCM JSON of { aadhaarFrontImage, aadhaarBackImage, selfieImage }
}

interface OtpChallenge {
  phone: string;
  codeHash: string;
  expiresAt: number;
  verified: boolean;
}

interface PasswordResetChallenge {
  email: string;
  codeHash: string;
  expiresAt: number;
}

interface AdminCredentialStore {
  email: string;
  passwordHash: string;
  passwordSalt?: string;
  passwordAlgo?: 'bcrypt' | 'scrypt';
}

let firebaseWebApiKey = '';
try {
  const fbCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(fbCfgPath)) {
    const fbCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { apiKey?: string };
    firebaseWebApiKey = fbCfg.apiKey || '';
  }
} catch {
  firebaseWebApiKey = '';
}

const accountsByEmail = new Map<string, StoredAccount>();
const accountsByPhone = new Map<string, StoredAccount>();
const accountsByUid = new Map<string, StoredAccount>();
const knownGoogleEmails = new Set<string>();
const otpChallenges = new Map<string, OtpChallenge>();
const passwordResetChallenges = new Map<string, PasswordResetChallenge>();
const privateDocsStore = new Map<string, EncryptedVerificationDocs>();
let claimedAdmin: AdminCredentialStore | null = null;
let catalogSeedVersion = 0;

const categoriesStore: Category[] = [...INITIAL_CATEGORIES];
const servicesStore: ServiceItem[] = [...INITIAL_SERVICES];
const providersStore: ProviderPublic[] = [...INITIAL_PROVIDERS];
const bookingsStore: Booking[] = [];
const reviewsStore: Review[] = [...INITIAL_REVIEWS];
const notificationsStore: InAppNotification[] = [];
const adminActivityLogs: AdminActivityLog[] = [];
const ENV_DEMO_MODE = process.env.DEMO_MODE
  ? process.env.DEMO_MODE.trim().toLowerCase() !== 'false'
  : true;
const platformSettings: PlatformSettings = {
  requireServiceApproval: false,
  demoMode: ENV_DEMO_MODE,
};
const notificationLogs: NotificationDispatchRecord[] = [];
const areaWaitlistStore: AreaWaitlistEntry[] = [];
const contactMessages: Array<{ id: string; name: string; phone: string; email: string; message: string; createdAt: string }> = [];
const extendedStores: ExtendedFeatureStores = createDefaultExtendedStores(categoriesStore);

interface PersistedSnapshot {
  catalogSeedVersion?: number;
  accounts: StoredAccount[];
  knownGoogleEmails: string[];
  claimedAdmin: AdminCredentialStore | null;
  categories?: Category[];
  services?: ServiceItem[];
  providers?: ProviderPublic[];
  bookings?: Booking[];
  reviews?: Review[];
  notifications?: InAppNotification[];
  adminActivityLogs?: AdminActivityLog[];
  platformSettings?: PlatformSettings;
  areaWaitlist?: AreaWaitlistEntry[];
  extended?: Partial<ExtendedFeatureStores>;
}

function encryptSensitiveJson(data: Record<string, string>): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', DOC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptSensitiveJson(payload: string): Record<string, string> | null {
  try {
    const parts = payload.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, cipherB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(cipherB64, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', DOC_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as Record<string, string>;
  } catch {
    return null;
  }
}

function hashPassword(password: string): { hash: string; algo: 'bcrypt' } {
  const hash = bcrypt.hashSync(password, 10);
  return { hash, algo: 'bcrypt' };
}

function verifyPassword(password: string, hash: string, salt?: string, algo?: 'bcrypt' | 'scrypt'): boolean {
  if (algo === 'scrypt' || (salt && !hash.startsWith('$2'))) {
    if (!salt) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const target = Buffer.from(hash, 'hex');
    if (derived.length !== target.length) return false;
    return crypto.timingSafeEqual(derived, target);
  }
  return bcrypt.compareSync(password, hash);
}

function sanitizeStr(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizePhone(val: unknown): string {
  if (typeof val !== 'string') return '';
  const digits = val.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function sanitizeImageRef(val: unknown, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/public/')) {
    return trimmed.slice(0, 300);
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed) && trimmed.length <= 2_800_000) {
    return trimmed;
  }
  return fallback;
}

function seedDemoDirectoryIfNeeded(): void {
  const demoCustPass = process.env.DEMO_USER_PASSWORD?.trim() || 'Customer@123';
  const demoProPass = process.env.DEMO_USER_PASSWORD?.trim() || 'Provider@123';
  const now = new Date().toISOString();

  const demoCustomers: Array<Omit<UserProfile, 'role' | 'createdAt' | 'updatedAt'>> = [
    { uid: 'cust-demo-1', fullName: 'Rohan Mehta', phone: '9826010001', email: 'customer1@servicecompany.in', phoneVerified: true, houseNo: 'B-204', area: 'Connaught Place', city: 'Delhi', pincode: '110001' },
    { uid: 'cust-demo-2', fullName: 'Neha Kulkarni', phone: '9826010002', email: 'customer2@servicecompany.in', phoneVerified: true, houseNo: '14 Palm Grove', area: 'Bandra West', city: 'Mumbai', pincode: '400050' },
    { uid: 'cust-demo-3', fullName: 'Ankit Tiwari', phone: '9826010003', email: 'customer3@servicecompany.in', phoneVerified: true, houseNo: '302 Maple Heights', area: 'Indiranagar', city: 'Bengaluru', pincode: '560038' },
    { uid: 'cust-demo-4', fullName: 'Shruti Jain', phone: '9826010004', email: 'customer4@servicecompany.in', phoneVerified: true, houseNo: '48 Silver Enclave', area: 'Vijay Nagar', city: 'Indore', pincode: '452010' },
    { uid: 'cust-demo-5', fullName: 'Siddharth Rao', phone: '9826010005', email: 'customer5@servicecompany.in', phoneVerified: true, houseNo: '12 Ivy Terrace', area: 'Sector 18', city: 'Pune', pincode: '411001' },
  ];

  for (const c of demoCustomers) {
    if (!accountsByEmail.has(c.email)) {
      const { hash } = hashPassword(demoCustPass);
      const user: UserProfile = { ...c, role: 'customer', createdAt: now, updatedAt: now };
      const stored: StoredAccount = { user, passwordHash: hash, passwordAlgo: 'bcrypt' };
      accountsByEmail.set(user.email, stored);
      accountsByPhone.set(user.phone, stored);
      accountsByUid.set(user.uid, stored);
    }
  }

  const demoProviders: Array<{
    uid: string;
    fullName: string;
    phone: string;
    email: string;
    city: string;
    area: string;
    pincode: string;
    aadhaarLast4: string;
  }> = [
    { uid: 'pro-rajesh-plumber', fullName: 'Rajesh Sharma', phone: '9826011223', email: 'pro.rajesh@servicecompany.in', city: 'Delhi', area: 'Connaught Place', pincode: '110001', aadhaarLast4: '7391' },
    { uid: 'pro-karan-salon', fullName: 'Karan Rajput', phone: '9826100500', email: 'pro.karan@servicecompany.in', city: 'Delhi', area: 'Sector 18', pincode: '110002', aadhaarLast4: '5142' },
    { uid: 'pro-priya-salon', fullName: 'Priya Deshmukh', phone: '9826100100', email: 'pro.priya@servicecompany.in', city: 'Mumbai', area: 'Bandra West', pincode: '400050', aadhaarLast4: '8604' },
    { uid: 'pro-pending-vikas', fullName: 'Vikas Patidar', phone: '9826019999', email: 'pro.pending@servicecompany.in', city: 'Delhi', area: 'Vijay Nagar', pincode: '110009', aadhaarLast4: '4821' },
  ];

  for (const p of demoProviders) {
    if (!accountsByEmail.has(p.email)) {
      const { hash } = hashPassword(demoProPass);
      const user: UserProfile = {
        uid: p.uid,
        role: 'provider',
        fullName: p.fullName,
        phone: p.phone,
        email: p.email,
        phoneVerified: true,
        houseNo: 'Shop 12',
        area: p.area,
        city: p.city,
        pincode: p.pincode,
        createdAt: now,
        updatedAt: now,
      };
      const stored: StoredAccount = {
        user,
        passwordHash: hash,
        passwordAlgo: 'bcrypt',
        idProofType: 'Aadhaar',
        idProofRef: maskAadhaarLast4(p.aadhaarLast4),
      };
      accountsByEmail.set(user.email, stored);
      accountsByPhone.set(user.phone, stored);
      accountsByUid.set(user.uid, stored);
    }

    if (!privateDocsStore.has(p.uid)) {
      const placeholderImg = p.uid === 'pro-priya-salon'
        ? '/src/assets/images/provider_portrait_two_1797324468199.jpg'
        : '/src/assets/images/provider_portrait_one_1797324466418.jpg';
      privateDocsStore.set(p.uid, {
        uid: p.uid,
        idProofType: 'Aadhaar',
        aadhaarLast4: p.aadhaarLast4,
        maskedAadhaar: maskAadhaarLast4(p.aadhaarLast4),
        consentAccepted: true,
        consentTimestamp: now,
        submittedAt: now,
        encryptedPayload: encryptSensitiveJson({
          aadhaarFrontImage: '/src/assets/images/hero_service_worker_1797464098308.jpg',
          aadhaarBackImage: '/src/assets/images/cat_electrician_pro_1797324465692.jpg',
          selfieImage: placeholderImg,
        }),
      });
    }
  }

  // Ensure pending provider exists in providersStore
  if (!providersStore.some((p) => p.uid === 'pro-pending-vikas')) {
    providersStore.unshift({
      uid: 'pro-pending-vikas',
      fullName: 'Vikas Patidar',
      businessType: 'Appliance Repair',
      photoUrl: '/src/assets/images/hero_tech_work_1797464811694.jpg',
      categories: ['ac-repair', 'appliance-repair', 'water-purifier-service'],
      skills: 'Inverter AC gas top-up, split AC jet cleaning, refrigerator compressor relay & RO filter kits.',
      bio: '6-year certified AC and RO technician applying to join Service Company in Delhi & Indore.',
      languages: ['English', 'Hindi'],
      availability: 'Today',
      distanceKm: 2.2,
      workGallery: [
        '/src/assets/images/hero_tech_work_1797464811694.jpg',
        '/src/assets/images/svc_appliance_repair_1797464097658.jpg',
        '/src/assets/images/hero_home_services_1797324464335.jpg',
        '/src/assets/images/hero_service_worker_1797464098308.jpg',
      ],
      experienceYears: 6,
      pricePerVisit: 399,
      cities: ['Delhi', 'Indore', 'Noida'],
      areas: ['Vijay Nagar', 'Connaught Place', 'Sector 18'],
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      workingHours: '09:00 AM - 07:30 PM',
      holidays: [],
      customServices: [
        {
          id: 'csvc-vikas-1',
          categoryId: 'ac-repair',
          title: 'Split AC Jet Servicing & Gas Check',
          description: 'Complete coil foam wash, drain line pressure flush, and cooling gauge inspection.',
          price: 499,
          durationMins: 60,
          imageUrl: '/src/assets/images/hero_tech_work_1797464811694.jpg',
          active: true,
          approvalStatus: 'approved',
          createdAt: now,
          updatedAt: now,
        },
      ],
      whatsappPhone: '9826019999',
      ratingAvg: 0,
      reviewCount: 0,
      status: 'pending',
      isDemo: false,
      aadhaarMasked: 'XXXX XXXX 4821',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (bookingsStore.length === 0) {
    const today = getLocalDateString();
    bookingsStore.push(
      {
        id: 'bk-seed-active-1',
        bookingCode: 'SC-2026-4102',
        customerId: 'cust-demo-1',
        customerName: 'Rohan Mehta',
        customerPhone: '9826010001',
        providerId: 'pro-rajesh-plumber',
        providerName: 'Rajesh Sharma',
        providerPhone: '9826011223',
        serviceId: 'svc-tap-mixer',
        serviceTitle: 'Tap, Mixer & Concealed Leak Fix',
        categoryId: 'plumber',
        price: 249,
        date: today,
        timeSlot: '04:00 PM - 06:00 PM',
        city: 'Delhi',
        address: 'B-204, Connaught Place, Delhi - 110001',
        area: 'Connaught Place',
        notes: 'Kitchen sink mixer dripping slowly.',
        status: 'Accepted',
        liveStage: 'Professional Assigned',
        acceptedAt: now,
        completionOtp: '4829',
        completionOtpVerified: false,
        paymentMethod: 'pay_after_service',
        paymentStatus: 'Pay on Visit',
        reviewed: false,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'bk-seed-done-2',
        bookingCode: 'SC-2026-3918',
        customerId: 'cust-demo-2',
        customerName: 'Neha Kulkarni',
        customerPhone: '9826010002',
        providerId: 'pro-priya-salon',
        providerName: 'Priya Deshmukh',
        providerPhone: '9826100100',
        serviceId: 'svc-womens-salon',
        serviceTitle: 'Complete Home Salon Grooming Combo',
        categoryId: 'womens-salon',
        price: 799,
        date: today,
        timeSlot: '10:00 AM - 12:00 PM',
        city: 'Mumbai',
        address: '14 Palm Grove, Bandra West, Mumbai - 400050',
        area: 'Bandra West',
        notes: 'Bring sensitive aloe wax roll-on.',
        status: 'Completed',
        liveStage: 'Completed',
        acceptedAt: now,
        completedAt: now,
        completionOtp: '7194',
        completionOtpVerified: true,
        paymentMethod: 'online_upi',
        paymentStatus: 'Paid',
        paymentRef: 'PAY-SC-UPI-SEED01',
        paidAt: now,
        reviewed: true,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      }
    );
  }

  seedExtendedFeatureDemoData(
    extendedStores,
    categoriesStore,
    providersStore,
    accountsByUid,
    bookingsStore,
    reviewsStore
  );
}

function loadPersistedStore(): void {
  try {
    if (fs.existsSync(PRIVATE_DOCS_FILE)) {
      const docsParsed = JSON.parse(fs.readFileSync(PRIVATE_DOCS_FILE, 'utf8')) as EncryptedVerificationDocs[];
      if (Array.isArray(docsParsed)) {
        for (const doc of docsParsed) {
          if (doc?.uid) privateDocsStore.set(doc.uid, doc);
        }
      }
    }

    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedSnapshot;
      catalogSeedVersion = Number(parsed.catalogSeedVersion || 0);

      if (Array.isArray(parsed.accounts)) {
        for (const acc of parsed.accounts) {
          if (acc?.user?.uid && acc.user.email) {
            const cleanEmail = acc.user.email.trim().toLowerCase();
            acc.user.email = cleanEmail;
            accountsByUid.set(acc.user.uid, acc);
            accountsByEmail.set(cleanEmail, acc);
            const normPhone = normalizePhone(acc.user.phone || '');
            if (/^[6-9][0-9]{9}$/.test(normPhone)) {
              acc.user.phone = normPhone;
              accountsByPhone.set(normPhone, acc);
            } else {
              acc.user.phone = '';
            }
          }
        }
      }
      if (Array.isArray(parsed.knownGoogleEmails)) {
        for (const em of parsed.knownGoogleEmails) {
          if (typeof em === 'string' && em.trim()) {
            knownGoogleEmails.add(em.trim().toLowerCase());
          }
        }
      }
      if (parsed.claimedAdmin?.email) {
        claimedAdmin = parsed.claimedAdmin;
      }

      if (catalogSeedVersion >= CATALOG_SEED_VERSION) {
        // Respect exact Admin mutations & deletions once upgraded
        if (Array.isArray(parsed.categories)) {
          categoriesStore.splice(0, categoriesStore.length, ...parsed.categories);
        }
        if (Array.isArray(parsed.services)) {
          servicesStore.splice(0, servicesStore.length, ...parsed.services);
        }
        if (Array.isArray(parsed.providers)) {
          providersStore.splice(0, providersStore.length, ...parsed.providers);
        }
        if (Array.isArray(parsed.reviews)) {
          reviewsStore.splice(0, reviewsStore.length, ...parsed.reviews);
        }
      } else {
        // Upgrade old store schema cleanly to v4 while preserving real registered providers & reviews
        const demoUids = new Set(INITIAL_PROVIDERS.map((p) => p.uid));
        const customProviders = Array.isArray(parsed.providers)
          ? parsed.providers.filter(
              (p) =>
                p &&
                !demoUids.has(p.uid) &&
                !p.isDemo &&
                (p.uid === 'pro-pending-vikas' || accountsByUid.has(p.uid) || privateDocsStore.has(p.uid))
            )
          : [];
        providersStore.splice(0, providersStore.length, ...INITIAL_PROVIDERS, ...customProviders);

        const demoReviewIds = new Set(INITIAL_REVIEWS.map((r) => r.id));
        const keptProviderIds = new Set(providersStore.map((p) => p.uid));
        const customReviews = Array.isArray(parsed.reviews)
          ? parsed.reviews.filter(
              (r) => r && !demoReviewIds.has(r.id) && !r.isDemo && !keptProviderIds.has(r.providerId) === false && Boolean(r.bookingId)
            )
          : [];
        reviewsStore.splice(0, reviewsStore.length, ...INITIAL_REVIEWS, ...customReviews);
        catalogSeedVersion = CATALOG_SEED_VERSION;
      }

      if (Array.isArray(parsed.bookings)) {
        bookingsStore.splice(0, bookingsStore.length, ...parsed.bookings);
      }
      if (Array.isArray(parsed.notifications)) {
        notificationsStore.splice(0, notificationsStore.length, ...parsed.notifications);
      }
      if (Array.isArray(parsed.adminActivityLogs)) {
        adminActivityLogs.splice(0, adminActivityLogs.length, ...parsed.adminActivityLogs);
      }
      if (parsed.platformSettings) {
        platformSettings.requireServiceApproval = Boolean(parsed.platformSettings.requireServiceApproval);
        if (typeof parsed.platformSettings.demoMode === 'boolean') {
          platformSettings.demoMode = parsed.platformSettings.demoMode;
        }
      }
      if (Array.isArray(parsed.areaWaitlist)) {
        areaWaitlistStore.splice(0, areaWaitlistStore.length, ...parsed.areaWaitlist);
      }
      if (parsed.extended) {
        const ext = parsed.extended;
        if (Array.isArray(ext.priceRules) && ext.priceRules.length > 0) extendedStores.priceRules = ext.priceRules;
        if (Array.isArray(ext.emergencyRequests)) extendedStores.emergencyRequests = ext.emergencyRequests;
        if (ext.emergencySettings) extendedStores.emergencySettings = { ...extendedStores.emergencySettings, ...ext.emergencySettings };
        if (Array.isArray(ext.quoteRequests)) extendedStores.quoteRequests = ext.quoteRequests;
        if (ext.quoteSettings) extendedStores.quoteSettings = { ...extendedStores.quoteSettings, ...ext.quoteSettings };
        if (Array.isArray(ext.societies)) extendedStores.societies = ext.societies;
        if (Array.isArray(ext.providerRecommendations)) extendedStores.providerRecommendations = ext.providerRecommendations;
        if (Array.isArray(ext.groupBookings)) extendedStores.groupBookings = ext.groupBookings;
        if (ext.groupBookingSettings?.tiers?.length) extendedStores.groupBookingSettings = ext.groupBookingSettings;
        if (Array.isArray(ext.whatsappChatLogs)) extendedStores.whatsappChatLogs = ext.whatsappChatLogs;
        if (ext.whatsappSessions && typeof ext.whatsappSessions === 'object') extendedStores.whatsappSessions = ext.whatsappSessions;
      }
    } else {
      catalogSeedVersion = CATALOG_SEED_VERSION;
    }
  } catch (err) {
    console.warn('Could not load persisted store, starting fresh:', err);
    catalogSeedVersion = CATALOG_SEED_VERSION;
  }

  seedDemoDirectoryIfNeeded();
  backfillGeoMetadata();
  persistStore();
}

function deterministicCoordOffset(seedStr: string, indexOffset = 0): number {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  const normalized = ((Math.abs(hash + indexOffset * 97) % 200) - 100) / 100; // -1 to 1
  return Number((normalized * 0.018).toFixed(5)); // ~ ±1.8km within city center
}

function backfillGeoMetadata(): void {
  const now = new Date().toISOString();
  for (const account of accountsByUid.values()) {
    const u = account.user;
    if (!u.city) u.city = 'Delhi';
    if (!u.state) {
      u.state = getStateForCity(u.city) || 'Delhi (NCT)';
    }
    const coords = getCityCoordinates(u.city, u.state);
    if (typeof u.lat !== 'number' || typeof u.lng !== 'number') {
      u.lat = coords.lat;
      u.lng = coords.lng;
    }
    if (!Array.isArray(u.savedAddresses) || u.savedAddresses.length === 0) {
      u.savedAddresses = [
        {
          id: `addr_${u.uid.slice(-8)}_home`,
          label: 'Home',
          fullName: u.fullName,
          phone: u.phone,
          houseNo: u.houseNo || 'House 1',
          area: u.area || 'Central Locality',
          state: u.state,
          city: u.city,
          pincode: isValidIndianPincode(u.pincode) ? u.pincode : getDefaultSamplePincodeForCity(u.city) || '110001',
          lat: u.lat,
          lng: u.lng,
          isDefault: true,
          createdAt: u.createdAt || now,
          updatedAt: u.updatedAt || now,
        },
      ];
    }
  }

  for (const p of providersStore) {
    const primaryCity = (p.cities && p.cities[0]) || 'Delhi';
    if (!p.state) {
      p.state = getStateForCity(primaryCity) || 'Delhi (NCT)';
    }
    if (typeof p.lat !== 'number' || typeof p.lng !== 'number') {
      const center = getCityCoordinates(primaryCity, p.state);
      p.lat = Number((center.lat + deterministicCoordOffset(p.uid, 1)).toFixed(5));
      p.lng = Number((center.lng + deterministicCoordOffset(p.uid, 2)).toFixed(5));
    }
    if (!Array.isArray(p.servicePincodes) || p.servicePincodes.length === 0) {
      const pins = (p.cities || [primaryCity])
        .map((c) => getDefaultSamplePincodeForCity(c))
        .filter((pin): pin is string => Boolean(pin && isValidIndianPincode(pin)));
      if (pins.length > 0) {
        p.servicePincodes = Array.from(new Set(pins));
      }
    }
  }

  for (const b of bookingsStore) {
    if (!b.city) b.city = 'Delhi';
    if (!b.state) b.state = getStateForCity(b.city) || 'Delhi (NCT)';
    if (!b.pincode) b.pincode = getDefaultSamplePincodeForCity(b.city) || '110001';
    if (typeof b.customerLat !== 'number' || typeof b.customerLng !== 'number') {
      const c = getCityCoordinates(b.city, b.state);
      b.customerLat = c.lat;
      b.customerLng = c.lng;
    }
  }
}

function persistStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const snapshot: PersistedSnapshot = {
      catalogSeedVersion: CATALOG_SEED_VERSION,
      accounts: Array.from(accountsByUid.values()),
      knownGoogleEmails: Array.from(knownGoogleEmails.values()),
      claimedAdmin,
      categories: categoriesStore,
      services: servicesStore,
      providers: providersStore,
      bookings: bookingsStore,
      reviews: reviewsStore,
      notifications: notificationsStore.slice(0, 200),
      adminActivityLogs: adminActivityLogs.slice(0, 200),
      platformSettings,
      areaWaitlist: areaWaitlistStore.slice(0, 500),
      extended: extendedStores,
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.writeFileSync(PRIVATE_DOCS_FILE, JSON.stringify(Array.from(privateDocsStore.values()), null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist store:', err);
  }
}

loadPersistedStore();

interface PaymentOrderRecord {
  orderId: string;
  amount: number;
  currency: 'INR';
  serviceTitle: string;
  customerName: string;
  customerPhone: string;
  bookingId?: string;
  razorpayOrderId?: string;
  status: 'created' | 'paid';
  paymentRef?: string;
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  createdAt: string;
}
const paymentOrdersStore = new Map<string, PaymentOrderRecord>();

function checkUpiVpa(vpa: string): boolean {
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(vpa.trim());
}

function checkCardLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/[\s-]/g, '');
  if (!/^[0-9]{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function checkCardExpiry(expiry: string): boolean {
  const m = /^(0[1-9]|1[0-2])\/([0-9]{2})$/.exec(expiry.trim());
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  return year > curY || (year === curY && month >= curM);
}

interface SessionPayload {
  uid: string;
  role: 'customer' | 'provider' | 'admin';
  email: string;
  type?: 'access' | 'refresh';
}

function signAccessToken(payload: SessionPayload): string {
  return jwt.sign({ uid: payload.uid, role: payload.role, email: payload.email, type: 'access' }, JWT_SECRET, {
    expiresIn: '24h',
  });
}

function signRefreshToken(payload: SessionPayload): string {
  return jwt.sign({ uid: payload.uid, role: payload.role, email: payload.email, type: 'refresh' }, JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
}

function verifyAccessToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as SessionPayload;
    if (!decoded?.uid || !decoded?.role || (decoded.type && decoded.type !== 'access')) return null;
    return decoded;
  } catch {
    return null;
  }
}

function verifyRefreshToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as SessionPayload;
    if (!decoded?.uid || !decoded?.role || decoded.type !== 'refresh') return null;
    return decoded;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }
  if (payload.uid !== 'super_admin') {
    const acc = accountsByUid.get(payload.uid);
    if (acc?.user?.blocked) {
      res.status(403).json({ error: 'This account has been suspended by platform administration.' });
      return;
    }
  }
  req.session = payload;
  next();
}

function requireRole(...roles: Array<'customer' | 'provider' | 'admin'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (!req.session || !roles.includes(req.session.role)) {
        res.status(403).json({ error: 'You do not have permission for this action.' });
        return;
      }
      next();
    });
  };
}

async function verifyFirebaseAdminBearer(req: Request): Promise<{ uid: string; email: string } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ') || !firebaseWebApiKey) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const fbUser = json.users?.[0];
    if (
      !fbUser?.localId ||
      !fbUser.email ||
      !fbUser.emailVerified ||
      fbUser.email.toLowerCase() !== ADMIN_EMAIL_ENV
    ) {
      return null;
    }
    return { uid: fbUser.localId, email: fbUser.email.toLowerCase() };
  } catch {
    return null;
  }
}

async function requireAdminOrFirebaseAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);
    if (payload && payload.role === 'admin') {
      req.session = payload;
      next();
      return;
    }
  }
  const fbAdmin = await verifyFirebaseAdminBearer(req);
  if (fbAdmin) {
    req.session = { uid: fbAdmin.uid, role: 'admin', email: fbAdmin.email };
    next();
    return;
  }
  res.status(403).json({ error: 'Admin access required' });
}

function sanitizeBookingForViewer(
  booking: Booking,
  viewerRole: 'customer' | 'provider' | 'admin',
  viewerUid: string
): Booking {
  if (viewerUid === booking.customerId || viewerRole === 'customer') {
    return booking;
  }
  const { completionOtp: _hiddenOtp, ...safeBooking } = booking;
  return safeBooking;
}

async function sendWhatsAppCloudMessage(toPhone: string, message: string): Promise<{ delivered: boolean; channel: 'whatsapp_cloud' | 'sandbox_log' }> {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const normalized = normalizePhone(toPhone);
  const e164 = normalized.length === 10 ? `91${normalized}` : normalized;

  if (!token || !phoneNumberId || !e164) {
    return { delivered: false, channel: 'sandbox_log' };
  }

  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: e164,
        type: 'text',
        text: { body: message },
      }),
    });
    return { delivered: resp.ok, channel: 'whatsapp_cloud' };
  } catch {
    return { delivered: false, channel: 'whatsapp_cloud' };
  }
}

async function sendTwilioMessage(toPhone: string, message: string, preferWhatsApp: boolean): Promise<{ delivered: boolean; channel: 'twilio_whatsapp' | 'twilio_sms' | 'sandbox_log' }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = preferWhatsApp ? process.env.TWILIO_WHATSAPP_FROM : process.env.TWILIO_SMS_FROM;
  const normalized = normalizePhone(toPhone);
  const e164 = normalized.length === 10 ? `+91${normalized}` : `+${normalized}`;

  if (!sid || !authToken || !from || !normalized) {
    return { delivered: false, channel: 'sandbox_log' };
  }

  const toField = preferWhatsApp ? `whatsapp:${e164}` : e164;
  const fromField = preferWhatsApp && !from.startsWith('whatsapp:') ? `whatsapp:${from}` : from;

  try {
    const body = new URLSearchParams({
      To: toField,
      From: fromField,
      Body: message,
    });
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    return {
      delivered: resp.ok,
      channel: preferWhatsApp ? 'twilio_whatsapp' : 'twilio_sms',
    };
  } catch {
    return {
      delivered: false,
      channel: preferWhatsApp ? 'twilio_whatsapp' : 'twilio_sms',
    };
  }
}

async function dispatchMultiChannelMessage(toPhone: string, message: string): Promise<{ delivered: boolean; channel: 'whatsapp_cloud' | 'twilio_whatsapp' | 'twilio_sms' | 'sandbox_log' }> {
  const waCloud = await sendWhatsAppCloudMessage(toPhone, message);
  if (waCloud.delivered) return waCloud;

  const twilioWa = await sendTwilioMessage(toPhone, message, true);
  if (twilioWa.delivered) return twilioWa;

  const twilioSms = await sendTwilioMessage(toPhone, message, false);
  if (twilioSms.delivered) return twilioSms;

  return { delivered: false, channel: 'sandbox_log' };
}

async function dispatchBookingNotifications(
  event: NotificationDispatchRecord['event'],
  booking: Booking
): Promise<NotificationDispatchRecord> {
  const adminPhone = normalizePhone(process.env.ADMIN_WHATSAPP_PHONE || '9826000000');

  let customerMsg = '';
  let providerMsg = '';
  let adminMsg = '';

  if (event === 'booking_created') {
    const payNote = booking.paymentStatus === 'Paid' ? `Paid Online (${booking.paymentRef || 'Verified'})` : 'Pay After Service';
    const otpNote = booking.completionOtp
      ? ` Completion OTP: ${booking.completionOtp} (share with technician ONLY after work is completed).`
      : '';
    customerMsg = `Service Company Booking Confirmed (${booking.bookingCode}): ${booking.serviceTitle} with ${booking.providerName} on ${booking.date} (${booking.timeSlot}). Address: ${booking.address}. Total: Rs.${booking.price} [${payNote}].${otpNote}`;
    providerMsg = `New Service Company Request (${booking.bookingCode}): ${booking.serviceTitle} for ${booking.customerName} (${booking.customerPhone}) on ${booking.date} at ${booking.timeSlot}. Area: ${booking.area}, ${booking.address}. Payment: ${payNote}.`;
    adminMsg = `Admin Alert (${booking.bookingCode}): New booking by ${booking.customerName} for ${booking.providerName} (${booking.serviceTitle}, Rs.${booking.price}, ${payNote}).`;
  } else if (event === 'booking_accepted') {
    const otpNote = booking.completionOtp
      ? ` Share Completion OTP ${booking.completionOtp} with ${booking.providerName} ONLY after service is completed.`
      : '';
    customerMsg = `Service Company Update (${booking.bookingCode}): ${booking.providerName} accepted your booking for ${booking.date} (${booking.timeSlot}). Call/WhatsApp: ${booking.providerPhone}.${otpNote}`;
    providerMsg = `Confirmed (${booking.bookingCode}): You accepted ${booking.customerName}'s service on ${booking.date} (${booking.timeSlot}). Ask customer for their 4-digit Completion OTP after finishing work.`;
    adminMsg = `Admin Update (${booking.bookingCode}): Provider ${booking.providerName} accepted booking.`;
  } else if (event === 'booking_completed') {
    customerMsg = `Service Company Completed (${booking.bookingCode}): Your ${booking.serviceTitle} is complete (OTP verified)! Please share your rating & review in your Service Company dashboard.`;
    providerMsg = `Completed (${booking.bookingCode}): Customer OTP verified & service completed. Earnings credited: Rs.${booking.price}.`;
    adminMsg = `Admin Update (${booking.bookingCode}): Service completed with Customer OTP verification by ${booking.providerName} (Rs.${booking.price}).`;
  } else {
    customerMsg = `Service Company Update (${booking.bookingCode}): Booking status is now ${booking.status}.`;
    providerMsg = `Service Company Update (${booking.bookingCode}): Booking status is now ${booking.status}.`;
    adminMsg = `Admin Alert (${booking.bookingCode}): Booking status changed to ${booking.status}.`;
  }

  const customerAccount = accountsByUid.get(booking.customerId) || accountsByPhone.get(normalizePhone(booking.customerPhone));
  const customerWaAllowed = customerAccount?.user?.whatsappOptIn !== false;
  const [custRes, provRes, admRes] = await Promise.all([
    customerWaAllowed
      ? dispatchMultiChannelMessage(booking.customerPhone, customerMsg)
      : Promise.resolve({ delivered: false, channel: 'sandbox_log' as const }),
    dispatchMultiChannelMessage(booking.providerPhone, providerMsg),
    dispatchMultiChannelMessage(adminPhone, adminMsg),
  ]);

  const storedPreviewMsg = booking.completionOtp
    ? customerMsg.replaceAll(booking.completionOtp, '****')
    : customerMsg;

  const logRecord: NotificationDispatchRecord = {
    id: `notif_${crypto.randomUUID()}`,
    bookingCode: booking.bookingCode,
    event,
    channels: [
      {
        recipientRole: 'customer',
        phone: booking.customerPhone,
        channel: custRes.channel,
        delivered: custRes.delivered,
        messagePreview: storedPreviewMsg,
      },
      {
        recipientRole: 'provider',
        phone: booking.providerPhone,
        channel: provRes.channel,
        delivered: provRes.delivered,
        messagePreview: providerMsg,
      },
      {
        recipientRole: 'admin',
        phone: adminPhone,
        channel: admRes.channel,
        delivered: admRes.delivered,
        messagePreview: adminMsg,
      },
    ],
    timestamp: new Date().toISOString(),
  };

  notificationLogs.unshift(logRecord);
  if (notificationLogs.length > 50) notificationLogs.pop();

  return {
    ...logRecord,
    channels: [
      {
        ...logRecord.channels[0],
        messagePreview: customerMsg,
      },
      logRecord.channels[1],
      logRecord.channels[2],
    ],
  };
}

function recordAdminAction(
  adminUid: string,
  action: string,
  targetType: AdminActivityLog['targetType'],
  targetId: string,
  details: string
): AdminActivityLog {
  const entry: AdminActivityLog = {
    id: `log_${crypto.randomUUID().slice(0, 10)}`,
    adminUid,
    action,
    targetType,
    targetId,
    details,
    createdAt: new Date().toISOString(),
  };
  adminActivityLogs.unshift(entry);
  if (adminActivityLogs.length > 200) adminActivityLogs.pop();
  return entry;
}

function computeAdminStats() {
  const today = getLocalDateString();
  const customers = Array.from(accountsByUid.values()).filter((a) => a.user.role === 'customer');
  const pendingApps = providersStore.filter((p) => p.status === 'pending' || p.status === 'info_requested');
  const bookingsToday = bookingsStore.filter((b) => b.date === today || b.createdAt.startsWith(today));
  const totalRevenue = bookingsStore
    .filter((b) => b.status === 'Completed' || b.paymentStatus === 'Paid')
    .reduce((sum, b) => sum + (b.price || 0), 0);

  return {
    totalCustomers: customers.length,
    totalProviders: providersStore.length,
    approvedProviders: providersStore.filter((p) => p.status === 'approved').length,
    pendingApplications: pendingApps.length,
    bookingsToday: bookingsToday.length,
    totalBookings: bookingsStore.length,
    totalRevenue,
  };
}

function mapBusinessTypeToDefaultCategories(businessType?: BusinessProviderType): string[] {
  switch (businessType) {
    case 'Salon for Women':
      return ['womens-salon', 'hair-care-styling', 'waxing-threading'];
    case 'Salon for Men':
      return ['mens-salon', 'haircut-beard-grooming'];
    case "Women's Therapy":
      return ['womens-massage', 'womens-spa-therapy'];
    case "Men's Therapy":
      return ['mens-massage', 'mens-spa-therapy'];
    case 'Appliance Repair':
      return ['ac-repair', 'appliance-repair', 'water-purifier-service'];
    case 'Painting':
      return ['painting'];
    case 'Cleaning':
      return ['home-cleaning', 'pest-control', 'dusting-deep-cleaning'];
    case 'Home Repair':
      return ['home-repair', 'plumber', 'electrician', 'carpenter'];
    default:
      return ['home-repair'];
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  const applyLiveLocationUpdate = (
    booking: Booking,
    lat: number,
    lng: number
  ) => {
    const now = new Date().toISOString();
    booking.providerLat = Number(lat.toFixed(6));
    booking.providerLng = Number(lng.toFixed(6));
    booking.providerLocationUpdatedAt = now;
    booking.trackingActive = true;
    if (typeof booking.customerLat === 'number' && typeof booking.customerLng === 'number') {
      booking.distanceKm = calculateHaversineKm(
        booking.providerLat,
        booking.providerLng,
        booking.customerLat,
        booking.customerLng
      );
      booking.etaMinutes = estimateEtaMinutes(booking.distanceKm);
    }
    booking.updatedAt = now;

    const payload = {
      bookingId: booking.id,
      providerId: booking.providerId,
      providerLat: booking.providerLat,
      providerLng: booking.providerLng,
      customerLat: booking.customerLat,
      customerLng: booking.customerLng,
      distanceKm: booking.distanceKm,
      etaMinutes: booking.etaMinutes,
      trackingActive: true,
      updatedAt: now,
    };

    io.to(`booking:${booking.id}`).emit('booking:location', payload);
    io.to(`user:${booking.customerId}`).emit('booking:location', payload);
    io.to(`user:${booking.providerId}`).emit('booking:location', payload);
    io.to('admins').emit('booking:location', payload);
    return payload;
  };

  const stopBookingTracking = (booking: Booking) => {
    if (!booking.trackingActive && booking.providerLat === undefined) return;
    booking.trackingActive = false;
    booking.updatedAt = new Date().toISOString();
    const stopPayload = { bookingId: booking.id, trackingActive: false };
    io.to(`booking:${booking.id}`).emit('booking:location_stop', stopPayload);
    io.to(`user:${booking.customerId}`).emit('booking:location_stop', stopPayload);
    io.to(`user:${booking.providerId}`).emit('booking:location_stop', stopPayload);
    io.to('admins').emit('booking:location_stop', stopPayload);
  };

  io.on('connection', (socket) => {
    socket.on('subscribe:user', (payload: { uid?: string; role?: string } | undefined) => {
      if (payload?.uid) socket.join(`user:${payload.uid}`);
      if (payload?.role === 'admin') socket.join('admins');
    });
    socket.on('subscribe:booking', (bookingId: string) => {
      if (typeof bookingId === 'string' && bookingId.trim()) {
        socket.join(`booking:${bookingId.trim()}`);
      }
    });
    socket.on(
      'provider:location_update',
      (payload: { bookingId?: string; providerId?: string; lat?: number; lng?: number } | undefined) => {
        if (!payload?.bookingId || !payload?.providerId) return;
        const lat = Number(payload.lat);
        const lng = Number(payload.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          return;
        }
        const booking = bookingsStore.find((b) => b.id === payload.bookingId);
        if (!booking || booking.providerId !== payload.providerId) return;
        if (booking.status !== 'Accepted' || (booking.liveStage !== 'On the Way' && booking.liveStage !== 'Service Started')) {
          return;
        }
        applyLiveLocationUpdate(booking, lat, lng);
      }
    );
  });

  const emitInAppNotification = (
    recipientUid: string,
    title: string,
    message: string,
    type: InAppNotification['type'],
    link?: string
  ) => {
    const notif: InAppNotification = {
      id: `n_${crypto.randomUUID().slice(0, 12)}`,
      recipientUid,
      title,
      message,
      type,
      read: false,
      link,
      createdAt: new Date().toISOString(),
    };
    notificationsStore.unshift(notif);
    if (notificationsStore.length > 200) notificationsStore.pop();
    io.to(`user:${recipientUid}`).emit('notification:new', notif);
    return notif;
  };

  const broadcastBookingEvent = (event: 'booking:created' | 'booking:updated', booking: Booking) => {
    io.to(`user:${booking.customerId}`).emit(event, sanitizeBookingForViewer(booking, 'customer', booking.customerId));
    io.to(`user:${booking.providerId}`).emit(event, sanitizeBookingForViewer(booking, 'provider', booking.providerId));
    io.to('admins').emit(event, sanitizeBookingForViewer(booking, 'admin', 'super_admin'));
    io.to(`booking:${booking.id}`).emit(event, sanitizeBookingForViewer(booking, 'customer', booking.customerId));
  };

  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: false }));

  const parseCookies = (req: Request): Record<string, string> => {
    const raw = req.headers.cookie;
    if (!raw) return {};
    const out: Record<string, string> = {};
    for (const part of raw.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) {
        try {
          out[k] = decodeURIComponent(v);
        } catch {
          out[k] = v;
        }
      }
    }
    return out;
  };

  const setRefreshCookie = (res: Response, refreshToken: string, req: Request) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const attrs = [
      `sc_refresh=${encodeURIComponent(refreshToken)}`,
      'HttpOnly',
      'Path=/',
      'Max-Age=604800',
      isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax',
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
  };

  const clearRefreshCookie = (res: Response, req: Request) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const attrs = [
      'sc_refresh=',
      'HttpOnly',
      'Path=/',
      'Max-Age=0',
      isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax',
    ];
    res.setHeader('Set-Cookie', attrs.join('; '));
  };

  // Serve validated public uploads safely (never serves KYC files)
  app.get('/uploads/public/:filename', (req, res) => {
    const rawName = path.basename(req.params.filename || '');
    if (!rawName || !/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).end();
      return;
    }
    fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });
    const resolved = path.resolve(PUBLIC_UPLOAD_DIR, rawName);
    if (!resolved.startsWith(PUBLIC_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.sendFile(resolved);
  });

  // Multer single image/PDF upload handler (<= 5MB)
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
      if (allowed.includes(file.mimetype.toLowerCase())) cb(null, true);
      else cb(new Error(`${file.originalname || 'File'} is not a valid image or PDF (max 5 MB).`));
    },
  });

  // Multer multi-photo gallery upload handler: field name "photos", up to 6 files, <= 5MB each
  const MAX_PHOTO_UPLOAD_BYTES = 5 * 1024 * 1024;
  const photosUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_UPLOAD_BYTES, files: 6 },
    fileFilter: (_req, file, cb) => {
      const mime = (file.mimetype || '').toLowerCase();
      const ext = path.extname(file.originalname || '').toLowerCase();
      const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];
      const ok =
        allowedMimes.includes(mime) ||
        ((!mime || mime === 'application/octet-stream') && allowedExts.includes(ext));
      if (ok) cb(null, true);
      else cb(new Error(`${file.originalname || 'File'} is not a valid image`));
    },
  });

  app.post('/api/uploads/photos', (req, res) => {
    photosUpload.array('photos', 6)(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'Each photo must be 5 MB or smaller.' });
            return;
          }
          if (err.code === 'LIMIT_FILE_COUNT') {
            res.status(400).json({ error: 'You can upload a maximum of 6 photos.' });
            return;
          }
          if (err.code === 'LIMIT_UNEXPECTED_FILE') {
            res.status(400).json({ error: 'Invalid upload field. Expected field name "photos" (max 6 files).' });
            return;
          }
        }
        res.status(400).json({ error: err instanceof Error ? err.message : 'Photo upload failed.' });
        return;
      }

      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      if (files.length === 0) {
        res.status(400).json({ error: 'Please select at least one JPG, PNG, or WEBP photo.' });
        return;
      }

      fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });

      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      };

      const savedFiles: Array<{
        originalName: string;
        url: string;
        size: number;
        mimeType: string;
      }> = [];

      for (const file of files) {
        const mime = (file.mimetype || '').toLowerCase();
        const fallbackExt = path.extname(file.originalname || '').toLowerCase().replace('.', '');
        const ext = extMap[mime] || (['jpg', 'jpeg', 'png', 'webp'].includes(fallbackExt) ? (fallbackExt === 'jpeg' ? 'jpg' : fallbackExt) : '');
        if (!ext) {
          res.status(400).json({ error: `${file.originalname || 'File'} is not a valid image` });
          return;
        }
        if (file.size <= 0) {
          res.status(400).json({ error: `${file.originalname || 'File'} is empty` });
          return;
        }
        const filename = `${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}.${ext}`;
        const targetPath = path.resolve(PUBLIC_UPLOAD_DIR, filename);
        if (!targetPath.startsWith(PUBLIC_UPLOAD_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(targetPath, file.buffer);
        savedFiles.push({
          originalName: file.originalname || filename,
          url: `/uploads/public/${filename}`,
          size: file.size,
          mimeType: file.mimetype || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
        });
      }

      res.status(201).json({
        urls: savedFiles.map((f) => f.url),
        files: savedFiles,
        count: savedFiles.length,
      });
    });
  });

  app.post('/api/uploads', (req, res) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'File is larger than 5 MB.' });
          return;
        }
        res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No file attached.' });
        return;
      }
      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const ext = extMap[req.file.mimetype.toLowerCase()] || 'bin';
      const scope =
        req.query.scope === 'kyc'
          ? 'kyc'
          : req.query.scope === 'certificate'
          ? 'certificate'
          : 'public';
      if (scope === 'kyc') {
        const b64 = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        res.status(201).json({ dataUrl: b64, size: req.file.size, mimeType: req.file.mimetype });
        return;
      }
      if (ext === 'pdf' && scope !== 'certificate') {
        res.status(400).json({ error: 'Public gallery uploads must be images (JPG, PNG, or WebP).' });
        return;
      }
      fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });
      const filename = `${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}.${ext}`;
      const targetPath = path.resolve(PUBLIC_UPLOAD_DIR, filename);
      if (!targetPath.startsWith(PUBLIC_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }
      fs.writeFileSync(targetPath, req.file.buffer);
      res.status(201).json({ url: `/uploads/public/${filename}`, size: req.file.size, mimeType: req.file.mimetype });
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      realtime: 'socket.io',
      whatsappConfigured: Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      twilioConfigured: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    });
  });

  // ---------------------------------------------------------------------------
  // Phone OTP Endpoints
  // ---------------------------------------------------------------------------
  app.post('/api/otp/send', async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = crypto.createHmac('sha256', JWT_SECRET).update(`${phone}:${otp}`).digest('hex');
    otpChallenges.set(phone, {
      phone,
      codeHash,
      expiresAt: Date.now() + 10 * 60 * 1000,
      verified: false,
    });

    const msg = `Your Service Company verification code is ${otp}. Valid for 10 minutes.`;
    const delivery = await dispatchMultiChannelMessage(phone, msg);

    res.json({
      sent: true,
      channel: delivery.channel,
      deliveredExternally: delivery.delivered,
      previewOtp: delivery.delivered ? undefined : otp,
    });
  });

  app.post('/api/otp/verify', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = sanitizeStr(req.body?.code, 10);
    const challenge = otpChallenges.get(phone);
    if (!challenge || Date.now() > challenge.expiresAt) {
      res.status(400).json({ error: 'OTP expired or not requested. Please request a new code.' });
      return;
    }
    const attemptHash = crypto.createHmac('sha256', JWT_SECRET).update(`${phone}:${code}`).digest('hex');
    const ok = crypto.timingSafeEqual(Buffer.from(attemptHash), Buffer.from(challenge.codeHash));
    if (!ok) {
      res.status(400).json({ error: 'Invalid OTP code. Please check and try again.' });
      return;
    }
    challenge.verified = true;
    res.json({ verified: true, phone });
  });

  // ---------------------------------------------------------------------------
  // Auth Endpoints (bcrypt + JWT Access & Refresh Tokens + Cookies + Account Linking)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/check-email', (req, res) => {
    const email = sanitizeStr(req.query.email, 160).trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.json({ exists: false });
      return;
    }
    const hasPasswordAccount = accountsByEmail.has(email);
    const hasGoogleAccount = knownGoogleEmails.has(email);
    res.json({
      exists: hasPasswordAccount || hasGoogleAccount,
      authMethod: hasGoogleAccount && !hasPasswordAccount ? 'google' : hasPasswordAccount ? 'password' : undefined,
    });
  });

  app.post('/api/auth/sync-google', (req, res) => {
    const email = sanitizeStr(req.body?.email, 160).trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }
    if (!knownGoogleEmails.has(email)) {
      knownGoogleEmails.add(email);
      persistStore();
    }
    res.json({ synced: true, exists: true });
  });

  app.post('/api/auth/google', async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || !firebaseWebApiKey) {
      res.status(401).json({ error: 'Google verification token is missing.' });
      return;
    }

    try {
      const lookupResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!lookupResp.ok) {
        res.status(401).json({ error: 'Could not verify Google account.' });
        return;
      }
      const lookupJson = (await lookupResp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
          phoneNumber?: string;
        }>;
      };
      const fbUser = lookupJson.users?.[0];
      const email = fbUser?.email?.trim().toLowerCase() || '';
      if (!fbUser?.localId || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        res.status(401).json({ error: 'Google account did not provide a valid email address.' });
        return;
      }

      knownGoogleEmails.add(email);
      let account = accountsByEmail.get(email);
      const isSuperAdmin = email === ADMIN_EMAIL_ENV && Boolean(fbUser.emailVerified);

      if (!account) {
        const uid = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        const now = new Date().toISOString();
        const city = normalizeIndianCityName(sanitizeStr(req.body?.city, 80) || 'Delhi');
        const state = getStateForCity(city) || 'Delhi (NCT)';
        const coords = getCityCoordinates(city, state);
        const { hash } = hashPassword(crypto.randomBytes(16).toString('hex'));
        const normGooglePhone = normalizePhone(fbUser.phoneNumber || '');
        const validPhone = /^[6-9][0-9]{9}$/.test(normGooglePhone) && !accountsByPhone.has(normGooglePhone) ? normGooglePhone : '';

        const user: UserProfile = {
          uid,
          role: isSuperAdmin ? 'admin' : 'customer',
          fullName: sanitizeStr(fbUser.displayName, 100) || email.split('@')[0],
          phone: validPhone,
          email,
          phoneVerified: Boolean(validPhone),
          houseNo: 'House 1',
          area: 'Central Locality',
          state,
          city,
          pincode: getDefaultSamplePincodeForCity(city) || '110001',
          lat: coords.lat,
          lng: coords.lng,
          createdAt: now,
          updatedAt: now,
        };
        account = {
          user,
          passwordHash: hash,
          passwordAlgo: 'bcrypt',
          googleUid: fbUser.localId,
        };
        accountsByUid.set(uid, account);
        accountsByEmail.set(email, account);
        if (validPhone) accountsByPhone.set(validPhone, account);
        persistStore();
      } else {
        if (account.user.blocked) {
          res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
          return;
        }
        account.googleUid = fbUser.localId;
        if (isSuperAdmin && account.user.role !== 'admin') {
          account.user.role = 'admin';
        }
        account.user.updatedAt = new Date().toISOString();
        persistStore();
      }

      const token = signAccessToken({
        uid: account.user.uid,
        role: account.user.role,
        email: account.user.email,
      });
      const refreshToken = signRefreshToken({
        uid: account.user.uid,
        role: account.user.role,
        email: account.user.email,
      });
      setRefreshCookie(res, refreshToken, req);
      const providerProfile = providersStore.find((p) => p.uid === account!.user.uid);
      res.json({
        token,
        refreshToken,
        user: account.user,
        providerProfile,
      });
    } catch {
      res.status(500).json({ error: 'Google sign-in verification failed.' });
    }
  });

  app.post('/api/auth/register', (req, res) => {
    const body = req.body || {};
    const fullName = sanitizeStr(body.fullName, 100);
    const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
    const phone = phoneRaw ? normalizePhone(phoneRaw) : '';
    const email = sanitizeStr(body.email, 160).trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const houseNo = sanitizeStr(body.houseNo, 120);
    const buildingName = sanitizeStr(body.buildingName, 120) || undefined;
    const street = sanitizeStr(body.street, 140) || undefined;
    const area = sanitizeStr(body.area, 80);
    const landmark = sanitizeStr(body.landmark, 120) || undefined;
    const city = normalizeIndianCityName(sanitizeStr(body.city, 80) || 'Delhi', sanitizeStr(body.state, 80));
    const state = normalizeIndianStateName(sanitizeStr(body.state, 80)) || getStateForCity(city) || 'Delhi (NCT)';
    const pincodeRaw = sanitizeStr(body.pincode, 6);
    const pincode = isValidIndianPincode(pincodeRaw) ? pincodeRaw : getDefaultSamplePincodeForCity(city) || '110001';
    const cityCoords = getCityCoordinates(city, state);
    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : cityCoords.lat;
    const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : cityCoords.lng;
    const isProvider = Boolean(body.isProvider);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if ((isProvider || phoneRaw.length > 0) && !/^[6-9][0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }

    const challenge = phone ? otpChallenges.get(phone) : undefined;
    const allowTermsCustomerSignup = !isProvider && Boolean(body.acceptedTerms);
    if (!challenge?.verified && !body.skipOtpForGoogle && !allowTermsCustomerSignup) {
      res.status(400).json({ error: 'Mobile number must be verified via OTP before registration.' });
      return;
    }

    if (accountsByEmail.has(email) || knownGoogleEmails.has(email)) {
      res.status(409).json({
        code: 'EMAIL_EXISTS',
        error: 'This email is already registered. Please log in.',
      });
      return;
    }

    if (phone && accountsByPhone.has(phone)) {
      res.status(409).json({
        code: 'PHONE_EXISTS',
        error: 'This mobile number is already registered. Please log in instead.',
      });
      return;
    }

    if (isProvider) {
      const aadhaarLast4 = sanitizeStr(body.aadhaarLast4 || '', 4);
      if (!isValidAadhaarLast4(aadhaarLast4)) {
        res.status(400).json({ error: 'Enter only the last 4 digits of your Aadhaar card (e.g., 4821).' });
        return;
      }
      if (!body.consentAccepted) {
        res.status(400).json({ error: 'Consent to identity verification data policy is required.' });
        return;
      }
    }

    const uid = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const now = new Date().toISOString();
    const role = isProvider ? 'provider' : 'customer';
    const { hash } = hashPassword(password);

    const initialAddress: SavedAddress = {
      id: `addr_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`,
      label: 'Home',
      fullName,
      phone,
      houseNo: houseNo || 'House 1',
      buildingName,
      street,
      area: area || 'Central Locality',
      landmark,
      state,
      city,
      pincode,
      lat,
      lng,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    };

    const user: UserProfile = {
      uid,
      role,
      fullName,
      phone,
      email,
      phoneVerified: Boolean(phone && challenge?.verified),
      houseNo: initialAddress.houseNo,
      buildingName,
      street,
      area: initialAddress.area,
      landmark,
      state,
      city,
      pincode,
      lat,
      lng,
      savedAddresses: [initialAddress],
      createdAt: now,
      updatedAt: now,
    };

    const aadhaarLast4 = isProvider ? sanitizeStr(body.aadhaarLast4 || '0000', 4) : undefined;
    const maskedAadhaar = aadhaarLast4 ? maskAadhaarLast4(aadhaarLast4) : undefined;

    const stored: StoredAccount = {
      user,
      passwordHash: hash,
      passwordAlgo: 'bcrypt',
      idProofType: isProvider ? 'Aadhaar' : undefined,
      idProofRef: maskedAadhaar,
    };

    accountsByEmail.set(email, stored);
    if (phone) accountsByPhone.set(phone, stored);
    accountsByUid.set(uid, stored);

    let providerProfile: ProviderPublic | undefined;
    if (isProvider) {
      const businessType = sanitizeStr(body.businessType || 'Home Repair', 60) as BusinessProviderType;
      const incomingCategories = Array.isArray(body.categories)
        ? body.categories.slice(0, 12).map((c: unknown) => sanitizeStr(c, 64)).filter(Boolean)
        : [];
      const categories = incomingCategories.length > 0 ? incomingCategories : mapBusinessTypeToDefaultCategories(businessType);
      const areas = Array.isArray(body.areas) ? body.areas.slice(0, 15).map((a: unknown) => sanitizeStr(a, 60)).filter(Boolean) : [user.area];
      const workingDays = Array.isArray(body.workingDays) ? body.workingDays.slice(0, 7).map((d: unknown) => sanitizeStr(d, 20)).filter(Boolean) : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const photoUrl = sanitizeImageRef(body.photoUrl, '/src/assets/images/provider_portrait_one_1797324466418.jpg');
      const workGallery = Array.isArray(body.workGallery)
        ? body.workGallery
            .slice(0, 6)
            .map((g: unknown) => sanitizeImageRef(g, ''))
            .filter(Boolean)
        : [];
      const languages = Array.isArray(body.languages)
        ? body.languages.slice(0, 8).map((l: unknown) => sanitizeStr(l, 30)).filter(Boolean)
        : ['English', 'Hindi'];

      const rawCustomServices = Array.isArray(body.customServices) ? body.customServices.slice(0, 20) : [];
      const customServices: ProviderCustomService[] = rawCustomServices
        .map((svc: Record<string, unknown>, index: number) => ({
          id: `csvc_${crypto.randomUUID().slice(0, 8)}_${index}`,
          categoryId: sanitizeStr(svc?.categoryId || categories[0], 64) || categories[0],
          title: sanitizeStr(svc?.title, 100),
          description: sanitizeStr(svc?.description, 360),
          price: Math.max(50, Math.min(50000, Number(svc?.price) || 299)),
          durationMins: Math.max(15, Math.min(480, Number(svc?.durationMins) || 45)),
          imageUrl: sanitizeImageRef(svc?.imageUrl, '') || undefined,
          active: true,
          approvalStatus: platformSettings.requireServiceApproval ? ('pending' as const) : ('approved' as const),
          createdAt: now,
          updatedAt: now,
        }))
        .filter((s: ProviderCustomService) => s.title.length >= 2);

      const minSvcPrice = customServices.length > 0 ? Math.min(...customServices.map((s) => s.price)) : undefined;
      const serviceCities = Array.isArray(body.cities) && body.cities.length > 0
        ? body.cities.slice(0, 20).map((c: unknown) => sanitizeStr(c, 60)).filter(Boolean)
        : [user.city];
      const servicePincodes = Array.isArray(body.servicePincodes)
        ? body.servicePincodes
            .slice(0, 40)
            .map((pin: unknown) => sanitizeStr(pin, 6))
            .filter((pin: string) => isValidIndianPincode(pin))
        : [user.pincode];

      providerProfile = {
        uid,
        fullName,
        businessType,
        photoUrl,
        categories,
        skills: sanitizeStr(body.skills, 600) || `${businessType} specialist serving ${user.city}`,
        bio: sanitizeStr(body.bio || body.skills, 600) || undefined,
        languages,
        availability: 'Today',
        distanceKm: 2.0,
        workGallery,
        experienceYears: Math.max(0, Math.min(60, Number(body.experienceYears) || 1)),
        pricePerVisit: Math.max(99, Math.min(50000, Number(body.pricePerVisit) || minSvcPrice || 249)),
        state: user.state,
        cities: serviceCities,
        areas: areas.length ? areas : [user.area],
        servicePincodes: servicePincodes.length ? Array.from(new Set(servicePincodes)) : [user.pincode],
        lat: user.lat,
        lng: user.lng,
        workingDays: workingDays.length ? workingDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        workingHours: sanitizeStr(body.workingHours, 60) || '09:00 AM - 07:00 PM',
        holidays: [],
        customServices,
        whatsappPhone: phone,
        ratingAvg: 0,
        reviewCount: 0,
        status: 'pending',
        aadhaarMasked: maskedAadhaar,
        createdAt: now,
        updatedAt: now,
      };
      providersStore.unshift(providerProfile);

      // Encrypt Aadhaar front/back/selfie privately — never store full 12 digits
      const aadhaarFrontImage = sanitizeImageRef(body.aadhaarFrontImage, '/src/assets/images/hero_service_worker_1797464098308.jpg');
      const aadhaarBackImage = sanitizeImageRef(body.aadhaarBackImage, '/src/assets/images/cat_electrician_pro_1797324465692.jpg');
      const selfieImage = sanitizeImageRef(body.selfieImage, photoUrl);
      privateDocsStore.set(uid, {
        uid,
        idProofType: 'Aadhaar',
        aadhaarLast4: aadhaarLast4!,
        maskedAadhaar: maskedAadhaar!,
        consentAccepted: true,
        consentTimestamp: now,
        submittedAt: now,
        encryptedPayload: encryptSensitiveJson({
          aadhaarFrontImage,
          aadhaarBackImage,
          selfieImage,
        }),
      });

      io.to('admins').emit('provider:updated', { type: 'application_submitted', provider: providerProfile });
    }

    const token = signAccessToken({ uid, role, email });
    const refreshToken = signRefreshToken({ uid, role, email });

    persistStore();

    setRefreshCookie(res, refreshToken, req);
    res.status(201).json({
      token,
      refreshToken,
      user,
      providerProfile,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier
        : typeof req.body?.email === 'string'
        ? req.body.email
        : '';
    const trimmedIdentifier = sanitizeStr(rawIdentifier, 160).trim();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const phoneAttempt = normalizePhone(trimmedIdentifier);
    const looksLikePhone = !trimmedIdentifier.includes('@') && /^[6-9][0-9]{9}$/.test(phoneAttempt);
    const normalizedEmail = trimmedIdentifier.toLowerCase();

    if (!looksLikePhone && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }

    const account = looksLikePhone
      ? accountsByPhone.get(phoneAttempt)
      : accountsByEmail.get(normalizedEmail);

    if (!account) {
      res.status(404).json({
        error: looksLikePhone
          ? 'No account found with this mobile number'
          : 'No account found with this email',
      });
      return;
    }

    if (!verifyPassword(password, account.passwordHash, account.passwordSalt, account.passwordAlgo)) {
      res.status(401).json({ error: 'Incorrect password' });
      return;
    }

    if (account.user.blocked) {
      res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
      return;
    }

    const token = signAccessToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });
    const refreshToken = signRefreshToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });

    setRefreshCookie(res, refreshToken, req);
    const providerProfile = providersStore.find((p) => p.uid === account.user.uid);
    res.json({
      token,
      refreshToken,
      user: account.user,
      providerProfile,
    });
  });

  app.post('/api/auth/refresh', (req, res) => {
    const cookies = parseCookies(req);
    const tokenInput =
      (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken.trim() : '') ||
      (cookies.sc_refresh || '').trim();
    const payload = verifyRefreshToken(tokenInput);
    if (!payload) {
      res.status(401).json({ error: 'Refresh token invalid or expired.' });
      return;
    }
    let userPayload: UserProfile | undefined;
    let providerProfile: ProviderPublic | undefined;
    if (payload.uid !== 'super_admin') {
      const acc = accountsByUid.get(payload.uid);
      if (!acc || acc.user.blocked) {
        res.status(403).json({ error: 'Account unavailable.' });
        return;
      }
      userPayload = acc.user;
      providerProfile = providersStore.find((p) => p.uid === acc.user.uid);
    }
    const token = signAccessToken({ uid: payload.uid, role: payload.role, email: payload.email });
    const refreshToken = signRefreshToken({ uid: payload.uid, role: payload.role, email: payload.email });
    setRefreshCookie(res, refreshToken, req);
    res.json({ token, refreshToken, user: userPayload, providerProfile });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearRefreshCookie(res, req);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookies = parseCookies(req);
    const refreshCookie = (cookies.sc_refresh || '').trim();

    let session = bearerToken ? verifyAccessToken(bearerToken) : null;
    let activeToken = session ? bearerToken : '';
    let nextRefreshToken = refreshCookie;

    if (!session && refreshCookie) {
      const refPayload = verifyRefreshToken(refreshCookie);
      if (refPayload) {
        session = refPayload;
        activeToken = signAccessToken({ uid: refPayload.uid, role: refPayload.role, email: refPayload.email });
        nextRefreshToken = signRefreshToken({ uid: refPayload.uid, role: refPayload.role, email: refPayload.email });
        setRefreshCookie(res, nextRefreshToken, req);
      }
    }

    if (!session) {
      res.json({ authenticated: false });
      return;
    }

    if (session.uid === 'super_admin') {
      res.json({
        authenticated: true,
        token: activeToken,
        refreshToken: nextRefreshToken || undefined,
        user: {
          uid: 'super_admin',
          role: 'admin',
          fullName: 'Super Admin',
          phone: normalizePhone(process.env.ADMIN_WHATSAPP_PHONE || '9826000000'),
          email: session.email,
          phoneVerified: true,
          houseNo: 'HQ',
          area: 'Palasia',
          city: 'Delhi',
          pincode: '110001',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
      return;
    }

    const account = accountsByUid.get(session.uid);
    if (!account || account.user.blocked) {
      res.json({ authenticated: false });
      return;
    }

    res.json({
      authenticated: true,
      token: activeToken,
      refreshToken: nextRefreshToken || undefined,
      user: account.user,
      providerProfile: providersStore.find((p) => p.uid === account.user.uid),
    });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const email = sanitizeStr(req.body?.email, 160).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }
    const account = accountsByEmail.get(email);
    if (!account) {
      res.status(404).json({ error: 'No account found with this email' });
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = crypto.createHmac('sha256', JWT_SECRET).update(`reset:${email}:${code}`).digest('hex');
    passwordResetChallenges.set(email, {
      email,
      codeHash,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    res.json({
      sent: true,
      email,
      previewCode: code,
      message: 'Password reset code generated.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const email = sanitizeStr(req.body?.email, 160).trim().toLowerCase();
    const code = sanitizeStr(req.body?.code, 10).trim();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }
    const challenge = passwordResetChallenges.get(email);
    if (!challenge || Date.now() > challenge.expiresAt) {
      res.status(400).json({ error: 'Reset code expired or not requested. Please request a new code.' });
      return;
    }
    const attemptHash = crypto.createHmac('sha256', JWT_SECRET).update(`reset:${email}:${code}`).digest('hex');
    const ok = crypto.timingSafeEqual(Buffer.from(attemptHash), Buffer.from(challenge.codeHash));
    if (!ok) {
      res.status(400).json({ error: 'Invalid 6-digit reset code. Please check and try again.' });
      return;
    }

    const account = accountsByEmail.get(email);
    if (!account) {
      res.status(404).json({ error: 'No account found with this email' });
      return;
    }

    const { hash } = hashPassword(newPassword);
    account.passwordHash = hash;
    account.passwordAlgo = 'bcrypt';
    delete account.passwordSalt;
    account.user.updatedAt = new Date().toISOString();
    passwordResetChallenges.delete(email);
    persistStore();
    res.json({ ok: true, message: 'Password has been reset. You can now log in with your new password.' });
  });

  app.post('/api/auth/otp-login', (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = sanitizeStr(req.body?.code, 10);
    const selectedCity = sanitizeStr(req.body?.city, 80) || 'Delhi';

    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    const challenge = otpChallenges.get(phone);
    if (!challenge || Date.now() > challenge.expiresAt) {
      res.status(400).json({ error: 'OTP expired or not requested. Please click Send OTP first.' });
      return;
    }
    const attemptHash = crypto.createHmac('sha256', JWT_SECRET).update(`${phone}:${code}`).digest('hex');
    const ok = crypto.timingSafeEqual(Buffer.from(attemptHash), Buffer.from(challenge.codeHash));
    if (!ok) {
      res.status(400).json({ error: 'Invalid 6-digit OTP code. Please try again.' });
      return;
    }
    challenge.verified = true;

    let account = accountsByPhone.get(phone);
    if (!account) {
      const uid = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
      const now = new Date().toISOString();
      const { hash } = hashPassword(crypto.randomBytes(16).toString('hex'));
      const newUser: UserProfile = {
        uid,
        role: 'customer',
        fullName: `Customer ${phone.slice(-4)}`,
        phone,
        email: `${phone}@mobile.servicecompany.in`,
        phoneVerified: true,
        houseNo: 'House 1',
        area: 'Central Locality',
        city: selectedCity,
        pincode: '110001',
        createdAt: now,
        updatedAt: now,
      };
      account = { user: newUser, passwordHash: hash, passwordAlgo: 'bcrypt' };
      accountsByPhone.set(phone, account);
      accountsByEmail.set(newUser.email, account);
      accountsByUid.set(uid, account);
      persistStore();
    } else {
      if (account.user.blocked) {
        res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
        return;
      }
      if (!account.user.phoneVerified) {
        account.user.phoneVerified = true;
        account.user.updatedAt = new Date().toISOString();
        persistStore();
      }
    }

    const token = signAccessToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });
    const refreshToken = signRefreshToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });
    setRefreshCookie(res, refreshToken, req);
    const providerProfile = providersStore.find((p) => p.uid === account.user.uid);
    res.json({
      token,
      refreshToken,
      user: account.user,
      providerProfile,
    });
  });

  // Link or update verified phone & email cleanly without creating duplicate users
  app.post('/api/auth/link-phone/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const phone = normalizePhone(req.body?.phone);
    const code = sanitizeStr(req.body?.code, 10);
    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    const challenge = otpChallenges.get(phone);
    if (!challenge || Date.now() > challenge.expiresAt) {
      res.status(400).json({ error: 'OTP expired or not requested. Please request a new code.' });
      return;
    }
    const attemptHash = crypto.createHmac('sha256', JWT_SECRET).update(`${phone}:${code}`).digest('hex');
    const ok = crypto.timingSafeEqual(Buffer.from(attemptHash), Buffer.from(challenge.codeHash));
    if (!ok) {
      res.status(400).json({ error: 'Invalid 6-digit OTP code. Please try again.' });
      return;
    }
    const existingPhoneOwner = accountsByPhone.get(phone);
    if (existingPhoneOwner && existingPhoneOwner.user.uid !== account.user.uid) {
      res.status(409).json({ error: 'This mobile number is already linked to another account.' });
      return;
    }

    if (account.user.phone && accountsByPhone.get(account.user.phone)?.user.uid === account.user.uid) {
      accountsByPhone.delete(account.user.phone);
    }
    account.user.phone = phone;
    account.user.phoneVerified = true;
    account.user.updatedAt = new Date().toISOString();
    accountsByPhone.set(phone, account);
    challenge.verified = true;
    persistStore();
    res.json({ user: account.user });
  });

  app.post('/api/auth/link-email', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const nextEmail = sanitizeStr(req.body?.email, 160).trim().toLowerCase();
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
      res.status(400).json({ error: 'Please enter a valid email' });
      return;
    }
    if (newPassword && newPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    const existingEmailOwner = accountsByEmail.get(nextEmail);
    if (existingEmailOwner && existingEmailOwner.user.uid !== account.user.uid) {
      res.status(409).json({ error: 'This email is already registered. Please log in.' });
      return;
    }

    if (account.user.email && accountsByEmail.get(account.user.email)?.user.uid === account.user.uid) {
      accountsByEmail.delete(account.user.email);
    }
    account.user.email = nextEmail;
    if (newPassword) {
      const { hash } = hashPassword(newPassword);
      account.passwordHash = hash;
      account.passwordAlgo = 'bcrypt';
      delete account.passwordSalt;
    }
    account.user.updatedAt = new Date().toISOString();
    accountsByEmail.set(nextEmail, account);
    persistStore();

    const token = signAccessToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });
    const refreshToken = signRefreshToken({
      uid: account.user.uid,
      role: account.user.role,
      email: account.user.email,
    });
    setRefreshCookie(res, refreshToken, req);
    res.json({ user: account.user, token, refreshToken });
  });

  // Admin Bootstrap & Login
  app.get('/api/auth/admin-status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      envConfigured,
      claimed: Boolean(claimedAdmin),
      adminEmail: ADMIN_EMAIL_ENV,
    });
  });

  app.post('/api/auth/admin-bootstrap', (req, res) => {
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
      res.status(403).json({ error: 'Admin passcode is managed via server environment configuration.' });
      return;
    }
    if (claimedAdmin) {
      res.status(409).json({ error: 'Admin portal has already been claimed.' });
      return;
    }
    const email = sanitizeStr(req.body?.email || ADMIN_EMAIL_ENV, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || password.length < 8) {
      res.status(400).json({ error: 'Provide a valid admin email and an 8+ character passcode.' });
      return;
    }
    const { hash } = hashPassword(password);
    claimedAdmin = { email, passwordHash: hash, passwordAlgo: 'bcrypt' };
    persistStore();

    const token = signAccessToken({ uid: 'super_admin', role: 'admin', email });
    const refreshToken = signRefreshToken({ uid: 'super_admin', role: 'admin', email });
    res.status(201).json({
      token,
      refreshToken,
      user: {
        uid: 'super_admin',
        role: 'admin',
        fullName: 'Super Admin',
        phone: normalizePhone(process.env.ADMIN_WHATSAPP_PHONE || '9826000000'),
        email,
        phoneVerified: true,
        houseNo: 'HQ',
        area: 'Palasia',
        city: 'Delhi',
        pincode: '110001',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const email = sanitizeStr(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      const match = email === ADMIN_EMAIL_ENV && a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!match) {
        res.status(401).json({ error: 'Invalid Super Admin credentials.' });
        return;
      }
    } else if (claimedAdmin) {
      if (
        email !== claimedAdmin.email ||
        !verifyPassword(password, claimedAdmin.passwordHash, claimedAdmin.passwordSalt, claimedAdmin.passwordAlgo)
      ) {
        res.status(401).json({ error: 'Invalid Super Admin credentials.' });
        return;
      }
    } else {
      res.status(400).json({ error: 'Admin passcode not set yet. Complete first-run admin setup.' });
      return;
    }

    const token = signAccessToken({ uid: 'super_admin', role: 'admin', email });
    const refreshToken = signRefreshToken({ uid: 'super_admin', role: 'admin', email });

    res.json({
      token,
      refreshToken,
      user: {
        uid: 'super_admin',
        role: 'admin',
        fullName: 'Super Admin',
        phone: normalizePhone(process.env.ADMIN_WHATSAPP_PHONE || '9826000000'),
        email,
        phoneVerified: true,
        houseNo: 'HQ',
        area: 'Palasia',
        city: 'Delhi',
        pincode: '110001',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.session!.uid;
    if (uid === 'super_admin') {
      res.json({
        user: {
          uid: 'super_admin',
          role: 'admin',
          fullName: 'Super Admin',
          phone: normalizePhone(process.env.ADMIN_WHATSAPP_PHONE || '9826000000'),
          email: req.session!.email,
          phoneVerified: true,
          houseNo: 'HQ',
          area: 'Palasia',
          city: 'Delhi',
          pincode: '110001',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
      return;
    }
    const account = accountsByUid.get(uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    res.json({
      user: account.user,
      providerProfile: providersStore.find((p) => p.uid === uid),
    });
  });

  app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const b = req.body || {};
    if (typeof b.fullName === 'string' && sanitizeStr(b.fullName, 100).length >= 2) {
      account.user.fullName = sanitizeStr(b.fullName, 100);
    }
    if (typeof b.houseNo === 'string' && sanitizeStr(b.houseNo, 120).length >= 1) {
      account.user.houseNo = sanitizeStr(b.houseNo, 120);
    }
    if (typeof b.buildingName === 'string') {
      account.user.buildingName = sanitizeStr(b.buildingName, 120) || undefined;
    }
    if (typeof b.street === 'string') {
      account.user.street = sanitizeStr(b.street, 140) || undefined;
    }
    if (typeof b.area === 'string' && sanitizeStr(b.area, 80).length >= 2) {
      account.user.area = sanitizeStr(b.area, 80);
    }
    if (typeof b.landmark === 'string') {
      account.user.landmark = sanitizeStr(b.landmark, 120) || undefined;
    }
    if (typeof b.state === 'string' && sanitizeStr(b.state, 80).length >= 2) {
      account.user.state = normalizeIndianStateName(sanitizeStr(b.state, 80));
    }
    if (typeof b.city === 'string' && sanitizeStr(b.city, 80).length >= 2) {
      account.user.city = normalizeIndianCityName(sanitizeStr(b.city, 80), account.user.state);
    }
    if (typeof b.pincode === 'string' && isValidIndianPincode(b.pincode.trim())) {
      account.user.pincode = b.pincode.trim();
    }
    if (typeof b.lat === 'number' && Number.isFinite(b.lat)) {
      account.user.lat = b.lat;
    }
    if (typeof b.lng === 'number' && Number.isFinite(b.lng)) {
      account.user.lng = b.lng;
    }
    account.user.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ user: account.user });
  });

  // ---------------------------------------------------------------------------
  // Saved Delivery Addresses CRUD
  // ---------------------------------------------------------------------------
  app.get('/api/user/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    res.json({ addresses: account.user.savedAddresses || [] });
  });

  app.post('/api/user/addresses', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const b = req.body || {};
    const labelRaw = sanitizeStr(b.label, 16) as AddressType;
    const label: AddressType = labelRaw === 'Work' || labelRaw === 'Other' ? labelRaw : 'Home';
    const city = normalizeIndianCityName(sanitizeStr(b.city, 80), sanitizeStr(b.state, 80));
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80)) || getStateForCity(city);
    const input = {
      fullName: sanitizeStr(b.fullName, 100) || account.user.fullName,
      phone: normalizePhone(b.phone) || account.user.phone,
      houseNo: sanitizeStr(b.houseNo, 120),
      buildingName: sanitizeStr(b.buildingName, 120) || undefined,
      street: sanitizeStr(b.street, 140) || undefined,
      area: sanitizeStr(b.area, 100),
      landmark: sanitizeStr(b.landmark, 120) || undefined,
      state,
      city,
      pincode: sanitizeStr(b.pincode, 6),
      label,
      customLabel: label === 'Other' ? sanitizeStr(b.customLabel, 30) || undefined : undefined,
    };
    const errors = validateAddressFields(input);
    if (Object.keys(errors).length > 0) {
      res.status(400).json({ error: Object.values(errors)[0], errors });
      return;
    }

    const fallbackCoords = getCityCoordinates(city, state);
    const lat = typeof b.lat === 'number' && Number.isFinite(b.lat) ? Number(b.lat.toFixed(6)) : fallbackCoords.lat;
    const lng = typeof b.lng === 'number' && Number.isFinite(b.lng) ? Number(b.lng.toFixed(6)) : fallbackCoords.lng;
    const now = new Date().toISOString();
    const existingList = Array.isArray(account.user.savedAddresses) ? [...account.user.savedAddresses] : [];
    const makeDefault = Boolean(b.isDefault) || existingList.length === 0;

    if (makeDefault) {
      existingList.forEach((a) => {
        a.isDefault = false;
      });
    }

    const created: SavedAddress = {
      id: `addr_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      label,
      customLabel: input.customLabel,
      fullName: input.fullName,
      phone: input.phone,
      houseNo: input.houseNo,
      buildingName: input.buildingName,
      street: input.street,
      area: input.area,
      landmark: input.landmark,
      state: input.state,
      city: input.city,
      pincode: input.pincode,
      lat,
      lng,
      isDefault: makeDefault,
      instructions: sanitizeStr(b.instructions, 260) || undefined,
      createdAt: now,
      updatedAt: now,
    };

    existingList.unshift(created);
    account.user.savedAddresses = existingList.slice(0, 15);
    if (makeDefault) {
      account.user.houseNo = created.houseNo;
      account.user.buildingName = created.buildingName;
      account.user.street = created.street;
      account.user.area = created.area;
      account.user.landmark = created.landmark;
      account.user.state = created.state;
      account.user.city = created.city;
      account.user.pincode = created.pincode;
      account.user.lat = created.lat;
      account.user.lng = created.lng;
    }
    account.user.updatedAt = now;
    persistStore();
    res.status(201).json({ address: created, addresses: account.user.savedAddresses, user: account.user });
  });

  app.patch('/api/user/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const list = Array.isArray(account.user.savedAddresses) ? account.user.savedAddresses : [];
    const target = list.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Saved address not found' });
      return;
    }
    const b = req.body || {};
    if (b.fullName !== undefined) target.fullName = sanitizeStr(b.fullName, 100) || target.fullName;
    if (b.phone !== undefined) target.phone = normalizePhone(b.phone) || target.phone;
    if (b.houseNo !== undefined) target.houseNo = sanitizeStr(b.houseNo, 120) || target.houseNo;
    if (b.buildingName !== undefined) target.buildingName = sanitizeStr(b.buildingName, 120) || undefined;
    if (b.street !== undefined) target.street = sanitizeStr(b.street, 140) || undefined;
    if (b.area !== undefined) target.area = sanitizeStr(b.area, 100) || target.area;
    if (b.landmark !== undefined) target.landmark = sanitizeStr(b.landmark, 120) || undefined;
    if (b.state !== undefined) target.state = normalizeIndianStateName(sanitizeStr(b.state, 80)) || target.state;
    if (b.city !== undefined) target.city = normalizeIndianCityName(sanitizeStr(b.city, 80), target.state) || target.city;
    if (b.pincode !== undefined && isValidIndianPincode(sanitizeStr(b.pincode, 6))) {
      target.pincode = sanitizeStr(b.pincode, 6);
    }
    if (typeof b.lat === 'number' && Number.isFinite(b.lat)) target.lat = Number(b.lat.toFixed(6));
    if (typeof b.lng === 'number' && Number.isFinite(b.lng)) target.lng = Number(b.lng.toFixed(6));
    if (b.label === 'Home' || b.label === 'Work' || b.label === 'Other') target.label = b.label;
    if (b.customLabel !== undefined) target.customLabel = target.label === 'Other' ? sanitizeStr(b.customLabel, 30) || undefined : undefined;
    if (b.instructions !== undefined) target.instructions = sanitizeStr(b.instructions, 260) || undefined;
    if (b.isDefault) {
      list.forEach((a) => {
        a.isDefault = a.id === target.id;
      });
    }
    target.updatedAt = new Date().toISOString();

    const errors = validateAddressFields(target);
    if (Object.keys(errors).length > 0) {
      res.status(400).json({ error: Object.values(errors)[0], errors });
      return;
    }

    if (target.isDefault) {
      account.user.houseNo = target.houseNo;
      account.user.buildingName = target.buildingName;
      account.user.street = target.street;
      account.user.area = target.area;
      account.user.landmark = target.landmark;
      account.user.state = target.state;
      account.user.city = target.city;
      account.user.pincode = target.pincode;
      account.user.lat = target.lat;
      account.user.lng = target.lng;
    }
    account.user.updatedAt = target.updatedAt;
    persistStore();
    res.json({ address: target, addresses: list, user: account.user });
  });

  app.delete('/api/user/addresses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const account = accountsByUid.get(req.session!.uid);
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const list = Array.isArray(account.user.savedAddresses) ? account.user.savedAddresses : [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Saved address not found' });
      return;
    }
    const [removed] = list.splice(idx, 1);
    if (removed.isDefault && list.length > 0) {
      list[0].isDefault = true;
      account.user.houseNo = list[0].houseNo;
      account.user.area = list[0].area;
      account.user.state = list[0].state;
      account.user.city = list[0].city;
      account.user.pincode = list[0].pincode;
      account.user.lat = list[0].lat;
      account.user.lng = list[0].lng;
    }
    account.user.savedAddresses = list;
    account.user.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ addresses: list, user: account.user });
  });

  // ---------------------------------------------------------------------------
  // India Geo Proxy Endpoints (India Post Pincode + OpenStreetMap Nominatim)
  // ---------------------------------------------------------------------------
  const pincodeCache = new Map<string, { data: PincodeLookupResult; expiresAt: number }>();
  const CURATED_PINCODE_PREFIX_CITY: Array<{ prefix: string; city: string; state: string }> = [
    { prefix: '110', city: 'Delhi', state: 'Delhi (NCT)' },
    { prefix: '121', city: 'Faridabad', state: 'Haryana' },
    { prefix: '122', city: 'Gurugram', state: 'Haryana' },
    { prefix: '160', city: 'Chandigarh', state: 'Chandigarh (UT)' },
    { prefix: '2010', city: 'Ghaziabad', state: 'Uttar Pradesh' },
    { prefix: '2013', city: 'Noida', state: 'Uttar Pradesh' },
    { prefix: '208', city: 'Kanpur', state: 'Uttar Pradesh' },
    { prefix: '211', city: 'Prayagraj', state: 'Uttar Pradesh' },
    { prefix: '221', city: 'Varanasi', state: 'Uttar Pradesh' },
    { prefix: '226', city: 'Lucknow', state: 'Uttar Pradesh' },
    { prefix: '250', city: 'Meerut', state: 'Uttar Pradesh' },
    { prefix: '282', city: 'Agra', state: 'Uttar Pradesh' },
    { prefix: '302', city: 'Jaipur', state: 'Rajasthan' },
    { prefix: '380', city: 'Ahmedabad', state: 'Gujarat' },
    { prefix: '395', city: 'Surat', state: 'Gujarat' },
    { prefix: '400', city: 'Mumbai', state: 'Maharashtra' },
    { prefix: '411', city: 'Pune', state: 'Maharashtra' },
    { prefix: '440', city: 'Nagpur', state: 'Maharashtra' },
    { prefix: '452', city: 'Indore', state: 'Madhya Pradesh' },
    { prefix: '462', city: 'Bhopal', state: 'Madhya Pradesh' },
    { prefix: '500', city: 'Hyderabad', state: 'Telangana' },
    { prefix: '560', city: 'Bengaluru', state: 'Karnataka' },
    { prefix: '600', city: 'Chennai', state: 'Tamil Nadu' },
    { prefix: '682', city: 'Kochi', state: 'Kerala' },
    { prefix: '700', city: 'Kolkata', state: 'West Bengal' },
    { prefix: '751', city: 'Bhubaneswar', state: 'Odisha' },
    { prefix: '781', city: 'Guwahati', state: 'Assam' },
    { prefix: '800', city: 'Patna', state: 'Bihar' },
    { prefix: '834', city: 'Ranchi', state: 'Jharkhand' },
  ];

  app.get('/api/geo/pincode/:pin', async (req, res) => {
    const pin = sanitizeStr(req.params.pin, 6);
    if (!isValidIndianPincode(pin)) {
      res.status(400).json({
        valid: false,
        pincode: pin,
        state: '',
        city: '',
        district: '',
        areas: [],
        lat: 0,
        lng: 0,
        source: 'offline-fallback',
        error: 'Invalid pincode',
      });
      return;
    }

    const cached = pincodeCache.get(pin);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
        signal: AbortSignal.timeout(4500),
      });
      if (response.ok) {
        const payload = (await response.json()) as Array<{
          Status?: string;
          PostOffice?: Array<{
            Name?: string;
            Block?: string;
            District?: string;
            Division?: string;
            State?: string;
          }> | null;
        }>;
        const first = Array.isArray(payload) ? payload[0] : undefined;
        if (first?.Status === 'Success' && Array.isArray(first.PostOffice) && first.PostOffice.length > 0) {
          const sample = first.PostOffice[0];
          const state = normalizeIndianStateName(sample.State || '');
          const district = normalizeIndianCityName(sample.District || '', state);
          const block = sample.Block && sample.Block !== 'NA' ? normalizeIndianCityName(sample.Block, state) : '';
          const city =
            (block && getCitiesByState(state).some((c) => c.name.toLowerCase() === block.toLowerCase()) ? block : '') ||
            district;
          const areas = Array.from(
            new Set(
              first.PostOffice.map((po) => (po.Name || '').trim()).filter(Boolean)
            )
          ).slice(0, 12);
          const coords = getCityCoordinates(city, state);
          const result: PincodeLookupResult = {
            valid: true,
            pincode: pin,
            state,
            city,
            district,
            areas,
            lat: coords.lat,
            lng: coords.lng,
            source: 'india-post',
          };
          pincodeCache.set(pin, { data: result, expiresAt: Date.now() + 60 * 60 * 1000 });
          res.json(result);
          return;
        }
        if (first?.Status === 'Error') {
          res.status(404).json({
            valid: false,
            pincode: pin,
            state: '',
            city: '',
            district: '',
            areas: [],
            lat: 0,
            lng: 0,
            source: 'india-post',
            error: 'Invalid pincode',
          });
          return;
        }
      }
    } catch {
      // Fallback below if external postal API is temporarily unreachable
    }

    const prefixMatch = CURATED_PINCODE_PREFIX_CITY.find((entry) => pin.startsWith(entry.prefix));
    if (prefixMatch) {
      const coords = getCityCoordinates(prefixMatch.city, prefixMatch.state);
      const fallback: PincodeLookupResult = {
        valid: true,
        pincode: pin,
        state: prefixMatch.state,
        city: prefixMatch.city,
        district: prefixMatch.city,
        areas: [`${prefixMatch.city} Central`],
        lat: coords.lat,
        lng: coords.lng,
        source: 'offline-fallback',
      };
      pincodeCache.set(pin, { data: fallback, expiresAt: Date.now() + 5 * 60 * 1000 });
      res.json(fallback);
      return;
    }

    res.status(404).json({
      valid: false,
      pincode: pin,
      state: '',
      city: '',
      district: '',
      areas: [],
      lat: 0,
      lng: 0,
      source: 'offline-fallback',
      error: 'Invalid pincode',
    });
  });

  app.get('/api/geo/search', async (req, res) => {
    const q = sanitizeStr(req.query.q, 140);
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }

    const lower = q.toLowerCase();
    const localSuggestions: GeoSearchSuggestion[] = INDIAN_CITIES.filter(
      (c) => c.name.toLowerCase().includes(lower) || c.state.toLowerCase().includes(lower)
    )
      .slice(0, 5)
      .map((c) => ({
        label: `${c.name}, ${c.state}`,
        area: c.name,
        city: c.name,
        state: c.state,
        pincode: getDefaultSamplePincodeForCity(c.name),
        lat: c.lat,
        lng: c.lng,
      }));

    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`,
        {
          headers: {
            'User-Agent': 'ServiceCompanyApp/1.0',
            'Accept-Language': 'en',
          },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (nomRes.ok) {
        const items = (await nomRes.json()) as Array<{
          display_name?: string;
          lat?: string;
          lon?: string;
          address?: {
            suburb?: string;
            neighbourhood?: string;
            road?: string;
            city?: string;
            town?: string;
            village?: string;
            state_district?: string;
            state?: string;
            postcode?: string;
          };
        }>;
        const remoteSuggestions: GeoSearchSuggestion[] = (items || [])
          .map((item) => {
            const addr = item.address || {};
            const state = normalizeIndianStateName(addr.state || '');
            const city = normalizeIndianCityName(addr.city || addr.town || addr.state_district || '', state);
            const area = addr.suburb || addr.neighbourhood || addr.road || addr.village || city || '';
            const rawPin = (addr.postcode || '').replace(/\D/g, '').slice(0, 6);
            return {
              label: item.display_name || `${area}, ${city}, ${state}`,
              area,
              city: city || area,
              state: state || getStateForCity(city),
              pincode: isValidIndianPincode(rawPin) ? rawPin : '',
              lat: Number(item.lat),
              lng: Number(item.lon),
            };
          })
          .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));

        const merged = [...remoteSuggestions];
        for (const loc of localSuggestions) {
          if (!merged.some((m) => m.city.toLowerCase() === loc.city.toLowerCase())) {
            merged.push(loc);
          }
        }
        res.json({ results: merged.slice(0, 8) });
        return;
      }
    } catch {
      // Serve local suggestions gracefully when Nominatim is unavailable
    }

    res.json({ results: localSuggestions });
  });

  app.get('/api/geo/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    try {
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
        {
          headers: {
            'User-Agent': 'ServiceCompanyApp/1.0',
            'Accept-Language': 'en',
          },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (nomRes.ok) {
        const data = (await nomRes.json()) as {
          display_name?: string;
          address?: {
            suburb?: string;
            neighbourhood?: string;
            road?: string;
            city?: string;
            town?: string;
            village?: string;
            state_district?: string;
            state?: string;
            postcode?: string;
          };
        };
        const addr = data?.address || {};
        const state = normalizeIndianStateName(addr.state || '');
        const city = normalizeIndianCityName(addr.city || addr.town || addr.state_district || '', state);
        const rawPin = (addr.postcode || '').replace(/\D/g, '').slice(0, 6);
        const result: ReverseGeocodeResult = {
          state: state || getStateForCity(city) || 'Delhi (NCT)',
          city: city || addr.village || 'Delhi',
          pincode: isValidIndianPincode(rawPin) ? rawPin : '',
          area: addr.suburb || addr.neighbourhood || addr.village || city || '',
          street: addr.road || '',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          displayName: data.display_name,
        };
        res.json(result);
        return;
      }
    } catch {
      // Nearest city fallback below
    }

    let nearest = INDIAN_CITIES[0];
    let minKm = Number.POSITIVE_INFINITY;
    for (const c of INDIAN_CITIES) {
      const d = calculateHaversineKm(lat, lng, c.lat, c.lng);
      if (d < minKm) {
        minKm = d;
        nearest = c;
      }
    }
    res.json({
      state: nearest.state,
      city: nearest.name,
      pincode: getDefaultSamplePincodeForCity(nearest.name),
      area: nearest.name,
      street: '',
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      displayName: `${nearest.name}, ${nearest.state}`,
    } satisfies ReverseGeocodeResult);
  });

  app.post('/api/location-waitlist', (req, res) => {
    const b = req.body || {};
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80));
    const city = normalizeIndianCityName(sanitizeStr(b.city, 80), state);
    const pincode = sanitizeStr(b.pincode, 6);
    const contact = sanitizeStr(b.contact, 120);
    const categorySlug = sanitizeStr(b.categorySlug, 64) || undefined;
    if (!city || contact.length < 5) {
      res.status(400).json({ error: 'Please provide your city and a valid phone or email.' });
      return;
    }
    const entry: AreaWaitlistEntry = {
      id: `wl_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
      state: state || getStateForCity(city) || 'India',
      city,
      pincode: isValidIndianPincode(pincode) ? pincode : undefined,
      contact,
      categorySlug,
      createdAt: new Date().toISOString(),
    };
    areaWaitlistStore.unshift(entry);
    persistStore();
    res.status(201).json({ entry });
  });

  // ---------------------------------------------------------------------------
  // In-App Notifications
  // ---------------------------------------------------------------------------
  app.get('/api/notifications/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const uid = req.session!.uid;
    const list = notificationsStore.filter((n) => n.recipientUid === uid).slice(0, 40);
    res.json({ notifications: list });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const target = notificationsStore.find((n) => n.id === req.params.id && n.recipientUid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    target.read = true;
    persistStore();
    res.json({ notification: target });
  });

  // ---------------------------------------------------------------------------
  // Public Store Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/store/public', (_req, res) => {
    const demoEnabled = platformSettings.demoMode !== false;
    const approvedProviders = providersStore
      .filter((p) => p.status === 'approved' && (demoEnabled || !p.isDemo))
      .map((p) => ({
        ...p,
        customServices: (p.customServices || []).filter((s) => s.active && s.approvalStatus === 'approved'),
      }));
    const visibleReviews = demoEnabled ? reviewsStore : reviewsStore.filter((r) => !r.isDemo);
    res.json({
      categories: categoriesStore,
      services: servicesStore,
      providers: approvedProviders,
      reviews: visibleReviews,
      settings: platformSettings,
    });
  });

  app.get('/api/store/professionals', (req, res) => {
    const category = sanitizeStr(req.query.category, 64) || 'all';
    const state = sanitizeStr(req.query.state, 80) || 'all';
    const city = sanitizeStr(req.query.city, 80) || 'all';
    const pincode = sanitizeStr(req.query.pincode, 6);
    const area = sanitizeStr(req.query.area, 80) || 'all';
    const query = sanitizeStr(req.query.q, 120);
    const minRating = Number(req.query.minRating) || 0;
    const customerLat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const customerLng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
    const sessionSeed = sanitizeStr(req.query.sessionSeed, 64) || 'api-session';
    const sortByRaw = sanitizeStr(req.query.sort, 30);
    const sortBy: ProviderSortOption =
      sortByRaw === 'price_low' || sortByRaw === 'nearest' || sortByRaw === 'top_rated'
        ? sortByRaw
        : 'recommended';

    const list = filterProviders(providersStore, {
      category,
      state,
      city,
      pincode,
      area,
      query,
      minRating,
      demoMode: platformSettings.demoMode !== false,
      sessionSeed,
      sortBy,
      customerLat: Number.isFinite(customerLat) ? customerLat : undefined,
      customerLng: Number.isFinite(customerLng) ? customerLng : undefined,
    });
    res.json({ professionals: list, demoMode: platformSettings.demoMode !== false });
  });

  app.get('/api/store/slots', (req, res) => {
    const providerId = sanitizeStr(req.query.providerId, 128);
    const date = sanitizeStr(req.query.date, 20);
    const bookedSlots = new Set(
      bookingsStore
        .filter(
          (b) =>
            b.providerId === providerId &&
            b.date === date &&
            b.status !== 'Cancelled' &&
            b.status !== 'Rejected'
        )
        .map((b) => b.timeSlot)
    );
    const provider = providersStore.find((p) => p.uid === providerId);
    const isHoliday = Boolean(provider?.holidays?.includes(date));

    res.json({
      isHoliday,
      slots: TIME_SLOTS.map((slot) => ({
        slot,
        available: !isHoliday && !bookedSlots.has(slot),
      })),
    });
  });

  // ---------------------------------------------------------------------------
  // Provider Self-Service Endpoints (Scoped to Authenticated Provider)
  // ---------------------------------------------------------------------------
  app.patch('/api/store/providers/me', requireRole('provider', 'admin'), (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const b = req.body || {};
    if (typeof b.skills === 'string' && sanitizeStr(b.skills, 600).length >= 5) {
      target.skills = sanitizeStr(b.skills, 600);
    }
    if (typeof b.bio === 'string' && sanitizeStr(b.bio, 600).length >= 5) {
      target.bio = sanitizeStr(b.bio, 600);
    }
    if (typeof b.businessType === 'string' && sanitizeStr(b.businessType, 60).length >= 2) {
      target.businessType = sanitizeStr(b.businessType, 60) as BusinessProviderType;
    }
    if (typeof b.pricePerVisit === 'number' && b.pricePerVisit >= 99 && b.pricePerVisit <= 50000) {
      target.pricePerVisit = b.pricePerVisit;
    }
    if (typeof b.experienceYears === 'number' && b.experienceYears >= 0 && b.experienceYears <= 60) {
      target.experienceYears = b.experienceYears;
    }
    if (typeof b.workingHours === 'string' && sanitizeStr(b.workingHours, 60).length >= 3) {
      target.workingHours = sanitizeStr(b.workingHours, 60);
    }
    if (Array.isArray(b.areas) && b.areas.length > 0) {
      target.areas = b.areas.slice(0, 15).map((a: unknown) => sanitizeStr(a, 60)).filter(Boolean);
    }
    if (typeof b.state === 'string' && sanitizeStr(b.state, 80).length >= 2) {
      target.state = normalizeIndianStateName(sanitizeStr(b.state, 80));
    }
    if (Array.isArray(b.cities) && b.cities.length > 0) {
      target.cities = b.cities.slice(0, 20).map((c: unknown) => sanitizeStr(c, 60)).filter(Boolean);
    }
    if (Array.isArray(b.servicePincodes)) {
      target.servicePincodes = Array.from(
        new Set(
          b.servicePincodes
            .slice(0, 50)
            .map((pin: unknown) => sanitizeStr(pin, 6))
            .filter((pin: string) => isValidIndianPincode(pin))
        )
      );
    }
    if (typeof b.lat === 'number' && Number.isFinite(b.lat) && b.lat >= -90 && b.lat <= 90) {
      target.lat = Number(b.lat.toFixed(6));
    }
    if (typeof b.lng === 'number' && Number.isFinite(b.lng) && b.lng >= -180 && b.lng <= 180) {
      target.lng = Number(b.lng.toFixed(6));
    }
    if (Array.isArray(b.languages) && b.languages.length > 0) {
      target.languages = b.languages.slice(0, 8).map((l: unknown) => sanitizeStr(l, 30)).filter(Boolean);
    }
    if (Array.isArray(b.categories) && b.categories.length > 0) {
      target.categories = b.categories.slice(0, 12).map((c: unknown) => sanitizeStr(c, 64)).filter(Boolean);
    }
    if (typeof b.photoUrl === 'string') {
      const nextPhoto = sanitizeImageRef(b.photoUrl, '');
      if (nextPhoto) target.photoUrl = nextPhoto;
    }
    if (Array.isArray(b.workGallery)) {
      const nextGallery = b.workGallery.slice(0, 6).map((g: unknown) => sanitizeImageRef(g, '')).filter(Boolean);
      if (nextGallery.length > 0) target.workGallery = nextGallery;
    }
    target.updatedAt = new Date().toISOString();
    persistStore();
    io.emit('catalog:updated', { type: 'provider_updated' });
    res.json({ provider: target });
  });

  app.patch('/api/provider/schedule', requireRole('provider'), (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const b = req.body || {};
    if (Array.isArray(b.workingDays)) {
      target.workingDays = b.workingDays.slice(0, 7).map((d: unknown) => sanitizeStr(d, 20)).filter(Boolean);
    }
    if (typeof b.workingHours === 'string' && sanitizeStr(b.workingHours, 60).length >= 3) {
      target.workingHours = sanitizeStr(b.workingHours, 60);
    }
    if (Array.isArray(b.holidays)) {
      target.holidays = b.holidays
        .slice(0, 30)
        .map((d: unknown) => sanitizeStr(d, 20))
        .filter((d: string) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d));
    }
    if (b.availability === 'Today' || b.availability === 'Tomorrow') {
      target.availability = b.availability;
    }
    target.updatedAt = new Date().toISOString();
    persistStore();
    io.emit('catalog:updated', { type: 'provider_schedule_updated' });
    res.json({ provider: target });
  });

  app.post('/api/provider/services', requireRole('provider'), (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const b = req.body || {};
    const title = sanitizeStr(b.title, 100);
    const description = sanitizeStr(b.description, 360);
    const categoryId = sanitizeStr(b.categoryId || target.categories[0] || 'home-repair', 64);
    const price = Math.max(50, Math.min(50000, Number(b.price) || 299));
    const durationMins = Math.max(15, Math.min(480, Number(b.durationMins) || 45));
    if (title.length < 2) {
      res.status(400).json({ error: 'Service title must be at least 2 characters.' });
      return;
    }
    const now = new Date().toISOString();
    const svc: ProviderCustomService = {
      id: `csvc_${crypto.randomUUID().slice(0, 10)}`,
      categoryId,
      title,
      description: description || 'Professional doorstep visit',
      price,
      durationMins,
      imageUrl: sanitizeImageRef(b.imageUrl, '') || undefined,
      active: b.active !== false,
      approvalStatus: platformSettings.requireServiceApproval ? 'pending' : 'approved',
      createdAt: now,
      updatedAt: now,
    };
    target.customServices = [svc, ...(target.customServices || [])];
    target.updatedAt = now;
    persistStore();
    io.emit('catalog:updated', { type: 'provider_service_added' });
    res.status(201).json({ service: svc, provider: target });
  });

  app.patch('/api/provider/services/:serviceId', requireRole('provider'), (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const svc = (target.customServices || []).find((s) => s.id === req.params.serviceId);
    if (!svc) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    const b = req.body || {};
    if (typeof b.title === 'string' && sanitizeStr(b.title, 100).length >= 2) svc.title = sanitizeStr(b.title, 100);
    if (typeof b.description === 'string') svc.description = sanitizeStr(b.description, 360);
    if (typeof b.categoryId === 'string' && sanitizeStr(b.categoryId, 64)) svc.categoryId = sanitizeStr(b.categoryId, 64);
    if (typeof b.price === 'number' && b.price >= 50 && b.price <= 50000) svc.price = b.price;
    if (typeof b.durationMins === 'number' && b.durationMins >= 15 && b.durationMins <= 480) svc.durationMins = b.durationMins;
    if (typeof b.active === 'boolean') svc.active = b.active;
    if (typeof b.imageUrl === 'string') {
      const cleanImg = sanitizeImageRef(b.imageUrl, '');
      if (cleanImg) svc.imageUrl = cleanImg;
    }
    svc.updatedAt = new Date().toISOString();
    target.updatedAt = svc.updatedAt;
    persistStore();
    io.emit('catalog:updated', { type: 'provider_service_updated' });
    res.json({ service: svc, provider: target });
  });

  app.delete('/api/provider/services/:serviceId', requireRole('provider'), (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.session!.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const prevLen = (target.customServices || []).length;
    target.customServices = (target.customServices || []).filter((s) => s.id !== req.params.serviceId);
    if (target.customServices.length === prevLen) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    target.updatedAt = new Date().toISOString();
    persistStore();
    io.emit('catalog:updated', { type: 'provider_service_deleted' });
    res.json({ deleted: true, provider: target });
  });

  app.get('/api/provider/earnings', requireRole('provider'), (req: AuthenticatedRequest, res) => {
    const uid = req.session!.uid;
    const providerBookings = bookingsStore.filter((b) => b.providerId === uid);
    const completed = providerBookings.filter((b) => b.status === 'Completed');
    const pendingPayoutJobs = providerBookings.filter(
      (b) => b.status === 'Accepted' || (b.status === 'Completed' && b.paymentStatus !== 'Paid')
    );
    const totalEarnings = completed.reduce((sum, b) => sum + (b.price || 0), 0);
    const pendingPayouts = pendingPayoutJobs.reduce((sum, b) => sum + (b.price || 0), 0);
    res.json({
      completedCount: completed.length,
      totalEarnings,
      pendingPayouts,
      recentCompleted: completed.slice(0, 20).map((b) => sanitizeBookingForViewer(b, 'provider', uid)),
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/store/admin/overview', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const users = Array.from(accountsByUid.values()).map((a) => ({
      ...a.user,
      idProofType: a.idProofType,
      idProofRef: a.idProofRef,
    }));
    res.json({
      stats: computeAdminStats(),
      users,
      providers: providersStore,
      bookings: bookingsStore.map((b) => sanitizeBookingForViewer(b, 'admin', req.session!.uid)),
      categories: categoriesStore,
      services: servicesStore,
      reviews: reviewsStore,
      settings: platformSettings,
      activityLogs: adminActivityLogs.slice(0, 100),
      notificationLogs,
    });
  });

  app.get('/api/store/firebase-admin/overview', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const users = Array.from(accountsByUid.values()).map((a) => ({
      ...a.user,
      idProofType: a.idProofType,
      idProofRef: a.idProofRef,
    }));
    res.json({
      stats: computeAdminStats(),
      users,
      providers: providersStore,
      bookings: bookingsStore.map((b) => sanitizeBookingForViewer(b, 'admin', req.session!.uid)),
      categories: categoriesStore,
      services: servicesStore,
      reviews: reviewsStore,
      settings: platformSettings,
      activityLogs: adminActivityLogs.slice(0, 100),
      notificationLogs,
    });
  });

  app.get('/api/admin/providers/:uid/documents', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const doc = privateDocsStore.get(req.params.uid);
    if (!doc) {
      res.status(404).json({ error: 'No verification documents uploaded for this provider.' });
      return;
    }
    const decrypted = decryptSensitiveJson(doc.encryptedPayload) || {};
    recordAdminAction(
      req.session!.uid,
      'Viewed Verification Documents',
      'provider',
      req.params.uid,
      `Inspected Aadhaar (${doc.maskedAadhaar}) and selfie`
    );
    persistStore();
    res.json({
      uid: doc.uid,
      idProofType: doc.idProofType,
      maskedAadhaar: doc.maskedAadhaar,
      consentAccepted: doc.consentAccepted,
      consentTimestamp: doc.consentTimestamp,
      submittedAt: doc.submittedAt,
      aadhaarFrontImage: decrypted.aadhaarFrontImage || '',
      aadhaarBackImage: decrypted.aadhaarBackImage || '',
      selfieImage: decrypted.selfieImage || '',
    });
  });

  app.patch('/api/admin/providers/:uid/application', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const target = providersStore.find((p) => p.uid === req.params.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider application not found' });
      return;
    }
    const action = sanitizeStr(req.body?.action, 30);
    const note = sanitizeStr(req.body?.note || '', 400);
    const now = new Date().toISOString();

    if (action === 'approve') {
      target.status = 'approved';
      target.reviewComment = note || 'Application approved. Welcome to Service Company!';
      emitInAppNotification(
        target.uid,
        'Application Approved',
        'Congratulations! Your Service Provider application is approved. Your profile is now live to customers.',
        'application',
        '/dashboard/provider'
      );
      recordAdminAction(req.session!.uid, 'Approved Provider Application', 'provider', target.uid, target.fullName);
    } else if (action === 'reject') {
      if (note.length < 3) {
        res.status(400).json({ error: 'Please provide a brief rejection reason.' });
        return;
      }
      target.status = 'rejected';
      target.reviewComment = note;
      emitInAppNotification(
        target.uid,
        'Application Rejected',
        `Your application was declined: ${note}`,
        'application',
        '/dashboard/provider'
      );
      recordAdminAction(req.session!.uid, 'Rejected Provider Application', 'provider', target.uid, `${target.fullName}: ${note}`);
    } else if (action === 'request_info') {
      if (note.length < 3) {
        res.status(400).json({ error: 'Please describe what additional info or document is needed.' });
        return;
      }
      target.status = 'info_requested';
      target.reviewComment = note;
      emitInAppNotification(
        target.uid,
        'More Information Requested',
        `Admin requested an update on your application: ${note}`,
        'application',
        '/dashboard/provider'
      );
      recordAdminAction(req.session!.uid, 'Requested More Info', 'provider', target.uid, `${target.fullName}: ${note}`);
    } else {
      res.status(400).json({ error: 'Invalid application action. Use approve, reject, or request_info.' });
      return;
    }

    target.updatedAt = now;
    persistStore();
    io.emit('catalog:updated', { type: 'provider_application_reviewed', uid: target.uid });
    res.json({ provider: target });
  });

  app.patch('/api/store/providers/:uid/status', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const status = sanitizeStr(req.body?.status, 30) as ProviderApprovalStatus;
    if (!['pending', 'approved', 'rejected', 'info_requested', 'suspended', 'blocked'].includes(status)) {
      res.status(400).json({ error: 'Invalid provider status' });
      return;
    }
    const target = providersStore.find((p) => p.uid === req.params.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    target.status = status;
    target.updatedAt = new Date().toISOString();
    recordAdminAction(req.session!.uid, `Set Provider Status -> ${status}`, 'provider', target.uid, target.fullName);
    persistStore();
    io.emit('catalog:updated', { type: 'provider_status_changed', uid: target.uid });
    res.json({ provider: target });
  });

  app.patch('/api/store/firebase-admin/providers/:uid/status', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const status = sanitizeStr(req.body?.status, 30) as ProviderApprovalStatus;
    if (!['pending', 'approved', 'rejected', 'info_requested', 'suspended', 'blocked'].includes(status)) {
      res.status(400).json({ error: 'Invalid provider status' });
      return;
    }
    const target = providersStore.find((p) => p.uid === req.params.uid);
    if (!target) {
      res.status(404).json({ error: 'Provider not found in server directory' });
      return;
    }
    target.status = status;
    target.updatedAt = new Date().toISOString();
    recordAdminAction(req.session!.uid, `Set Provider Status -> ${status}`, 'provider', target.uid, target.fullName);
    persistStore();
    io.emit('catalog:updated', { type: 'provider_status_changed', uid: target.uid });
    res.json({ provider: target });
  });

  app.delete('/api/admin/providers/:uid', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const idx = providersStore.findIndex((p) => p.uid === req.params.uid);
    if (idx < 0) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    const removed = providersStore[idx];
    providersStore.splice(idx, 1);
    privateDocsStore.delete(req.params.uid);

    const acc = accountsByUid.get(req.params.uid);
    if (acc) {
      accountsByUid.delete(req.params.uid);
      accountsByEmail.delete(acc.user.email.toLowerCase());
      accountsByPhone.delete(normalizePhone(acc.user.phone));
    }
    recordAdminAction(req.session!.uid, 'Deleted Provider', 'provider', req.params.uid, removed.fullName);
    persistStore();
    io.emit('catalog:updated', { type: 'provider_deleted', uid: req.params.uid });
    res.json({ deleted: true });
  });

  app.patch('/api/admin/users/:uid/block', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const acc = accountsByUid.get(req.params.uid);
    if (!acc) {
      res.status(404).json({ error: 'User account not found' });
      return;
    }
    const blocked = Boolean(req.body?.blocked);
    acc.user.blocked = blocked;
    acc.user.updatedAt = new Date().toISOString();
    recordAdminAction(
      req.session!.uid,
      blocked ? 'Blocked User Account' : 'Unblocked User Account',
      acc.user.role === 'provider' ? 'provider' : 'customer',
      acc.user.uid,
      `${acc.user.fullName} (${acc.user.email})`
    );
    persistStore();
    res.json({ user: acc.user });
  });

  app.patch('/api/admin/provider-services/:providerUid/:serviceId', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const provider = providersStore.find((p) => p.uid === req.params.providerUid);
    const svc = (provider?.customServices || []).find((s) => s.id === req.params.serviceId);
    if (!provider || !svc) {
      res.status(404).json({ error: 'Provider custom service not found' });
      return;
    }
    const status = sanitizeStr(req.body?.approvalStatus, 20);
    if (!['approved', 'pending', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid service approval status' });
      return;
    }
    svc.approvalStatus = status as 'approved' | 'pending' | 'rejected';
    svc.updatedAt = new Date().toISOString();
    recordAdminAction(req.session!.uid, `Service Review -> ${status}`, 'service', svc.id, `${provider.fullName}: ${svc.title}`);
    persistStore();
    io.emit('catalog:updated', { type: 'provider_service_reviewed' });
    res.json({ service: svc });
  });

  app.patch('/api/admin/bookings/:id', requireAdminOrFirebaseAdmin, async (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const action = sanitizeStr(req.body?.action, 30);
    const now = new Date().toISOString();

    if (action === 'approve') {
      booking.status = 'Accepted';
      booking.liveStage = booking.liveStage === 'Booking Confirmed' ? 'Professional Assigned' : booking.liveStage;
      booking.acceptedAt = booking.acceptedAt || now;
      if (!booking.completionOtp) booking.completionOtp = generateServiceOtp();
      recordAdminAction(req.session!.uid, 'Approved Booking', 'booking', booking.id, booking.bookingCode);
      await dispatchBookingNotifications('booking_accepted', booking);
    } else if (action === 'cancel') {
      booking.status = 'Cancelled';
      recordAdminAction(req.session!.uid, 'Cancelled Booking', 'booking', booking.id, booking.bookingCode);
      await dispatchBookingNotifications('booking_cancelled', booking);
    } else if (action === 'complete') {
      booking.status = 'Completed';
      booking.liveStage = 'Completed';
      booking.completedAt = now;
      recordAdminAction(req.session!.uid, 'Marked Booking Completed', 'booking', booking.id, booking.bookingCode);
      await dispatchBookingNotifications('booking_completed', booking);
    } else if (action === 'reassign') {
      const newProviderId = sanitizeStr(req.body?.providerId, 128);
      const newProvider = providersStore.find((p) => p.uid === newProviderId && p.status === 'approved');
      if (!newProvider) {
        res.status(400).json({ error: 'Select a valid approved provider to reassign.' });
        return;
      }
      const oldName = booking.providerName;
      booking.reassignedFrom = oldName;
      booking.providerId = newProvider.uid;
      booking.providerName = newProvider.fullName;
      booking.providerPhone = newProvider.whatsappPhone;
      booking.status = 'Accepted';
      booking.liveStage = 'Professional Assigned';
      booking.acceptedAt = now;
      emitInAppNotification(
        booking.customerId,
        'Professional Reassigned',
        `Your booking ${booking.bookingCode} has been assigned to ${newProvider.fullName}.`,
        'booking',
        '/my-bookings'
      );
      emitInAppNotification(
        newProvider.uid,
        'New Assigned Booking',
        `Admin assigned ${booking.bookingCode} (${booking.serviceTitle}) to you for ${booking.date}.`,
        'booking',
        '/dashboard/provider'
      );
      recordAdminAction(req.session!.uid, 'Reassigned Booking', 'booking', booking.id, `${booking.bookingCode}: ${oldName} -> ${newProvider.fullName}`);
    } else {
      res.status(400).json({ error: 'Invalid booking admin action' });
      return;
    }

    booking.updatedAt = now;
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, 'admin', req.session!.uid) });
  });

  app.delete('/api/admin/reviews/:id', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const idx = reviewsStore.findIndex((r) => r.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Review not found' });
      return;
    }
    const [removed] = reviewsStore.splice(idx, 1);
    const provider = providersStore.find((p) => p.uid === removed.providerId);
    if (provider) {
      const remaining = reviewsStore.filter((r) => r.providerId === provider.uid);
      if (remaining.length > 0) {
        const sum = remaining.reduce((acc, item) => acc + item.rating, 0);
        provider.reviewCount = remaining.length;
        provider.ratingAvg = Number((sum / remaining.length).toFixed(2));
      } else {
        provider.reviewCount = Math.max(0, provider.reviewCount - 1);
      }
      provider.updatedAt = new Date().toISOString();
    }
    recordAdminAction(req.session!.uid, 'Deleted Review', 'review', req.params.id, `${removed.customerName}: "${removed.comment.slice(0, 60)}"`);
    persistStore();
    io.emit('catalog:updated', { type: 'review_deleted' });
    res.json({ deleted: true });
  });

  app.patch('/api/admin/settings', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    let changed = false;
    const details: string[] = [];
    if (typeof req.body?.requireServiceApproval === 'boolean') {
      platformSettings.requireServiceApproval = req.body.requireServiceApproval;
      details.push(`requireServiceApproval = ${platformSettings.requireServiceApproval}`);
      changed = true;
    }
    if (typeof req.body?.demoMode === 'boolean') {
      platformSettings.demoMode = req.body.demoMode;
      details.push(`demoMode = ${platformSettings.demoMode}`);
      changed = true;
    }
    if (changed) {
      recordAdminAction(
        req.session!.uid,
        'Updated Platform Settings',
        'settings',
        'platformSettings',
        `Set ${details.join(', ')}`
      );
      persistStore();
      io.emit('catalog:updated', { type: 'settings_updated' });
    }
    res.json({ settings: platformSettings });
  });

  app.delete('/api/admin/demo-data', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const demoProviderIds = new Set(
      providersStore.filter((p) => p.isDemo).map((p) => p.uid)
    );
    const beforeProviders = providersStore.length;
    for (let i = providersStore.length - 1; i >= 0; i--) {
      if (providersStore[i].isDemo) providersStore.splice(i, 1);
    }
    const deletedProviders = beforeProviders - providersStore.length;

    const beforeBookings = bookingsStore.length;
    for (let i = bookingsStore.length - 1; i >= 0; i--) {
      if (bookingsStore[i].isDemo || demoProviderIds.has(bookingsStore[i].providerId)) {
        bookingsStore.splice(i, 1);
      }
    }
    const deletedBookings = beforeBookings - bookingsStore.length;

    const beforeReviews = reviewsStore.length;
    for (let i = reviewsStore.length - 1; i >= 0; i--) {
      if (reviewsStore[i].isDemo || demoProviderIds.has(reviewsStore[i].providerId)) {
        reviewsStore.splice(i, 1);
      }
    }
    const deletedReviews = beforeReviews - reviewsStore.length;

    platformSettings.demoMode = false;
    recordAdminAction(
      req.session!.uid,
      'Deleted All Demo Data',
      'settings',
      'demo-data',
      `Removed ${deletedProviders} demo pros, ${deletedBookings} demo bookings, ${deletedReviews} demo reviews; Demo Mode turned OFF.`
    );
    persistStore();
    io.emit('catalog:updated', { type: 'demo_data_deleted' });
    res.json({
      deletedProviders,
      deletedBookings,
      deletedReviews,
      settings: platformSettings,
    });
  });

  app.post('/api/admin/demo-data/reseed', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const existingProIds = new Set(providersStore.map((p) => p.uid));
    let insertedProviders = 0;
    for (const demoPro of INITIAL_PROVIDERS) {
      if (!existingProIds.has(demoPro.uid)) {
        providersStore.push({ ...demoPro, isDemo: true });
        existingProIds.add(demoPro.uid);
        insertedProviders++;
      }
    }

    const existingReviewIds = new Set(reviewsStore.map((r) => r.id));
    let insertedReviews = 0;
    for (const demoRev of INITIAL_REVIEWS) {
      if (!existingReviewIds.has(demoRev.id)) {
        reviewsStore.push({ ...demoRev, isDemo: true });
        existingReviewIds.add(demoRev.id);
        insertedReviews++;
      }
    }

    platformSettings.demoMode = true;
    backfillGeoMetadata();
    recordAdminAction(
      req.session!.uid,
      'Restored Demo Professionals',
      'settings',
      'demo-data',
      `Restored ${insertedProviders} demo professionals and ${insertedReviews} demo reviews; Demo Mode turned ON.`
    );
    persistStore();
    io.emit('catalog:updated', { type: 'demo_data_reseeded' });
    res.json({
      addedProviders: insertedProviders,
      addedReviews: insertedReviews,
      totalDemoProviders: providersStore.filter((p) => p.isDemo).length,
      settings: platformSettings,
    });
  });

  app.get('/api/admin/activity-logs', requireAdminOrFirebaseAdmin, (_req, res) => {
    res.json({ logs: adminActivityLogs.slice(0, 100) });
  });

  // Categories & Services CRUD (persist + broadcast live!)
  app.post('/api/store/categories', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const nameEn = sanitizeStr(b.nameEn, 80);
    const id = sanitizeStr(b.id || nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 64);
    if (!id || nameEn.length < 2) {
      res.status(400).json({ error: 'Category name is required' });
      return;
    }
    const existingIdx = categoriesStore.findIndex((c) => c.id === id);
    const now = new Date().toISOString();
    const rawGroup = sanitizeStr(b.group || 'home', 20);
    const group: ServiceGroup = rawGroup === 'men' || rawGroup === 'women' ? rawGroup : 'home';
    const cat: Category = {
      id,
      nameEn,
      nameHi: sanitizeStr(b.nameHi || nameEn, 100),
      descriptionEn: sanitizeStr(b.descriptionEn || 'Trusted local home service', 240),
      descriptionHi: sanitizeStr(b.descriptionHi || 'विश्वसनीय स्थानीय घरेलू सेवा', 300),
      iconKey: sanitizeStr(b.iconKey || 'wrench', 40),
      group,
      basePrice: Math.max(99, Number(b.basePrice) || 199),
      active: b.active !== false,
      sortOrder: existingIdx >= 0 ? categoriesStore[existingIdx].sortOrder : categoriesStore.length + 1,
      createdAt: existingIdx >= 0 ? categoriesStore[existingIdx].createdAt : now,
      updatedAt: now,
    };
    if (existingIdx >= 0) categoriesStore[existingIdx] = cat;
    else categoriesStore.push(cat);
    recordAdminAction(req.session!.uid, existingIdx >= 0 ? 'Updated Category' : 'Added Category', 'category', cat.id, `${cat.nameEn} (${group})`);
    persistStore();
    io.emit('catalog:updated', { type: 'category_saved', category: cat });
    res.status(existingIdx >= 0 ? 200 : 201).json({ category: cat });
  });

  app.delete('/api/store/categories/:id', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const idx = categoriesStore.findIndex((c) => c.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    const [removed] = categoriesStore.splice(idx, 1);
    recordAdminAction(req.session!.uid, 'Deleted Category', 'category', req.params.id, removed.nameEn);
    persistStore();
    io.emit('catalog:updated', { type: 'category_deleted', id: req.params.id });
    res.json({ deleted: true });
  });

  app.post('/api/store/services', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const titleEn = sanitizeStr(b.titleEn, 100);
    const categoryId = sanitizeStr(b.categoryId, 64);
    const id = sanitizeStr(b.id || `svc-${crypto.randomUUID().slice(0, 8)}`, 64);
    if (!titleEn || !categoryId) {
      res.status(400).json({ error: 'Service title and category are required' });
      return;
    }
    const now = new Date().toISOString();
    const existingIdx = servicesStore.findIndex((s) => s.id === id);
    const svc: ServiceItem = {
      id,
      categoryId,
      titleEn,
      titleHi: sanitizeStr(b.titleHi || titleEn, 120),
      descriptionEn: sanitizeStr(b.descriptionEn || 'Complete home inspection and service', 300),
      descriptionHi: sanitizeStr(b.descriptionHi || 'संपूर्ण घरेलू जांच और सेवा', 360),
      price: Math.max(50, Number(b.price) || 299),
      durationMins: Math.max(15, Number(b.durationMins) || 45),
      popular: Boolean(b.popular),
      active: b.active !== false,
      createdAt: existingIdx >= 0 ? servicesStore[existingIdx].createdAt : now,
      updatedAt: now,
    };
    if (existingIdx >= 0) servicesStore[existingIdx] = svc;
    else servicesStore.push(svc);
    recordAdminAction(req.session!.uid, existingIdx >= 0 ? 'Updated Service' : 'Added Service', 'service', svc.id, svc.titleEn);
    persistStore();
    io.emit('catalog:updated', { type: 'service_saved', service: svc });
    res.status(existingIdx >= 0 ? 200 : 201).json({ service: svc });
  });

  app.delete('/api/store/services/:id', requireAdminOrFirebaseAdmin, (req: AuthenticatedRequest, res) => {
    const idx = servicesStore.findIndex((s) => s.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Service not found' });
      return;
    }
    const [removed] = servicesStore.splice(idx, 1);
    recordAdminAction(req.session!.uid, 'Deleted Service', 'service', req.params.id, removed.titleEn);
    persistStore();
    io.emit('catalog:updated', { type: 'service_deleted', id: req.params.id });
    res.json({ deleted: true });
  });

  // ---------------------------------------------------------------------------
  // Bookings (Session-authenticated + cancellation stage guard)
  // ---------------------------------------------------------------------------
  app.get('/api/store/bookings', requireAuth, (req: AuthenticatedRequest, res) => {
    const { uid, role } = req.session!;
    if (role === 'admin') {
      res.json({ bookings: bookingsStore.map((b) => sanitizeBookingForViewer(b, 'admin', uid)) });
      return;
    }
    const filtered = bookingsStore
      .filter((b) => b.customerId === uid || b.providerId === uid)
      .map((b) => sanitizeBookingForViewer(b, role, uid));
    res.json({ bookings: filtered });
  });

  app.post('/api/store/bookings', requireAuth, async (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const requestedProviderId = sanitizeStr(b.providerId, 128);
    const provider = providersStore.find((p) => p.uid === requestedProviderId && p.status === 'approved');
    const providerName = provider?.fullName || sanitizeStr(b.providerName, 100);
    const providerPhone = provider?.whatsappPhone || normalizePhone(b.providerPhone);

    if (!requestedProviderId || (!provider && (!providerName || !/^[6-9][0-9]{9}$/.test(providerPhone)))) {
      res.status(400).json({ error: 'Selected provider is unavailable or not yet approved.' });
      return;
    }

    const rawMethod = sanitizeStr(b.paymentMethod, 30) as PaymentMethod;
    const validMethods: PaymentMethod[] = ['online_upi', 'online_card', 'online_netbanking', 'online_wallet', 'pay_after_service'];
    const paymentMethod: PaymentMethod = validMethods.includes(rawMethod) ? rawMethod : 'pay_after_service';
    const paymentRef = sanitizeStr(b.paymentRef || '', 120) || undefined;
    const isPaid = paymentMethod !== 'pay_after_service' && Boolean(paymentRef);
    const paymentStatus: PaymentStatus = isPaid
      ? 'Paid'
      : paymentMethod === 'pay_after_service'
      ? 'Pay on Visit'
      : 'Pending';

    const now = new Date().toISOString();
    const completionOtp = generateServiceOtp();
    const bookingCity = normalizeIndianCityName(sanitizeStr(b.city || '', 80) || 'Delhi', sanitizeStr(b.state, 80));
    const bookingState = normalizeIndianStateName(sanitizeStr(b.state, 80)) || getStateForCity(bookingCity) || 'Delhi (NCT)';
    const rawBookingPin = sanitizeStr(b.pincode, 6);
    const bookingCoords = getCityCoordinates(bookingCity, bookingState);
    const customerLat = typeof b.customerLat === 'number' && Number.isFinite(b.customerLat) ? Number(b.customerLat.toFixed(6)) : bookingCoords.lat;
    const customerLng = typeof b.customerLng === 'number' && Number.isFinite(b.customerLng) ? Number(b.customerLng.toFixed(6)) : bookingCoords.lng;
    const addrLabelRaw = sanitizeStr(b.addressType, 16) as AddressType;
    const addressType: AddressType | undefined =
      addrLabelRaw === 'Home' || addrLabelRaw === 'Work' || addrLabelRaw === 'Other' ? addrLabelRaw : undefined;

    const bookingPrice = Math.max(50, Number(b.price) || provider?.pricePerVisit || 249);
    const estimateData =
      b.estimateData && typeof b.estimateData === 'object'
        ? (b.estimateData as PriceEstimateResult)
        : undefined;
    const estimatePhotos = Array.isArray(b.estimatePhotos)
      ? b.estimatePhotos.slice(0, 3).map((p: unknown) => sanitizeImageRef(p, '')).filter(Boolean)
      : estimateData?.photos;
    const overchargeAlert = Boolean(
      estimateData &&
        Number(estimateData.maxPriceInr) > 0 &&
        bookingPrice > Number(estimateData.maxPriceInr) * 1.25
    );
    const overchargePercent = overchargeAlert && estimateData
      ? Math.round(((bookingPrice - estimateData.maxPriceInr) / estimateData.maxPriceInr) * 100)
      : undefined;
    const customerAccount = accountsByUid.get(req.session!.uid);

    const booking: Booking = {
      id: `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      bookingCode: `SC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: req.session!.uid,
      customerName: sanitizeStr(b.customerName, 100) || 'Customer',
      customerPhone: normalizePhone(b.customerPhone) || '9826000001',
      providerId: provider?.uid || requestedProviderId,
      providerName,
      providerPhone,
      serviceId: sanitizeStr(b.serviceId, 64) || 'custom-visit',
      serviceTitle: sanitizeStr(b.serviceTitle, 120) || 'Home Inspection Visit',
      packageName: sanitizeStr(b.packageName || '', 120) || undefined,
      categoryId: sanitizeStr(b.categoryId, 64) || provider?.categories[0] || 'plumber',
      price: bookingPrice,
      date: sanitizeStr(b.date, 20),
      timeSlot: sanitizeStr(b.timeSlot, 40),
      state: bookingState,
      city: bookingCity,
      pincode: isValidIndianPincode(rawBookingPin) ? rawBookingPin : undefined,
      address: sanitizeStr(b.address, 300),
      area: sanitizeStr(b.area, 80),
      buildingName: sanitizeStr(b.buildingName, 120) || undefined,
      street: sanitizeStr(b.street, 140) || undefined,
      landmark: sanitizeStr(b.landmark, 120) || undefined,
      addressType,
      instructions: sanitizeStr(b.instructions, 300) || undefined,
      customerLat,
      customerLng,
      notes: sanitizeStr(b.notes || '', 500),
      status: 'Pending',
      liveStage: 'Booking Confirmed',
      completionOtp,
      completionOtpVerified: false,
      paymentMethod,
      paymentStatus,
      paymentRef,
      paidAt: isPaid ? sanitizeStr(b.paidAt || now, 40) : undefined,
      reviewed: false,
      isDemo: Boolean(provider?.isDemo || b.isDemo),
      estimateData,
      estimatePhotos,
      overchargeAlert,
      overchargePercent,
      societyId: sanitizeStr(b.societyId, 64) || customerAccount?.user?.societyId,
      createdAt: now,
      updatedAt: now,
    };
    if (!booking.date || !booking.timeSlot || booking.address.length < 5) {
      res.status(400).json({ error: 'Please provide valid date, time slot, and service address.' });
      return;
    }
    bookingsStore.unshift(booking);
    emitInAppNotification(
      booking.providerId,
      'New Booking Request',
      `${booking.customerName} requested ${booking.serviceTitle} on ${booking.date} (${booking.timeSlot}).`,
      'booking',
      '/dashboard/provider'
    );
    persistStore();
    broadcastBookingEvent('booking:created', booking);
    const notification = await dispatchBookingNotifications('booking_created', booking);
    res.status(201).json({
      booking: sanitizeBookingForViewer(booking, 'customer', req.session!.uid),
      notification,
    });
  });

  app.patch('/api/store/bookings/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const nextStatus = sanitizeStr(req.body?.status, 20) as BookingStatus;
    const { uid, role } = req.session!;

    if (role === 'customer' && booking.customerId === uid && nextStatus === 'Cancelled') {
      if (!canCustomerCancelBooking(booking)) {
        res.status(400).json({
          error: 'This booking cannot be cancelled because the service has already started or completed.',
        });
        return;
      }
    }

    const allowed =
      role === 'admin' ||
      (booking.customerId === uid && canCustomerCancelBooking(booking) && nextStatus === 'Cancelled') ||
      (booking.providerId === uid && booking.status === 'Pending' && (nextStatus === 'Accepted' || nextStatus === 'Rejected')) ||
      (booking.providerId === uid && booking.status === 'Accepted' && nextStatus === 'Completed');

    if (!allowed) {
      res.status(403).json({ error: 'You are not permitted to perform this status change.' });
      return;
    }

    if (nextStatus === 'Completed' && role !== 'admin') {
      const enteredOtp = typeof req.body?.otp === 'string' ? req.body.otp : '';
      if (!verifyServiceOtpMatch(booking.completionOtp, enteredOtp)) {
        res.status(400).json({
          error: 'Invalid Completion OTP. Ask the customer for the 4-digit OTP shown on their booking card.',
        });
        return;
      }
      booking.completionOtpVerified = true;
      booking.completedAt = new Date().toISOString();
      booking.liveStage = 'Completed';
    } else if (nextStatus === 'Completed' && role === 'admin') {
      booking.completedAt = new Date().toISOString();
      booking.liveStage = 'Completed';
    }

    if (nextStatus === 'Accepted') {
      booking.acceptedAt = new Date().toISOString();
      booking.liveStage = 'Professional Assigned';
      if (!booking.completionOtp) {
        booking.completionOtp = generateServiceOtp();
      }
      emitInAppNotification(
        booking.customerId,
        'Booking Accepted',
        `${booking.providerName} accepted your booking ${booking.bookingCode} for ${booking.date}.`,
        'booking',
        '/my-bookings'
      );
    }

    booking.status = nextStatus;
    if (nextStatus === 'Completed' || nextStatus === 'Cancelled' || nextStatus === 'Rejected') {
      stopBookingTracking(booking);
    }
    booking.updatedAt = new Date().toISOString();

    let notification: NotificationDispatchRecord | undefined;
    if (nextStatus === 'Accepted') {
      notification = await dispatchBookingNotifications('booking_accepted', booking);
    } else if (nextStatus === 'Completed') {
      notification = await dispatchBookingNotifications('booking_completed', booking);
    } else if (nextStatus === 'Cancelled') {
      notification = await dispatchBookingNotifications('booking_cancelled', booking);
    } else if (nextStatus === 'Rejected') {
      notification = await dispatchBookingNotifications('booking_rejected', booking);
    }

    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({
      booking: sanitizeBookingForViewer(booking, role, uid),
      notification,
    });
  });

  app.patch('/api/store/bookings/:id/reschedule', requireAuth, (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const { uid, role } = req.session!;
    if (booking.customerId !== uid && role !== 'admin') {
      res.status(403).json({ error: 'Only the booking customer can reschedule this visit.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled' || booking.status === 'Rejected') {
      res.status(400).json({ error: 'Completed or cancelled bookings cannot be rescheduled.' });
      return;
    }
    const date = sanitizeStr(req.body?.date, 20);
    const timeSlot = sanitizeStr(req.body?.timeSlot, 40);
    if (!date || !timeSlot) {
      res.status(400).json({ error: 'Select a valid new date and time slot.' });
      return;
    }
    booking.date = date;
    booking.timeSlot = timeSlot;
    booking.updatedAt = new Date().toISOString();
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, role, uid) });
  });

  app.patch('/api/store/bookings/:id/stage', requireAuth, async (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const { uid, role } = req.session!;
    if (booking.customerId !== uid && booking.providerId !== uid && role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to update booking timeline stage.' });
      return;
    }
    if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
      res.status(400).json({ error: 'Cannot advance a cancelled or rejected booking.' });
      return;
    }
    const requestedStage = sanitizeStr(req.body?.stage, 40) as BookingStage;
    const allowedLiveStages: BookingStage[] = ['Booking Confirmed', 'Professional Assigned', 'On the Way', 'Service Started'];
    if (!allowedLiveStages.includes(requestedStage)) {
      res.status(400).json({ error: 'Use OTP verification to move to Completed stage.' });
      return;
    }
    if (requestedStage !== 'Booking Confirmed' && booking.status === 'Pending') {
      booking.status = 'Accepted';
      booking.acceptedAt = booking.acceptedAt || new Date().toISOString();
    }
    booking.liveStage = requestedStage;
    booking.updatedAt = new Date().toISOString();
    await featureHooks.onBookingStageUpdated(booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, role, uid) });
  });

  app.post('/api/store/bookings/:id/complete-with-otp', requireAuth, async (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const { uid, role } = req.session!;
    const allowDemoVerify = Boolean(req.body?.professionalVerificationDemo) && booking.customerId === uid;
    if (booking.providerId !== uid && role !== 'admin' && !allowDemoVerify) {
      res.status(403).json({ error: 'Only the assigned technician can complete this booking.' });
      return;
    }
    if (booking.status !== 'Accepted' && booking.status !== 'Pending') {
      res.status(400).json({ error: 'Booking cannot be completed in its current state.' });
      return;
    }
    if (booking.status === 'Pending' && !allowDemoVerify) {
      res.status(400).json({ error: 'Booking must be Accepted before entering the Completion OTP.' });
      return;
    }
    const enteredOtp = typeof req.body?.otp === 'string' ? req.body.otp : '';
    if (!verifyServiceOtpMatch(booking.completionOtp, enteredOtp)) {
      res.status(400).json({
        error: 'Incorrect Completion OTP. Please ask the customer to check their booking card for the 4-digit OTP.',
      });
      return;
    }
    const now = new Date().toISOString();
    booking.status = 'Completed';
    booking.liveStage = 'Completed';
    booking.completionOtpVerified = true;
    booking.completedAt = now;
    stopBookingTracking(booking);
    booking.updatedAt = now;
    const notification = await dispatchBookingNotifications('booking_completed', booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({
      booking: sanitizeBookingForViewer(booking, role, uid),
      notification,
    });
  });

  app.post('/api/bookings/:id/location', requireAuth, (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const { uid, role } = req.session!;
    if (booking.providerId !== uid && role !== 'admin') {
      res.status(403).json({ error: 'Only the assigned professional can share location for this booking.' });
      return;
    }
    if (booking.status !== 'Accepted' || (booking.liveStage !== 'On the Way' && booking.liveStage !== 'Service Started')) {
      res.status(400).json({ error: 'Location sharing is available only while a booking is On the Way or active.' });
      return;
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid GPS coordinates are required.' });
      return;
    }
    const tracking = applyLiveLocationUpdate(booking, lat, lng);
    persistStore();
    res.json({ tracking, booking: sanitizeBookingForViewer(booking, role, uid) });
  });

  app.post('/api/bookings/:id/location/stop', requireAuth, (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const { uid, role } = req.session!;
    if (booking.providerId !== uid && role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to stop location sharing for this booking.' });
      return;
    }
    stopBookingTracking(booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ trackingActive: false, booking: sanitizeBookingForViewer(booking, role, uid) });
  });

  app.patch('/api/store/bookings/:id/payment', requireAuth, async (req: AuthenticatedRequest, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (booking.customerId !== req.session!.uid && req.session!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to update payment for this booking.' });
      return;
    }
    if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
      res.status(400).json({ error: 'Cannot pay for a cancelled or rejected booking.' });
      return;
    }
    const rawMethod = sanitizeStr(req.body?.paymentMethod, 30) as PaymentMethod;
    const paymentRef = sanitizeStr(req.body?.paymentRef, 120);
    if (!['online_upi', 'online_card', 'online_netbanking', 'online_wallet'].includes(rawMethod) || !paymentRef) {
      res.status(400).json({ error: 'Valid online payment method and reference are required.' });
      return;
    }
    const now = new Date().toISOString();
    booking.paymentMethod = rawMethod;
    booking.paymentStatus = 'Paid';
    booking.paymentRef = paymentRef;
    booking.paidAt = sanitizeStr(req.body?.paidAt || now, 40);
    booking.updatedAt = now;
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    await featureHooks.onBookingPaymentPaid(booking);
    res.json({
      booking: sanitizeBookingForViewer(booking, req.session!.role, req.session!.uid),
    });
  });

  // Firebase-fallback booking persistence
  app.get('/api/store/firebase-bookings/:uid', (req, res) => {
    const uid = sanitizeStr(req.params.uid, 128);
    if (!uid) {
      res.status(400).json({ error: 'User ID required' });
      return;
    }
    const matched = bookingsStore
      .filter((b) => b.customerId === uid || b.providerId === uid)
      .map((b) =>
        sanitizeBookingForViewer(b, b.customerId === uid ? 'customer' : 'provider', uid)
      );
    res.json({ bookings: matched });
  });

  app.post('/api/store/firebase-bookings', async (req, res) => {
    const b = req.body || {};
    const customerId = sanitizeStr(b.customerId, 128);
    const providerId = sanitizeStr(b.providerId, 128);
    const provider = providersStore.find((p) => p.uid === providerId);
    const fallbackProviderName = sanitizeStr(b.providerName, 100);
    const fallbackProviderPhone = normalizePhone(b.providerPhone);

    if (!customerId || (!provider && (!fallbackProviderName || !fallbackProviderPhone))) {
      res.status(400).json({ error: 'Valid customer ID and approved technician are required.' });
      return;
    }
    const rawMethod = sanitizeStr(b.paymentMethod, 30) as PaymentMethod;
    const validMethods: PaymentMethod[] = ['online_upi', 'online_card', 'online_netbanking', 'online_wallet', 'pay_after_service'];
    const paymentMethod: PaymentMethod = validMethods.includes(rawMethod) ? rawMethod : 'pay_after_service';
    const paymentRef = sanitizeStr(b.paymentRef || '', 120) || undefined;
    const isPaid = paymentMethod !== 'pay_after_service' && Boolean(paymentRef);
    const now = new Date().toISOString();
    const completionOtp = generateServiceOtp();
    const bookingId = sanitizeStr(b.id, 128) || `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    const existingBooking = bookingsStore.find((item) => item.id === bookingId);
    const fbCity = normalizeIndianCityName(sanitizeStr(b.city || '', 80) || 'Delhi', sanitizeStr(b.state, 80));
    const fbState = normalizeIndianStateName(sanitizeStr(b.state, 80)) || getStateForCity(fbCity) || 'Delhi (NCT)';
    const rawFbPin = sanitizeStr(b.pincode, 6);
    const fbCoords = getCityCoordinates(fbCity, fbState);
    const customerLat = typeof b.customerLat === 'number' && Number.isFinite(b.customerLat) ? Number(b.customerLat.toFixed(6)) : fbCoords.lat;
    const customerLng = typeof b.customerLng === 'number' && Number.isFinite(b.customerLng) ? Number(b.customerLng.toFixed(6)) : fbCoords.lng;
    const booking: Booking = {
      id: bookingId,
      bookingCode: sanitizeStr(b.bookingCode, 24) || `SC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId,
      customerName: sanitizeStr(b.customerName, 100) || 'Customer',
      customerPhone: normalizePhone(b.customerPhone) || '9826000001',
      providerId: provider?.uid || providerId,
      providerName: provider?.fullName || fallbackProviderName,
      providerPhone: provider?.whatsappPhone || fallbackProviderPhone,
      serviceId: sanitizeStr(b.serviceId, 64) || 'custom-visit',
      serviceTitle: sanitizeStr(b.serviceTitle, 120) || 'Home Inspection Visit',
      packageName: sanitizeStr(b.packageName || '', 120) || existingBooking?.packageName,
      categoryId: sanitizeStr(b.categoryId, 64) || provider?.categories[0] || 'plumber',
      price: Math.max(50, Number(b.price) || provider?.pricePerVisit || 249),
      date: sanitizeStr(b.date, 20),
      timeSlot: sanitizeStr(b.timeSlot, 40),
      state: fbState,
      city: fbCity,
      pincode: isValidIndianPincode(rawFbPin) ? rawFbPin : existingBooking?.pincode,
      address: sanitizeStr(b.address, 300),
      area: sanitizeStr(b.area, 80),
      buildingName: sanitizeStr(b.buildingName, 120) || existingBooking?.buildingName,
      street: sanitizeStr(b.street, 140) || existingBooking?.street,
      landmark: sanitizeStr(b.landmark, 120) || existingBooking?.landmark,
      instructions: sanitizeStr(b.instructions, 300) || existingBooking?.instructions,
      customerLat,
      customerLng,
      notes: sanitizeStr(b.notes || '', 500),
      status: existingBooking?.status || 'Pending',
      liveStage: existingBooking?.liveStage || 'Booking Confirmed',
      acceptedAt: existingBooking?.acceptedAt,
      completedAt: existingBooking?.completedAt,
      completionOtp: existingBooking?.completionOtp || completionOtp,
      completionOtpVerified: existingBooking?.completionOtpVerified || false,
      paymentMethod,
      paymentStatus: isPaid ? 'Paid' : paymentMethod === 'pay_after_service' ? 'Pay on Visit' : 'Pending',
      paymentRef,
      paidAt: isPaid ? sanitizeStr(b.paidAt || now, 40) : undefined,
      reviewed: existingBooking?.reviewed || false,
      isDemo: Boolean(existingBooking?.isDemo || provider?.isDemo || b.isDemo),
      createdAt: existingBooking?.createdAt || now,
      updatedAt: now,
    };
    if (!booking.date || !booking.timeSlot || booking.address.length < 5) {
      res.status(400).json({ error: 'Please provide valid date, time slot, and service address.' });
      return;
    }
    const existingIdx = bookingsStore.findIndex((item) => item.id === booking.id);
    if (existingIdx >= 0) bookingsStore[existingIdx] = booking;
    else bookingsStore.unshift(booking);
    persistStore();
    broadcastBookingEvent('booking:created', booking);
    const notification = b.skipNotification
      ? undefined
      : await dispatchBookingNotifications('booking_created', booking);
    res.status(201).json({
      booking: sanitizeBookingForViewer(booking, 'customer', customerId),
      notification,
    });
  });

  app.patch('/api/store/firebase-bookings/:id/status', async (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    const nextStatus = sanitizeStr(req.body?.status, 20) as BookingStatus;
    const isAdminActor = Boolean(await verifyFirebaseAdminBearer(req));
    if (!isAdminActor && booking.customerId === actorUid && nextStatus === 'Cancelled' && !canCustomerCancelBooking(booking)) {
      res.status(400).json({ error: 'Booking cannot be cancelled after the service has started.' });
      return;
    }
    const allowed =
      isAdminActor ||
      (booking.customerId === actorUid && canCustomerCancelBooking(booking) && nextStatus === 'Cancelled') ||
      (booking.providerId === actorUid && booking.status === 'Pending' && (nextStatus === 'Accepted' || nextStatus === 'Rejected')) ||
      (booking.providerId === actorUid && booking.status === 'Accepted' && nextStatus === 'Completed');
    if (!allowed) {
      res.status(403).json({ error: 'Not authorized to change this booking status.' });
      return;
    }
    if (nextStatus === 'Completed' && !isAdminActor) {
      const enteredOtp = typeof req.body?.otp === 'string' ? req.body.otp : '';
      if (!verifyServiceOtpMatch(booking.completionOtp, enteredOtp)) {
        res.status(400).json({
          error: 'Incorrect Completion OTP. Ask the customer for the 4-digit OTP shown on their booking card.',
        });
        return;
      }
      booking.completionOtpVerified = true;
      booking.completedAt = new Date().toISOString();
      booking.liveStage = 'Completed';
    } else if (nextStatus === 'Completed' && isAdminActor) {
      booking.completedAt = new Date().toISOString();
      booking.liveStage = 'Completed';
    }
    if (nextStatus === 'Accepted') {
      booking.acceptedAt = new Date().toISOString();
      booking.liveStage = 'Professional Assigned';
      if (!booking.completionOtp) {
        booking.completionOtp = generateServiceOtp();
      }
    }
    booking.status = nextStatus;
    if (nextStatus === 'Completed' || nextStatus === 'Cancelled' || nextStatus === 'Rejected') {
      stopBookingTracking(booking);
    }
    booking.updatedAt = new Date().toISOString();
    const event =
      nextStatus === 'Accepted'
        ? 'booking_accepted'
        : nextStatus === 'Completed'
        ? 'booking_completed'
        : nextStatus === 'Cancelled'
        ? 'booking_cancelled'
        : 'booking_rejected';
    const notification = await dispatchBookingNotifications(event, booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({
      booking: sanitizeBookingForViewer(
        booking,
        isAdminActor ? 'admin' : booking.customerId === actorUid ? 'customer' : 'provider',
        actorUid
      ),
      notification,
    });
  });

  app.patch('/api/store/firebase-bookings/:id/reschedule', (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    if (booking.customerId !== actorUid) {
      res.status(403).json({ error: 'Only the booking customer can reschedule this visit.' });
      return;
    }
    if (booking.status === 'Completed' || booking.status === 'Cancelled' || booking.status === 'Rejected') {
      res.status(400).json({ error: 'Completed or cancelled bookings cannot be rescheduled.' });
      return;
    }
    const date = sanitizeStr(req.body?.date, 20);
    const timeSlot = sanitizeStr(req.body?.timeSlot, 40);
    if (!date || !timeSlot) {
      res.status(400).json({ error: 'Select a valid new date and time slot.' });
      return;
    }
    booking.date = date;
    booking.timeSlot = timeSlot;
    booking.updatedAt = new Date().toISOString();
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, 'customer', actorUid) });
  });

  app.patch('/api/store/firebase-bookings/:id/stage', (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    if (booking.customerId !== actorUid && booking.providerId !== actorUid) {
      res.status(403).json({ error: 'Not authorized to update booking stage.' });
      return;
    }
    if (booking.status === 'Cancelled' || booking.status === 'Rejected') {
      res.status(400).json({ error: 'Cannot advance a cancelled or rejected booking.' });
      return;
    }
    const requestedStage = sanitizeStr(req.body?.stage, 40) as BookingStage;
    const allowedLiveStages: BookingStage[] = ['Booking Confirmed', 'Professional Assigned', 'On the Way', 'Service Started'];
    if (!allowedLiveStages.includes(requestedStage)) {
      res.status(400).json({ error: 'Use OTP verification to move to Completed stage.' });
      return;
    }
    if (requestedStage !== 'Booking Confirmed' && booking.status === 'Pending') {
      booking.status = 'Accepted';
      booking.acceptedAt = booking.acceptedAt || new Date().toISOString();
    }
    booking.liveStage = requestedStage;
    booking.updatedAt = new Date().toISOString();
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, booking.customerId === actorUid ? 'customer' : 'provider', actorUid) });
  });

  app.post('/api/store/firebase-bookings/:id/complete-with-otp', async (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    const allowDemoVerify = Boolean(req.body?.professionalVerificationDemo) && booking.customerId === actorUid;
    if (booking.providerId !== actorUid && !allowDemoVerify) {
      res.status(403).json({ error: 'Only the assigned technician can complete this booking.' });
      return;
    }
    if (booking.status !== 'Accepted' && booking.status !== 'Pending') {
      res.status(400).json({ error: 'Booking cannot be completed in its current state.' });
      return;
    }
    if (booking.status === 'Pending' && !allowDemoVerify) {
      res.status(400).json({ error: 'Booking must be Accepted before entering the Completion OTP.' });
      return;
    }
    const enteredOtp = typeof req.body?.otp === 'string' ? req.body.otp : '';
    if (!verifyServiceOtpMatch(booking.completionOtp, enteredOtp)) {
      res.status(400).json({
        error: 'Incorrect Completion OTP. Ask the customer to check their booking card for the 4-digit OTP.',
      });
      return;
    }
    const now = new Date().toISOString();
    booking.status = 'Completed';
    booking.liveStage = 'Completed';
    booking.completionOtpVerified = true;
    booking.completedAt = now;
    stopBookingTracking(booking);
    booking.updatedAt = now;
    const notification = await dispatchBookingNotifications('booking_completed', booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({
      booking: sanitizeBookingForViewer(booking, booking.customerId === actorUid ? 'customer' : 'provider', actorUid),
      notification,
    });
  });

  app.post('/api/store/firebase-bookings/:id/location', (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    if (booking.providerId !== actorUid) {
      res.status(403).json({ error: 'Only the assigned professional can share location.' });
      return;
    }
    if (booking.status !== 'Accepted' || (booking.liveStage !== 'On the Way' && booking.liveStage !== 'Service Started')) {
      res.status(400).json({ error: 'Location sharing requires an active On the Way or Service Started booking.' });
      return;
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid coordinates are required.' });
      return;
    }
    const tracking = applyLiveLocationUpdate(booking, lat, lng);
    persistStore();
    res.json({ tracking, booking: sanitizeBookingForViewer(booking, 'provider', actorUid) });
  });

  app.post('/api/store/firebase-bookings/:id/location/stop', (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    if (booking.providerId !== actorUid) {
      res.status(403).json({ error: 'Not authorized to stop location sharing.' });
      return;
    }
    stopBookingTracking(booking);
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ trackingActive: false, booking: sanitizeBookingForViewer(booking, 'provider', actorUid) });
  });

  app.patch('/api/store/firebase-bookings/:id/payment', (req, res) => {
    const booking = bookingsStore.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const actorUid = sanitizeStr(req.body?.actorUid, 128);
    if (booking.customerId !== actorUid) {
      res.status(403).json({ error: 'Not authorized to pay for this booking.' });
      return;
    }
    const rawMethod = sanitizeStr(req.body?.paymentMethod, 30) as PaymentMethod;
    const paymentRef = sanitizeStr(req.body?.paymentRef, 120);
    if (!['online_upi', 'online_card', 'online_netbanking', 'online_wallet'].includes(rawMethod) || !paymentRef) {
      res.status(400).json({ error: 'Valid payment method and reference are required.' });
      return;
    }
    const now = new Date().toISOString();
    booking.paymentMethod = rawMethod;
    booking.paymentStatus = 'Paid';
    booking.paymentRef = paymentRef;
    booking.paidAt = sanitizeStr(req.body?.paidAt || now, 40);
    booking.updatedAt = now;
    persistStore();
    broadcastBookingEvent('booking:updated', booking);
    res.json({ booking: sanitizeBookingForViewer(booking, 'customer', actorUid) });
  });

  // ---------------------------------------------------------------------------
  // Real-Time Payment Endpoints
  // ---------------------------------------------------------------------------
  app.get('/api/payments/config', (_req, res) => {
    const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim() || null;
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || null;
    const upiVpa = process.env.UPI_MERCHANT_VPA?.trim() || 'servicecompany@upi';
    res.json({
      razorpayEnabled: Boolean(razorpayKeyId && razorpayKeySecret),
      razorpayKeyId: razorpayKeyId && razorpayKeySecret ? razorpayKeyId : null,
      upiVpa,
      merchantName: 'Service Company',
    });
  });

  app.post('/api/payments/create-order', async (req, res) => {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 50 || amount > 50000) {
      res.status(400).json({ error: 'Payment amount must be between ₹50 and ₹50,000.' });
      return;
    }
    const serviceTitle = sanitizeStr(req.body?.serviceTitle, 120) || 'Home Service Booking';
    const customerName = sanitizeStr(req.body?.customerName, 100) || 'Customer';
    const customerPhone = normalizePhone(req.body?.customerPhone) || '9826000000';
    const bookingId = sanitizeStr(req.body?.bookingId, 128) || undefined;
    const orderId = `order_SS_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const now = new Date().toISOString();

    const razorpayKeyId = process.env.RAZORPAY_KEY_ID?.trim();
    const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    let razorpayOrderId: string | undefined;

    if (razorpayKeyId && razorpayKeySecret) {
      try {
        const rpResp = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString('base64')}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(amount * 100),
            currency: 'INR',
            receipt: orderId,
            notes: { serviceTitle, customerName },
          }),
        });
        if (rpResp.ok) {
          const rpJson = (await rpResp.json()) as { id?: string };
          razorpayOrderId = rpJson.id;
        }
      } catch {
        // Fallback cleanly
      }
    }

    const order: PaymentOrderRecord = {
      orderId,
      amount,
      currency: 'INR',
      serviceTitle,
      customerName,
      customerPhone,
      bookingId,
      razorpayOrderId,
      status: 'created',
      createdAt: now,
    };
    paymentOrdersStore.set(orderId, order);

    const upiVpa = process.env.UPI_MERCHANT_VPA?.trim() || 'servicecompany@upi';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
      'Service Company'
    )}&tr=${encodeURIComponent(orderId)}&tn=${encodeURIComponent(
      serviceTitle.slice(0, 50)
    )}&am=${amount.toFixed(2)}&cu=INR`;

    res.status(201).json({
      orderId,
      amount,
      currency: 'INR',
      razorpayEnabled: Boolean(razorpayOrderId && razorpayKeyId),
      razorpayKeyId: razorpayOrderId && razorpayKeyId ? razorpayKeyId : null,
      razorpayOrderId: razorpayOrderId || null,
      upiVpa,
      upiUri,
      createdAt: now,
    });
  });

  app.post('/api/payments/verify', async (req, res) => {
    const b = req.body || {};
    const orderId = sanitizeStr(b.orderId, 64);
    const order = paymentOrdersStore.get(orderId);
    if (!order) {
      res.status(404).json({ error: 'Payment order expired or not found. Please retry.' });
      return;
    }
    if (order.status === 'paid' && order.paymentRef) {
      res.json({
        verified: true,
        paymentRef: order.paymentRef,
        paymentMethod: order.paymentMethod,
        paidAt: order.paidAt,
        amount: order.amount,
      });
      return;
    }

    const method = sanitizeStr(b.method, 30) as PaymentMethod;
    if (!['online_upi', 'online_card', 'online_netbanking', 'online_wallet'].includes(method)) {
      res.status(400).json({ error: 'Select a valid online payment method.' });
      return;
    }

    let paymentRef = '';
    const razorpayPaymentId = sanitizeStr(b.razorpay_payment_id, 80);
    const razorpayOrderId = sanitizeStr(b.razorpay_order_id, 80);
    const razorpaySignature = sanitizeStr(b.razorpay_signature, 160);
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (razorpayPaymentId && razorpayOrderId && razorpaySignature && razorpaySecret) {
      const expectedSig = crypto
        .createHmac('sha256', razorpaySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      const a = Buffer.from(expectedSig);
      const c = Buffer.from(razorpaySignature);
      if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) {
        res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
        return;
      }
      paymentRef = razorpayPaymentId;
    } else if (method === 'online_upi') {
      const qrConfirmed = Boolean(b.qrConfirmed);
      const upiId = sanitizeStr(b.upiId || '', 100);
      if (!qrConfirmed && !checkUpiVpa(upiId)) {
        res.status(400).json({ error: 'Enter a valid UPI ID (e.g., name@okaxis) or confirm QR scan.' });
        return;
      }
      paymentRef = `PAY-SC-UPI-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (method === 'online_card') {
      const cardNumber = typeof b.cardNumber === 'string' ? b.cardNumber : '';
      const cardExpiry = typeof b.cardExpiry === 'string' ? b.cardExpiry : '';
      const cardCvv = typeof b.cardCvv === 'string' ? b.cardCvv : '';
      if (!checkCardLuhn(cardNumber) || !checkCardExpiry(cardExpiry) || !/^[0-9]{3,4}$/.test(cardCvv.trim())) {
        res.status(400).json({ error: 'Invalid card number, expiry (MM/YY), or CVV.' });
        return;
      }
      paymentRef = `PAY-SC-CRD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (method === 'online_netbanking') {
      const bankName = sanitizeStr(b.bankName || '', 60);
      if (bankName.length < 2) {
        res.status(400).json({ error: 'Select your bank to authorize NetBanking payment.' });
        return;
      }
      paymentRef = `PAY-SC-NBK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (method === 'online_wallet') {
      const walletName = sanitizeStr(b.walletName || '', 60);
      if (walletName.length < 2) {
        res.status(400).json({ error: 'Select a digital wallet to complete payment.' });
        return;
      }
      paymentRef = `PAY-SC-WLT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }

    const paidAt = new Date().toISOString();
    order.status = 'paid';
    order.paymentRef = paymentRef;
    order.paymentMethod = method;
    order.paidAt = paidAt;

    const targetBookingId = sanitizeStr(b.bookingId || order.bookingId || '', 128);
    let updatedBooking: Booking | undefined;
    if (targetBookingId) {
      const found = bookingsStore.find((bk) => bk.id === targetBookingId);
      if (found) {
        found.paymentMethod = method;
        found.paymentStatus = 'Paid';
        found.paymentRef = paymentRef;
        found.paidAt = paidAt;
        found.updatedAt = paidAt;
        updatedBooking = found;
        await featureHooks.onBookingPaymentPaid(found);
        broadcastBookingEvent('booking:updated', found);
      }
    }

    res.json({
      verified: true,
      orderId,
      paymentRef,
      paymentMethod: method,
      paidAt,
      amount: order.amount,
      booking: updatedBooking,
    });
  });

  app.post('/api/store/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const b = req.body || {};
    const bookingId = sanitizeStr(b.bookingId, 128);
    const booking = bookingsStore.find((item) => item.id === bookingId);
    if (!booking || booking.customerId !== req.session!.uid || booking.status !== 'Completed') {
      res.status(400).json({ error: 'Only your completed bookings can be reviewed.' });
      return;
    }
    if (booking.reviewed) {
      res.status(409).json({ error: 'This booking has already been reviewed.' });
      return;
    }
    const rating = Math.max(1, Math.min(5, Math.round(Number(b.rating) || 5)));
    const comment = sanitizeStr(b.comment, 600);
    if (comment.length < 2) {
      res.status(400).json({ error: 'Please write a short review comment.' });
      return;
    }
    const reviewerAcc = accountsByUid.get(booking.customerId);
    const review: Review = {
      id: `rev_${crypto.randomUUID().slice(0, 10)}`,
      bookingId: booking.id,
      providerId: booking.providerId,
      customerId: booking.customerId,
      customerName: `${booking.customerName} · ${booking.area}`,
      societyId: booking.societyId || reviewerAcc?.user?.societyId,
      societyName: reviewerAcc?.user?.societyName,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    };
    reviewsStore.unshift(review);
    booking.reviewed = true;
    booking.updatedAt = new Date().toISOString();

    const provider = providersStore.find((p) => p.uid === booking.providerId);
    if (provider) {
      const nextCount = provider.reviewCount + 1;
      provider.ratingAvg = Number(((provider.ratingAvg * provider.reviewCount + rating) / nextCount).toFixed(2));
      provider.reviewCount = nextCount;
      if (provider.ratingBreakdown) {
        const key = (rating >= 1 && rating <= 5 ? rating : 5) as 5 | 4 | 3 | 2 | 1;
        provider.ratingBreakdown[key] = (provider.ratingBreakdown[key] || 0) + 1;
      }
      provider.updatedAt = new Date().toISOString();
    }

    persistStore();
    io.emit('review:created', { review, provider });
    broadcastBookingEvent('booking:updated', booking);
    res.status(201).json({ review, provider });
  });

  app.post('/api/notifications/booking', async (req, res) => {
    const event = sanitizeStr(req.body?.event, 30) as NotificationDispatchRecord['event'];
    const booking = req.body?.booking as Booking | undefined;
    if (!booking || !booking.bookingCode || !booking.customerPhone || !booking.providerPhone) {
      res.status(400).json({ error: 'Missing booking notification payload.' });
      return;
    }
    const record = await dispatchBookingNotifications(event || 'booking_created', {
      ...booking,
      customerPhone: normalizePhone(booking.customerPhone),
      providerPhone: normalizePhone(booking.providerPhone),
    });
    res.json({ notification: record });
  });

  app.get('/api/notifications/logs', (_req, res) => {
    res.json({ logs: notificationLogs.slice(0, 20) });
  });

  app.post('/api/contact', (req, res) => {
    const name = sanitizeStr(req.body?.name, 100);
    const phone = normalizePhone(req.body?.phone);
    const email = sanitizeStr(req.body?.email, 160);
    const message = sanitizeStr(req.body?.message, 1000);
    if (name.length < 2 || !/^[6-9][0-9]{9}$/.test(phone) || message.length < 5) {
      res.status(400).json({ error: 'Please fill name, valid 10-digit mobile, and message.' });
      return;
    }
    const entry = {
      id: `msg_${crypto.randomUUID().slice(0, 8)}`,
      name,
      phone,
      email,
      message,
      createdAt: new Date().toISOString(),
    };
    contactMessages.unshift(entry);
    res.status(201).json({ received: true, id: entry.id });
  });

  app.get('/sitemap.xml', (_req, res) => {
    const sitemapPath = path.resolve(process.cwd(), 'public', 'sitemap.xml');
    if (fs.existsSync(sitemapPath)) {
      res.type('application/xml').send(fs.readFileSync(sitemapPath, 'utf8'));
      return;
    }
    res.status(404).end();
  });

  app.get('/robots.txt', (_req, res) => {
    const robotsPath = path.resolve(process.cwd(), 'public', 'robots.txt');
    if (fs.existsSync(robotsPath)) {
      res.type('text/plain').send(fs.readFileSync(robotsPath, 'utf8'));
      return;
    }
    res.status(404).end();
  });

  const featureHooks = registerExtendedFeatureRoutes({
    app,
    io,
    publicUploadDir: PUBLIC_UPLOAD_DIR,
    accountsByUid,
    accountsByPhone,
    providersStore,
    bookingsStore,
    reviewsStore,
    categoriesStore,
    servicesStore,
    notificationsStore,
    notificationLogs,
    extendedStores,
    requireAuth,
    requireRole,
    requireAdminOrFirebaseAdmin,
    emitInAppNotification,
    broadcastBookingEvent,
    dispatchBookingNotifications,
    dispatchMultiChannelMessage,
    recordAdminAction,
    persistStore,
    sanitizeBookingForViewer,
    sanitizeStr,
    normalizePhone,
    sanitizeImageRef,
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Service Company server running at http://localhost:${PORT}`);
  });
}

startServer();
