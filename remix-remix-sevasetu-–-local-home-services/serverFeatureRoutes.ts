import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { getCityCoordinates, getStateForCity, normalizeIndianCityName, normalizeIndianStateName } from './src/data/indianCities.ts';
import { TIME_SLOTS } from './src/data/seedCatalog.ts';
import type {
  AdminActivityLog,
  Booking,
  Category,
  CertificateType,
  EmergencyProblemOption,
  EmergencyRequest,
  EmergencySettings,
  GroupBooking,
  GroupBookingSettings,
  InAppNotification,
  NotificationDispatchRecord,
  PassportVisibilitySettings,
  PriceEstimateResult,
  PriceTableRule,
  ProviderCertificate,
  ProviderPublic,
  ProviderQuote,
  ProviderRecommendation,
  QuoteRequest,
  QuoteSettings,
  Review,
  ServiceItem,
  Society,
  UserProfile,
  WhatsAppChatMessage,
} from './src/types.ts';
import { calculateHaversineKm, estimateEtaMinutes, isValidIndianPincode } from './src/utils/location.ts';
import { generateServiceOtp, getLocalDateString } from './src/utils/validation.ts';
import { parseVoiceServiceQuery } from './src/utils/voiceBooking.ts';

export interface StoredAccountLike {
  user: UserProfile;
}

export interface WhatsAppBotSession {
  phone: string;
  lang: 'en' | 'hi' | 'hinglish';
  step: 'idle' | 'awaiting_slot' | 'awaiting_address' | 'awaiting_confirm';
  categoryId?: string;
  serviceId?: string;
  serviceTitle?: string;
  price?: number;
  date?: string;
  timeSlot?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  area?: string;
  updatedAt: string;
}

export interface ExtendedFeatureStores {
  priceRules: PriceTableRule[];
  emergencyRequests: EmergencyRequest[];
  emergencySettings: EmergencySettings;
  quoteRequests: QuoteRequest[];
  quoteSettings: QuoteSettings;
  societies: Society[];
  providerRecommendations: ProviderRecommendation[];
  groupBookings: GroupBooking[];
  groupBookingSettings: GroupBookingSettings;
  whatsappChatLogs: WhatsAppChatMessage[];
  whatsappSessions: Record<string, WhatsAppBotSession>;
}

export interface AuthReq extends Request {
  session?: { uid: string; role: 'customer' | 'provider' | 'admin'; email: string };
  rawBody?: Buffer;
}

export interface FeatureRegistrationDeps {
  app: Express;
  io: SocketIOServer;
  publicUploadDir: string;
  accountsByUid: Map<string, StoredAccountLike>;
  accountsByPhone: Map<string, StoredAccountLike>;
  providersStore: ProviderPublic[];
  bookingsStore: Booking[];
  reviewsStore: Review[];
  categoriesStore: Category[];
  servicesStore: ServiceItem[];
  notificationsStore: InAppNotification[];
  notificationLogs: NotificationDispatchRecord[];
  extendedStores: ExtendedFeatureStores;
  requireAuth: (req: AuthReq, res: Response, next: NextFunction) => void;
  requireRole: (...roles: Array<'customer' | 'provider' | 'admin'>) => (req: AuthReq, res: Response, next: NextFunction) => void;
  requireAdminOrFirebaseAdmin: (req: AuthReq, res: Response, next: NextFunction) => Promise<void>;
  emitInAppNotification: (
    recipientUid: string,
    title: string,
    message: string,
    type: InAppNotification['type'],
    link?: string
  ) => InAppNotification;
  broadcastBookingEvent: (event: 'booking:created' | 'booking:updated', booking: Booking) => void;
  dispatchBookingNotifications: (event: NotificationDispatchRecord['event'], booking: Booking) => Promise<NotificationDispatchRecord>;
  dispatchMultiChannelMessage: (toPhone: string, message: string) => Promise<{ delivered: boolean; channel: string }>;
  recordAdminAction: (
    adminUid: string,
    action: string,
    targetType: AdminActivityLog['targetType'],
    targetId: string,
    details: string
  ) => AdminActivityLog;
  persistStore: () => void;
  sanitizeBookingForViewer: (booking: Booking, viewerRole: 'customer' | 'provider' | 'admin', viewerUid: string) => Booking;
  sanitizeStr: (val: unknown, maxLen?: number) => string;
  normalizePhone: (val: unknown) => string;
  sanitizeImageRef: (val: unknown, fallback?: string) => string;
}

export const DEFAULT_PASSPORT_VISIBILITY: PassportVisibilitySettings = {
  showCompletedJobs: true,
  showRepeatCustomers: true,
  showCategoryBreakdown: true,
  showResponseTime: true,
  showWorkGallery: true,
  showCertificates: true,
};

const EMERGENCY_CATEGORY_MAP: Record<EmergencyProblemOption, string[]> = {
  'Pipe Leak': ['plumber', 'home-repair'],
  'Power Cut or Short Circuit': ['electrician', 'home-repair'],
  'Gas or Water Heater Problem': ['appliance-repair', 'plumber', 'electrician'],
  'Lock or Door Problem': ['carpenter', 'home-repair'],
  'Fan or AC Failure': ['fan-repair', 'ac-repair', 'electrician'],
  Other: ['home-repair', 'plumber', 'electrician'],
};

const DEFAULT_PARTS_BY_CATEGORY: Record<string, string[]> = {
  'ac-repair': ['Copper flare nut', 'Drain pipe flush', 'Capacitor / Refrigerant R32'],
  'fan-repair': ['2.5 uF Capacitor', 'Ball bearing set', 'Wall regulator'],
  plumber: ['PTFE tape & washer', 'PVC elbow / coupling', 'Ceramic cartridge'],
  electrician: ['Modular switch / socket', 'MCB 16A/32A', 'Heat-shrink insulation'],
  carpenter: ['Hydraulic hinge', 'Aldrop / mortise lock cylinder', 'Wood screws'],
  'appliance-repair': ['Thermal fuse / thermostat', 'Inlet solenoid valve', 'Relay starter'],
  'water-purifier-service': ['Sediment + Carbon filter kit', 'RO membrane', 'Inline valve'],
};

export function createDefaultExtendedStores(categories: Category[]): ExtendedFeatureStores {
  const now = new Date().toISOString();
  return {
    priceRules: categories.map((cat) => ({
      categoryId: cat.id,
      categoryName: cat.nameEn,
      baseInspectionFee: cat.basePrice,
      minPrice: cat.basePrice,
      maxPrice: Math.max(cat.basePrice + 400, Math.round(cat.basePrice * 2.8)),
      typicalTimeMins: 45,
      commonParts: DEFAULT_PARTS_BY_CATEGORY[cat.id] || ['Standard inspection kit', 'Consumables & fasteners'],
      notes: `Transparent doorstep rate table for ${cat.nameEn}.`,
      updatedAt: now,
    })),
    emergencyRequests: [],
    emergencySettings: {
      enabled: true,
      surchargeInr: 199,
      widenIntervalSeconds: 120,
    },
    quoteRequests: [],
    quoteSettings: {
      expiryHours: 24,
    },
    societies: [],
    providerRecommendations: [],
    groupBookings: [],
    groupBookingSettings: {
      tiers: [
        { minParticipants: 3, discountPercent: 5 },
        { minParticipants: 5, discountPercent: 10 },
        { minParticipants: 10, discountPercent: 15 },
      ],
    },
    whatsappChatLogs: [],
    whatsappSessions: {},
  };
}

export function seedExtendedFeatureDemoData(
  extended: ExtendedFeatureStores,
  categories: Category[],
  providers: ProviderPublic[],
  accountsByUid: Map<string, StoredAccountLike>,
  bookings: Booking[],
  reviews: Review[]
): void {
  const now = new Date().toISOString();

  // Ensure every category has a price rule
  for (const cat of categories) {
    if (!extended.priceRules.some((r) => r.categoryId === cat.id)) {
      extended.priceRules.push({
        categoryId: cat.id,
        categoryName: cat.nameEn,
        baseInspectionFee: cat.basePrice,
        minPrice: cat.basePrice,
        maxPrice: Math.max(cat.basePrice + 400, Math.round(cat.basePrice * 2.8)),
        typicalTimeMins: 45,
        commonParts: DEFAULT_PARTS_BY_CATEGORY[cat.id] || ['Standard consumables'],
        notes: `Transparent rate rule for ${cat.nameEn}.`,
        updatedAt: now,
      });
    }
  }

  // Ensure providers have default Skill Passport & Emergency defaults + demo certificates
  for (const pro of providers) {
    if (typeof pro.availableForEmergency !== 'boolean') {
      pro.availableForEmergency = pro.status === 'approved';
    }
    if (typeof pro.responseTimeMins !== 'number') {
      pro.responseTimeMins = pro.uid === 'pro-rajesh-plumber' ? 12 : 16;
    }
    if (!pro.passportVisibility) {
      pro.passportVisibility = { ...DEFAULT_PASSPORT_VISIBILITY };
    }
    if (!Array.isArray(pro.certificates) || pro.certificates.length === 0) {
      if (pro.uid === 'pro-rajesh-plumber') {
        pro.certificates = [
          {
            id: 'cert-rajesh-skill-1',
            name: 'Domestic Plumbing & Sanitary Systems (Level 4)',
            issuer: 'NSDC / Skill India Plumbing Sector Skill Council',
            year: 2022,
            certificateType: 'Skill India / NSDC / PMKVY',
            certificateNumber: 'NSDC-PLM-2022-88412',
            fileUrl: '/src/assets/images/hero_service_worker_1797464098308.jpg',
            fileMimeType: 'image/jpeg',
            verificationStatus: 'Verified by Admin',
            verifiedAt: now,
            createdAt: now,
          },
          {
            id: 'cert-rajesh-carp-2',
            name: 'Modular Door Lock & Hardware Safety',
            issuer: 'Indore Trade Guild',
            year: 2023,
            certificateType: 'General',
            fileUrl: '/src/assets/images/cat_electrician_pro_1797324465692.jpg',
            fileMimeType: 'image/jpeg',
            verificationStatus: 'Self-declared',
            createdAt: now,
          },
        ];
      } else if (pro.uid === 'pro-karan-salon') {
        pro.certificates = [
          {
            id: 'cert-karan-1',
            name: 'Advanced Men Hair & Hygiene Craft',
            issuer: 'Beauty & Wellness Sector Skill Council',
            year: 2023,
            certificateType: 'Skill India / NSDC / PMKVY',
            certificateNumber: 'PMKVY-BW-2023-19204',
            fileUrl: '/src/assets/images/provider_portrait_one_1797324466418.jpg',
            fileMimeType: 'image/jpeg',
            verificationStatus: 'Verified by Admin',
            verifiedAt: now,
            createdAt: now,
          },
        ];
      } else {
        pro.certificates = [];
      }
    }
  }

  // Seed Mohalla / Societies
  if (extended.societies.length === 0) {
    extended.societies.push(
      {
        id: 'soc-delhi-vasant',
        name: 'Connaught Residency & Pocket B RWA',
        area: 'Connaught Place',
        city: 'Delhi',
        state: 'Delhi (NCT)',
        pincode: '110001',
        joinCode: 'CP1101',
        status: 'approved',
        createdByUid: 'cust-demo-1',
        createdByName: 'Rohan Mehta',
        memberCount: 18,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'soc-mumbai-palmgrove',
        name: 'Palm Grove Co-op Housing Society',
        area: 'Bandra West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        joinCode: 'PALM50',
        status: 'approved',
        createdByUid: 'cust-demo-2',
        createdByName: 'Neha Kulkarni',
        memberCount: 24,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'soc-blr-maple',
        name: 'Maple Heights Indiranagar RWA',
        area: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
        joinCode: 'MAPLE38',
        status: 'approved',
        createdByUid: 'cust-demo-3',
        createdByName: 'Ankit Tiwari',
        memberCount: 12,
        createdAt: now,
        updatedAt: now,
      }
    );
  }

  // Attach demo users to seeded societies and default whatsappOptIn=true
  const socAssign: Record<string, { id: string; name: string }> = {
    'cust-demo-1': { id: 'soc-delhi-vasant', name: 'Connaught Residency & Pocket B RWA' },
    'cust-demo-2': { id: 'soc-mumbai-palmgrove', name: 'Palm Grove Co-op Housing Society' },
    'cust-demo-3': { id: 'soc-blr-maple', name: 'Maple Heights Indiranagar RWA' },
  };
  for (const acc of accountsByUid.values()) {
    if (acc.user.whatsappOptIn === undefined) acc.user.whatsappOptIn = true;
    const targetSoc = socAssign[acc.user.uid];
    if (targetSoc && !acc.user.societyId) {
      acc.user.societyId = targetSoc.id;
      acc.user.societyName = targetSoc.name;
    }
  }

  // Seed a completed booking + neighbour recommendation in Delhi society so Mohalla counts work immediately
  if (!bookings.some((b) => b.id === 'bk-seed-soc-done-3')) {
    const pastDate = getLocalDateString(new Date(Date.now() - 86400000 * 3));
    bookings.push({
      id: 'bk-seed-soc-done-3',
      bookingCode: 'SC-2026-3840',
      customerId: 'cust-demo-1',
      customerName: 'Rohan Mehta',
      customerPhone: '9826010001',
      providerId: 'pro-rajesh-plumber',
      providerName: 'Rajesh Sharma',
      providerPhone: '9826011223',
      serviceId: 'svc-tap-mixer',
      serviceTitle: 'Tap, Mixer & Concealed Leak Fix',
      categoryId: 'plumber',
      price: 299,
      date: pastDate,
      timeSlot: '10:00 AM - 12:00 PM',
      state: 'Delhi (NCT)',
      city: 'Delhi',
      pincode: '110001',
      address: 'B-204, Connaught Place, Delhi - 110001',
      area: 'Connaught Place',
      notes: 'Replaced bathroom shower diverter cartridge.',
      status: 'Completed',
      liveStage: 'Completed',
      acceptedAt: now,
      completedAt: now,
      completionOtp: '6421',
      completionOtpVerified: true,
      paymentMethod: 'online_upi',
      paymentStatus: 'Paid',
      paymentRef: 'PAY-SC-UPI-SEED02',
      paidAt: now,
      reviewed: true,
      societyId: 'soc-delhi-vasant',
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      updatedAt: now,
    });
  }

  if (extended.providerRecommendations.length === 0) {
    extended.providerRecommendations.push(
      {
        id: 'rec-seed-1',
        providerId: 'pro-rajesh-plumber',
        customerId: 'cust-demo-1',
        societyId: 'soc-delhi-vasant',
        bookingId: 'bk-seed-soc-done-3',
        createdAt: now,
      },
      {
        id: 'rec-seed-2',
        providerId: 'pro-priya-salon',
        customerId: 'cust-demo-2',
        societyId: 'soc-mumbai-palmgrove',
        bookingId: 'bk-seed-done-2',
        createdAt: now,
      }
    );
  }

  // Tag reviews with society metadata for neighbour-first highlight
  for (const rev of reviews) {
    if (!rev.societyId && rev.providerId === 'pro-rajesh-plumber') {
      rev.societyId = 'soc-delhi-vasant';
      rev.societyName = 'Connaught Residency & Pocket B RWA';
    }
  }

  // Seed Bargain / Quote Request
  if (extended.quoteRequests.length === 0) {
    const tomorrow = getLocalDateString(new Date(Date.now() + 86400000));
    const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    extended.quoteRequests.push({
      id: 'qr-seed-1',
      requestCode: 'QT-2026-101',
      customerId: 'cust-demo-1',
      customerName: 'Rohan Mehta',
      customerPhone: '9826010001',
      categoryId: 'plumber',
      categoryName: 'Plumber',
      description: 'Main balcony pipe joint dripping plus kitchen sink trap cleaning.',
      photos: ['/src/assets/images/hero_tech_work_1797464811694.jpg'],
      state: 'Delhi (NCT)',
      city: 'Delhi',
      pincode: '110001',
      address: 'B-204, Connaught Place, Delhi - 110001',
      area: 'Connaught Place',
      lat: 28.6315,
      lng: 77.2167,
      preferredDate: tomorrow,
      preferredTimeSlot: '10:00 AM - 12:00 PM',
      budgetInr: 450,
      status: 'open',
      quotes: [
        {
          id: 'qt-seed-bid-1',
          providerId: 'pro-rajesh-plumber',
          providerName: 'Rajesh Sharma',
          providerPhoto: '/src/assets/images/provider_portrait_one_1797324466418.jpg',
          providerRating: 4.9,
          providerExperienceYears: 9,
          providerDistanceKm: 1.8,
          price: 420,
          estimatedTime: '45 mins',
          message: 'Includes pipe joint sealant, new washer, and full trap cleaning.',
          proposedTimeSlot: '10:00 AM - 12:00 PM',
          overchargeAlert: false,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        },
      ],
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Seed Group Booking (4 of 5 joined so user can join as #5!)
  if (extended.groupBookings.length === 0) {
    const d1 = getLocalDateString(new Date(Date.now() + 2 * 86400000));
    const d2 = getLocalDateString(new Date(Date.now() + 4 * 86400000));
    const deadline = new Date(Date.now() + 3 * 86400000).toISOString();
    extended.groupBookings.push({
      id: 'grp-seed-1',
      inviteCode: 'GRP-AC-2026',
      title: 'Summer Pre-Season Split AC Foam Jet Service',
      categoryId: 'ac-repair',
      serviceId: 'svc-ac-foam',
      serviceTitle: 'Split AC Jet Servicing & Coil Cleaning',
      basePrice: 599,
      societyId: 'soc-delhi-vasant',
      societyName: 'Connaught Residency & Pocket B RWA',
      area: 'Connaught Place',
      city: 'Delhi',
      state: 'Delhi (NCT)',
      pincode: '110001',
      startDate: d1,
      endDate: d2,
      deadline,
      minParticipants: 5,
      creatorId: 'cust-demo-4',
      creatorName: 'Shruti Jain',
      status: 'open',
      appliedDiscountPercent: 5,
      participants: [
        {
          userId: 'cust-demo-4',
          userName: 'Shruti Jain',
          phone: '9826010004',
          address: 'A-102, Pocket B RWA, Connaught Place, Delhi',
          area: 'Connaught Place',
          pincode: '110001',
          preferredDate: d1,
          preferredTimeSlot: '10:00 AM - 12:00 PM',
          joinedAt: now,
        },
        {
          userId: 'cust-demo-2',
          userName: 'Neha Kulkarni',
          phone: '9826010002',
          address: 'A-108, Pocket B RWA, Connaught Place, Delhi',
          area: 'Connaught Place',
          pincode: '110001',
          preferredDate: d1,
          preferredTimeSlot: '12:00 PM - 02:00 PM',
          joinedAt: now,
        },
        {
          userId: 'cust-demo-3',
          userName: 'Ankit Tiwari',
          phone: '9826010003',
          address: 'B-210, Pocket B RWA, Connaught Place, Delhi',
          area: 'Connaught Place',
          pincode: '110001',
          preferredDate: d2,
          preferredTimeSlot: '10:00 AM - 12:00 PM',
          joinedAt: now,
        },
        {
          userId: 'cust-demo-5',
          userName: 'Siddharth Rao',
          phone: '9826010005',
          address: 'C-304, Pocket B RWA, Connaught Place, Delhi',
          area: 'Connaught Place',
          pincode: '110001',
          preferredDate: d2,
          preferredTimeSlot: '04:00 PM - 06:00 PM',
          joinedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
  }

  // Seed 1 historical Emergency log entry
  if (extended.emergencyRequests.length === 0) {
    const past = new Date(Date.now() - 3600 * 1000 * 6).toISOString();
    extended.emergencyRequests.push({
      id: 'emg-seed-1',
      emergencyCode: 'SOS-4901',
      customerId: 'cust-demo-1',
      customerName: 'Rohan Mehta',
      customerPhone: '9826010001',
      problemType: 'Pipe Leak',
      categoryId: 'plumber',
      description: 'Main bathroom valve burst; urgent shutoff & replacement needed.',
      city: 'Delhi',
      state: 'Delhi (NCT)',
      pincode: '110001',
      address: 'B-204, Connaught Place, Delhi - 110001',
      lat: 28.6315,
      lng: 77.2167,
      surchargeInr: 199,
      currentRadiusKm: 5,
      alertedProviderUids: ['pro-rajesh-plumber'],
      status: 'completed',
      acceptedProviderId: 'pro-rajesh-plumber',
      acceptedProviderName: 'Rajesh Sharma',
      acceptedProviderPhone: '9826011223',
      acceptedAt: past,
      completionOtp: '9042',
      createdAt: past,
      updatedAt: now,
    });
  }
}

export function registerExtendedFeatureRoutes(deps: FeatureRegistrationDeps): {
  onBookingStageUpdated: (booking: Booking) => Promise<void>;
  onBookingPaymentPaid: (booking: Booking) => Promise<void>;
  runDueRemindersNow: () => Promise<{ sent24h: number; sent1h: number }>;
} {
  const {
    app,
    io,
    publicUploadDir,
    accountsByUid,
    accountsByPhone,
    providersStore,
    bookingsStore,
    reviewsStore,
    categoriesStore,
    servicesStore,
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
  } = deps;

  // Helper: Check WhatsApp Opt-In cleanly before outbound WhatsApp customer messages
  function isCustomerWhatsappOptedIn(customerUidOrPhone: string): boolean {
    const acc =
      accountsByUid.get(customerUidOrPhone) ||
      accountsByPhone.get(normalizePhone(customerUidOrPhone));
    return acc?.user?.whatsappOptIn !== false;
  }

  function logWhatsAppMessage(phone: string, direction: 'inbound' | 'outbound', text: string, channel: string) {
    extendedStores.whatsappChatLogs.unshift({
      id: `wa_${crypto.randomUUID().slice(0, 10)}`,
      phone: normalizePhone(phone) || phone,
      direction,
      text,
      channel,
      createdAt: new Date().toISOString(),
    });
    if (extendedStores.whatsappChatLogs.length > 200) {
      extendedStores.whatsappChatLogs.length = 200;
    }
  }

  async function sendCustomerWhatsAppNotice(customerId: string, phone: string, text: string): Promise<void> {
    if (!isCustomerWhatsappOptedIn(customerId || phone)) {
      logWhatsAppMessage(phone, 'outbound', `[Skipped: User opted out via STOP] ${text.slice(0, 80)}`, 'opted_out');
      return;
    }
    const res = await dispatchMultiChannelMessage(phone, text);
    logWhatsAppMessage(phone, 'outbound', text, res.channel);
  }

  // ---------------------------------------------------------------------------
  // FEATURE 2: FAIR PRICE ESTIMATOR (AI Vision + DB Rule Fallback + Overcharge Alert)
  // ---------------------------------------------------------------------------
  app.get('/api/estimator/rules', (_req, res) => {
    res.json({ rules: extendedStores.priceRules });
  });

  app.put('/api/admin/estimator/rules/:categoryId', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const catId = sanitizeStr(req.params.categoryId, 64);
    const rule = extendedStores.priceRules.find((r) => r.categoryId === catId);
    if (!rule) {
      res.status(404).json({ error: 'Category price rule not found' });
      return;
    }
    const b = req.body || {};
    const baseInspectionFee = Math.max(50, Math.min(20000, Number(b.baseInspectionFee) || rule.baseInspectionFee));
    const minPrice = Math.max(50, Math.min(50000, Number(b.minPrice) || rule.minPrice));
    const maxPrice = Math.max(minPrice, Math.min(100000, Number(b.maxPrice) || rule.maxPrice));
    const typicalTimeMins = Math.max(15, Math.min(480, Number(b.typicalTimeMins) || rule.typicalTimeMins));
    const commonParts = Array.isArray(b.commonParts)
      ? b.commonParts.map((p: unknown) => sanitizeStr(p, 80)).filter(Boolean).slice(0, 10)
      : rule.commonParts;
    rule.baseInspectionFee = baseInspectionFee;
    rule.minPrice = minPrice;
    rule.maxPrice = maxPrice;
    rule.typicalTimeMins = typicalTimeMins;
    rule.commonParts = commonParts;
    rule.notes = sanitizeStr(b.notes ?? rule.notes, 240);
    rule.updatedAt = new Date().toISOString();
    recordAdminAction(
      req.session!.uid,
      'Updated Estimator Price Rule',
      'estimator',
      catId,
      `${rule.categoryName}: ₹${minPrice} - ₹${maxPrice}`
    );
    persistStore();
    res.json({ rule });
  });

  function resolveImageDataForVision(ref: string): { base64: string; mimeType: string } | null {
    const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([a-zA-Z0-9+/=]+)$/.exec(ref);
    if (dataMatch) {
      const mimeType = dataMatch[1] === 'image/jpg' ? 'image/jpeg' : dataMatch[1];
      if (Buffer.byteLength(dataMatch[2], 'base64') > 3.5 * 1024 * 1024) return null;
      return { base64: dataMatch[2], mimeType };
    }
    if (ref.startsWith('/uploads/public/')) {
      const filename = path.basename(ref);
      const resolved = path.resolve(publicUploadDir, filename);
      if (resolved.startsWith(publicUploadDir + path.sep) && fs.existsSync(resolved)) {
        const buf = fs.readFileSync(resolved);
        if (buf.length > 3.5 * 1024 * 1024) return null;
        const ext = path.extname(filename).toLowerCase();
        const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        return { base64: buf.toString('base64'), mimeType };
      }
    }
    return null;
  }

  function buildRuleBasedEstimate(
    categoryId: string,
    description: string,
    photoCount: number
  ): PriceEstimateResult {
    const parsed = parseVoiceServiceQuery(description);
    const resolvedCatId =
      categoryId && categoryId !== 'auto'
        ? categoryId
        : parsed.categoryId || 'home-repair';
    const rule =
      extendedStores.priceRules.find((r) => r.categoryId === resolvedCatId) ||
      extendedStores.priceRules[0];
    const catName =
      categoriesStore.find((c) => c.id === resolvedCatId)?.nameEn ||
      rule?.categoryName ||
      'Home Service';

    const lower = description.toLowerCase();
    let multiplier = 1;
    let problemSummary = `Standard inspection and repair for ${catName.toLowerCase()}`;
    const extraParts: string[] = [];

    if (/compressor|motor|pcb|board|rewir|leakage|burst|major|broken|replace/i.test(lower)) {
      multiplier = 1.25;
      problemSummary = `Possible component or part replacement needed (${catName})`;
      extraParts.push('Replacement component (confirmed after inspection)');
    } else if (/noise|slow|loose|service|clean|check|tune|switch|tap/i.test(lower)) {
      multiplier = 0.9;
      problemSummary = `Minor servicing, adjustment, or wear-and-tear fix (${catName})`;
    }

    const baseMin = rule?.minPrice || 249;
    const baseMax = rule?.maxPrice || 799;
    const minPriceInr = Math.round((baseMin * (multiplier < 1 ? 0.95 : 1.05)) / 10) * 10;
    const maxPriceInr = Math.max(
      minPriceInr + 150,
      Math.round((baseMax * multiplier) / 10) * 10
    );
    const mins = rule?.typicalTimeMins || 45;
    const estimatedTime = mins >= 60 ? `${Math.round(mins / 60)}–${Math.round(mins / 60) + 1} hours` : `${mins}–${mins + 25} mins`;

    return {
      id: `est_${crypto.randomUUID().slice(0, 10)}`,
      categoryId: resolvedCatId,
      categoryName: catName,
      probableProblem: `${problemSummary}${photoCount > 0 ? ` (reviewed with ${photoCount} uploaded photo${photoCount > 1 ? 's' : ''})` : ''}`,
      minPriceInr,
      maxPriceInr,
      estimatedTime,
      partsNeeded: Array.from(new Set([...(rule?.commonParts || ['Standard fasteners']), ...extraParts])).slice(0, 5),
      source: 'rule_based_fallback',
      disclaimer: 'This is only an estimate. The final price is confirmed by the professional.',
      description,
      createdAt: new Date().toISOString(),
    };
  }

  app.post('/api/estimator/estimate', async (req, res) => {
    const b = req.body || {};
    const description = sanitizeStr(b.description, 600);
    const rawCategoryId = sanitizeStr(b.categoryId, 64) || 'auto';
    const rawPhotos = Array.isArray(b.photos) ? b.photos : [];

    if (rawPhotos.length < 1 || rawPhotos.length > 3) {
      res.status(400).json({ error: 'Please upload between 1 and 3 photos (JPG, PNG, or WEBP) of the problem.' });
      return;
    }
    if (description.length < 4) {
      res.status(400).json({ error: 'Please write or speak a short description of the issue.' });
      return;
    }

    const sanitizedPhotos: string[] = [];
    const visionBlobs: Array<{ base64: string; mimeType: string }> = [];
    for (const item of rawPhotos) {
      const clean = sanitizeImageRef(item, '');
      if (!clean) {
        res.status(400).json({ error: 'Each photo must be a valid JPG, PNG, or WEBP image (max 3 MB).' });
        return;
      }
      sanitizedPhotos.push(clean);
      const blob = resolveImageDataForVision(clean);
      if (blob) visionBlobs.push(blob);
    }

    const fallback = buildRuleBasedEstimate(rawCategoryId, description, sanitizedPhotos.length);
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();

    if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && visionBlobs.length > 0) {
      try {
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const promptText = `You are a fair Indian home-services price estimator for Service Company.
Category hint: ${fallback.categoryName} (${fallback.categoryId}).
Reference price band in INR: ₹${fallback.minPriceInr} - ₹${fallback.maxPriceInr}.
Customer description: "${description}"
Inspect the attached photos carefully and return a JSON object with:
- probableProblem (1 clear sentence diagnosing what seems wrong)
- minPriceInr (realistic minimum integer in INR)
- maxPriceInr (realistic maximum integer in INR)
- estimatedTime (e.g., "45-60 mins")
- partsNeeded (array of up to 5 likely parts/consumables)`;

        const inputParts: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mime_type: string }> = [
          { type: 'text', text: promptText },
          ...visionBlobs.map((img) => ({
            type: 'image' as const,
            data: img.base64,
            mime_type: img.mimeType,
          })),
        ];

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: inputParts as never,
          response_format: {
            type: 'json_object',
            schema: {
              type: 'object',
              properties: {
                probableProblem: { type: 'string' },
                minPriceInr: { type: 'number' },
                maxPriceInr: { type: 'number' },
                estimatedTime: { type: 'string' },
                partsNeeded: { type: 'array', items: { type: 'string' } },
              },
              required: ['probableProblem', 'minPriceInr', 'maxPriceInr', 'estimatedTime', 'partsNeeded'],
            },
          } as never,
          store: false,
        });

        const outputs = (interaction as unknown as { outputs?: Array<{ text?: string }> }).outputs || [];
        const rawJsonText = outputs.map((o) => o.text || '').join('').trim();
        if (rawJsonText) {
          const parsedAi = JSON.parse(rawJsonText) as Partial<PriceEstimateResult>;
          if (parsedAi.probableProblem && Number(parsedAi.minPriceInr) > 0) {
            const minP = Math.max(99, Math.round(Number(parsedAi.minPriceInr)));
            const maxP = Math.max(minP + 50, Math.round(Number(parsedAi.maxPriceInr) || minP + 300));
            const estimate: PriceEstimateResult = {
              ...fallback,
              probableProblem: sanitizeStr(parsedAi.probableProblem, 260),
              minPriceInr: minP,
              maxPriceInr: maxP,
              estimatedTime: sanitizeStr(parsedAi.estimatedTime, 60) || fallback.estimatedTime,
              partsNeeded: Array.isArray(parsedAi.partsNeeded)
                ? parsedAi.partsNeeded.map((p) => sanitizeStr(p, 80)).filter(Boolean).slice(0, 5)
                : fallback.partsNeeded,
              source: 'gemini_vision',
              photos: sanitizedPhotos,
            };
            res.json({ estimate });
            return;
          }
        }
      } catch {
        // Fall through cleanly to Anthropic or rule-based fallback
      }
    }

    if (anthropicKey && visionBlobs.length > 0) {
      try {
        const content: unknown[] = [
          ...visionBlobs.map((img) => ({
            type: 'image',
            source: { type: 'base64', media_type: img.mimeType, data: img.base64 },
          })),
          {
            type: 'text',
            text: `You are an Indian home services price estimator (${fallback.categoryName}, typical ₹${fallback.minPriceInr}-${fallback.maxPriceInr}). Customer says: "${description}". Respond ONLY in JSON: {"probableProblem":"...","minPriceInr":number,"maxPriceInr":number,"estimatedTime":"...","partsNeeded":["..."]}`,
          },
        ];
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': anthropicKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: 'claude-3-5-sonnet-latest',
            max_tokens: 400,
            messages: [{ role: 'user', content }],
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { content?: Array<{ text?: string }> };
          const txt = data.content?.[0]?.text || '';
          const match = /\{[\s\S]*\}/.exec(txt);
          if (match) {
            const parsedAi = JSON.parse(match[0]) as Partial<PriceEstimateResult>;
            if (parsedAi.probableProblem && Number(parsedAi.minPriceInr) > 0) {
              const minP = Math.max(99, Math.round(Number(parsedAi.minPriceInr)));
              const maxP = Math.max(minP + 50, Math.round(Number(parsedAi.maxPriceInr) || minP + 300));
              res.json({
                estimate: {
                  ...fallback,
                  probableProblem: sanitizeStr(parsedAi.probableProblem, 260),
                  minPriceInr: minP,
                  maxPriceInr: maxP,
                  estimatedTime: sanitizeStr(parsedAi.estimatedTime, 60) || fallback.estimatedTime,
                  partsNeeded: Array.isArray(parsedAi.partsNeeded)
                    ? parsedAi.partsNeeded.map((p) => sanitizeStr(p, 80)).filter(Boolean).slice(0, 5)
                    : fallback.partsNeeded,
                  source: 'anthropic_vision',
                  photos: sanitizedPhotos,
                },
              });
              return;
            }
          }
        }
      } catch {
        // Fallback below
      }
    }

    res.json({
      estimate: {
        ...fallback,
        photos: sanitizedPhotos,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // FEATURE 3: EMERGENCY MODE (5km -> 10km -> 20km auto-widen + atomic accept lock)
  // ---------------------------------------------------------------------------
  function dispatchEmergencyAlertsForRadius(emg: EmergencyRequest): number {
    const allowedCats = EMERGENCY_CATEGORY_MAP[emg.problemType] || ['home-repair'];
    const candidates = providersStore
      .filter(
        (p) =>
          p.status === 'approved' &&
          p.availableForEmergency !== false &&
          p.categories.some((c) => allowedCats.includes(c))
      )
      .map((p) => {
        const dist =
          typeof p.lat === 'number' && typeof p.lng === 'number'
            ? calculateHaversineKm(emg.lat, emg.lng, p.lat, p.lng)
            : (p.cities || []).some((c) => c.toLowerCase() === emg.city.toLowerCase())
            ? 3.5
            : 25;
        return { provider: p, distanceKm: dist };
      })
      .filter(
        (item) =>
          item.distanceKm <= emg.currentRadiusKm ||
          (emg.currentRadiusKm >= 10 &&
            (item.provider.cities || []).some((c) => c.toLowerCase() === emg.city.toLowerCase()))
      )
      .sort(
        (a, b) =>
          a.distanceKm - b.distanceKm ||
          b.provider.ratingAvg - a.provider.ratingAvg ||
          (a.provider.availability === 'Today' ? -1 : 1)
      );

    let newAlertCount = 0;
    for (const item of candidates) {
      const uid = item.provider.uid;
      if (!emg.alertedProviderUids.includes(uid)) {
        emg.alertedProviderUids.push(uid);
        newAlertCount++;
        const payload = {
          emergency: emg,
          distanceKm: Number(item.distanceKm.toFixed(1)),
        };
        io.to(`user:${uid}`).emit('emergency:alert', payload);
        emitInAppNotification(
          uid,
          `URGENT Emergency (${emg.emergencyCode})`,
          `${emg.problemType} in ${emg.city} (~${item.distanceKm.toFixed(1)} km away). Tap to accept first!`,
          'emergency',
          '/dashboard/provider'
        );
      }
    }
    return newAlertCount;
  }

  app.get('/api/emergency/settings', (_req, res) => {
    res.json({ settings: extendedStores.emergencySettings });
  });

  app.patch('/api/admin/emergency/settings', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const b = req.body || {};
    if (typeof b.enabled === 'boolean') extendedStores.emergencySettings.enabled = b.enabled;
    if (typeof b.surchargeInr === 'number' && b.surchargeInr >= 0 && b.surchargeInr <= 5000) {
      extendedStores.emergencySettings.surchargeInr = Math.round(b.surchargeInr);
    }
    if (typeof b.widenIntervalSeconds === 'number' && b.widenIntervalSeconds >= 10 && b.widenIntervalSeconds <= 600) {
      extendedStores.emergencySettings.widenIntervalSeconds = Math.round(b.widenIntervalSeconds);
    }
    recordAdminAction(
      req.session!.uid,
      'Updated Emergency Settings',
      'emergency',
      'settings',
      `Surcharge: ₹${extendedStores.emergencySettings.surchargeInr}, Widen: ${extendedStores.emergencySettings.widenIntervalSeconds}s`
    );
    persistStore();
    res.json({ settings: extendedStores.emergencySettings });
  });

  app.get('/api/admin/emergency/logs', requireAdminOrFirebaseAdmin, (_req, res) => {
    res.json({
      emergencies: extendedStores.emergencyRequests.slice(0, 100),
      settings: extendedStores.emergencySettings,
    });
  });

  app.patch('/api/provider/emergency-toggle', requireRole('provider'), (req: AuthReq, res) => {
    const pro = providersStore.find((p) => p.uid === req.session!.uid);
    if (!pro) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    pro.availableForEmergency = Boolean(req.body?.availableForEmergency);
    pro.updatedAt = new Date().toISOString();
    persistStore();
    io.emit('catalog:updated', { type: 'provider_emergency_toggled', uid: pro.uid });
    res.json({ provider: pro });
  });

  app.get('/api/emergency/active', requireAuth, (req: AuthReq, res) => {
    const { uid, role } = req.session!;
    if (role === 'admin') {
      res.json({ emergencies: extendedStores.emergencyRequests });
      return;
    }
    if (role === 'provider') {
      const myPro = providersStore.find((p) => p.uid === uid);
      const list = extendedStores.emergencyRequests.filter(
        (e) =>
          e.acceptedProviderId === uid ||
          (e.status === 'searching' &&
            myPro?.status === 'approved' &&
            myPro.availableForEmergency !== false &&
            (e.alertedProviderUids.includes(uid) ||
              myPro.categories.some((c) => (EMERGENCY_CATEGORY_MAP[e.problemType] || []).includes(c))))
      );
      res.json({ emergencies: list });
      return;
    }
    res.json({
      emergencies: extendedStores.emergencyRequests.filter((e) => e.customerId === uid),
    });
  });

  app.post('/api/emergency/request', requireAuth, (req: AuthReq, res) => {
    if (!extendedStores.emergencySettings.enabled) {
      res.status(400).json({ error: 'Emergency dispatch is currently paused by administration.' });
      return;
    }
    const acc = accountsByUid.get(req.session!.uid);
    const b = req.body || {};
    const validOptions: EmergencyProblemOption[] = [
      'Pipe Leak',
      'Power Cut or Short Circuit',
      'Gas or Water Heater Problem',
      'Lock or Door Problem',
      'Fan or AC Failure',
      'Other',
    ];
    const problemType = validOptions.includes(b.problemType) ? (b.problemType as EmergencyProblemOption) : 'Other';
    const city = normalizeIndianCityName(sanitizeStr(b.city, 80) || acc?.user.city || 'Delhi');
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80) || acc?.user.state || getStateForCity(city) || 'Delhi (NCT)');
    const coords = getCityCoordinates(city, state);
    const lat = typeof b.lat === 'number' && Number.isFinite(b.lat) ? Number(b.lat.toFixed(6)) : acc?.user.lat || coords.lat;
    const lng = typeof b.lng === 'number' && Number.isFinite(b.lng) ? Number(b.lng.toFixed(6)) : acc?.user.lng || coords.lng;
    const address = sanitizeStr(b.address, 300);
    if (address.length < 5) {
      res.status(400).json({ error: 'Please confirm your emergency street address and GPS pin.' });
      return;
    }

    const now = new Date().toISOString();
    const emg: EmergencyRequest = {
      id: `emg_${crypto.randomUUID().slice(0, 12)}`,
      emergencyCode: `SOS-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: req.session!.uid,
      customerName: acc?.user.fullName || sanitizeStr(b.customerName, 80) || 'Customer',
      customerPhone: acc?.user.phone || normalizePhone(b.customerPhone) || '9826000001',
      problemType,
      categoryId: (EMERGENCY_CATEGORY_MAP[problemType] || ['home-repair'])[0],
      description: sanitizeStr(b.description, 400) || `Urgent ${problemType} support needed immediately`,
      city,
      state,
      pincode: isValidIndianPincode(sanitizeStr(b.pincode, 6)) ? sanitizeStr(b.pincode, 6) : acc?.user.pincode,
      address,
      lat,
      lng,
      surchargeInr: extendedStores.emergencySettings.surchargeInr,
      currentRadiusKm: 5,
      alertedProviderUids: [],
      status: 'searching',
      completionOtp: generateServiceOtp(),
      createdAt: now,
      updatedAt: now,
    };

    dispatchEmergencyAlertsForRadius(emg);
    extendedStores.emergencyRequests.unshift(emg);
    persistStore();
    io.to(`user:${emg.customerId}`).emit('emergency:updated', emg);
    io.to('admins').emit('emergency:updated', emg);
    res.status(201).json({ emergency: emg });
  });

  app.post('/api/emergency/:id/widen', requireAuth, (req: AuthReq, res) => {
    const emg = extendedStores.emergencyRequests.find((e) => e.id === req.params.id);
    if (!emg) {
      res.status(404).json({ error: 'Emergency request not found' });
      return;
    }
    if (emg.customerId !== req.session!.uid && req.session!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }
    if (emg.status !== 'searching') {
      res.status(400).json({ error: 'Emergency is no longer searching.' });
      return;
    }
    const nextRadius = emg.currentRadiusKm < 10 ? 10 : 20;
    emg.currentRadiusKm = nextRadius;
    emg.radiusExpandedAt = new Date().toISOString();
    emg.updatedAt = emg.radiusExpandedAt;
    dispatchEmergencyAlertsForRadius(emg);
    persistStore();
    io.to(`user:${emg.customerId}`).emit('emergency:updated', emg);
    io.to('admins').emit('emergency:updated', emg);
    res.json({ emergency: emg });
  });

  app.post('/api/emergency/:id/accept', requireRole('provider'), async (req: AuthReq, res) => {
    const emg = extendedStores.emergencyRequests.find((e) => e.id === req.params.id);
    if (!emg) {
      res.status(404).json({ error: 'Emergency request not found' });
      return;
    }
    // Atomic single-winner lock
    if (emg.status !== 'searching') {
      res.status(409).json({
        error: `This emergency job was already ${emg.status} by ${emg.acceptedProviderName || 'another professional'}.`,
      });
      return;
    }
    const pro = providersStore.find((p) => p.uid === req.session!.uid && p.status === 'approved');
    if (!pro) {
      res.status(403).json({ error: 'Only approved professionals can accept emergency requests.' });
      return;
    }

    const now = new Date().toISOString();
    emg.status = 'accepted';
    emg.acceptedProviderId = pro.uid;
    emg.acceptedProviderName = pro.fullName;
    emg.acceptedProviderPhone = pro.whatsappPhone;
    emg.acceptedAt = now;
    emg.updatedAt = now;

    // Create linked Booking with live tracking & Completion OTP
    const bookingId = `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const catObj = categoriesStore.find((c) => c.id === emg.categoryId);
    const totalPrice = (catObj?.basePrice || pro.pricePerVisit || 249) + (emg.surchargeInr || 0);
    const distanceKm =
      typeof pro.lat === 'number' && typeof pro.lng === 'number'
        ? calculateHaversineKm(pro.lat, pro.lng, emg.lat, emg.lng)
        : 2.5;

    const booking: Booking = {
      id: bookingId,
      bookingCode: emg.emergencyCode,
      customerId: emg.customerId,
      customerName: emg.customerName,
      customerPhone: emg.customerPhone,
      providerId: pro.uid,
      providerName: pro.fullName,
      providerPhone: pro.whatsappPhone,
      serviceId: 'emergency-dispatch',
      serviceTitle: `Emergency: ${emg.problemType}`,
      categoryId: emg.categoryId,
      price: totalPrice,
      date: getLocalDateString(),
      timeSlot: 'Urgent Dispatch',
      state: emg.state,
      city: emg.city,
      pincode: emg.pincode,
      address: emg.address,
      area: emg.city,
      customerLat: emg.lat,
      customerLng: emg.lng,
      providerLat: pro.lat,
      providerLng: pro.lng,
      trackingActive: true,
      distanceKm: Number(distanceKm.toFixed(2)),
      etaMinutes: estimateEtaMinutes(distanceKm),
      notes: emg.description,
      status: 'Accepted',
      liveStage: 'On the Way',
      acceptedAt: now,
      completionOtp: emg.completionOtp || generateServiceOtp(),
      completionOtpVerified: false,
      paymentMethod: 'pay_after_service',
      paymentStatus: 'Pay on Visit',
      reviewed: false,
      emergencyId: emg.id,
      emergencySurcharge: emg.surchargeInr,
      createdAt: now,
      updatedAt: now,
    };

    emg.bookingId = booking.id;
    bookingsStore.unshift(booking);

    emitInAppNotification(
      emg.customerId,
      'Emergency Professional On The Way',
      `${pro.fullName} accepted ${emg.emergencyCode}. Live ETA ~${booking.etaMinutes || 12} mins.`,
      'emergency',
      '/emergency'
    );

    // Notify other alerted providers that this emergency is locked
    for (const alertedUid of emg.alertedProviderUids) {
      if (alertedUid !== pro.uid) {
        io.to(`user:${alertedUid}`).emit('emergency:locked', { id: emg.id });
      }
    }

    persistStore();
    broadcastBookingEvent('booking:created', booking);
    io.to(`user:${emg.customerId}`).emit('emergency:updated', emg);
    io.to(`user:${pro.uid}`).emit('emergency:updated', emg);
    io.to('admins').emit('emergency:updated', emg);
    await dispatchBookingNotifications('booking_accepted', booking);

    res.json({ emergency: emg, booking: sanitizeBookingForViewer(booking, 'provider', pro.uid) });
  });

  app.post('/api/emergency/:id/cancel', requireAuth, (req: AuthReq, res) => {
    const emg = extendedStores.emergencyRequests.find((e) => e.id === req.params.id);
    if (!emg) {
      res.status(404).json({ error: 'Emergency request not found' });
      return;
    }
    if (emg.customerId !== req.session!.uid && req.session!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }
    if (emg.status === 'completed') {
      res.status(400).json({ error: 'Completed emergency cannot be cancelled.' });
      return;
    }
    emg.status = 'cancelled';
    emg.updatedAt = new Date().toISOString();
    persistStore();
    io.to(`user:${emg.customerId}`).emit('emergency:updated', emg);
    io.to('admins').emit('emergency:updated', emg);
    res.json({ emergency: emg });
  });

  // Periodic background sweep for radius expansion (5km -> 10km -> 20km)
  const emergencyInterval = setInterval(() => {
    const thresholdMs = Math.max(15, extendedStores.emergencySettings.widenIntervalSeconds || 120) * 1000;
    const nowMs = Date.now();
    let changed = false;
    for (const emg of extendedStores.emergencyRequests) {
      if (emg.status !== 'searching') continue;
      const lastStamp = new Date(emg.radiusExpandedAt || emg.createdAt).getTime();
      if (nowMs - lastStamp >= thresholdMs && emg.currentRadiusKm < 20) {
        emg.currentRadiusKm = emg.currentRadiusKm < 10 ? 10 : 20;
        emg.radiusExpandedAt = new Date(nowMs).toISOString();
        emg.updatedAt = emg.radiusExpandedAt;
        dispatchEmergencyAlertsForRadius(emg);
        io.to(`user:${emg.customerId}`).emit('emergency:updated', emg);
        io.to('admins').emit('emergency:updated', emg);
        changed = true;
      }
    }
    if (changed) persistStore();
  }, 15_000);
  if (typeof emergencyInterval.unref === 'function') emergencyInterval.unref();

  // ---------------------------------------------------------------------------
  // FEATURE 4: BARGAIN / QUOTE SYSTEM
  // ---------------------------------------------------------------------------
  function sweepExpiredQuoteRequests(): void {
    const now = Date.now();
    let changed = false;
    for (const qr of extendedStores.quoteRequests) {
      if (qr.status === 'open' && new Date(qr.expiresAt).getTime() <= now) {
        qr.status = 'expired';
        qr.quotes.forEach((q) => {
          if (q.status === 'pending') q.status = 'expired';
        });
        qr.updatedAt = new Date(now).toISOString();
        changed = true;
      }
    }
    if (changed) persistStore();
  }

  app.get('/api/quotes', requireAuth, (req: AuthReq, res) => {
    sweepExpiredQuoteRequests();
    const { uid, role } = req.session!;
    if (role === 'admin') {
      res.json({ requests: extendedStores.quoteRequests, settings: extendedStores.quoteSettings });
      return;
    }
    if (role === 'provider') {
      const pro = providersStore.find((p) => p.uid === uid);
      const list = extendedStores.quoteRequests.filter(
        (qr) =>
          qr.quotes.some((q) => q.providerId === uid) ||
          (qr.status === 'open' &&
            pro?.status === 'approved' &&
            pro.categories.includes(qr.categoryId))
      );
      res.json({ requests: list, settings: extendedStores.quoteSettings });
      return;
    }
    res.json({
      requests: extendedStores.quoteRequests.filter((qr) => qr.customerId === uid),
      settings: extendedStores.quoteSettings,
    });
  });

  app.post('/api/quotes', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    const b = req.body || {};
    const categoryId = sanitizeStr(b.categoryId, 64);
    const catObj = categoriesStore.find((c) => c.id === categoryId);
    const description = sanitizeStr(b.description, 600);
    const address = sanitizeStr(b.address, 300);
    const preferredDate = sanitizeStr(b.preferredDate, 20) || getLocalDateString();
    const preferredTimeSlot = sanitizeStr(b.preferredTimeSlot, 40) || TIME_SLOTS[1];

    if (!categoryId || !catObj || description.length < 5 || address.length < 5) {
      res.status(400).json({ error: 'Select a category, describe the work, and provide an address.' });
      return;
    }

    const photos = Array.isArray(b.photos)
      ? b.photos.slice(0, 3).map((p: unknown) => sanitizeImageRef(p, '')).filter(Boolean)
      : [];

    const city = normalizeIndianCityName(sanitizeStr(b.city, 80) || acc?.user.city || 'Delhi');
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80) || acc?.user.state || getStateForCity(city) || 'Delhi (NCT)');
    const coords = getCityCoordinates(city, state);
    const now = new Date();
    const expiryMs = Math.max(1, extendedStores.quoteSettings.expiryHours || 24) * 3600 * 1000;

    const qr: QuoteRequest = {
      id: `qr_${crypto.randomUUID().slice(0, 12)}`,
      requestCode: `QT-${now.getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      customerId: req.session!.uid,
      customerName: acc?.user.fullName || sanitizeStr(b.customerName, 80) || 'Customer',
      customerPhone: acc?.user.phone || normalizePhone(b.customerPhone) || '9826000001',
      categoryId,
      categoryName: catObj.nameEn,
      description,
      photos,
      state,
      city,
      pincode: isValidIndianPincode(sanitizeStr(b.pincode, 6)) ? sanitizeStr(b.pincode, 6) : acc?.user.pincode || '110001',
      address,
      area: sanitizeStr(b.area, 80) || acc?.user.area || city,
      lat: typeof b.lat === 'number' ? Number(b.lat.toFixed(6)) : acc?.user.lat || coords.lat,
      lng: typeof b.lng === 'number' ? Number(b.lng.toFixed(6)) : acc?.user.lng || coords.lng,
      preferredDate,
      preferredTimeSlot,
      budgetInr: Number(b.budgetInr) > 0 ? Math.round(Number(b.budgetInr)) : undefined,
      estimateData: b.estimateData && typeof b.estimateData === 'object' ? (b.estimateData as PriceEstimateResult) : undefined,
      status: 'open',
      quotes: [],
      expiresAt: new Date(now.getTime() + expiryMs).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    extendedStores.quoteRequests.unshift(qr);

    // Notify matching approved providers in the area
    const matchingPros = providersStore.filter(
      (p) =>
        p.status === 'approved' &&
        p.categories.includes(categoryId) &&
        ((p.cities || []).length === 0 ||
          (p.cities || []).some((c) => c.toLowerCase() === city.toLowerCase()))
    );
    for (const pro of matchingPros) {
      io.to(`user:${pro.uid}`).emit('quote:request_new', qr);
      emitInAppNotification(
        pro.uid,
        `New Quote Request (${qr.requestCode})`,
        `${qr.customerName} needs ${qr.categoryName} in ${qr.area}. Send a quote!`,
        'quote',
        '/dashboard/provider'
      );
    }

    persistStore();
    io.to('admins').emit('quote:updated', qr);
    res.status(201).json({ request: qr });
  });

  app.post('/api/quotes/:id/bid', requireRole('provider'), (req: AuthReq, res) => {
    sweepExpiredQuoteRequests();
    const qr = extendedStores.quoteRequests.find((item) => item.id === req.params.id);
    if (!qr) {
      res.status(404).json({ error: 'Quote request not found' });
      return;
    }
    if (qr.status !== 'open') {
      res.status(400).json({ error: `Quote request is ${qr.status} and no longer accepting bids.` });
      return;
    }
    if (qr.quotes.length >= 5) {
      res.status(400).json({ error: 'Maximum 5 provider quotes already submitted for this request.' });
      return;
    }
    const pro = providersStore.find((p) => p.uid === req.session!.uid && p.status === 'approved');
    if (!pro) {
      res.status(403).json({ error: 'Only approved professionals can send quotes.' });
      return;
    }
    if (qr.quotes.some((q) => q.providerId === pro.uid)) {
      res.status(409).json({ error: 'You have already submitted a quote for this request.' });
      return;
    }

    const b = req.body || {};
    const price = Math.round(Number(b.price) || 0);
    const estimatedTime = sanitizeStr(b.estimatedTime, 60) || '45-60 mins';
    const message = sanitizeStr(b.message, 400);
    const proposedTimeSlot = sanitizeStr(b.proposedTimeSlot, 40) || qr.preferredTimeSlot;
    if (price < 50 || price > 100000 || message.length < 3) {
      res.status(400).json({ error: 'Enter a valid price (₹50+) and brief quote message.' });
      return;
    }

    const rule = extendedStores.priceRules.find((r) => r.categoryId === qr.categoryId);
    const maxRef = qr.estimateData?.maxPriceInr || rule?.maxPrice || 1500;
    const overchargeAlert = price > maxRef * 1.25;

    const dist =
      typeof pro.lat === 'number' && typeof pro.lng === 'number'
        ? calculateHaversineKm(qr.lat, qr.lng, pro.lat, pro.lng)
        : pro.distanceKm || 3.0;
    const now = new Date().toISOString();

    const quote: ProviderQuote = {
      id: `qt_${crypto.randomUUID().slice(0, 10)}`,
      providerId: pro.uid,
      providerName: pro.fullName,
      providerPhoto: pro.photoUrl,
      providerRating: pro.ratingAvg || 4.8,
      providerExperienceYears: pro.experienceYears || 2,
      providerDistanceKm: Number(dist.toFixed(1)),
      price,
      estimatedTime,
      message,
      proposedTimeSlot,
      overchargeAlert,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    qr.quotes.push(quote);
    qr.updatedAt = now;
    emitInAppNotification(
      qr.customerId,
      `New Quote Received (${qr.requestCode})`,
      `${pro.fullName} quoted ₹${price} for ${qr.categoryName}.`,
      'quote',
      '/quotes'
    );
    persistStore();
    io.to(`user:${qr.customerId}`).emit('quote:updated', qr);
    io.to('admins').emit('quote:updated', qr);
    res.status(201).json({ quote, request: qr });
  });

  app.post('/api/quotes/:id/counter/:quoteId', requireAuth, (req: AuthReq, res) => {
    const qr = extendedStores.quoteRequests.find((item) => item.id === req.params.id);
    if (!qr || qr.customerId !== req.session!.uid) {
      res.status(404).json({ error: 'Quote request not found' });
      return;
    }
    if (qr.status !== 'open') {
      res.status(400).json({ error: 'Cannot counter-offer on a closed quote request.' });
      return;
    }
    const quote = qr.quotes.find((q) => q.id === req.params.quoteId);
    if (!quote || quote.status !== 'pending') {
      res.status(404).json({ error: 'Quote not found' });
      return;
    }
    if (quote.counterOfferUsed) {
      res.status(400).json({ error: 'Only one counter-offer is allowed per quote.' });
      return;
    }
    const counterPrice = Math.round(Number(req.body?.price) || 0);
    if (counterPrice < 50 || counterPrice >= quote.price) {
      res.status(400).json({ error: 'Counter-offer must be at least ₹50 and lower than the quoted price.' });
      return;
    }
    quote.counterOfferUsed = true;
    quote.counterOfferPrice = counterPrice;
    quote.counterOfferNote = sanitizeStr(req.body?.note, 200) || undefined;
    quote.counterStatus = 'pending';
    quote.updatedAt = new Date().toISOString();
    qr.updatedAt = quote.updatedAt;

    emitInAppNotification(
      quote.providerId,
      `Counter-Offer on ${qr.requestCode}`,
      `${qr.customerName} offered ₹${counterPrice} (your quote was ₹${quote.price}).`,
      'quote',
      '/dashboard/provider'
    );
    persistStore();
    io.to(`user:${quote.providerId}`).emit('quote:updated', qr);
    io.to(`user:${qr.customerId}`).emit('quote:updated', qr);
    res.json({ request: qr });
  });

  app.post('/api/quotes/:id/respond-counter/:quoteId', requireRole('provider'), (req: AuthReq, res) => {
    const qr = extendedStores.quoteRequests.find((item) => item.id === req.params.id);
    const quote = qr?.quotes.find((q) => q.id === req.params.quoteId && q.providerId === req.session!.uid);
    if (!qr || !quote || quote.counterStatus !== 'pending' || !quote.counterOfferPrice) {
      res.status(404).json({ error: 'Pending counter-offer not found' });
      return;
    }
    const decision = sanitizeStr(req.body?.decision, 16);
    const now = new Date().toISOString();
    if (decision === 'accept') {
      quote.price = quote.counterOfferPrice;
      quote.counterStatus = 'accepted';
    } else {
      quote.counterStatus = 'rejected';
    }
    quote.updatedAt = now;
    qr.updatedAt = now;
    emitInAppNotification(
      qr.customerId,
      `Counter-Offer ${decision === 'accept' ? 'Accepted' : 'Declined'}`,
      `${quote.providerName} ${decision === 'accept' ? `accepted ₹${quote.price}` : 'kept original quote'} on ${qr.requestCode}.`,
      'quote',
      '/quotes'
    );
    persistStore();
    io.to(`user:${qr.customerId}`).emit('quote:updated', qr);
    res.json({ request: qr });
  });

  app.post('/api/quotes/:id/accept/:quoteId', requireAuth, async (req: AuthReq, res) => {
    const qr = extendedStores.quoteRequests.find((item) => item.id === req.params.id);
    if (!qr || (qr.customerId !== req.session!.uid && req.session!.role !== 'admin')) {
      res.status(404).json({ error: 'Quote request not found' });
      return;
    }
    if (qr.status !== 'open') {
      res.status(400).json({ error: 'This quote request is already closed.' });
      return;
    }
    const winningQuote = qr.quotes.find((q) => q.id === req.params.quoteId);
    if (!winningQuote) {
      res.status(404).json({ error: 'Selected quote not found' });
      return;
    }

    const pro = providersStore.find((p) => p.uid === winningQuote.providerId);
    const now = new Date().toISOString();
    qr.status = 'awarded';
    qr.acceptedQuoteId = winningQuote.id;
    qr.updatedAt = now;

    for (const q of qr.quotes) {
      if (q.id === winningQuote.id) {
        q.status = 'accepted';
      } else {
        q.status = 'declined';
        emitInAppNotification(
          q.providerId,
          `Quote Declined (${qr.requestCode})`,
          `Customer selected another quote for ${qr.categoryName}.`,
          'quote',
          '/dashboard/provider'
        );
      }
      q.updatedAt = now;
    }

    const acc = accountsByUid.get(qr.customerId);
    const maxEst = qr.estimateData?.maxPriceInr || extendedStores.priceRules.find((r) => r.categoryId === qr.categoryId)?.maxPrice || 1500;
    const overchargeAlert = winningQuote.price > maxEst * 1.25;

    const booking: Booking = {
      id: `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      bookingCode: `SC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: qr.customerId,
      customerName: qr.customerName,
      customerPhone: qr.customerPhone,
      providerId: winningQuote.providerId,
      providerName: winningQuote.providerName,
      providerPhone: pro?.whatsappPhone || '9826011223',
      serviceId: 'custom-quote',
      serviceTitle: `${qr.categoryName} (Agreed Quote)`,
      categoryId: qr.categoryId,
      price: winningQuote.price,
      date: qr.preferredDate,
      timeSlot: winningQuote.proposedTimeSlot || qr.preferredTimeSlot,
      state: qr.state,
      city: qr.city,
      pincode: qr.pincode,
      address: qr.address,
      area: qr.area,
      customerLat: qr.lat,
      customerLng: qr.lng,
      notes: qr.description,
      status: 'Accepted',
      liveStage: 'Professional Assigned',
      acceptedAt: now,
      completionOtp: generateServiceOtp(),
      completionOtpVerified: false,
      paymentMethod: 'pay_after_service',
      paymentStatus: 'Pay on Visit',
      reviewed: false,
      quoteRequestId: qr.id,
      estimateData: qr.estimateData,
      estimatePhotos: qr.photos,
      overchargeAlert,
      societyId: acc?.user.societyId,
      createdAt: now,
      updatedAt: now,
    };

    qr.bookingId = booking.id;
    bookingsStore.unshift(booking);

    emitInAppNotification(
      winningQuote.providerId,
      `Quote Accepted (${booking.bookingCode})`,
      `${qr.customerName} accepted your ₹${winningQuote.price} quote for ${qr.preferredDate}.`,
      'booking',
      '/dashboard/provider'
    );

    persistStore();
    broadcastBookingEvent('booking:created', booking);
    io.to(`user:${qr.customerId}`).emit('quote:updated', qr);
    io.to('admins').emit('quote:updated', qr);
    await dispatchBookingNotifications('booking_accepted', booking);

    res.status(201).json({
      request: qr,
      booking: sanitizeBookingForViewer(booking, 'customer', qr.customerId),
    });
  });

  app.patch('/api/admin/quotes/settings', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const hours = Number(req.body?.expiryHours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
      res.status(400).json({ error: 'Quote expiry hours must be between 1 and 168.' });
      return;
    }
    extendedStores.quoteSettings.expiryHours = Math.round(hours);
    recordAdminAction(req.session!.uid, 'Updated Quote Settings', 'quote', 'expiry', `Expiry set to ${hours}h`);
    persistStore();
    res.json({ settings: extendedStores.quoteSettings });
  });

  app.delete('/api/admin/quotes/:id/cancel', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const qr = extendedStores.quoteRequests.find((q) => q.id === req.params.id);
    if (!qr) {
      res.status(404).json({ error: 'Quote request not found' });
      return;
    }
    qr.status = 'cancelled';
    qr.updatedAt = new Date().toISOString();
    recordAdminAction(req.session!.uid, 'Cancelled Quote Request', 'quote', qr.id, qr.requestCode);
    persistStore();
    io.to(`user:${qr.customerId}`).emit('quote:updated', qr);
    res.json({ request: qr });
  });

  // ---------------------------------------------------------------------------
  // FEATURE 5: MOHALLA / SOCIETY MODE (Privacy-Safe Aggregated Stats & Reviews)
  // ---------------------------------------------------------------------------
  app.get('/api/societies', (req, res) => {
    const includeAll = Boolean(req.query.includeAll);
    const list = includeAll
      ? extendedStores.societies
      : extendedStores.societies.filter((s) => s.status === 'approved');
    res.json({ societies: list });
  });

  app.post('/api/societies', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    const b = req.body || {};
    const name = sanitizeStr(b.name, 100);
    const area = sanitizeStr(b.area, 80);
    const city = normalizeIndianCityName(sanitizeStr(b.city, 80) || acc?.user.city || 'Delhi');
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80) || acc?.user.state || getStateForCity(city) || 'Delhi (NCT)');
    const pincode = sanitizeStr(b.pincode, 6);

    if (name.length < 3 || area.length < 2 || !isValidIndianPincode(pincode)) {
      res.status(400).json({ error: 'Provide society name (min 3 chars), area, and a valid 6-digit pincode.' });
      return;
    }
    const duplicate = extendedStores.societies.find(
      (s) => s.pincode === pincode && s.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({ error: 'A society with this name and pincode already exists. Join it using its code.' });
      return;
    }
    const now = new Date().toISOString();
    const joinCode = sanitizeStr(b.joinCode, 12).toUpperCase().replace(/[^A-Z0-9]/g, '') || `SOC${Math.floor(1000 + Math.random() * 9000)}`;
    const society: Society = {
      id: `soc_${crypto.randomUUID().slice(0, 10)}`,
      name,
      area,
      city,
      state,
      pincode,
      joinCode,
      status: req.session!.role === 'admin' ? 'approved' : 'pending',
      createdByUid: req.session!.uid,
      createdByName: acc?.user.fullName || 'Resident',
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    extendedStores.societies.unshift(society);
    // Attach creator immediately when approved or link pending request
    if (acc && society.status === 'approved') {
      acc.user.societyId = society.id;
      acc.user.societyName = society.name;
    }
    persistStore();
    io.to('admins').emit('society:updated', society);
    res.status(201).json({ society });
  });

  app.post('/api/users/me/society', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    if (!acc) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const societyId = sanitizeStr(req.body?.societyId, 64);
    if (!societyId) {
      acc.user.societyId = undefined;
      acc.user.societyName = undefined;
      acc.user.updatedAt = new Date().toISOString();
      persistStore();
      res.json({ user: acc.user });
      return;
    }
    const society = extendedStores.societies.find((s) => s.id === societyId);
    if (!society || society.status !== 'approved') {
      res.status(400).json({ error: 'Selected society is not approved yet.' });
      return;
    }
    const enteredCode = sanitizeStr(req.body?.joinCode, 16).trim().toUpperCase();
    if (society.joinCode && enteredCode && enteredCode !== society.joinCode.toUpperCase()) {
      res.status(400).json({ error: 'Incorrect society join code.' });
      return;
    }
    if (acc.user.societyId !== society.id) {
      society.memberCount += 1;
    }
    acc.user.societyId = society.id;
    acc.user.societyName = society.name;
    acc.user.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ user: acc.user, society });
  });

  app.patch('/api/admin/societies/:id', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const society = extendedStores.societies.find((s) => s.id === req.params.id);
    if (!society) {
      res.status(404).json({ error: 'Society not found' });
      return;
    }
    const status = sanitizeStr(req.body?.status, 16);
    if (status !== 'approved' && status !== 'rejected') {
      res.status(400).json({ error: 'Status must be approved or rejected.' });
      return;
    }
    society.status = status;
    society.updatedAt = new Date().toISOString();
    if (status === 'approved') {
      const creatorAcc = accountsByUid.get(society.createdByUid);
      if (creatorAcc) {
        creatorAcc.user.societyId = society.id;
        creatorAcc.user.societyName = society.name;
      }
      emitInAppNotification(
        society.createdByUid,
        'Society Approved',
        `${society.name} is now live in Mohalla / Society Mode!`,
        'system',
        '/society'
      );
    }
    recordAdminAction(req.session!.uid, `Society ${status}`, 'society', society.id, society.name);
    persistStore();
    res.json({ society });
  });

  app.post('/api/providers/:uid/recommend', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    const provider = providersStore.find((p) => p.uid === req.params.uid);
    if (!acc || !provider) {
      res.status(404).json({ error: 'Provider or account not found' });
      return;
    }
    if (!acc.user.societyId) {
      res.status(400).json({ error: 'Please select or join your Society / Mohalla first to recommend to neighbours.' });
      return;
    }
    const completedBooking = bookingsStore.find(
      (b) => b.customerId === acc.user.uid && b.providerId === provider.uid && b.status === 'Completed'
    );
    if (!completedBooking) {
      res.status(400).json({ error: 'Only neighbours with a completed booking can recommend this professional.' });
      return;
    }
    const already = extendedStores.providerRecommendations.some(
      (r) => r.providerId === provider.uid && r.customerId === acc.user.uid && r.societyId === acc.user.societyId
    );
    if (already) {
      res.status(409).json({ error: 'You have already recommended this professional to your society.' });
      return;
    }
    const rec: ProviderRecommendation = {
      id: `rec_${crypto.randomUUID().slice(0, 10)}`,
      providerId: provider.uid,
      customerId: acc.user.uid,
      societyId: acc.user.societyId,
      bookingId: completedBooking.id,
      createdAt: new Date().toISOString(),
    };
    extendedStores.providerRecommendations.unshift(rec);
    persistStore();
    res.status(201).json({ recommendation: rec });
  });

  app.get('/api/societies/:id/providers', (req, res) => {
    const society = extendedStores.societies.find((s) => s.id === req.params.id);
    if (!society) {
      res.status(404).json({ error: 'Society not found' });
      return;
    }
    const memberUids = new Set(
      Array.from(accountsByUid.values())
        .filter((a) => a.user.societyId === society.id)
        .map((a) => a.user.uid)
    );
    // Strict privacy: return ONLY aggregated counts per provider, NEVER neighbour PII/addresses
    const statsByProvider: Record<string, { bookedCount: number; recommendedCount: number }> = {};
    for (const pro of providersStore.filter((p) => p.status === 'approved')) {
      const bookedCount = bookingsStore.filter(
        (b) =>
          b.providerId === pro.uid &&
          b.status !== 'Cancelled' &&
          b.status !== 'Rejected' &&
          (b.societyId === society.id || memberUids.has(b.customerId))
      ).length;
      const recommendedCount = extendedStores.providerRecommendations.filter(
        (r) => r.providerId === pro.uid && r.societyId === society.id
      ).length;
      if (bookedCount > 0 || recommendedCount > 0 || (pro.cities || []).some((c) => c.toLowerCase() === society.city.toLowerCase())) {
        statsByProvider[pro.uid] = { bookedCount, recommendedCount };
      }
    }
    res.json({
      society,
      statsByProvider,
      totalSocietyBookings: Object.values(statsByProvider).reduce((s, v) => s + v.bookedCount, 0),
      totalRecommendations: Object.values(statsByProvider).reduce((s, v) => s + v.recommendedCount, 0),
    });
  });

  // ---------------------------------------------------------------------------
  // FEATURE 6: WORKER SKILL PASSPORT (Public Passport without Earnings + Admin Cert Verification)
  // ---------------------------------------------------------------------------
  app.get('/api/providers/:uid/passport', (req, res) => {
    const provider = providersStore.find((p) => p.uid === req.params.uid);
    if (!provider) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }
    const completed = bookingsStore.filter((b) => b.providerId === provider.uid && b.status === 'Completed');
    const customerCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    for (const bk of completed) {
      customerCounts.set(bk.customerId, (customerCounts.get(bk.customerId) || 0) + 1);
      categoryCounts.set(bk.categoryId, (categoryCounts.get(bk.categoryId) || 0) + 1);
    }
    const repeatCustomersCount = Array.from(customerCounts.values()).filter((n) => n >= 2).length;
    const jobsByCategory = Array.from(categoryCounts.entries()).map(([categoryId, count]) => ({
      categoryId,
      categoryName: categoriesStore.find((c) => c.id === categoryId)?.nameEn || categoryId,
      count,
    }));

    const provReviews = reviewsStore.filter((r) => r.providerId === provider.uid);
    const byMonth = new Map<string, { sum: number; count: number }>();
    for (const r of provReviews) {
      const month = (r.createdAt || '').slice(0, 7) || '2026-01';
      const cur = byMonth.get(month) || { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      byMonth.set(month, cur);
    }
    const ratingTrend = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, val]) => ({
        period,
        avgRating: Number((val.sum / val.count).toFixed(2)),
        count: val.count,
      }));

    const createdMs = new Date(provider.createdAt).getTime();
    const yearsOnPlatform = Number.isFinite(createdMs)
      ? Math.max(1, Number(((Date.now() - createdMs) / (365 * 86400 * 1000)).toFixed(1)))
      : 1;

    const visibility = provider.passportVisibility || { ...DEFAULT_PASSPORT_VISIBILITY };
    const recommendationsCount = extendedStores.providerRecommendations.filter(
      (r) => r.providerId === provider.uid
    ).length;

    // NEVER return earnings on this public endpoint
    res.json({
      passport: {
        providerId: provider.uid,
        totalCompletedJobs: completed.length + (provider.reviewCount > completed.length ? provider.reviewCount : 0),
        averageRating: provider.ratingAvg,
        totalReviews: provider.reviewCount,
        ratingTrend,
        repeatCustomersCount,
        jobsByCategory,
        yearsOnPlatform,
        responseTimeMins: provider.responseTimeMins || 15,
        workGallery: visibility.showWorkGallery ? provider.workGallery || [] : [],
        certificates: visibility.showCertificates ? (provider.certificates || []).filter((c) => c.verificationStatus !== 'Rejected') : [],
        visibility,
        recommendationsCount,
      },
    });
  });

  app.post('/api/provider/certificates', requireRole('provider'), (req: AuthReq, res) => {
    const pro = providersStore.find((p) => p.uid === req.session!.uid);
    if (!pro) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const b = req.body || {};
    const name = sanitizeStr(b.name, 120);
    const issuer = sanitizeStr(b.issuer, 120);
    const year = Math.max(1980, Math.min(new Date().getFullYear(), Number(b.year) || new Date().getFullYear()));
    const certType: CertificateType =
      b.certificateType === 'Skill India / NSDC / PMKVY' ? 'Skill India / NSDC / PMKVY' : 'General';
    const certificateNumber = sanitizeStr(b.certificateNumber, 64) || undefined;
    const fileUrl = sanitizeStr(b.fileUrl, 400);
    if (name.length < 3 || issuer.length < 2 || (!fileUrl.startsWith('/uploads/public/') && !fileUrl.startsWith('data:image/'))) {
      res.status(400).json({ error: 'Provide certificate name, issuer, and an uploaded PDF or image document.' });
      return;
    }

    const cert: ProviderCertificate = {
      id: `cert_${crypto.randomUUID().slice(0, 10)}`,
      name,
      issuer,
      year,
      certificateType: certType,
      certificateNumber,
      fileUrl,
      fileMimeType: sanitizeStr(b.fileMimeType, 60) || undefined,
      verificationStatus: 'Self-declared',
      createdAt: new Date().toISOString(),
    };
    pro.certificates = [cert, ...(pro.certificates || [])];
    pro.updatedAt = new Date().toISOString();
    persistStore();
    io.to('admins').emit('catalog:updated', { type: 'certificate_added', uid: pro.uid });
    res.status(201).json({ certificate: cert, provider: pro });
  });

  app.delete('/api/provider/certificates/:certId', requireRole('provider'), (req: AuthReq, res) => {
    const pro = providersStore.find((p) => p.uid === req.session!.uid);
    if (!pro) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    pro.certificates = (pro.certificates || []).filter((c) => c.id !== req.params.certId);
    pro.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ provider: pro });
  });

  app.patch('/api/provider/passport-settings', requireRole('provider'), (req: AuthReq, res) => {
    const pro = providersStore.find((p) => p.uid === req.session!.uid);
    if (!pro) {
      res.status(404).json({ error: 'Provider profile not found' });
      return;
    }
    const cur = pro.passportVisibility || { ...DEFAULT_PASSPORT_VISIBILITY };
    const b = req.body || {};
    pro.passportVisibility = {
      showCompletedJobs: typeof b.showCompletedJobs === 'boolean' ? b.showCompletedJobs : cur.showCompletedJobs,
      showRepeatCustomers: typeof b.showRepeatCustomers === 'boolean' ? b.showRepeatCustomers : cur.showRepeatCustomers,
      showCategoryBreakdown: typeof b.showCategoryBreakdown === 'boolean' ? b.showCategoryBreakdown : cur.showCategoryBreakdown,
      showResponseTime: typeof b.showResponseTime === 'boolean' ? b.showResponseTime : cur.showResponseTime,
      showWorkGallery: typeof b.showWorkGallery === 'boolean' ? b.showWorkGallery : cur.showWorkGallery,
      showCertificates: typeof b.showCertificates === 'boolean' ? b.showCertificates : cur.showCertificates,
    };
    pro.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ provider: pro, visibility: pro.passportVisibility });
  });

  app.patch('/api/admin/providers/:uid/certificates/:certId', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const pro = providersStore.find((p) => p.uid === req.params.uid);
    const cert = (pro?.certificates || []).find((c) => c.id === req.params.certId);
    if (!pro || !cert) {
      res.status(404).json({ error: 'Certificate not found' });
      return;
    }
    const action = sanitizeStr(req.body?.action, 16);
    const now = new Date().toISOString();
    if (action === 'verify') {
      cert.verificationStatus = 'Verified by Admin';
      cert.verifiedAt = now;
      cert.adminNote = sanitizeStr(req.body?.note, 200) || undefined;
    } else if (action === 'reject') {
      cert.verificationStatus = 'Rejected';
      cert.adminNote = sanitizeStr(req.body?.note, 200) || 'Document unclear';
    } else {
      res.status(400).json({ error: 'Action must be verify or reject.' });
      return;
    }
    pro.updatedAt = now;
    recordAdminAction(
      req.session!.uid,
      `Certificate ${cert.verificationStatus}`,
      'certificate',
      cert.id,
      `${pro.fullName}: ${cert.name}`
    );
    emitInAppNotification(
      pro.uid,
      `Certificate ${cert.verificationStatus}`,
      `Your certificate "${cert.name}" is now marked ${cert.verificationStatus}.`,
      'application',
      '/dashboard/provider'
    );
    persistStore();
    io.emit('catalog:updated', { type: 'certificate_verified', uid: pro.uid });
    res.json({ certificate: cert, provider: pro });
  });

  // ---------------------------------------------------------------------------
  // FEATURE 7: GROUP BOOKING (Shareable Invite + Dynamic Tiers + Split Booking)
  // ---------------------------------------------------------------------------
  function computeDiscountPercentForCount(count: number): number {
    let best = 0;
    for (const tier of extendedStores.groupBookingSettings.tiers) {
      if (count >= tier.minParticipants && tier.discountPercent > best) {
        best = tier.discountPercent;
      }
    }
    return best;
  }

  function sweepExpiredGroupBookings(): void {
    const now = Date.now();
    let changed = false;
    for (const gb of extendedStores.groupBookings) {
      if ((gb.status === 'open' || gb.status === 'ready_for_provider') && new Date(gb.deadline).getTime() <= now) {
        if (gb.participants.length < gb.minParticipants) {
          gb.status = 'expired';
          gb.updatedAt = new Date(now).toISOString();
          for (const p of gb.participants) {
            emitInAppNotification(
              p.userId,
              `Group Booking Expired (${gb.inviteCode})`,
              `"${gb.title}" did not reach ${gb.minParticipants} neighbours by deadline. Cancelled with ₹0 charge.`,
              'group',
              '/group-bookings'
            );
          }
          changed = true;
        }
      }
    }
    if (changed) persistStore();
  }

  app.get('/api/group-bookings', (_req, res) => {
    sweepExpiredGroupBookings();
    res.json({
      groupBookings: extendedStores.groupBookings,
      settings: extendedStores.groupBookingSettings,
    });
  });

  app.post('/api/group-bookings', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    const b = req.body || {};
    const title = sanitizeStr(b.title, 120);
    const serviceId = sanitizeStr(b.serviceId, 64);
    const svc = servicesStore.find((s) => s.id === serviceId);
    const categoryId = sanitizeStr(b.categoryId, 64) || svc?.categoryId || '';
    const cat = categoriesStore.find((c) => c.id === categoryId);
    const startDate = sanitizeStr(b.startDate, 20) || getLocalDateString(new Date(Date.now() + 86400000));
    const endDate = sanitizeStr(b.endDate, 20) || getLocalDateString(new Date(Date.now() + 3 * 86400000));
    const deadlineRaw = sanitizeStr(b.deadline, 40);
    const deadline = deadlineRaw ? new Date(deadlineRaw).toISOString() : new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const minParticipants = Math.max(2, Math.min(30, Number(b.minParticipants) || 5));
    const creatorAddress = sanitizeStr(b.address, 260);
    const creatorSlot = sanitizeStr(b.preferredTimeSlot, 40) || TIME_SLOTS[1];

    if (title.length < 3 || !cat || creatorAddress.length < 5) {
      res.status(400).json({ error: 'Provide title, category, and your doorstep address.' });
      return;
    }

    const city = normalizeIndianCityName(sanitizeStr(b.city, 80) || acc?.user.city || 'Delhi');
    const state = normalizeIndianStateName(sanitizeStr(b.state, 80) || acc?.user.state || getStateForCity(city) || 'Delhi (NCT)');
    const pincode = isValidIndianPincode(sanitizeStr(b.pincode, 6)) ? sanitizeStr(b.pincode, 6) : acc?.user.pincode || '110001';
    const area = sanitizeStr(b.area, 80) || acc?.user.area || city;
    const now = new Date().toISOString();

    const gb: GroupBooking = {
      id: `grp_${crypto.randomUUID().slice(0, 10)}`,
      inviteCode: `GRP-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      title,
      categoryId: cat.id,
      serviceId: svc?.id || 'custom-visit',
      serviceTitle: svc?.titleEn || `${cat.nameEn} Group Package`,
      basePrice: svc?.price || cat.basePrice || 299,
      societyId: sanitizeStr(b.societyId, 64) || acc?.user.societyId,
      societyName: sanitizeStr(b.societyName, 100) || acc?.user.societyName,
      area,
      city,
      state,
      pincode,
      startDate,
      endDate,
      deadline,
      minParticipants,
      creatorId: req.session!.uid,
      creatorName: acc?.user.fullName || 'Resident',
      status: 'open',
      appliedDiscountPercent: computeDiscountPercentForCount(1),
      participants: [
        {
          userId: req.session!.uid,
          userName: acc?.user.fullName || 'Resident',
          phone: acc?.user.phone || '9826000001',
          address: creatorAddress,
          area,
          pincode,
          preferredDate: startDate,
          preferredTimeSlot: creatorSlot,
          joinedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    extendedStores.groupBookings.unshift(gb);
    persistStore();
    io.emit('group:updated', gb);
    res.status(201).json({ groupBooking: gb });
  });

  app.post('/api/group-bookings/:id/join', requireAuth, (req: AuthReq, res) => {
    sweepExpiredGroupBookings();
    const gb = extendedStores.groupBookings.find((g) => g.id === req.params.id || g.inviteCode === req.params.id);
    if (!gb) {
      res.status(404).json({ error: 'Group booking not found' });
      return;
    }
    if (gb.status !== 'open' && gb.status !== 'ready_for_provider') {
      res.status(400).json({ error: `Cannot join because this group booking is ${gb.status}.` });
      return;
    }
    if (gb.participants.some((p) => p.userId === req.session!.uid)) {
      res.status(409).json({ error: 'You have already joined this group booking.' });
      return;
    }
    const acc = accountsByUid.get(req.session!.uid);
    const b = req.body || {};
    const address = sanitizeStr(b.address, 260);
    if (address.length < 5) {
      res.status(400).json({ error: 'Enter your complete doorstep address.' });
      return;
    }
    const now = new Date().toISOString();
    gb.participants.push({
      userId: req.session!.uid,
      userName: acc?.user.fullName || sanitizeStr(b.userName, 80) || 'Neighbour',
      phone: acc?.user.phone || normalizePhone(b.phone) || '9826000001',
      address,
      area: sanitizeStr(b.area, 80) || gb.area,
      pincode: isValidIndianPincode(sanitizeStr(b.pincode, 6)) ? sanitizeStr(b.pincode, 6) : gb.pincode,
      preferredDate: sanitizeStr(b.preferredDate, 20) || gb.startDate,
      preferredTimeSlot: sanitizeStr(b.preferredTimeSlot, 40) || TIME_SLOTS[1],
      joinedAt: now,
    });
    gb.appliedDiscountPercent = computeDiscountPercentForCount(gb.participants.length);
    if (gb.participants.length >= gb.minParticipants && gb.status === 'open') {
      gb.status = 'ready_for_provider';
      emitInAppNotification(
        gb.creatorId,
        `Group Goal Reached (${gb.inviteCode})`,
        `${gb.participants.length} neighbours joined! Ready for provider confirmation (${gb.appliedDiscountPercent}% off).`,
        'group',
        '/group-bookings'
      );
    }
    gb.updatedAt = now;
    persistStore();
    io.emit('group:updated', gb);
    res.json({ groupBooking: gb });
  });

  app.post('/api/group-bookings/:id/accept', requireAuth, async (req: AuthReq, res) => {
    const gb = extendedStores.groupBookings.find((g) => g.id === req.params.id);
    if (!gb) {
      res.status(404).json({ error: 'Group booking not found' });
      return;
    }
    if (gb.status === 'confirmed' || gb.status === 'cancelled' || gb.status === 'expired') {
      res.status(400).json({ error: `Group booking is already ${gb.status}.` });
      return;
    }
    if (gb.participants.length < gb.minParticipants) {
      res.status(400).json({ error: `Needs at least ${gb.minParticipants} participants before confirmation.` });
      return;
    }
    const { uid, role } = req.session!;
    let pro: ProviderPublic | undefined;
    if (role === 'provider') {
      pro = providersStore.find((p) => p.uid === uid && p.status === 'approved');
    } else if (role === 'admin') {
      const targetProId = sanitizeStr(req.body?.providerId, 128);
      pro =
        providersStore.find((p) => p.uid === targetProId && p.status === 'approved') ||
        providersStore.find((p) => p.status === 'approved' && p.categories.includes(gb.categoryId)) ||
        providersStore.find((p) => p.status === 'approved');
    }
    if (!pro) {
      res.status(403).json({ error: 'An approved service provider or Admin must accept this group booking.' });
      return;
    }

    const discount = computeDiscountPercentForCount(gb.participants.length);
    const discountedPrice = Math.max(99, Math.round(gb.basePrice * (1 - discount / 100)));
    const now = new Date().toISOString();

    gb.status = 'confirmed';
    gb.acceptedProviderId = pro.uid;
    gb.acceptedProviderName = pro.fullName;
    gb.appliedDiscountPercent = discount;
    gb.updatedAt = now;

    const createdBookings: Booking[] = [];
    for (const part of gb.participants) {
      const booking: Booking = {
        id: `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        bookingCode: `SC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        customerId: part.userId,
        customerName: part.userName,
        customerPhone: part.phone,
        providerId: pro.uid,
        providerName: pro.fullName,
        providerPhone: pro.whatsappPhone,
        serviceId: gb.serviceId,
        serviceTitle: `${gb.serviceTitle} (Group ${discount}% Off)`,
        categoryId: gb.categoryId,
        price: discountedPrice,
        date: part.preferredDate || gb.startDate,
        timeSlot: part.preferredTimeSlot || TIME_SLOTS[1],
        state: gb.state,
        city: gb.city,
        pincode: part.pincode || gb.pincode,
        address: part.address,
        area: part.area || gb.area,
        notes: `Group Booking ${gb.inviteCode} (${gb.title})`,
        status: 'Accepted',
        liveStage: 'Professional Assigned',
        acceptedAt: now,
        completionOtp: generateServiceOtp(),
        completionOtpVerified: false,
        paymentMethod: 'pay_after_service',
        paymentStatus: 'Pay on Visit',
        reviewed: false,
        groupBookingId: gb.id,
        societyId: gb.societyId,
        createdAt: now,
        updatedAt: now,
      };
      part.bookingId = booking.id;
      bookingsStore.unshift(booking);
      createdBookings.push(booking);
      broadcastBookingEvent('booking:created', booking);
      emitInAppNotification(
        part.userId,
        `Group Booking Confirmed (${gb.inviteCode})`,
        `${pro.fullName} accepted! Your booking ${booking.bookingCode} is ₹${discountedPrice} (${discount}% off).`,
        'group',
        '/my-bookings'
      );
      await dispatchBookingNotifications('booking_accepted', booking);
    }

    persistStore();
    io.emit('group:updated', gb);
    res.json({ groupBooking: gb, bookingsCreated: createdBookings.length });
  });

  app.post('/api/group-bookings/:id/cancel', requireAuth, (req: AuthReq, res) => {
    const gb = extendedStores.groupBookings.find((g) => g.id === req.params.id);
    if (!gb) {
      res.status(404).json({ error: 'Group booking not found' });
      return;
    }
    if (gb.creatorId !== req.session!.uid && req.session!.role !== 'admin') {
      res.status(403).json({ error: 'Only the creator or Admin can cancel this group booking.' });
      return;
    }
    if (gb.status === 'confirmed') {
      res.status(400).json({ error: 'Confirmed group bookings cannot be cancelled from group view.' });
      return;
    }
    gb.status = 'cancelled';
    gb.updatedAt = new Date().toISOString();
    for (const p of gb.participants) {
      emitInAppNotification(
        p.userId,
        `Group Booking Cancelled (${gb.inviteCode})`,
        `"${gb.title}" was cancelled before confirmation with ₹0 charge.`,
        'group',
        '/group-bookings'
      );
    }
    persistStore();
    io.emit('group:updated', gb);
    res.json({ groupBooking: gb });
  });

  app.patch('/api/admin/group-bookings/settings', requireAdminOrFirebaseAdmin, (req: AuthReq, res) => {
    const rawTiers = Array.isArray(req.body?.tiers) ? req.body.tiers : [];
    const cleaned = rawTiers
      .map((t: { minParticipants?: unknown; discountPercent?: unknown }) => ({
        minParticipants: Math.max(2, Math.min(50, Math.round(Number(t.minParticipants) || 0))),
        discountPercent: Math.max(1, Math.min(60, Math.round(Number(t.discountPercent) || 0))),
      }))
      .filter((t: { minParticipants: number; discountPercent: number }) => t.minParticipants >= 2 && t.discountPercent >= 1)
      .sort((a: { minParticipants: number }, b: { minParticipants: number }) => a.minParticipants - b.minParticipants);
    if (cleaned.length === 0) {
      res.status(400).json({ error: 'Provide at least one valid group discount tier.' });
      return;
    }
    extendedStores.groupBookingSettings.tiers = cleaned;
    recordAdminAction(
      req.session!.uid,
      'Updated Group Booking Tiers',
      'group',
      'tiers',
      cleaned
        .map((t: { minParticipants: number; discountPercent: number }) => `${t.minParticipants}+ => ${t.discountPercent}%`)
        .join(', ')
    );
    persistStore();
    res.json({ settings: extendedStores.groupBookingSettings });
  });

  // ---------------------------------------------------------------------------
  // FEATURE 8: WHATSAPP BOOKING BOT, WEBHOOKS, OPT-IN/OUT & REMINDERS
  // ---------------------------------------------------------------------------
  app.post('/api/user/whatsapp-optin', requireAuth, (req: AuthReq, res) => {
    const acc = accountsByUid.get(req.session!.uid);
    if (!acc) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const optIn = Boolean(req.body?.whatsappOptIn);
    acc.user.whatsappOptIn = optIn;
    acc.user.whatsappOptedOutAt = optIn ? undefined : new Date().toISOString();
    acc.user.updatedAt = new Date().toISOString();
    persistStore();
    res.json({ user: acc.user });
  });

  async function processWhatsAppBotTurn(rawPhone: string, rawText: string): Promise<{
    reply: string;
    bookingCreated?: Booking;
    session: WhatsAppBotSession;
  }> {
    const phone = normalizePhone(rawPhone) || rawPhone.trim();
    const text = sanitizeStr(rawText, 400);
    const lower = text.toLowerCase();
    logWhatsAppMessage(phone, 'inbound', text, 'whatsapp_bot');

    const acc = accountsByPhone.get(phone);
    let session = extendedStores.whatsappSessions[phone] || {
      phone,
      lang: 'hinglish' as const,
      step: 'idle' as const,
      updatedAt: new Date().toISOString(),
    };

    // Opt-out / Opt-in handling
    if (/^(stop|unsubscribe|band karo|rukjao)$/i.test(lower)) {
      if (acc) {
        acc.user.whatsappOptIn = false;
        acc.user.whatsappOptedOutAt = new Date().toISOString();
      }
      session.step = 'idle';
      extendedStores.whatsappSessions[phone] = session;
      const reply = 'You have been opted out of Service Company WhatsApp alerts. Reply START anytime to opt back in.';
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }
    if (/^(start|subscribe|shuru)$/i.test(lower)) {
      if (acc) {
        acc.user.whatsappOptIn = true;
        acc.user.whatsappOptedOutAt = undefined;
      }
      const reply = 'Welcome back to Service Company WhatsApp Booking! Reply like "AC service kal subah" or "Plumber needed today" to book.';
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }
    if (/^(cancel|reset|naye se)$/i.test(lower)) {
      session = { phone, lang: session.lang, step: 'idle', updatedAt: new Date().toISOString() };
      extendedStores.whatsappSessions[phone] = session;
      const reply = 'Booking flow reset. Tell us what service you need (e.g., "pankha theek karana hai" or "AC service kal subah").';
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }

    if (acc && acc.user.whatsappOptIn === false) {
      acc.user.whatsappOptIn = true;
      acc.user.whatsappOptedOutAt = undefined;
    }

    const parsed = parseVoiceServiceQuery(text);
    if (session.step === 'idle' || (parsed.categoryId && session.step === 'awaiting_slot')) {
      if (!parsed.categoryId) {
        const reply =
          'Namaste! Welcome to Service Company. Please tell us the service you need (e.g. "AC service kal subah", "pankha theek karana hai", or "Plumber today evening").';
        logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
        extendedStores.whatsappSessions[phone] = session;
        persistStore();
        return { reply, session };
      }

      const cat = categoriesStore.find((c) => c.id === parsed.categoryId);
      const svc = servicesStore.find((s) => s.categoryId === parsed.categoryId && s.active);
      session.categoryId = parsed.categoryId;
      session.serviceId = svc?.id || 'custom-visit';
      session.serviceTitle = svc?.titleEn || cat?.nameEn || parsed.categoryLabel || 'Home Service';
      session.price = svc?.price || cat?.basePrice || 249;
      session.date = parsed.date || session.date || getLocalDateString(new Date(Date.now() + 86400000));
      session.timeSlot = parsed.timeSlot || session.timeSlot;

      if (!session.timeSlot) {
        session.step = 'awaiting_slot';
        session.updatedAt = new Date().toISOString();
        extendedStores.whatsappSessions[phone] = session;
        const reply = `Got it: ${session.serviceTitle} (₹${session.price}) on ${session.date}. Which time slot works?\n1) Morning (10 AM - 12 PM)\n2) Afternoon (02 PM - 04 PM)\n3) Evening (04 PM - 06 PM)`;
        logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
        persistStore();
        return { reply, session };
      }

      session.step = 'awaiting_address';
      session.updatedAt = new Date().toISOString();
      extendedStores.whatsappSessions[phone] = session;
      const savedAddrs = acc?.user.savedAddresses || [];
      const addrPrompt =
        savedAddrs.length > 0
          ? `Reply 1 to use saved address (${savedAddrs[0].houseNo}, ${savedAddrs[0].area}, ${savedAddrs[0].city}) or type your full address.`
          : 'Please reply with your full address & city (e.g. "B-204 Connaught Place, Delhi").';
      const reply = `Selected ${session.serviceTitle} (₹${session.price}) on ${session.date} (${session.timeSlot}). ${addrPrompt}`;
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }

    if (session.step === 'awaiting_slot') {
      const slotPick =
        lower === '1'
          ? TIME_SLOTS[1]
          : lower === '2'
          ? TIME_SLOTS[3]
          : lower === '3'
          ? TIME_SLOTS[4]
          : parsed.timeSlot || TIME_SLOTS[1];
      if (parsed.date) session.date = parsed.date;
      session.timeSlot = slotPick;
      session.step = 'awaiting_address';
      session.updatedAt = new Date().toISOString();
      extendedStores.whatsappSessions[phone] = session;
      const savedAddrs = acc?.user.savedAddresses || [];
      const addrPrompt =
        savedAddrs.length > 0
          ? `Reply 1 to use saved address (${savedAddrs[0].houseNo}, ${savedAddrs[0].area}, ${savedAddrs[0].city}) or type your address.`
          : 'Please type your full doorstep address (e.g. "B-204 Connaught Place, Delhi").';
      const reply = `Slot set: ${session.date} (${session.timeSlot}). ${addrPrompt}`;
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }

    if (session.step === 'awaiting_address') {
      const savedAddrs = acc?.user.savedAddresses || [];
      if (lower === '1' && savedAddrs.length > 0) {
        const chosen = savedAddrs[0];
        session.address = `${chosen.houseNo}, ${chosen.area}, ${chosen.city} - ${chosen.pincode}`;
        session.city = chosen.city;
        session.state = chosen.state;
        session.pincode = chosen.pincode;
        session.area = chosen.area;
      } else {
        session.address = text;
        session.city = acc?.user.city || 'Delhi';
        session.state = acc?.user.state || 'Delhi (NCT)';
        session.pincode = acc?.user.pincode || '110001';
        session.area = acc?.user.area || session.city;
      }
      session.step = 'awaiting_confirm';
      session.updatedAt = new Date().toISOString();
      extendedStores.whatsappSessions[phone] = session;
      const reply = `Please confirm booking:\n• Service: ${session.serviceTitle}\n• Date & Time: ${session.date} (${session.timeSlot})\n• Address: ${session.address}\n• Amount: ₹${session.price} (Pay on Visit)\nReply YES or HAAN to confirm.`;
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }

    if (session.step === 'awaiting_confirm') {
      if (/^(yes|haan|ha|confirm|ok|book|जी|हाँ)$/i.test(lower)) {
        const city = session.city || acc?.user.city || 'Delhi';
        const pro =
          providersStore.find(
            (p) =>
              p.status === 'approved' &&
              p.categories.includes(session.categoryId || 'home-repair') &&
              (p.cities || []).some((c) => c.toLowerCase() === city.toLowerCase())
          ) ||
          providersStore.find((p) => p.status === 'approved' && p.categories.includes(session.categoryId || '')) ||
          providersStore.find((p) => p.status === 'approved');

        const now = new Date().toISOString();
        const coords = getCityCoordinates(city, session.state || 'Delhi (NCT)');
        const booking: Booking = {
          id: `bk_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
          bookingCode: `SC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
          customerId: acc?.user.uid || `wa_${phone}`,
          customerName: acc?.user.fullName || `WhatsApp User (${phone.slice(-4)})`,
          customerPhone: phone,
          providerId: pro?.uid || 'pro-rajesh-plumber',
          providerName: pro?.fullName || 'Rajesh Sharma',
          providerPhone: pro?.whatsappPhone || '9826011223',
          serviceId: session.serviceId || 'custom-visit',
          serviceTitle: `${session.serviceTitle} (WhatsApp Bot)`,
          categoryId: session.categoryId || 'home-repair',
          price: session.price || 249,
          date: session.date || getLocalDateString(),
          timeSlot: session.timeSlot || TIME_SLOTS[1],
          state: session.state || 'Delhi (NCT)',
          city,
          pincode: session.pincode || '110001',
          address: session.address || 'Customer WhatsApp Address',
          area: session.area || city,
          customerLat: coords.lat,
          customerLng: coords.lng,
          notes: 'Booked via WhatsApp Guided Bot',
          status: 'Pending',
          liveStage: 'Booking Confirmed',
          completionOtp: generateServiceOtp(),
          completionOtpVerified: false,
          paymentMethod: 'pay_after_service',
          paymentStatus: 'Pay on Visit',
          reviewed: false,
          societyId: acc?.user.societyId,
          createdAt: now,
          updatedAt: now,
        };
        bookingsStore.unshift(booking);
        if (pro) {
          emitInAppNotification(
            pro.uid,
            `New WhatsApp Booking (${booking.bookingCode})`,
            `${booking.customerName} booked ${booking.serviceTitle} on ${booking.date}.`,
            'whatsapp',
            '/dashboard/provider'
          );
        }
        broadcastBookingEvent('booking:created', booking);
        await dispatchBookingNotifications('booking_created', booking);

        session.step = 'idle';
        session.updatedAt = now;
        extendedStores.whatsappSessions[phone] = session;
        const reply = `Booking Confirmed! Code: ${booking.bookingCode}\nProfessional: ${booking.providerName}\nDate: ${booking.date} (${booking.timeSlot})\nCompletion OTP: ${booking.completionOtp}\nShare this OTP only after service is completed.`;
        logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
        persistStore();
        return { reply, bookingCreated: booking, session };
      }

      const reply = 'Reply YES / HAAN to confirm this booking, or CANCEL to restart.';
      logWhatsAppMessage(phone, 'outbound', reply, 'whatsapp_bot');
      persistStore();
      return { reply, session };
    }

    const fallbackReply = 'Reply with a service name (e.g. "AC service kal subah") or CANCEL to start over.';
    logWhatsAppMessage(phone, 'outbound', fallbackReply, 'whatsapp_bot');
    return { reply: fallbackReply, session };
  }

  // Meta Webhook Verification Challenge (GET)
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() || 'service_company_wa_verify';
    if (mode === 'subscribe' && token === expected && typeof challenge === 'string') {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  });

  // Meta Cloud API + Twilio WhatsApp Webhook Receiver (POST)
  app.post('/api/webhooks/whatsapp', async (req: AuthReq, res) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
    const metaSig = req.headers['x-hub-signature-256'];
    if (appSecret && typeof metaSig === 'string' && req.rawBody) {
      const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex')}`;
      const a = Buffer.from(expected);
      const b = Buffer.from(metaSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid Meta WhatsApp signature' });
        return;
      }
    }

    // Twilio WhatsApp webhook verification if configured
    const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
    const twilioSig = req.headers['x-twilio-signature'];
    if (twilioToken && typeof twilioSig === 'string' && req.body && typeof req.body.From === 'string') {
      const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
      const keys = Object.keys(req.body).sort();
      const paramStr = keys.map((k) => `${k}${req.body[k]}`).join('');
      const expectedTwilio = crypto.createHmac('sha1', twilioToken).update(fullUrl + paramStr).digest('base64');
      const a = Buffer.from(expectedTwilio);
      const b = Buffer.from(twilioSig);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid Twilio WhatsApp signature' });
        return;
      }
    }

    // Extract phone & text from Meta or Twilio payload
    let fromPhone = '';
    let messageText = '';

    const entryMsg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
    if (entryMsg?.from && entryMsg?.text?.body) {
      fromPhone = entryMsg.from;
      messageText = entryMsg.text.body;
    } else if (typeof req.body?.From === 'string' && typeof req.body?.Body === 'string') {
      fromPhone = req.body.From.replace('whatsapp:', '');
      messageText = req.body.Body;
    } else if (typeof req.body?.from === 'string' && typeof req.body?.text === 'string') {
      fromPhone = req.body.from;
      messageText = req.body.text;
    }

    if (!fromPhone || !messageText) {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const result = await processWhatsAppBotTurn(fromPhone, messageText);
    if (isCustomerWhatsappOptedIn(fromPhone)) {
      await dispatchMultiChannelMessage(fromPhone, result.reply);
    }
    res.status(200).json({
      received: true,
      reply: result.reply,
      bookingCreated: result.bookingCreated?.bookingCode,
    });
  });

  // Admin WhatsApp Simulator & Reminder Engine
  app.get('/api/admin/whatsapp/logs', requireAdminOrFirebaseAdmin, (_req, res) => {
    const customersOpt = Array.from(accountsByUid.values())
      .filter((a) => a.user.role === 'customer')
      .map((a) => ({
        uid: a.user.uid,
        fullName: a.user.fullName,
        phone: a.user.phone,
        whatsappOptIn: a.user.whatsappOptIn !== false,
      }));
    res.json({
      chatLogs: extendedStores.whatsappChatLogs.slice(0, 100),
      customers: customersOpt,
      configured: Boolean(
        (process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) ||
          (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN)
      ),
    });
  });

  app.post('/api/admin/whatsapp/simulate', requireAdminOrFirebaseAdmin, async (req: AuthReq, res) => {
    const phone = normalizePhone(req.body?.phone) || '9826010001';
    const text = sanitizeStr(req.body?.text, 400);
    if (!text) {
      res.status(400).json({ error: 'Enter a message to simulate.' });
      return;
    }
    const result = await processWhatsAppBotTurn(phone, text);
    io.to('admins').emit('whatsapp:chat_updated', { phone });
    res.json({
      reply: result.reply,
      session: result.session,
      bookingCreated: result.bookingCreated,
      chatLogs: extendedStores.whatsappChatLogs.filter((l) => l.phone === phone).slice(0, 40),
    });
  });

  async function runDueRemindersNow(): Promise<{ sent24h: number; sent1h: number }> {
    const nowMs = Date.now();
    let sent24h = 0;
    let sent1h = 0;
    for (const bk of bookingsStore) {
      if (bk.status !== 'Pending' && bk.status !== 'Accepted') continue;
      if (!isCustomerWhatsappOptedIn(bk.customerId)) continue;
      const startHourMatch = /^(\d{2}):(\d{2})\s*(AM|PM)/i.exec(bk.timeSlot || '');
      let hour = 10;
      if (startHourMatch) {
        hour = Number(startHourMatch[1]);
        if (startHourMatch[3].toUpperCase() === 'PM' && hour < 12) hour += 12;
        if (startHourMatch[3].toUpperCase() === 'AM' && hour === 12) hour = 0;
      }
      const visitDate = new Date(`${bk.date}T${String(hour).padStart(2, '0')}:00:00`);
      const diffHours = (visitDate.getTime() - nowMs) / 3600_000;
      if (!bk.reminder24hSentAt && diffHours > 1 && diffHours <= 25) {
        bk.reminder24hSentAt = new Date(nowMs).toISOString();
        await sendCustomerWhatsAppNotice(
          bk.customerId,
          bk.customerPhone,
          `24h Reminder (${bk.bookingCode}): ${bk.serviceTitle} with ${bk.providerName} is scheduled for ${bk.date} (${bk.timeSlot}).`
        );
        sent24h++;
      } else if (!bk.reminder1hSentAt && diffHours > -0.5 && diffHours <= 1.5) {
        bk.reminder1hSentAt = new Date(nowMs).toISOString();
        await sendCustomerWhatsAppNotice(
          bk.customerId,
          bk.customerPhone,
          `1h Reminder (${bk.bookingCode}): ${bk.providerName} arrives soon (${bk.timeSlot}). Keep OTP ${bk.completionOtp || 'ready'} safe.`
        );
        sent1h++;
      }
    }
    if (sent24h > 0 || sent1h > 0) persistStore();
    return { sent24h, sent1h };
  }

  app.post('/api/admin/whatsapp/run-reminders', requireAdminOrFirebaseAdmin, async (_req, res) => {
    const summary = await runDueRemindersNow();
    res.json(summary);
  });

  const reminderInterval = setInterval(() => {
    void runDueRemindersNow();
  }, 5 * 60 * 1000);
  if (typeof reminderInterval.unref === 'function') reminderInterval.unref();

  return {
    onBookingStageUpdated: async (booking: Booking) => {
      if (booking.liveStage === 'On the Way' && !booking.onTheWayNotifiedAt) {
        booking.onTheWayNotifiedAt = new Date().toISOString();
        await sendCustomerWhatsAppNotice(
          booking.customerId,
          booking.customerPhone,
          `Update (${booking.bookingCode}): ${booking.providerName} is On the Way to ${booking.area}!`
        );
        persistStore();
      }
    },
    onBookingPaymentPaid: async (booking: Booking) => {
      if (booking.paymentStatus === 'Paid' && !booking.paymentReceiptNotifiedAt) {
        booking.paymentReceiptNotifiedAt = new Date().toISOString();
        await sendCustomerWhatsAppNotice(
          booking.customerId,
          booking.customerPhone,
          `Payment Receipt (${booking.bookingCode}): Received ₹${booking.price} via ${booking.paymentMethod} (${booking.paymentRef || 'Verified'}). Thank you for using Service Company!`
        );
        persistStore();
      }
    },
    runDueRemindersNow,
  };
}
