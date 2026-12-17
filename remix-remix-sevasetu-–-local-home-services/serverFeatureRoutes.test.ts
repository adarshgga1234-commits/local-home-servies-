import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  createDefaultExtendedStores,
  registerExtendedFeatureRoutes,
  seedExtendedFeatureDemoData,
  type AuthReq,
  type ExtendedFeatureStores,
  type StoredAccountLike,
} from './serverFeatureRoutes.ts';
import type {
  Booking,
  Category,
  InAppNotification,
  NotificationDispatchRecord,
  ProviderPublic,
  Review,
  ServiceItem,
} from './src/types.ts';

let server: http.Server;
let io: SocketIOServer;
let baseUrl = '';
let tempDir = '';
let extendedStores: ExtendedFeatureStores;
let bookingsStore: Booking[];
let providersStore: ProviderPublic[];
let accountsByUid: Map<string, StoredAccountLike>;
let accountsByPhone: Map<string, StoredAccountLike>;

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-features-test-'));
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  server = http.createServer(app);
  io = new SocketIOServer(server);

  const now = new Date().toISOString();
  const categoriesStore: Category[] = [
    {
      id: 'plumber',
      nameEn: 'Plumber',
      nameHi: 'प्लंबर',
      descriptionEn: 'Pipe & tap repair',
      descriptionHi: 'पाइप और नल मरम्मत',
      iconKey: 'Wrench',
      group: 'home',
      basePrice: 249,
      active: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ac-repair',
      nameEn: 'AC Repair & Service',
      nameHi: 'एसी रिपेयर',
      descriptionEn: 'AC servicing',
      descriptionHi: 'एसी सर्विसिंग',
      iconKey: 'Wind',
      group: 'home',
      basePrice: 399,
      active: true,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const servicesStore: ServiceItem[] = [
    {
      id: 'svc-plumb-1',
      categoryId: 'plumber',
      titleEn: 'Tap & Valve Repair',
      titleHi: 'नल मरम्मत',
      descriptionEn: 'Leak repair',
      descriptionHi: 'लीकेज मरम्मत',
      price: 299,
      durationMins: 45,
      popular: true,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'svc-ac-1',
      categoryId: 'ac-repair',
      titleEn: 'Split AC Jet Service',
      titleHi: 'स्प्लिट एसी सर्विस',
      descriptionEn: 'Jet wash & check',
      descriptionHi: 'जेट सर्विस',
      price: 499,
      durationMins: 60,
      popular: true,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  accountsByUid = new Map<string, StoredAccountLike>();
  accountsByPhone = new Map<string, StoredAccountLike>();

  const makeUser = (uid: string, role: 'customer' | 'provider' | 'admin', name: string, phone: string) => {
    const acc: StoredAccountLike = {
      user: {
        uid,
        role,
        fullName: name,
        phone,
        email: `${uid}@test.local`,
        phoneVerified: true,
        houseNo: 'A-101',
        area: 'Connaught Place',
        state: 'Delhi (NCT)',
        city: 'Delhi',
        pincode: '110001',
        lat: 28.6315,
        lng: 77.2167,
        whatsappOptIn: true,
        createdAt: now,
        updatedAt: now,
      },
    };
    accountsByUid.set(uid, acc);
    accountsByPhone.set(phone, acc);
  };

  makeUser('cust-1', 'customer', 'Rohan Mehta', '9826010001');
  makeUser('cust-2', 'customer', 'Neha Kulkarni', '9826010002');
  makeUser('cust-3', 'customer', 'Ankit Tiwari', '9826010003');
  makeUser('pro-1', 'provider', 'Rajesh Plumber', '9826020001');
  makeUser('pro-2', 'provider', 'Vikram Plumber', '9826020002');
  makeUser('admin-1', 'admin', 'Admin User', '9826030001');

  providersStore = [
    {
      uid: 'pro-1',
      fullName: 'Rajesh Plumber',
      photoUrl: '',
      categories: ['plumber', 'ac-repair'],
      skills: 'Plumbing & AC',
      experienceYears: 6,
      pricePerVisit: 249,
      state: 'Delhi (NCT)',
      cities: ['Delhi'],
      areas: ['Connaught Place'],
      servicePincodes: ['110001'],
      lat: 28.632,
      lng: 77.217,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      workingHours: '08:00 - 20:00',
      whatsappPhone: '9826020001',
      ratingAvg: 4.8,
      reviewCount: 12,
      status: 'approved',
      availableForEmergency: true,
      responseTimeMins: 10,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'pro-2',
      fullName: 'Vikram Plumber',
      photoUrl: '',
      categories: ['plumber'],
      skills: 'Pipe & Valve Specialist',
      experienceYears: 4,
      pricePerVisit: 229,
      state: 'Delhi (NCT)',
      cities: ['Delhi'],
      areas: ['Connaught Place'],
      servicePincodes: ['110001'],
      lat: 28.635,
      lng: 77.219,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      workingHours: '09:00 - 21:00',
      whatsappPhone: '9826020002',
      ratingAvg: 4.6,
      reviewCount: 8,
      status: 'approved',
      availableForEmergency: true,
      responseTimeMins: 14,
      createdAt: now,
      updatedAt: now,
    },
  ];

  bookingsStore = [
    {
      id: 'bk-seed-completed-1',
      bookingCode: 'SC-10001',
      customerId: 'cust-1',
      customerName: 'Rohan Mehta',
      customerPhone: '9826010001',
      providerId: 'pro-1',
      providerName: 'Rajesh Plumber',
      providerPhone: '9826020001',
      serviceId: 'svc-plumb-1',
      serviceTitle: 'Tap & Valve Repair',
      categoryId: 'plumber',
      price: 299,
      date: '2026-12-10',
      timeSlot: '10:00 AM - 12:00 PM',
      state: 'Delhi (NCT)',
      city: 'Delhi',
      pincode: '110001',
      address: 'A-101, Connaught Place, Delhi',
      area: 'Connaught Place',
      notes: '',
      status: 'Completed',
      liveStage: 'Completed',
      completedAt: now,
      completionOtp: '4321',
      completionOtpVerified: true,
      paymentMethod: 'pay_after_service',
      paymentStatus: 'Paid',
      reviewed: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const reviewsStore: Review[] = [
    {
      id: 'rev-1',
      bookingId: 'bk-seed-completed-1',
      providerId: 'pro-1',
      customerId: 'cust-1',
      customerName: 'Rohan Mehta',
      rating: 5,
      comment: 'Super fast and clean work',
      createdAt: now,
    },
  ];

  const notificationsStore: InAppNotification[] = [];
  const notificationLogs: NotificationDispatchRecord[] = [];
  extendedStores = createDefaultExtendedStores(categoriesStore);
  seedExtendedFeatureDemoData(extendedStores, categoriesStore, providersStore, accountsByUid, bookingsStore, reviewsStore);

  const authMw = (req: AuthReq, res: Response, next: NextFunction) => {
    const uid = String(req.header('x-test-uid') || '');
    const acc = accountsByUid.get(uid);
    if (!acc) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    req.session = { uid: acc.user.uid, role: acc.user.role, email: acc.user.email };
    next();
  };

  const roleMw =
    (...roles: Array<'customer' | 'provider' | 'admin'>) =>
    (req: AuthReq, res: Response, next: NextFunction) => {
      authMw(req, res, () => {
        if (!req.session || !roles.includes(req.session.role)) {
          res.status(403).json({ error: 'Forbidden' });
          return;
        }
        next();
      });
    };

  const adminMw = async (req: AuthReq, res: Response, next: NextFunction) => {
    roleMw('admin')(req, res, next);
  };

  registerExtendedFeatureRoutes({
    app,
    io,
    publicUploadDir: tempDir,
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
    requireAuth: authMw,
    requireRole: roleMw,
    requireAdminOrFirebaseAdmin: adminMw,
    emitInAppNotification: (recipientUid, title, message, type, link) => {
      const n: InAppNotification = {
        id: `n-${Date.now()}-${Math.random()}`,
        recipientUid,
        title,
        message,
        type,
        read: false,
        link,
        createdAt: new Date().toISOString(),
      };
      notificationsStore.push(n);
      return n;
    },
    broadcastBookingEvent: () => {},
    dispatchBookingNotifications: async (event, booking) => {
      const rec: NotificationDispatchRecord = {
        id: `log-${Date.now()}`,
        bookingCode: booking.bookingCode,
        event,
        channels: [],
        timestamp: new Date().toISOString(),
      };
      notificationLogs.push(rec);
      return rec;
    },
    dispatchMultiChannelMessage: async () => ({ delivered: true, channel: 'sandbox_log' }),
    recordAdminAction: (adminUid, action, targetType, targetId, details) => ({
      id: `adm-${Date.now()}`,
      adminUid,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    }),
    persistStore: () => {},
    sanitizeBookingForViewer: (booking) => booking,
    sanitizeStr: (val, maxLen = 500) => String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen),
    normalizePhone: (val) => String(val ?? '').replace(/\D/g, '').slice(-10),
    sanitizeImageRef: (val) => String(val ?? ''),
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await io?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

async function api(pathName: string, options: { method?: string; uid?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${pathName}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.uid ? { 'x-test-uid': options.uid } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

test('Feature 2: Fair Price Estimator returns rule-based estimate + disclaimer', async () => {
  const { status, json } = await api('/api/estimator/estimate', {
    method: 'POST',
    body: {
      categoryId: 'plumber',
      description: 'Kitchen sink pipe is leaking continuously',
      photos: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='],
    },
  });
  assert.equal(status, 200);
  assert.equal(json.estimate.source, 'rule_based_fallback');
  assert.equal(
    json.estimate.disclaimer,
    'This is only an estimate. The final price is confirmed by the professional.'
  );
  assert.ok(json.estimate.minPriceInr > 0 && json.estimate.maxPriceInr >= json.estimate.minPriceInr);
});

test('Feature 3: Emergency Mode enforces atomic single-accept lock and radius widening', async () => {
  const created = await api('/api/emergency/request', {
    method: 'POST',
    uid: 'cust-1',
    body: {
      problemType: 'Pipe Leak',
      description: 'Burst bathroom angle valve',
      city: 'Delhi',
      state: 'Delhi (NCT)',
      pincode: '110001',
      address: 'A-101, Connaught Place, Delhi',
      lat: 28.6315,
      lng: 77.2167,
    },
  });
  assert.equal(created.status, 201);
  const emgId = created.json.emergency.id;
  assert.equal(created.json.emergency.currentRadiusKm, 5);

  const widened = await api(`/api/emergency/${emgId}/widen`, {
    method: 'POST',
    uid: 'cust-1',
  });
  assert.equal(widened.status, 200);
  assert.equal(widened.json.emergency.currentRadiusKm, 10);

  const firstAccept = await api(`/api/emergency/${emgId}/accept`, {
    method: 'POST',
    uid: 'pro-1',
  });
  assert.equal(firstAccept.status, 200);
  assert.equal(firstAccept.json.emergency.status, 'accepted');
  assert.ok(firstAccept.json.booking?.completionOtp?.length === 4);

  const secondAccept = await api(`/api/emergency/${emgId}/accept`, {
    method: 'POST',
    uid: 'pro-2',
  });
  assert.equal(secondAccept.status, 409);
});

test('Feature 4: Bargain / Quote system enforces max 1 counter-offer and auto-creates booking', async () => {
  const posted = await api('/api/quotes', {
    method: 'POST',
    uid: 'cust-1',
    body: {
      categoryId: 'ac-repair',
      description: 'Split AC cooling low, gas check needed',
      photos: [],
      state: 'Delhi (NCT)',
      city: 'Delhi',
      pincode: '110001',
      address: 'A-101, Connaught Place, Delhi',
      area: 'Connaught Place',
      preferredDate: '2026-12-20',
      preferredTimeSlot: '10:00 AM - 12:00 PM',
      budgetInr: 550,
    },
  });
  assert.equal(posted.status, 201);
  const reqId = posted.json.request.id;

  const bid = await api(`/api/quotes/${reqId}/bid`, {
    method: 'POST',
    uid: 'pro-1',
    body: {
      price: 650,
      estimatedTime: '60 mins',
      message: 'Includes coil jet cleaning',
      proposedTimeSlot: '10:00 AM - 12:00 PM',
    },
  });
  assert.equal(bid.status, 201);
  const quoteId = bid.json.quote.id;

  const counter1 = await api(`/api/quotes/${reqId}/counter/${quoteId}`, {
    method: 'POST',
    uid: 'cust-1',
    body: { price: 580, note: 'Can you do ₹580?' },
  });
  assert.equal(counter1.status, 200);

  const counter2 = await api(`/api/quotes/${reqId}/counter/${quoteId}`, {
    method: 'POST',
    uid: 'cust-1',
    body: { price: 550 },
  });
  assert.equal(counter2.status, 400);

  const accepted = await api(`/api/quotes/${reqId}/accept/${quoteId}`, {
    method: 'POST',
    uid: 'cust-1',
  });
  assert.equal(accepted.status, 201);
  assert.equal(accepted.json.request.status, 'awarded');
  assert.equal(accepted.json.booking.price, 650);
  assert.equal(accepted.json.booking.quoteRequestId, reqId);
});

test('Feature 5 & 6: Society privacy hides resident PII & Worker Skill Passport hides earnings and uses safe Skill India text', async () => {
  const createSoc = await api('/api/societies', {
    method: 'POST',
    uid: 'cust-1',
    body: {
      name: 'Gulmohar Park RWA',
      area: 'Connaught Place',
      city: 'Delhi',
      state: 'Delhi (NCT)',
      pincode: '110001',
    },
  });
  assert.equal(createSoc.status, 201);
  const socId = createSoc.json.society.id;

  const approveSoc = await api(`/api/admin/societies/${socId}`, {
    method: 'PATCH',
    uid: 'admin-1',
    body: { status: 'approved' },
  });
  assert.equal(approveSoc.status, 200);

  const rec = await api('/api/providers/pro-1/recommend', {
    method: 'POST',
    uid: 'cust-1',
  });
  assert.equal(rec.status, 201);

  const socStats = await api(`/api/societies/${socId}/providers`);
  assert.equal(socStats.status, 200);
  const rawSocJson = JSON.stringify(socStats.json);
  assert.ok(!rawSocJson.includes('9826010001'), 'Must not leak resident phone');
  assert.ok(!rawSocJson.includes('A-101'), 'Must not leak resident flat/houseNo');
  assert.ok(!rawSocJson.includes('cust-1@test.local'), 'Must not leak resident email');

  // Verify Skill India certificate on pro-1
  const addCert = await api('/api/provider/certificates', {
    method: 'POST',
    uid: 'pro-1',
    body: {
      name: 'Domestic Wireman & Plumbing Level 4',
      issuer: 'NSDC / Skill India',
      year: 2024,
      certificateType: 'Skill India / NSDC / PMKVY',
      certificateNumber: 'NSDC-TEST-99',
      fileUrl: '/uploads/public/cert.png',
    },
  });
  assert.equal(addCert.status, 201);
  const certId = addCert.json.certificate.id;

  const verifyCert = await api(`/api/admin/providers/pro-1/certificates/${certId}`, {
    method: 'PATCH',
    uid: 'admin-1',
    body: { action: 'verify' },
  });
  assert.equal(verifyCert.status, 200);

  const passportRes = await api('/api/providers/pro-1/passport');
  assert.equal(passportRes.status, 200);
  const passport = passportRes.json.passport;
  assert.equal('earnings' in passport, false);
  assert.equal('totalEarnings' in passport, false);
  assert.equal('revenue' in passport, false);
  assert.ok(passport.certificates.some((c: { verificationStatus: string }) => c.verificationStatus === 'Verified by Admin'));
});

test('Feature 7: Group Booking hits tier discount and auto-creates individual bookings on provider accept', async () => {
  const created = await api('/api/group-bookings', {
    method: 'POST',
    uid: 'cust-1',
    body: {
      title: 'Split AC Group Servicing',
      categoryId: 'ac-repair',
      serviceId: 'svc-ac-1',
      startDate: '2026-12-22',
      endDate: '2026-12-24',
      minParticipants: 3,
      address: 'A-101, Connaught Place, Delhi',
      preferredDate: '2026-12-22',
      preferredTimeSlot: '10:00 AM - 12:00 PM',
    },
  });
  assert.equal(created.status, 201);
  const gbId = created.json.groupBooking.id;

  const j2 = await api(`/api/group-bookings/${gbId}/join`, {
    method: 'POST',
    uid: 'cust-2',
    body: {
      address: 'A-102, Connaught Place, Delhi',
      preferredDate: '2026-12-22',
      preferredTimeSlot: '12:00 PM - 02:00 PM',
    },
  });
  assert.equal(j2.status, 200);

  const j3 = await api(`/api/group-bookings/${gbId}/join`, {
    method: 'POST',
    uid: 'cust-3',
    body: {
      address: 'A-103, Connaught Place, Delhi',
      preferredDate: '2026-12-23',
      preferredTimeSlot: '04:00 PM - 06:00 PM',
    },
  });
  assert.equal(j3.status, 200);
  assert.equal(j3.json.groupBooking.status, 'ready_for_provider');
  assert.equal(j3.json.groupBooking.appliedDiscountPercent, 5);

  const beforeCount = bookingsStore.length;
  const accepted = await api(`/api/group-bookings/${gbId}/accept`, {
    method: 'POST',
    uid: 'pro-1',
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json.groupBooking.status, 'confirmed');
  assert.equal(accepted.json.bookingsCreated, 3);
  assert.equal(bookingsStore.length, beforeCount + 3);
});

test('Feature 8: WhatsApp simulator handles Hindi/Hinglish booking flow and STOP opt-out', async () => {
  const step1 = await api('/api/admin/whatsapp/simulate', {
    method: 'POST',
    uid: 'admin-1',
    body: { phone: '9826010002', text: 'AC ki service chahiye' },
  });
  assert.equal(step1.status, 200);
  assert.match(step1.json.reply, /Morning|Afternoon|Evening|slot/i);

  const step2 = await api('/api/admin/whatsapp/simulate', {
    method: 'POST',
    uid: 'admin-1',
    body: { phone: '9826010002', text: '1' },
  });
  assert.equal(step2.status, 200);

  const step3 = await api('/api/admin/whatsapp/simulate', {
    method: 'POST',
    uid: 'admin-1',
    body: { phone: '9826010002', text: 'B-22, Connaught Place, Delhi' },
  });
  assert.equal(step3.status, 200);
  assert.match(step3.json.reply, /confirm/i);

  const step4 = await api('/api/admin/whatsapp/simulate', {
    method: 'POST',
    uid: 'admin-1',
    body: { phone: '9826010002', text: 'YES' },
  });
  assert.equal(step4.status, 200);
  assert.match(step4.json.reply, /Booking Confirmed|OTP/i);

  const stopRes = await api('/api/admin/whatsapp/simulate', {
    method: 'POST',
    uid: 'admin-1',
    body: { phone: '9826010002', text: 'STOP' },
  });
  assert.equal(stopRes.status, 200);
  assert.equal(accountsByUid.get('cust-2')?.user.whatsappOptIn, false);
});
