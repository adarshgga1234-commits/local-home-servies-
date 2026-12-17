import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_TIMELINE_STAGES,
  buildWhatsAppLink,
  canCustomerCancelBooking,
  canTransitionBookingStatus,
  computeUpdatedRating,
  deriveBookingStage,
  evaluatePasswordStrength,
  filterCategoriesByGroup,
  filterProviders,
  generateServiceOtp,
  getBookingStageIndex,
  getLocalDateString,
  getLocationAwareDistanceKm,
  getServiceSuggestions,
  isValidAadhaarLast4,
  isValidCardExpiry,
  isValidCardNumber,
  isValidCvv,
  isValidMobileNumber,
  isValidPincode,
  isValidServiceOtpFormat,
  isValidUpiId,
  maskAadhaarLast4,
  normalizeIndianPhone,
  sanitizeText,
  validateBookingStep,
  validateLoginIdentifier,
  validateRegistrationInput,
  verifyServiceOtpMatch,
} from './validation';
import {
  INITIAL_CATEGORIES,
  INITIAL_PROVIDERS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
  resolveCategorySlug,
} from '../data/seedCatalog';
import type { ProviderPublic } from '../types';

test('sanitizeText strips angle brackets and collapses whitespace', () => {
  assert.equal(sanitizeText('  <script>alert(1)</script>  Plumber  '), 'scriptalert(1)/script Plumber');
});

test('phone normalization, pincode, and Aadhaar last-4 masking', () => {
  assert.equal(normalizeIndianPhone('+91 98765-43210'), '9876543210');
  assert.equal(isValidMobileNumber('9876543210'), true);
  assert.equal(isValidMobileNumber('1234567890'), false);
  assert.equal(isValidMobileNumber('98765'), false);
  assert.equal(isValidPincode('452010'), true);
  assert.equal(isValidPincode('45201'), false);
  assert.equal(isValidAadhaarLast4('4821'), true);
  assert.equal(isValidAadhaarLast4('123456789012'), false);
  assert.equal(maskAadhaarLast4('4821'), 'XXXX XXXX 4821');
});

test('validateRegistrationInput catches missing provider fields, work gallery count, and Aadhaar last-4', () => {
  const errs = validateRegistrationInput({
    fullName: 'A',
    phone: '9876543210',
    email: 'bad-email',
    password: 'short',
    confirmPassword: 'different',
    houseNo: '',
    area: 'Vijay Nagar',
    city: 'Indore',
    pincode: '45201',
    isProvider: true,
    phoneVerified: false,
    workGallery: ['one.jpg'],
    aadhaarLast4: '12',
    consentAccepted: false,
  });
  assert.ok(errs.fullName);
  assert.ok(errs.phoneOtp);
  assert.ok(errs.email);
  assert.ok(errs.password);
  assert.ok(errs.confirmPassword);
  assert.ok(errs.pincode);
  assert.ok(errs.categories);
  assert.ok(errs.workGallery);
  assert.ok(errs.aadhaarLast4);
  assert.ok(errs.consentAccepted);
});

test('booking cancellation blocked once Service Started and transitions enforced', () => {
  assert.equal(canCustomerCancelBooking({ status: 'Pending', liveStage: 'Booking Confirmed' }), true);
  assert.equal(canCustomerCancelBooking({ status: 'Accepted', liveStage: 'On the Way' }), true);
  assert.equal(canCustomerCancelBooking({ status: 'Accepted', liveStage: 'Service Started' }), false);
  assert.equal(canCustomerCancelBooking({ status: 'Completed', liveStage: 'Completed' }), false);

  assert.equal(canTransitionBookingStatus('customer', 'Pending', 'Cancelled'), true);
  assert.equal(canTransitionBookingStatus('customer', 'Accepted', 'Cancelled', 'On the Way'), true);
  assert.equal(canTransitionBookingStatus('customer', 'Accepted', 'Cancelled', 'Service Started'), false);
  assert.equal(canTransitionBookingStatus('customer', 'Pending', 'Completed'), false);
  assert.equal(canTransitionBookingStatus('provider', 'Pending', 'Accepted'), true);
  assert.equal(canTransitionBookingStatus('provider', 'Accepted', 'Completed'), true);
  assert.equal(canTransitionBookingStatus('provider', 'Cancelled', 'Accepted'), false);

  assert.equal(BOOKING_TIMELINE_STAGES.length, 5);
  assert.equal(deriveBookingStage({ status: 'Pending' }), 'Booking Confirmed');
  assert.equal(deriveBookingStage({ status: 'Accepted' }), 'Professional Assigned');
  assert.equal(deriveBookingStage({ status: 'Accepted', liveStage: 'On the Way' }), 'On the Way');
  assert.equal(deriveBookingStage({ status: 'Completed' }), 'Completed');
  assert.equal(getBookingStageIndex({ status: 'Accepted', liveStage: 'Service Started' }), 3);
});

test('computeUpdatedRating averages accurately', () => {
  const next = computeUpdatedRating(4.5, 2, 5);
  assert.equal(next.reviewCount, 3);
  assert.equal(next.ratingAvg, 4.67);
});

test('filterProviders filters by approval status, city, category, and sorts properly', () => {
  const sample: ProviderPublic[] = [
    {
      uid: 'p1',
      fullName: 'Rajesh Sharma',
      photoUrl: '/a.jpg',
      categories: ['plumber'],
      skills: 'Pipe leak repair and bathroom fitting',
      distanceKm: 3.5,
      experienceYears: 7,
      pricePerVisit: 399,
      cities: ['Delhi', 'Indore'],
      areas: ['Vijay Nagar', 'Palasia'],
      workingDays: ['Mon', 'Tue'],
      workingHours: '9 AM - 7 PM',
      whatsappPhone: '9876543210',
      ratingAvg: 4.9,
      reviewCount: 24,
      status: 'approved',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      uid: 'p3',
      fullName: 'Manoj Tiwari',
      photoUrl: '/c.jpg',
      categories: ['plumber'],
      skills: 'Tap fitting and overhead tank fix',
      distanceKm: 1.1,
      experienceYears: 5,
      pricePerVisit: 199,
      cities: ['Delhi', 'Indore'],
      areas: ['Vijay Nagar'],
      workingDays: ['Mon', 'Tue'],
      workingHours: '9 AM - 7 PM',
      whatsappPhone: '9876543212',
      ratingAvg: 4.7,
      reviewCount: 15,
      status: 'approved',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      uid: 'p2',
      fullName: 'Pending Pro',
      photoUrl: '/b.jpg',
      categories: ['plumber'],
      skills: 'Pipe repair',
      experienceYears: 2,
      pricePerVisit: 199,
      cities: ['Delhi', 'Indore'],
      areas: ['Vijay Nagar'],
      workingDays: ['Mon'],
      workingHours: '9 AM - 5 PM',
      whatsappPhone: '9876543211',
      ratingAvg: 0,
      reviewCount: 0,
      status: 'pending',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];
  const byPrice = filterProviders(sample, { category: 'plumber', city: 'Indore', area: 'Vijay Nagar', sortBy: 'price_low' });
  assert.equal(byPrice.length, 2);
  assert.equal(byPrice[0].uid, 'p3');

  const unservedCity = filterProviders(sample, { category: 'plumber', city: 'Shimla' });
  assert.equal(unservedCity.length, 0);

  const byNearest = filterProviders(sample, { category: 'plumber', sortBy: 'nearest' });
  assert.equal(byNearest[0].uid, 'p3');

  const byRating = filterProviders(sample, { category: 'plumber', sortBy: 'top_rated' });
  assert.equal(byRating[0].uid, 'p1');
});

test('seedCatalog provides exact 12 home, 6 men, and 8 women categories with verified providers', () => {
  const homeCats = filterCategoriesByGroup(INITIAL_CATEGORIES, 'home');
  const menCats = filterCategoriesByGroup(INITIAL_CATEGORIES, 'men');
  const womenCats = filterCategoriesByGroup(INITIAL_CATEGORIES, 'women');

  assert.equal(homeCats.length, 12);
  assert.equal(menCats.length, 6);
  assert.equal(womenCats.length, 8);
  assert.equal(INITIAL_CATEGORIES.length, 26);

  for (const cat of INITIAL_CATEGORIES) {
    const pros = filterProviders(INITIAL_PROVIDERS, { category: cat.id, city: 'Delhi' });
    assert.ok(pros.length >= 4, `Expected >=4 approved pros in Delhi for ${cat.id}, found ${pros.length}`);
  }
  assert.equal(resolveCategorySlug('salon-women'), 'womens-salon');
  assert.equal(resolveCategorySlug('home-painting'), 'painting');
});

test('getServiceSuggestions returns live autocomplete matches', () => {
  const facialMatches = getServiceSuggestions('Facial', INITIAL_CATEGORIES, INITIAL_SERVICES);
  assert.ok(facialMatches.length >= 1);
  assert.ok(facialMatches.some((m) => m.label.toLowerCase().includes('facial')));

  const defaultSuggestions = getServiceSuggestions('', INITIAL_CATEGORIES, INITIAL_SERVICES);
  assert.ok(defaultSuggestions.length >= 4);
});

test('validateBookingStep enforces per-step fields', () => {
  assert.ok(validateBookingStep(1, { serviceId: '', providerId: '' }));
  assert.equal(validateBookingStep(1, { serviceId: 'svc-1', providerId: 'pro-1' }), null);
  assert.ok(validateBookingStep(3, { customerName: 'A', customerPhone: '123', city: 'Delhi', address: 'abc' }));
  assert.equal(
    validateBookingStep(3, { customerName: 'Rohan Mehta', customerPhone: '9876543210', city: 'Delhi', address: 'Flat 402, Saket' }),
    null
  );
});

test('buildWhatsAppLink creates valid wa.me URL with 91 prefix', () => {
  const url = buildWhatsAppLink('9876543210', 'Hi, need a plumber');
  assert.equal(url, 'https://wa.me/919876543210?text=Hi%2C%20need%20a%20plumber');
});

test('payment validators validate UPI ID, Luhn card number, expiry, and CVV', () => {
  assert.equal(isValidUpiId('rahul.sharma@okicici'), true);
  assert.equal(isValidUpiId('9876543210@ybl'), true);
  assert.equal(isValidUpiId('invalid-upi'), false);
  assert.equal(isValidUpiId('a@b'), false);

  assert.equal(isValidCardNumber('4111 1111 1111 1111'), true);
  assert.equal(isValidCardNumber('4111 1111 1111 1112'), false);
  assert.equal(isValidCardNumber('1234'), false);

  const refNow = new Date(2026, 11, 15);
  assert.equal(isValidCardExpiry('12/26', refNow), true);
  assert.equal(isValidCardExpiry('01/28', refNow), true);
  assert.equal(isValidCardExpiry('11/26', refNow), false);
  assert.equal(isValidCardExpiry('13/28', refNow), false);

  assert.equal(isValidCvv('123'), true);
  assert.equal(isValidCvv('1234'), true);
  assert.equal(isValidCvv('12'), false);
  assert.equal(isValidCvv('abc'), false);
});

test('getLocalDateString formats YYYY-MM-DD in local time', () => {
  const dt = new Date(2026, 2, 5, 23, 55, 0);
  assert.equal(getLocalDateString(dt), '2026-03-05');
});

test('service completion OTP generation and matching', () => {
  const otp = generateServiceOtp();
  assert.equal(isValidServiceOtpFormat(otp), true);
  assert.equal(isValidServiceOtpFormat(' 4829 '), true);
  assert.equal(isValidServiceOtpFormat('123'), false);
  assert.equal(isValidServiceOtpFormat('abcd'), false);
  assert.equal(verifyServiceOtpMatch('4829', '4829'), true);
  assert.equal(verifyServiceOtpMatch('4829', ' 4829 '), true);
  assert.equal(verifyServiceOtpMatch('4829', '9999'), false);
  assert.equal(verifyServiceOtpMatch(undefined, '4829'), false);
});

import {
  INDIA_STATES_DATA,
  INDIAN_CITIES,
  filterIndianCities,
  getCitiesByState,
} from '../data/indianCities';
import {
  calculateHaversineKm,
  estimateEtaMinutes,
  getAllStatesAndUtsCount,
  isValidIndianPincode,
  validateAddressFields,
  validatePincodeAgainstSelection,
} from './location';

test('indianCities covers major cities across all 28 states and 8 union territories', () => {
  const counts = getAllStatesAndUtsCount();
  assert.equal(counts.total, 36);
  assert.equal(counts.states, 28);
  assert.equal(counts.uts, 8);
  assert.equal(INDIA_STATES_DATA.length, 36);

  const upCities = getCitiesByState('Uttar Pradesh').map((c) => c.name);
  for (const expectedUp of ['Meerut', 'Ghaziabad', 'Noida', 'Lucknow', 'Kanpur', 'Agra']) {
    assert.ok(upCities.includes(expectedUp), `Missing Uttar Pradesh city: ${expectedUp}`);
  }

  const required = [
    'Delhi', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad',
    'Jaipur', 'Lucknow', 'Ghaziabad', 'Noida', 'Gurugram', 'Faridabad', 'Chandigarh',
    'Bhopal', 'Indore', 'Patna', 'Nagpur', 'Surat', 'Vadodara', 'Kanpur', 'Visakhapatnam',
    'Kochi', 'Thiruvananthapuram', 'Coimbatore', 'Bhubaneswar', 'Ranchi', 'Dehradun',
    'Guwahati', 'Raipur', 'Amritsar', 'Ludhiana', 'Jodhpur', 'Udaipur', 'Agra', 'Varanasi',
    'Prayagraj', 'Meerut', 'Nashik', 'Mysuru', 'Mangaluru', 'Madurai', 'Vijayawada',
    'Panaji', 'Shimla', 'Srinagar', 'Jammu', 'Imphal', 'Shillong', 'Agartala', 'Aizawl',
    'Kohima', 'Gangtok', 'Itanagar', 'Puducherry',
  ];
  const names = new Set(INDIAN_CITIES.map((c) => c.name));
  for (const city of required) {
    assert.ok(names.has(city), `Missing required Indian city: ${city}`);
  }
  assert.equal(filterIndianCities('bengal')[0]?.name, 'Bengaluru');
  assert.ok(filterIndianCities('Kerala').some((c) => c.name === 'Kochi'));
  assert.equal(filterIndianCities('').length, INDIAN_CITIES.length);
});

test('India pincode format, mismatch detection, distance, ETA, and address validation', () => {
  assert.equal(isValidIndianPincode('201301'), true);
  assert.equal(isValidIndianPincode('110001'), true);
  assert.equal(isValidIndianPincode('012345'), false);
  assert.equal(isValidIndianPincode('12345'), false);
  assert.equal(isValidIndianPincode('12345a'), false);
  assert.equal(isValidPincode('012345'), false);

  const validNoidaLookup = {
    valid: true,
    state: 'Uttar Pradesh',
    city: 'Noida',
    district: 'Gautam Buddh Nagar',
  };
  assert.equal(validatePincodeAgainstSelection(validNoidaLookup, 'Uttar Pradesh', 'Noida'), null);

  const mismatchSameState = validatePincodeAgainstSelection(validNoidaLookup, 'Uttar Pradesh', 'Lucknow');
  assert.equal(mismatchSameState, 'This pincode does not match the selected city');

  const mismatchDiffState = validatePincodeAgainstSelection(validNoidaLookup, 'Rajasthan', 'Jaipur');
  assert.ok(mismatchDiffState && mismatchDiffState.includes('This pincode does not match the selected city'));

  const dist = calculateHaversineKm(28.5355, 77.391, 28.6139, 77.209);
  assert.ok(dist > 15 && dist < 25, `Expected ~19.8 km between Noida & New Delhi, got ${dist}`);
  assert.equal(estimateEtaMinutes(0), 2);
  assert.ok(estimateEtaMinutes(12, 24) >= 30);

  const badAddrErrors = validateAddressFields({
    fullName: 'A',
    phone: '12345',
    houseNo: '',
    area: '',
    state: '',
    city: '',
    pincode: '000111',
  });
  assert.ok(badAddrErrors.fullName);
  assert.ok(badAddrErrors.phone);
  assert.ok(badAddrErrors.houseNo);
  assert.ok(badAddrErrors.area);
  assert.ok(badAddrErrors.state);
  assert.ok(badAddrErrors.city);
  assert.ok(badAddrErrors.pincode);

  const okAddrErrors = validateAddressFields({
    fullName: 'Aarav Mehta',
    phone: '+91 9876543210',
    houseNo: 'Flat 302, Green View',
    area: 'Sector 62',
    state: 'Uttar Pradesh',
    city: 'Noida',
    pincode: '201301',
    label: 'Home',
  });
  assert.equal(Object.keys(okAddrErrors).length, 0);
});

test('filterProviders supports state, servicePincodes, and coordinate-based nearest sorting', () => {
  const sample: ProviderPublic[] = [
    {
      uid: 'p-far',
      fullName: 'Far Technician',
      photoUrl: '/a.jpg',
      categories: ['electrician'],
      skills: 'Wiring and inverter setup',
      lat: 28.7041,
      lng: 77.1025, // North/West Delhi (~30km from Noida Sec 62)
      distanceKm: 1.0,
      experienceYears: 8,
      pricePerVisit: 299,
      state: 'Delhi',
      cities: ['Delhi', 'Noida'],
      servicePincodes: ['110001', '201301'],
      areas: ['Rohini'],
      workingDays: ['Mon'],
      workingHours: '9 AM - 6 PM',
      whatsappPhone: '9876543210',
      ratingAvg: 4.9,
      reviewCount: 20,
      status: 'approved',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      uid: 'p-near',
      fullName: 'Near Noida Pro',
      photoUrl: '/b.jpg',
      categories: ['electrician'],
      skills: 'Switchboard and MCB repair',
      lat: 28.628,
      lng: 77.3649, // Noida Sector 62 (~0.5km from 28.627, 77.365)
      distanceKm: 12.0,
      experienceYears: 5,
      pricePerVisit: 249,
      state: 'Uttar Pradesh',
      cities: ['Noida', 'Ghaziabad'],
      servicePincodes: ['201301', '201309'],
      areas: ['Sector 62'],
      workingDays: ['Mon'],
      workingHours: '9 AM - 6 PM',
      whatsappPhone: '9876543211',
      ratingAvg: 4.7,
      reviewCount: 12,
      status: 'approved',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const byState = filterProviders(sample, { state: 'Uttar Pradesh' });
  assert.equal(byState.length, 1);
  assert.equal(byState[0].uid, 'p-near');

  const byPin = filterProviders(sample, { pincode: '201309' });
  assert.equal(byPin.length, 1);
  assert.equal(byPin[0].uid, 'p-near');

  const noPinMatch = filterProviders(sample, { pincode: '400001' });
  assert.equal(noPinMatch.length, 0);

  const byCoordsNearest = filterProviders(sample, {
    category: 'electrician',
    sortBy: 'nearest',
    customerLat: 28.627,
    customerLng: 77.365,
  });
  assert.equal(byCoordsNearest[0].uid, 'p-near');
});

import {
  MAX_PHOTO_SIZE_BYTES,
  formatFileSize,
  orderPhotosWithCover,
  processPhotoSelection,
  validatePhotoFile,
} from './photoUpload';

test('validatePhotoFile rejects non-image types and files larger than 5 MB with clear errors', () => {
  assert.equal(
    validatePhotoFile({ name: 'photo1.pdf', size: 120_000, type: 'application/pdf' }),
    'photo1.pdf is not a valid image'
  );
  assert.equal(
    validatePhotoFile({ name: 'notes.txt', size: 1024, type: 'text/plain' }),
    'notes.txt is not a valid image'
  );
  assert.equal(
    validatePhotoFile({ name: 'photo2.jpg', size: MAX_PHOTO_SIZE_BYTES + 1, type: 'image/jpeg' }),
    'photo2.jpg is larger than 5 MB'
  );
  assert.equal(
    validatePhotoFile({ name: 'valid.png', size: 500_000, type: 'image/png' }),
    null
  );
  assert.equal(
    validatePhotoFile({ name: 'valid.webp', size: 300_000, type: 'image/webp' }),
    null
  );
});

test('processPhotoSelection supports incremental additions, duplicate ignoring, and 6-photo limit', () => {
  const mk = (name: string, size = 200_000, type = 'image/jpeg', lastModified = 1000) => ({
    name,
    size,
    type,
    lastModified,
  });

  // First selection: 1 valid + 1 invalid PDF
  const step1 = processPhotoSelection([], [
    mk('shop1.jpg'),
    mk('brochure.pdf', 50_000, 'application/pdf'),
  ]);
  assert.equal(step1.accepted.length, 1);
  assert.deepEqual(step1.rejectedErrors, ['brochure.pdf is not a valid image']);
  assert.equal(step1.exceededMaxLimit, false);

  // Second selection: duplicate of shop1.jpg + 2 new valid files
  const step2 = processPhotoSelection(step1.accepted, [
    mk('shop1.jpg'),
    mk('shop2.png', 300_000, 'image/png', 2000),
    mk('shop3.webp', 400_000, 'image/webp', 3000),
  ]);
  assert.equal(step2.duplicatesSkipped, 1);
  assert.equal(step2.accepted.length, 2);

  // Third selection: 5 more files when 3 already exist -> only 3 more accepted (total 6) & exceededMaxLimit=true
  const existing3 = [...step1.accepted, ...step2.accepted];
  const step3 = processPhotoSelection(existing3, [
    mk('a.jpg', 100_000, 'image/jpeg', 1),
    mk('b.jpg', 100_000, 'image/jpeg', 2),
    mk('c.jpg', 100_000, 'image/jpeg', 3),
    mk('d.jpg', 100_000, 'image/jpeg', 4),
    mk('e.jpg', 100_000, 'image/jpeg', 5),
  ]);
  assert.equal(step3.accepted.length, 3);
  assert.equal(step3.exceededMaxLimit, true);

  // Select 7 at once from empty -> caps at 6 & flags exceededMaxLimit
  const seven = processPhotoSelection([], [
    mk('1.jpg', 100_000, 'image/jpeg', 1),
    mk('2.jpg', 100_000, 'image/jpeg', 2),
    mk('3.jpg', 100_000, 'image/jpeg', 3),
    mk('4.jpg', 100_000, 'image/jpeg', 4),
    mk('5.jpg', 100_000, 'image/jpeg', 5),
    mk('6.jpg', 100_000, 'image/jpeg', 6),
    mk('7.jpg', 100_000, 'image/jpeg', 7),
  ]);
  assert.equal(seven.accepted.length, 6);
  assert.equal(seven.exceededMaxLimit, true);
});

test('orderPhotosWithCover places selected cover first and formatFileSize formats cleanly', () => {
  const ordered = orderPhotosWithCover(
    [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
    'p2'
  );
  assert.deepEqual(
    ordered.map((x) => x.id),
    ['p2', 'p1', 'p3']
  );
  assert.equal(formatFileSize(512 * 1024), '512 KB');
  assert.equal(formatFileSize(2.5 * 1024 * 1024), '2.5 MB');
});

test('evaluatePasswordStrength and validateLoginIdentifier normalize cleanly', () => {
  assert.equal(evaluatePasswordStrength('short').level, 'weak');
  assert.equal(evaluatePasswordStrength('longpassword').level, 'fair');
  assert.equal(evaluatePasswordStrength('GoodPass1').level, 'good');
  assert.equal(evaluatePasswordStrength('Str0ng!Pass#2026').level, 'strong');

  const e = validateLoginIdentifier('  Test.User@Example.COM ');
  assert.equal(e.kind, 'email');
  assert.equal(e.normalized, 'test.user@example.com');
  assert.equal(e.error, undefined);

  const p = validateLoginIdentifier('+91 9876543210');
  assert.equal(p.kind, 'phone');
  assert.equal(p.normalized, '9876543210');
  assert.equal(p.error, undefined);

  const bad = validateLoginIdentifier('not-an-email');
  assert.equal(bad.error, 'Please enter a valid email');
});

import { parseVoiceServiceQuery } from './voiceBooking';

test('parseVoiceServiceQuery extracts Hindi, Hinglish, and English services, date, and time slot', () => {
  const fan = parseVoiceServiceQuery('pankha theek karana hai');
  assert.equal(fan.categoryId, 'fan-repair');
  assert.equal(fan.categoryLabel, 'Fan Repair');

  const ac = parseVoiceServiceQuery('AC ki service chahiye kal subah');
  assert.equal(ac.categoryId, 'ac-repair');
  assert.equal(ac.dateLabel, 'Tomorrow');
  assert.equal(ac.timeSlot, '10:00 AM - 12:00 PM');

  const hindiPlumber = parseVoiceServiceQuery('नल में लीकेज है आज शाम');
  assert.equal(hindiPlumber.categoryId, 'plumber');
  assert.equal(hindiPlumber.dateLabel, 'Today');
  assert.equal(hindiPlumber.timeSlot, '04:00 PM - 06:00 PM');

  const unknown = parseVoiceServiceQuery('hello random unrelated text');
  assert.equal(unknown.categoryId, null);
});

test('Demo Mode serves 4 to 5 demo professionals for every one of all 26 categories across 5 locations with strict gender rules', () => {
  const testLocations = [
    { state: 'Uttar Pradesh', city: 'Meerut', pincode: '250001' },
    { state: 'Uttar Pradesh', city: 'Ghaziabad', pincode: '201001' },
    { state: 'Delhi (NCT)', city: 'Delhi', pincode: '110001' },
    { state: 'Maharashtra', city: 'Mumbai', pincode: '400050' },
    { state: 'Karnataka', city: 'Bengaluru', pincode: '560038' },
  ];

  const homeGenders = new Set<string>();

  for (const cat of INITIAL_CATEGORIES) {
    for (const loc of testLocations) {
      const pros = filterProviders(INITIAL_PROVIDERS, {
        category: cat.id,
        state: loc.state,
        city: loc.city,
        pincode: loc.pincode,
        demoMode: true,
        sessionSeed: 'presentation-session-1',
        sortBy: 'recommended',
      });
      assert.ok(
        pros.length >= 4 && pros.length <= 5,
        `Expected 4-5 pros for ${cat.id} in ${loc.city}, got ${pros.length}`
      );

      for (const pro of pros) {
        assert.equal(pro.isDemo, true);
        assert.equal(pro.status, 'approved');
        assert.ok(pro.ratingAvg >= 4.2 && pro.ratingAvg <= 4.9, `Invalid rating ${pro.ratingAvg} for ${pro.uid}`);
        assert.ok(pro.photoUrl.startsWith('/src/assets/images/'), `Expected local photo asset for ${pro.uid}`);
        assert.ok((pro.workGallery || []).length >= 3, `Expected >=3 gallery photos for ${pro.uid}`);
        assert.ok((pro.customServices || []).length >= 1, `Expected >=1 service/price item for ${pro.uid}`);

        const proReviews = INITIAL_REVIEWS.filter((r) => r.providerId === pro.uid);
        assert.ok(proReviews.length >= 3, `Expected >=3 sample reviews for ${pro.uid}, got ${proReviews.length}`);

        if (cat.group === 'men') {
          assert.equal(pro.gender, 'male', `Expected male pro in Men's category ${cat.id}, got ${pro.uid}`);
        } else if (cat.group === 'women') {
          assert.equal(pro.gender, 'female', `Expected female pro in Women's category ${cat.id}, got ${pro.uid}`);
        } else if (pro.gender) {
          homeGenders.add(pro.gender);
        }
      }
    }
  }

  assert.equal(homeGenders.has('male'), true, 'Expected male professionals in Home Services');
  assert.equal(homeGenders.has('female'), true, 'Expected female professionals in Home Services');
});

test('Location-aware distance varies between 1.0 and 8.0 km and recommended order stays session-stable while varying by city', () => {
  const meerutRun1 = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    state: 'Uttar Pradesh',
    city: 'Meerut',
    pincode: '250001',
    demoMode: true,
    sessionSeed: 'session-abc',
    sortBy: 'recommended',
  });
  const meerutRun2 = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    state: 'Uttar Pradesh',
    city: 'Meerut',
    pincode: '250001',
    demoMode: true,
    sessionSeed: 'session-abc',
    sortBy: 'recommended',
  });
  const mumbaiRun = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    state: 'Maharashtra',
    city: 'Mumbai',
    pincode: '400050',
    demoMode: true,
    sessionSeed: 'session-abc',
    sortBy: 'recommended',
  });

  assert.deepEqual(meerutRun1.map((p) => p.uid), meerutRun2.map((p) => p.uid));
  assert.notDeepEqual(
    meerutRun1.map((p) => p.uid),
    mumbaiRun.map((p) => p.uid),
    'Recommended order should rotate across cities'
  );

  for (const pro of meerutRun1) {
    const dMeerut = getLocationAwareDistanceKm(pro, { state: 'Uttar Pradesh', city: 'Meerut', pincode: '250001' });
    const dMumbai = getLocationAwareDistanceKm(pro, { state: 'Maharashtra', city: 'Mumbai', pincode: '400050' });
    assert.ok(dMeerut >= 1.0 && dMeerut <= 8.0, `Expected 1-8 km in Meerut, got ${dMeerut}`);
    assert.ok(dMumbai >= 1.0 && dMumbai <= 8.0, `Expected 1-8 km in Mumbai, got ${dMumbai}`);
  }

  const byPrice = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    city: 'Meerut',
    demoMode: true,
    sortBy: 'price_low',
  });
  assert.ok(byPrice[0].pricePerVisit <= byPrice[byPrice.length - 1].pricePerVisit);

  const byTopRated = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    city: 'Meerut',
    demoMode: true,
    sortBy: 'top_rated',
  });
  assert.ok(byTopRated[0].ratingAvg >= byTopRated[byTopRated.length - 1].ratingAvg);

  const byNearest = filterProviders(INITIAL_PROVIDERS, {
    category: 'painting',
    state: 'Uttar Pradesh',
    city: 'Meerut',
    pincode: '250001',
    demoMode: true,
    sortBy: 'nearest',
  });
  const d0 = getLocationAwareDistanceKm(byNearest[0], { state: 'Uttar Pradesh', city: 'Meerut', pincode: '250001' });
  const dLast = getLocationAwareDistanceKm(byNearest[byNearest.length - 1], { state: 'Uttar Pradesh', city: 'Meerut', pincode: '250001' });
  assert.ok(d0 <= dLast);
});

test('Demo Mode OFF hides demo professionals and exposes empty state for unserved areas', () => {
  const realPro: ProviderPublic = {
    uid: 'real-pro-meerut-1',
    fullName: 'Real Electrician',
    photoUrl: '/src/assets/images/demo_pro_male_1_1797479971818.jpg',
    categories: ['electrician'],
    skills: 'Real wiring expert',
    experienceYears: 6,
    pricePerVisit: 249,
    state: 'Delhi (NCT)',
    cities: ['Delhi'],
    areas: ['Saket'],
    workingDays: ['Mon', 'Tue'],
    workingHours: '09:00 AM - 07:00 PM',
    whatsappPhone: '9876543210',
    ratingAvg: 4.8,
    reviewCount: 10,
    status: 'approved',
    isDemo: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const combined = [...INITIAL_PROVIDERS, realPro];
  const offInMeerut = filterProviders(combined, {
    category: 'painting',
    state: 'Uttar Pradesh',
    city: 'Meerut',
    pincode: '250001',
    demoMode: false,
  });
  assert.equal(offInMeerut.length, 0);

  const offInDelhi = filterProviders(combined, {
    category: 'electrician',
    state: 'Delhi (NCT)',
    city: 'Delhi',
    demoMode: false,
  });
  assert.equal(offInDelhi.length, 1);
  assert.equal(offInDelhi[0].uid, 'real-pro-meerut-1');
});

