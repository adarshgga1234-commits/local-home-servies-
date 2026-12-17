import {
  INDIA_STATES_DATA,
  INDIAN_CITIES,
  getCityCoordinates,
  getCitiesByState,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import type { AddressType, SavedAddress } from '../types';
import { isValidMobileNumber, normalizeIndianPhone, sanitizeText } from './validation';

export interface PincodeLookupResult {
  valid: boolean;
  pincode: string;
  state: string;
  city: string;
  district: string;
  areas: string[];
  lat: number;
  lng: number;
  source: 'india-post' | 'offline-fallback';
  error?: string;
}

export interface GeoSearchSuggestion {
  label: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
}

export interface ReverseGeocodeResult {
  state: string;
  city: string;
  pincode: string;
  area: string;
  street: string;
  landmark?: string;
  lat: number;
  lng: number;
  displayName?: string;
}

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test((pincode || '').trim());
}

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function estimateEtaMinutes(distanceKm: number, avgSpeedKmh = 24): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 2;
  const rawMinutes = Math.round((distanceKm / Math.max(8, avgSpeedKmh)) * 60 + 2);
  return Math.max(2, Math.min(180, rawMinutes));
}

export function validatePincodeAgainstSelection(
  lookup: Pick<PincodeLookupResult, 'valid' | 'state' | 'city' | 'district' | 'error'>,
  selectedState?: string,
  selectedCity?: string
): string | null {
  if (!lookup.valid) {
    return lookup.error || 'Invalid pincode';
  }
  const normalizedSelectedState = normalizeIndianStateName(selectedState);
  const normalizedLookupState = normalizeIndianStateName(lookup.state);

  if (
    normalizedSelectedState &&
    normalizedLookupState &&
    normalizedSelectedState.toLowerCase() !== normalizedLookupState.toLowerCase()
  ) {
    // Allow NCR cross-match check message clearly
    return `This pincode does not match the selected city (${selectedCity || selectedState}). It belongs to ${lookup.city || lookup.district}, ${lookup.state}.`;
  }

  if (selectedCity) {
    const normSelectedCity = normalizeIndianCityName(selectedCity, normalizedSelectedState).toLowerCase();
    const normLookupCity = normalizeIndianCityName(lookup.city, normalizedLookupState).toLowerCase();
    const normLookupDistrict = normalizeIndianCityName(lookup.district, normalizedLookupState).toLowerCase();

    const delhiSubCities = ['delhi', 'new delhi', 'south delhi', 'north delhi', 'east delhi', 'west delhi', 'dwarka', 'rohini'];
    const bothDelhi =
      delhiSubCities.includes(normSelectedCity) &&
      (delhiSubCities.includes(normLookupCity) || delhiSubCities.includes(normLookupDistrict));

    const ncrMatch =
      (normSelectedCity === 'noida' || normSelectedCity === 'greater noida') &&
      (normLookupCity.includes('noida') || normLookupDistrict.includes('gautam buddh'));

    if (
      !bothDelhi &&
      !ncrMatch &&
      normLookupCity &&
      normSelectedCity !== normLookupCity &&
      normSelectedCity !== normLookupDistrict
    ) {
      return `This pincode does not match the selected city`;
    }
  }

  return null;
}

export function formatSavedAddressLine(
  addr: Partial<Pick<SavedAddress, 'houseNo' | 'buildingName' | 'street' | 'area' | 'landmark' | 'city' | 'state' | 'pincode'>>
): string {
  const parts = [
    addr.houseNo,
    addr.buildingName,
    addr.street,
    addr.area,
    addr.landmark ? `Near ${addr.landmark.replace(/^near\s+/i, '')}` : '',
    addr.city,
    addr.state,
    addr.pincode ? `- ${addr.pincode}` : '',
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  return parts.join(', ');
}

export interface AddressValidationInput {
  fullName: string;
  phone: string;
  houseNo: string;
  buildingName?: string;
  street?: string;
  area: string;
  landmark?: string;
  state: string;
  city: string;
  pincode: string;
  label?: AddressType;
  customLabel?: string;
}

export function validateAddressFields(input: AddressValidationInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (sanitizeText(input.fullName, 100).length < 2) {
    errors.fullName = 'Please enter the recipient full name (min 2 characters).';
  }
  if (!isValidMobileNumber(input.phone)) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (+91).';
  }
  if (sanitizeText(input.houseNo, 120).length < 1) {
    errors.houseNo = 'House or flat number is required.';
  }
  if (sanitizeText(input.area, 100).length < 2) {
    errors.area = 'Area or locality is required.';
  }
  if (!input.state || normalizeIndianStateName(input.state).length < 2) {
    errors.state = 'Please select a state or union territory.';
  }
  if (!input.city || sanitizeText(input.city, 80).length < 2) {
    errors.city = 'Please select a city or district.';
  } else if (input.state) {
    const validCities = getCitiesByState(input.state);
    if (
      validCities.length > 0 &&
      !validCities.some((c) => c.name.toLowerCase() === normalizeIndianCityName(input.city, input.state).toLowerCase())
    ) {
      // allow custom district returned from geocoding/pincode if same state, but flag obvious mismatch
      const knownElsewhere = getStateForCity(input.city);
      if (knownElsewhere && knownElsewhere.toLowerCase() !== normalizeIndianStateName(input.state).toLowerCase()) {
        errors.city = `${input.city} belongs to ${knownElsewhere}.`;
      }
    }
  }
  if (!isValidIndianPincode(input.pincode)) {
    errors.pincode = 'Invalid pincode. Enter 6 digits starting from 1 to 9.';
  }
  if (input.label === 'Other' && input.customLabel && sanitizeText(input.customLabel, 30).length < 2) {
    errors.customLabel = 'Custom label must be at least 2 characters.';
  }
  return errors;
}

export function normalizeIndiaPhoneDisplay(phone: string): string {
  const normalized = normalizeIndianPhone(phone);
  return normalized ? `+91 ${normalized}` : '';
}

const pincodeClientCache = new Map<string, PincodeLookupResult>();

export async function lookupIndianPincode(pincode: string): Promise<PincodeLookupResult> {
  const clean = (pincode || '').trim();
  if (!isValidIndianPincode(clean)) {
    return {
      valid: false,
      pincode: clean,
      state: '',
      city: '',
      district: '',
      areas: [],
      lat: 0,
      lng: 0,
      source: 'offline-fallback',
      error: 'Invalid pincode',
    };
  }
  if (pincodeClientCache.has(clean)) {
    return pincodeClientCache.get(clean)!;
  }
  try {
    const res = await fetch(`/api/geo/pincode/${encodeURIComponent(clean)}`);
    const data = (await res.json()) as PincodeLookupResult;
    if (data && data.valid) {
      pincodeClientCache.set(clean, data);
    }
    return data;
  } catch {
    return {
      valid: false,
      pincode: clean,
      state: '',
      city: '',
      district: '',
      areas: [],
      lat: 0,
      lng: 0,
      source: 'offline-fallback',
      error: 'Unable to verify pincode right now. Please check your connection.',
    };
  }
}

export async function searchIndianAddresses(query: string): Promise<GeoSearchSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error('search failed');
    const data = (await res.json()) as { results?: GeoSearchSuggestion[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    const lower = q.toLowerCase();
    const localCityMatches = INDIAN_CITIES.filter(
      (c) => c.name.toLowerCase().includes(lower) || c.state.toLowerCase().includes(lower)
    )
      .slice(0, 6)
      .map((c) => ({
        label: `${c.name}, ${c.state}`,
        area: c.name,
        city: c.name,
        state: c.state,
        pincode: '',
        lat: c.lat,
        lng: c.lng,
      }));
    return localCityMatches;
  }
}

export async function reverseGeocodeCoordinates(
  lat: number,
  lng: number
): Promise<ReverseGeocodeResult> {
  try {
    const res = await fetch(`/api/geo/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
    if (!res.ok) throw new Error('reverse failed');
    return (await res.json()) as ReverseGeocodeResult;
  } catch {
    // Fallback to nearest city in local India dataset
    let best = INDIAN_CITIES[0];
    let bestDist = Number.POSITIVE_INFINITY;
    for (const c of INDIAN_CITIES) {
      const dist = calculateHaversineKm(lat, lng, c.lat, c.lng);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    return {
      state: best.state,
      city: best.name,
      pincode: '',
      area: best.name,
      street: '',
      lat,
      lng,
      displayName: `${best.name}, ${best.state}`,
    };
  }
}

export function findNearestCityFromCoords(lat: number, lng: number): {
  city: string;
  state: string;
  distanceKm: number;
} {
  let nearest = INDIAN_CITIES[0];
  let best = Number.POSITIVE_INFINITY;
  for (const c of INDIAN_CITIES) {
    const d = calculateHaversineKm(lat, lng, c.lat, c.lng);
    if (d < best) {
      best = d;
      nearest = c;
    }
  }
  return { city: nearest.name, state: nearest.state, distanceKm: best };
}

export function getAllStatesAndUtsCount(): { total: number; states: number; uts: number } {
  const states = INDIA_STATES_DATA.filter((s) => s.type === 'state').length;
  const uts = INDIA_STATES_DATA.filter((s) => s.type === 'ut').length;
  return { total: INDIA_STATES_DATA.length, states, uts };
}

export { getCityCoordinates, normalizeIndianCityName, normalizeIndianStateName };
