import rawIndiaLocations from './indiaLocations.json';

export interface IndianLocationCityRecord {
  name: string;
  lat: number;
  lng: number;
  popular?: boolean;
}

export interface IndianStateRecord {
  state: string;
  code: string;
  type: 'state' | 'ut';
  center: { lat: number; lng: number };
  cities: IndianLocationCityRecord[];
}

export interface IndianCityItem {
  name: string;
  state: string;
  lat: number;
  lng: number;
  popular?: boolean;
}

export const INDIA_STATES_DATA: IndianStateRecord[] = rawIndiaLocations as IndianStateRecord[];

export const INDIAN_STATES: IndianStateRecord[] = [...INDIA_STATES_DATA].sort((a, b) =>
  a.state.localeCompare(b.state)
);

export const INDIAN_CITIES: IndianCityItem[] = INDIA_STATES_DATA.flatMap((st) =>
  st.cities.map((c) => ({
    name: c.name,
    state: st.state,
    lat: c.lat,
    lng: c.lng,
    popular: c.popular,
  }))
);

const STATE_ALIASES: Record<string, string> = {
  'delhi': 'Delhi (NCT)',
  'nct of delhi': 'Delhi (NCT)',
  'new delhi': 'Delhi (NCT)',
  'chandigarh': 'Chandigarh (UT)',
  'jammu and kashmir': 'Jammu & Kashmir (UT)',
  'jammu & kashmir': 'Jammu & Kashmir (UT)',
  'ladakh': 'Ladakh (UT)',
  'puducherry': 'Puducherry (UT)',
  'pondicherry': 'Puducherry (UT)',
  'lakshadweep': 'Lakshadweep (UT)',
  'andaman and nicobar islands': 'Andaman & Nicobar Islands (UT)',
  'andaman & nicobar islands': 'Andaman & Nicobar Islands (UT)',
  'dadra and nagar haveli and daman and diu': 'Dadra & Nagar Haveli and Daman & Diu (UT)',
  'dadra and nagar haveli': 'Dadra & Nagar Haveli and Daman & Diu (UT)',
  'daman and diu': 'Dadra & Nagar Haveli and Daman & Diu (UT)',
  'orissa': 'Odisha',
  'uttaranchal': 'Uttarakhand',
};

const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru',
  bombay: 'Mumbai',
  calcutta: 'Kolkata',
  madras: 'Chennai',
  gurgaon: 'Gurugram',
  allahabad: 'Prayagraj',
  mysore: 'Mysuru',
  mangalore: 'Mangaluru',
  trivandrum: 'Thiruvananthapuram',
  cochin: 'Kochi',
  calicut: 'Kozhikode',
  baroda: 'Vadodara',
  benares: 'Varanasi',
  poona: 'Pune',
  cawnpore: 'Kanpur',
  pondicherry: 'Puducherry',
  panjim: 'Panaji',
  gauhati: 'Guwahati',
  vizag: 'Visakhapatnam',
  'gautam buddha nagar': 'Noida',
  'gautam buddh nagar': 'Noida',
  'east singhbhum': 'Jamshedpur',
  'kamrup metropolitan': 'Guwahati',
  khordha: 'Bhubaneswar',
  ernakulam: 'Kochi',
};

export function normalizeIndianStateName(rawState?: string): string {
  if (!rawState) return '';
  const cleaned = rawState.trim();
  const lower = cleaned.toLowerCase();
  if (STATE_ALIASES[lower]) return STATE_ALIASES[lower];
  const exact = INDIA_STATES_DATA.find((s) => s.state.toLowerCase() === lower);
  if (exact) return exact.state;
  const partial = INDIA_STATES_DATA.find(
    (s) =>
      s.state.toLowerCase().replace(/\s*\(ut\)|\s*\(nct\)/g, '') ===
      lower.replace(/\s*\(ut\)|\s*\(nct\)/g, '')
  );
  return partial ? partial.state : cleaned;
}

export function normalizeIndianCityName(rawCity?: string, stateName?: string): string {
  if (!rawCity) return '';
  const cleaned = rawCity.trim();
  const lower = cleaned.toLowerCase();
  if (CITY_ALIASES[lower]) return CITY_ALIASES[lower];

  const pool = stateName ? getCitiesByState(stateName) : INDIAN_CITIES;
  const match = pool.find((c) => c.name.toLowerCase() === lower);
  if (match) return match.name;

  const globalMatch = INDIAN_CITIES.find((c) => c.name.toLowerCase() === lower);
  return globalMatch ? globalMatch.name : cleaned;
}

export function getCitiesByState(stateName: string): IndianCityItem[] {
  const normalized = normalizeIndianStateName(stateName);
  const found = INDIA_STATES_DATA.find(
    (s) => s.state.toLowerCase() === normalized.toLowerCase()
  );
  if (!found) return [];
  return found.cities.map((c) => ({
    name: c.name,
    state: found.state,
    lat: c.lat,
    lng: c.lng,
    popular: c.popular,
  }));
}

export function getStateForCity(cityName: string): string {
  const normalized = normalizeIndianCityName(cityName);
  const match = INDIAN_CITIES.find(
    (c) => c.name.toLowerCase() === normalized.toLowerCase()
  );
  return match ? match.state : '';
}

export function getCityCoordinates(
  cityName?: string,
  stateName?: string
): { lat: number; lng: number } {
  if (cityName) {
    const normalizedCity = normalizeIndianCityName(cityName, stateName);
    const pool = stateName ? getCitiesByState(stateName) : INDIAN_CITIES;
    const match =
      pool.find((c) => c.name.toLowerCase() === normalizedCity.toLowerCase()) ||
      INDIAN_CITIES.find((c) => c.name.toLowerCase() === normalizedCity.toLowerCase());
    if (match) return { lat: match.lat, lng: match.lng };
  }
  if (stateName) {
    const st = INDIA_STATES_DATA.find(
      (s) => s.state.toLowerCase() === normalizeIndianStateName(stateName).toLowerCase()
    );
    if (st) return st.center;
  }
  return { lat: 28.6139, lng: 77.209 };
}

export function getStateCoordinates(stateName: string): { lat: number; lng: number } {
  const st = INDIA_STATES_DATA.find(
    (s) => s.state.toLowerCase() === normalizeIndianStateName(stateName).toLowerCase()
  );
  return st ? st.center : { lat: 22.9734, lng: 78.6569 };
}

export function getDefaultSamplePincodeForCity(cityName: string): string {
  const lower = normalizeIndianCityName(cityName).toLowerCase();
  const sampleMap: Record<string, string> = {
    delhi: '110001',
    'new delhi': '110001',
    mumbai: '400001',
    pune: '411001',
    bengaluru: '560001',
    hyderabad: '500001',
    chennai: '600001',
    kolkata: '700001',
    ahmedabad: '380001',
    jaipur: '302001',
    lucknow: '226001',
    chandigarh: '160001',
    indore: '452001',
    noida: '201301',
    ghaziabad: '201001',
    meerut: '250001',
    kanpur: '208001',
    agra: '282001',
    varanasi: '221001',
    prayagraj: '211001',
    gurugram: '122001',
    faridabad: '121001',
    surat: '395001',
    bhopal: '462001',
    patna: '800001',
    kochi: '682001',
    bhubaneswar: '751001',
    guwahati: '781001',
  };
  return sampleMap[lower] || '';
}

export function filterIndianCities(query: string, cities = INDIAN_CITIES): IndianCityItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return cities;
  return cities.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q)
  );
}
