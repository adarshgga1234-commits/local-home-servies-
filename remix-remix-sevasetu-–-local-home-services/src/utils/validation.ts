import { resolveCategorySlug } from '../data/seedCatalog';
import type { Booking, BookingStage, BookingStatus, Category, ProviderPublic, ServiceGroup, ServiceItem } from '../types';

export const BOOKING_TIMELINE_STAGES: BookingStage[] = [
  'Booking Confirmed',
  'Professional Assigned',
  'On the Way',
  'Service Started',
  'Completed',
];

export type ProviderSortOption = 'recommended' | 'top_rated' | 'price_low' | 'nearest';

export function sanitizeText(input: string, maxLength = 500): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function normalizeIndianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidMobileNumber(input: string): boolean {
  const normalized = normalizeIndianPhone(input);
  return /^[6-9][0-9]{9}$/.test(normalized);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export type PasswordStrengthLevel = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  level: PasswordStrengthLevel;
  label: string;
  meetsMinLength: boolean;
  hasUppercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password || '';
  const meetsMinLength = value.length >= 8;
  const hasUppercase = /[A-Z]/.test(value) && /[a-z]/.test(value);
  const hasNumber = /[0-9]/.test(value);
  const hasSpecial = /[^A-Za-z0-9]/.test(value);

  if (!value) {
    return {
      score: 0,
      level: 'weak',
      label: 'Enter a password',
      meetsMinLength: false,
      hasUppercase,
      hasNumber,
      hasSpecial,
    };
  }

  let points = 0;
  if (meetsMinLength) points += 1;
  if (value.length >= 12) points += 1;
  if (hasUppercase) points += 1;
  if (hasNumber) points += 1;
  if (hasSpecial) points += 1;

  if (!meetsMinLength || points <= 1) {
    return { score: 1, level: 'weak', label: 'Weak', meetsMinLength, hasUppercase, hasNumber, hasSpecial };
  }
  if (points === 2) {
    return { score: 2, level: 'fair', label: 'Fair', meetsMinLength, hasUppercase, hasNumber, hasSpecial };
  }
  if (points === 3) {
    return { score: 3, level: 'good', label: 'Good', meetsMinLength, hasUppercase, hasNumber, hasSpecial };
  }
  return { score: 4, level: 'strong', label: 'Strong', meetsMinLength, hasUppercase, hasNumber, hasSpecial };
}

export function validateLoginIdentifier(rawIdentifier: string): {
  kind: 'email' | 'phone';
  normalized: string;
  error?: string;
} {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) {
    return { kind: 'email', normalized: '', error: 'Please enter a valid email' };
  }
  const phoneDigits = normalizeIndianPhone(trimmed);
  if (/^[6-9][0-9]{9}$/.test(phoneDigits) && !trimmed.includes('@')) {
    return { kind: 'phone', normalized: phoneDigits };
  }
  const normalizedEmail = trimmed.toLowerCase();
  if (!isValidEmail(normalizedEmail)) {
    return { kind: 'email', normalized: normalizedEmail, error: 'Please enter a valid email' };
  }
  return { kind: 'email', normalized: normalizedEmail };
}

export function isValidPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pincode.trim());
}

export function isValidAadhaarLast4(last4: string): boolean {
  return /^[0-9]{4}$/.test(last4.trim());
}

export function maskAadhaarLast4(last4: string): string {
  const clean = last4.replace(/\D/g, '').slice(-4);
  if (clean.length !== 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${clean}`;
}

export function validateRegistrationInput(input: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  houseNo: string;
  area: string;
  city: string;
  pincode: string;
  isProvider: boolean;
  businessType?: string;
  categories?: string[];
  skills?: string;
  experienceYears?: number;
  pricePerVisit?: number;
  areas?: string[];
  workingDays?: string[];
  workingHours?: string;
  customServices?: Array<{ title: string; description: string; price: number; durationMins: number }>;
  photoUrl?: string;
  workGallery?: string[];
  aadhaarLast4?: string;
  aadhaarFrontImage?: string;
  aadhaarBackImage?: string;
  selfieImage?: string;
  consentAccepted?: boolean;
  idProofRef?: string;
  phoneVerified?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (sanitizeText(input.fullName, 100).length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  if (!isValidMobileNumber(input.phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (!input.phoneVerified) {
    errors.phoneOtp = 'Please verify your mobile number with OTP.';
  }
  if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (input.password.length < 8) {
    errors.password = 'Password must be at least 8 characters.';
  }
  if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  if (sanitizeText(input.houseNo, 120).length < 1) {
    errors.houseNo = 'House or flat number is required.';
  }
  if (sanitizeText(input.area, 80).length < 2) {
    errors.area = 'Neighborhood / area is required.';
  }
  if (sanitizeText(input.city, 80).length < 2) {
    errors.city = 'City is required.';
  }
  if (!isValidPincode(input.pincode)) {
    errors.pincode = 'Enter a valid 6-digit pincode.';
  }
  if (input.isProvider) {
    if (!input.categories || input.categories.length === 0) {
      errors.categories = 'Select at least one service category.';
    }
    if (sanitizeText(input.skills || '', 600).length < 10) {
      errors.skills = 'Describe your skills and tools (at least 10 characters).';
    }
    if (input.experienceYears === undefined || Number.isNaN(input.experienceYears) || input.experienceYears < 0 || input.experienceYears > 60) {
      errors.experienceYears = 'Enter valid years of experience (0–60).';
    }
    if (input.pricePerVisit === undefined || Number.isNaN(input.pricePerVisit) || input.pricePerVisit < 99 || input.pricePerVisit > 50000) {
      errors.pricePerVisit = 'Enter a transparent visit charge between ₹99 and ₹50,000.';
    }
    if (!input.areas || input.areas.length === 0) {
      errors.areas = 'Select at least one service area you cover.';
    }
    if (!input.workingDays || input.workingDays.length === 0) {
      errors.workingDays = 'Select at least one working day.';
    }
    if (sanitizeText(input.workingHours || '', 60).length < 3) {
      errors.workingHours = 'Provide your working hours (e.g., 9:00 AM - 7:00 PM).';
    }
    if (input.customServices && input.customServices.length === 0) {
      errors.customServices = 'Add at least one service with pricing and duration.';
    }
    if (input.workGallery !== undefined && (input.workGallery.length < 3 || input.workGallery.length > 6)) {
      errors.workGallery = 'Upload 3 to 6 work or shop photos.';
    }
    const last4 = input.aadhaarLast4 || input.idProofRef || '';
    if (!input.idProofRef && !isValidAadhaarLast4(last4)) {
      errors.aadhaarLast4 = 'Enter only the last 4 digits of your Aadhaar card.';
    }
    if (!input.idProofRef && input.aadhaarLast4 && !isValidAadhaarLast4(input.aadhaarLast4)) {
      errors.aadhaarLast4 = 'Enter exactly the last 4 digits (e.g., 4821).';
    }
    if (!input.idProofRef && input.consentAccepted === false) {
      errors.consentAccepted = 'Please agree to the identity verification privacy consent.';
    }
    if (input.idProofRef !== undefined && sanitizeText(input.idProofRef, 200).length < 2) {
      errors.idProofRef = 'Enter an ID proof reference or last 4 Aadhaar digits.';
    }
  }
  return errors;
}

export function generateBookingCode(now = new Date()): string {
  const year = now.getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `SC-${year}-${suffix}`;
}

export function canCustomerCancelBooking(
  booking: Pick<Booking, 'status' | 'liveStage'>
): boolean {
  if (booking.status !== 'Pending' && booking.status !== 'Accepted') {
    return false;
  }
  if (booking.liveStage === 'Service Started' || booking.liveStage === 'Completed') {
    return false;
  }
  return true;
}

export function canTransitionBookingStatus(
  role: 'customer' | 'provider' | 'admin',
  from: BookingStatus,
  to: BookingStatus,
  liveStage?: BookingStage
): boolean {
  if (role === 'admin') return true;
  if (role === 'customer') {
    if (to !== 'Cancelled') return false;
    return canCustomerCancelBooking({ status: from, liveStage });
  }
  if (role === 'provider') {
    if (from === 'Pending' && (to === 'Accepted' || to === 'Rejected')) return true;
    if (from === 'Accepted' && to === 'Completed') return true;
    return false;
  }
  return false;
}

export function deriveBookingStage(booking: Pick<Booking, 'status' | 'liveStage'>): BookingStage {
  if (booking.status === 'Completed') return 'Completed';
  if (booking.liveStage && BOOKING_TIMELINE_STAGES.includes(booking.liveStage)) {
    return booking.liveStage;
  }
  if (booking.status === 'Accepted') return 'Professional Assigned';
  return 'Booking Confirmed';
}

export function getBookingStageIndex(booking: Pick<Booking, 'status' | 'liveStage'>): number {
  const stage = deriveBookingStage(booking);
  const idx = BOOKING_TIMELINE_STAGES.indexOf(stage);
  return idx >= 0 ? idx : 0;
}

export function computeUpdatedRating(
  currentAvg: number,
  currentCount: number,
  newRating: number
): { ratingAvg: number; reviewCount: number } {
  const safeRating = Math.max(1, Math.min(5, newRating));
  const safeCount = Math.max(0, Math.floor(currentCount));
  const nextCount = safeCount + 1;
  const total = currentAvg * safeCount + safeRating;
  return {
    ratingAvg: Number((total / nextCount).toFixed(2)),
    reviewCount: nextCount,
  };
}

export interface ProviderFilterCriteria {
  query?: string;
  category?: string;
  state?: string;
  city?: string;
  pincode?: string;
  area?: string;
  maxPrice?: number;
  minRating?: number;
  includeUnapproved?: boolean;
  demoMode?: boolean;
  sessionSeed?: string;
  sortBy?: ProviderSortOption;
  customerLat?: number;
  customerLng?: number;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const SESSION_SEED_KEY = 'sc_demo_session_seed';

export function getSessionDemoSeed(): string {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      let existing = window.sessionStorage.getItem(SESSION_SEED_KEY);
      if (!existing) {
        existing = Math.random().toString(36).slice(2, 10);
        window.sessionStorage.setItem(SESSION_SEED_KEY, existing);
      }
      return existing;
    }
  } catch {
    // ignore storage restriction
  }
  return 'default-session';
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Number((R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))).toFixed(2));
}

export function getLocationAwareDistanceKm(
  provider: Pick<ProviderPublic, 'uid' | 'isDemo' | 'lat' | 'lng' | 'distanceKm'>,
  location?: { state?: string; city?: string; pincode?: string },
  customerLat?: number,
  customerLng?: number
): number {
  if (provider.isDemo) {
    const cityKey = (location?.city || 'Delhi').trim().toLowerCase();
    const stateKey = (location?.state || '').trim().toLowerCase();
    const pinKey = (location?.pincode || '').trim();
    const h = stableHash(`${provider.uid}|${stateKey}|${cityKey}|${pinKey}`);
    // Plausible local city distance strictly between 1.1 km and 7.9 km
    const tenths = 11 + (h % 69);
    return Number((tenths / 10).toFixed(1));
  }
  if (
    typeof customerLat === 'number' &&
    typeof customerLng === 'number' &&
    typeof provider.lat === 'number' &&
    typeof provider.lng === 'number'
  ) {
    return haversineKm(customerLat, customerLng, provider.lat, provider.lng);
  }
  return provider.distanceKm ?? 5;
}

export function getProviderDistanceKm(
  provider: Pick<ProviderPublic, 'uid' | 'isDemo' | 'lat' | 'lng' | 'distanceKm'>,
  customerLat?: number,
  customerLng?: number,
  location?: { state?: string; city?: string; pincode?: string }
): number {
  return getLocationAwareDistanceKm(provider, location, customerLat, customerLng);
}

export function filterProviders(
  providers: ProviderPublic[],
  criteria: ProviderFilterCriteria
): ProviderPublic[] {
  const q = (criteria.query || '').trim().toLowerCase();
  const normalizedCat = criteria.category && criteria.category !== 'all' ? resolveCategorySlug(criteria.category) : 'all';
  const demoEnabled = criteria.demoMode !== false;

  const filtered = providers.filter((p) => {
    if (!criteria.includeUnapproved && p.status !== 'approved') {
      return false;
    }
    if (!demoEnabled && p.isDemo) {
      return false;
    }
    if (normalizedCat !== 'all') {
      const catMatches = p.categories.some((c) => resolveCategorySlug(c) === normalizedCat || c === criteria.category);
      if (!catMatches) return false;
    }

    const isDemoActive = Boolean(p.isDemo && demoEnabled);
    if (!isDemoActive) {
      if (criteria.state && criteria.state !== 'all' && p.state) {
        if (p.state.toLowerCase() !== criteria.state.toLowerCase()) {
          return false;
        }
      }
      const cleanPin = (criteria.pincode || '').trim();
      const hasPinFilter = /^[1-9][0-9]{5}$/.test(cleanPin);
      const hasCityFilter = Boolean(criteria.city && criteria.city !== 'all');

      if (hasPinFilter) {
        const pinMatches = (p.servicePincodes || []).includes(cleanPin);
        const cityMatches =
          hasCityFilter &&
          (p.cities || []).some((c) => c.toLowerCase() === criteria.city!.toLowerCase());
        if (!pinMatches && !cityMatches) {
          return false;
        }
        if (!pinMatches && (p.servicePincodes || []).length > 0) {
          return false;
        }
      } else if (hasCityFilter) {
        const cityList = p.cities && p.cities.length > 0 ? p.cities : [];
        if (cityList.length > 0 && !cityList.some((c) => c.toLowerCase() === criteria.city!.toLowerCase())) {
          return false;
        }
      }
      if (criteria.area && criteria.area !== 'all' && !p.areas.some((a) => a.toLowerCase() === criteria.area!.toLowerCase())) {
        return false;
      }
    }

    if (criteria.maxPrice && p.pricePerVisit > criteria.maxPrice) {
      return false;
    }
    if (criteria.minRating && p.ratingAvg < criteria.minRating) {
      return false;
    }
    if (q) {
      const customHaystack = (p.customServices || []).map((s) => `${s.title} ${s.description}`).join(' ');
      const haystack = `${p.fullName} ${p.skills} ${p.bio || ''} ${p.categories.join(' ')} ${p.areas.join(' ')} ${(p.cities || []).join(' ')} ${p.state || ''} ${(p.servicePincodes || []).join(' ')} ${(p.languages || []).join(' ')} ${customHaystack}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });

  const locCtx = {
    state: criteria.state && criteria.state !== 'all' ? criteria.state : undefined,
    city: criteria.city && criteria.city !== 'all' ? criteria.city : undefined,
    pincode: criteria.pincode,
  };

  if (criteria.sortBy === 'price_low') {
    return [...filtered].sort((a, b) => a.pricePerVisit - b.pricePerVisit || b.ratingAvg - a.ratingAvg);
  }
  if (criteria.sortBy === 'nearest') {
    return [...filtered].sort(
      (a, b) =>
        getLocationAwareDistanceKm(a, locCtx, criteria.customerLat, criteria.customerLng) -
          getLocationAwareDistanceKm(b, locCtx, criteria.customerLat, criteria.customerLng) ||
        b.ratingAvg - a.ratingAvg
    );
  }
  if (criteria.sortBy === 'top_rated') {
    return [...filtered].sort((a, b) => b.ratingAvg - a.ratingAvg || b.reviewCount - a.reviewCount);
  }
  if (criteria.sortBy === 'recommended') {
    const seed = criteria.sessionSeed || getSessionDemoSeed();
    const locKey = `${(locCtx.state || '').toLowerCase()}|${(locCtx.city || 'delhi').toLowerCase()}|${(locCtx.pincode || '').trim()}|${seed}`;
    return [...filtered].sort((a, b) => {
      // Real local providers rank before demo placeholders when Demo Mode is ON
      const aDemo = a.isDemo ? 1 : 0;
      const bDemo = b.isDemo ? 1 : 0;
      if (aDemo !== bDemo) return aDemo - bDemo;
      if (!a.isDemo && !b.isDemo) {
        return b.ratingAvg - a.ratingAvg || b.reviewCount - a.reviewCount;
      }
      const ha = stableHash(`${a.uid}|${locKey}`);
      const hb = stableHash(`${b.uid}|${locKey}`);
      return ha - hb;
    });
  }
  return filtered;
}

export function filterCategoriesByGroup(
  categories: Category[],
  group: 'all' | ServiceGroup
): Category[] {
  const active = categories
    .filter((c) => c.active)
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  if (group === 'all') return active;
  return active.filter((c) => (c.group || 'home') === group);
}

export interface SearchSuggestionItem {
  id: string;
  label: string;
  sublabel: string;
  type: 'category' | 'service';
  categoryId: string;
}

export function getServiceSuggestions(
  query: string,
  categories: Category[],
  services: ServiceItem[],
  limit = 7
): SearchSuggestionItem[] {
  const q = query.trim().toLowerCase();
  const activeCats = categories.filter((c) => c.active);
  const activeSvcs = services.filter((s) => s.active);

  const combined: SearchSuggestionItem[] = [
    ...activeCats.map((c) => ({
      id: c.id,
      label: c.nameEn,
      sublabel: `Category · From ₹${c.basePrice}`,
      type: 'category' as const,
      categoryId: c.id,
    })),
    ...activeSvcs.map((s) => ({
      id: s.id,
      label: s.titleEn,
      sublabel: `Service · ₹${s.price} · ${s.durationMins} mins`,
      type: 'service' as const,
      categoryId: s.categoryId,
    })),
  ];

  if (!q) {
    const defaultPopularKeywords = ['AC Repair', 'Electrician', 'Plumber', "Women's Salon", "Men's Salon", 'Skin Care and Facial', 'Home Cleaning'];
    const prioritized = defaultPopularKeywords
      .map((kw) => combined.find((item) => item.label.toLowerCase() === kw.toLowerCase()))
      .filter((x): x is SearchSuggestionItem => Boolean(x));
    return prioritized.slice(0, limit);
  }

  return combined
    .filter((item) => `${item.label} ${item.sublabel} ${item.categoryId}`.toLowerCase().includes(q))
    .slice(0, limit);
}

export function filterServices(
  services: ServiceItem[],
  query: string,
  categoryId: string,
  maxPrice?: number
): ServiceItem[] {
  const q = query.trim().toLowerCase();
  const resolvedCat = categoryId && categoryId !== 'all' ? resolveCategorySlug(categoryId) : 'all';
  return services.filter((s) => {
    if (!s.active) return false;
    if (resolvedCat !== 'all' && resolveCategorySlug(s.categoryId) !== resolvedCat && s.categoryId !== categoryId) return false;
    if (maxPrice && s.price > maxPrice) return false;
    if (q) {
      const haystack = `${s.titleEn} ${s.titleHi} ${s.descriptionEn} ${s.categoryId}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = normalizeIndianPhone(phone);
  const fullPhone = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`;
}

export function isValidUpiId(vpa: string): boolean {
  const cleaned = vpa.trim();
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleaned);
}

export function isValidCardNumber(cardNumber: string): boolean {
  const digits = cardNumber.replace(/[\s-]/g, '');
  if (!/^[0-9]{13,19}$/.test(digits)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export function isValidCardExpiry(expiry: string, now = new Date()): boolean {
  const cleaned = expiry.trim();
  const match = /^(0[1-9]|1[0-2])\/([0-9]{2})$/.exec(cleaned);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
}

export function isValidCvv(cvv: string): boolean {
  return /^[0-9]{3,4}$/.test(cvv.trim());
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateServiceOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function isValidServiceOtpFormat(otp: string): boolean {
  return /^[0-9]{4}$/.test(otp.trim());
}

export function verifyServiceOtpMatch(expectedOtp: string | undefined, enteredOtp: string): boolean {
  if (!expectedOtp || !isValidServiceOtpFormat(expectedOtp)) return false;
  const normalizedEntered = enteredOtp.trim();
  if (!isValidServiceOtpFormat(normalizedEntered)) return false;
  return expectedOtp.trim() === normalizedEntered;
}

export function validateBookingStep(
  step: 1 | 2 | 3 | 4,
  data: {
    serviceId?: string;
    providerId?: string;
    date?: string;
    timeSlot?: string;
    customerName?: string;
    customerPhone?: string;
    city?: string;
    address?: string;
    paymentChoice?: string;
  }
): string | null {
  if (step === 1) {
    if (!data.serviceId || !data.providerId) {
      return 'Please select a service package and a verified professional.';
    }
  }
  if (step === 2) {
    if (!data.date || !data.timeSlot) {
      return 'Please choose an available date and time slot.';
    }
  }
  if (step === 3) {
    if (sanitizeText(data.customerName || '', 100).length < 2) {
      return 'Please enter your full name.';
    }
    if (!isValidMobileNumber(data.customerPhone || '')) {
      return 'Please enter a valid 10-digit Indian mobile number.';
    }
    if (sanitizeText(data.city || '', 80).length < 2) {
      return 'Please specify your city.';
    }
    if (sanitizeText(data.address || '', 300).length < 5) {
      return 'Please enter a complete street address (at least 5 characters).';
    }
  }
  if (step === 4) {
    if (!data.paymentChoice) {
      return 'Please choose a payment method to proceed.';
    }
  }
  return null;
}
