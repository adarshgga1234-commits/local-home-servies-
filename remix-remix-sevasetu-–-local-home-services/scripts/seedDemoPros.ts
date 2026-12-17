import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_CATEGORIES,
  INITIAL_PROVIDERS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
} from '../src/data/seedCatalog.ts';
import type { ProviderPublic, Review } from '../src/types.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'citycare-store.json');
const CATALOG_SEED_VERSION = 4;

function runSeed(): void {
  const shouldReset = process.argv.includes('--reset');
  fs.mkdirSync(DATA_DIR, { recursive: true });

  // Validate demo catalog integrity before seeding
  const groupByCategory = new Map(INITIAL_CATEGORIES.map((c) => [c.id, c.group || 'home']));
  const perCategoryCount: Record<string, number> = {};
  const perSectionCount: Record<'home' | 'men' | 'women', number> = { home: 0, men: 0, women: 0 };

  for (const cat of INITIAL_CATEGORIES) {
    const pros = INITIAL_PROVIDERS.filter((p) => p.isDemo && p.categories.includes(cat.id));
    perCategoryCount[cat.id] = pros.length;
    if (pros.length < 4 || pros.length > 5) {
      throw new Error(`Category "${cat.id}" must have 4 to 5 demo professionals, found ${pros.length}.`);
    }
    const group = groupByCategory.get(cat.id) || 'home';
    perSectionCount[group] += pros.length;

    if (group === 'men' && pros.some((p) => p.gender !== 'male')) {
      throw new Error(`Men's category "${cat.id}" contains a non-male demo professional.`);
    }
    if (group === 'women' && pros.some((p) => p.gender !== 'female')) {
      throw new Error(`Women's category "${cat.id}" contains a non-female demo professional.`);
    }
  }

  let existing: Record<string, unknown> = {};
  if (fs.existsSync(STORE_FILE)) {
    try {
      existing = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Record<string, unknown>;
    } catch {
      existing = {};
    }
  }

  const prevProviders = Array.isArray(existing.providers)
    ? (existing.providers as ProviderPublic[])
    : [];
  const prevReviews = Array.isArray(existing.reviews)
    ? (existing.reviews as Review[])
    : [];

  const prevAccounts = Array.isArray(existing.accounts)
    ? (existing.accounts as Array<{ user?: { uid?: string } }>)
    : [];
  const registeredAccountUids = new Set(
    prevAccounts.map((a) => a?.user?.uid).filter((uid): uid is string => Boolean(uid))
  );
  const demoSeedUids = new Set(INITIAL_PROVIDERS.map((p) => p.uid));
  const demoSeedReviewIds = new Set(INITIAL_REVIEWS.map((r) => r.id));

  const nonDemoProviders = prevProviders.filter(
    (p) =>
      p &&
      !p.isDemo &&
      !demoSeedUids.has(p.uid) &&
      (p.uid === 'pro-pending-vikas' || registeredAccountUids.has(p.uid))
  );
  const existingDemoProviderIds = new Set(
    shouldReset ? [] : prevProviders.filter((p) => p.isDemo).map((p) => p.uid)
  );

  const demoProsToKeep = shouldReset
    ? INITIAL_PROVIDERS.map((p) => ({ ...p, isDemo: true }))
    : [
        ...prevProviders.filter((p) => p.isDemo),
        ...INITIAL_PROVIDERS.filter((p) => !existingDemoProviderIds.has(p.uid)).map((p) => ({
          ...p,
          isDemo: true,
        })),
      ];

  const nonDemoReviews = prevReviews.filter(
    (r) =>
      r &&
      !r.isDemo &&
      !demoSeedReviewIds.has(r.id) &&
      Boolean(r.bookingId) &&
      !String(r.bookingId).startsWith('seed-')
  );
  const existingDemoReviewIds = new Set(
    shouldReset ? [] : prevReviews.filter((r) => r.isDemo).map((r) => r.id)
  );
  const demoReviewsToKeep = shouldReset
    ? INITIAL_REVIEWS.map((r) => ({ ...r, isDemo: true }))
    : [
        ...prevReviews.filter((r) => r.isDemo),
        ...INITIAL_REVIEWS.filter((r) => !existingDemoReviewIds.has(r.id)).map((r) => ({
          ...r,
          isDemo: true,
        })),
      ];

  const prevSettings =
    existing.platformSettings && typeof existing.platformSettings === 'object'
      ? (existing.platformSettings as Record<string, unknown>)
      : {};

  const nextSnapshot = {
    accounts: Array.isArray(existing.accounts) ? existing.accounts : [],
    knownGoogleEmails: Array.isArray(existing.knownGoogleEmails) ? existing.knownGoogleEmails : [],
    claimedAdmin: existing.claimedAdmin ?? null,
    categories:
      Array.isArray(existing.categories) && (existing.categories as unknown[]).length > 0
        ? existing.categories
        : INITIAL_CATEGORIES,
    services:
      Array.isArray(existing.services) && (existing.services as unknown[]).length > 0
        ? existing.services
        : INITIAL_SERVICES,
    bookings: Array.isArray(existing.bookings) ? existing.bookings : [],
    notifications: Array.isArray(existing.notifications) ? existing.notifications : [],
    adminActivityLogs: Array.isArray(existing.adminActivityLogs) ? existing.adminActivityLogs : [],
    areaWaitlist: Array.isArray(existing.areaWaitlist) ? existing.areaWaitlist : [],
    extended: existing.extended,
    ...existing,
    catalogSeedVersion: CATALOG_SEED_VERSION,
    providers: [...demoProsToKeep, ...nonDemoProviders],
    reviews: [...demoReviewsToKeep, ...nonDemoReviews],
    platformSettings: {
      requireServiceApproval: Boolean(prevSettings.requireServiceApproval),
      demoMode: true,
    },
  };

  fs.writeFileSync(STORE_FILE, JSON.stringify(nextSnapshot, null, 2), 'utf8');

  console.log('Seeded demo professionals cleanly into .data/citycare-store.json');
  console.log(`- Categories validated: ${INITIAL_CATEGORIES.length}`);
  console.log(`- Demo professionals stored: ${demoProsToKeep.length}`);
  console.log(`- Demo reviews stored: ${demoReviewsToKeep.length}`);
  console.log(`- Section totals (slots across categories): Home=${perSectionCount.home}, Men=${perSectionCount.men}, Women=${perSectionCount.women}`);
  console.log(`- Mode: ${shouldReset ? 'reset + reseed' : 'idempotent upsert'} | DEMO_MODE enabled`);
}

runSeed();
