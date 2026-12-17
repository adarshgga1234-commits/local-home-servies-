import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Award,
  BellRing,
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquarePlus,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { PriceEstimatorModal } from '../components/PriceEstimatorModal';
import { CardSkeletonGrid } from '../components/Skeletons';
import { useApp } from '../context/AppContext';
import { resolveCategorySlug } from '../data/seedCatalog';
import {
  filterProviders,
  getLocationAwareDistanceKm,
  getSessionDemoSeed,
  isValidPincode,
  type ProviderSortOption,
} from '../utils/validation';

export function CategoryProvidersPage({ categorySlug }: { categorySlug: string }) {
  const {
    language,
    user,
    categories,
    providers,
    selectedCity,
    selectedLocation,
    societyStatsByProvider,
    setCityModalOpen,
    joinAreaWaitlist,
    pushToast,
    loading,
    platformSettings,
    navigate,
  } = useApp();

  const decodedSlug = decodeURIComponent(categorySlug);
  const resolvedSlug = resolveCategorySlug(decodedSlug);
  const isDemoMode = platformSettings.demoMode !== false;
  const sessionSeed = useMemo(() => getSessionDemoSeed(), []);

  const [sortBy, setSortBy] = useState<ProviderSortOption>('recommended');
  const [minRating, setMinRating] = useState<number>(0);
  const [pincodeFilter, setPincodeFilter] = useState<string>(selectedLocation.pincode || '');
  const [societyOnly, setSocietyOnly] = useState(false);
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [waitlistContact, setWaitlistContact] = useState<string>(user?.phone || user?.email || '');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistDone, setWaitlistDone] = useState(false);

  useEffect(() => {
    setPincodeFilter(selectedLocation.pincode || '');
    setWaitlistDone(false);
  }, [selectedLocation.city, selectedLocation.pincode]);

  useEffect(() => {
    if (user && !waitlistContact) {
      setWaitlistContact(user.phone || user.email || '');
    }
  }, [user, waitlistContact]);

  const defaultAddr = useMemo(
    () => user?.savedAddresses?.find((a) => a.isDefault) || user?.savedAddresses?.[0],
    [user]
  );

  const customerLat = defaultAddr?.lat ?? selectedLocation.lat;
  const customerLng = defaultAddr?.lng ?? selectedLocation.lng;

  const category = useMemo(
    () =>
      categories.find(
        (c) => c.id === resolvedSlug || c.id === decodedSlug
      ) || null,
    [categories, resolvedSlug, decodedSlug]
  );

  const effectivePin = isValidPincode(pincodeFilter) ? pincodeFilter.trim() : '';

  const filteredProviders = useMemo(() => {
    const list = filterProviders(providers, {
      category: resolvedSlug,
      state: selectedLocation.state,
      city: selectedCity,
      pincode: effectivePin || undefined,
      demoMode: isDemoMode,
      sessionSeed,
      customerLat,
      customerLng,
      minRating,
      sortBy,
    });
    if (!societyOnly) return list;
    return list.filter((p) => {
      const st = societyStatsByProvider[p.uid];
      return Boolean(st && (st.bookedCount > 0 || st.recommendedCount > 0));
    });
  }, [providers, resolvedSlug, selectedLocation.state, selectedCity, effectivePin, isDemoMode, sessionSeed, customerLat, customerLng, minRating, sortBy, societyOnly, societyStatsByProvider]);

  const categoryTitle = category
    ? language === 'hi'
      ? category.nameHi
      : category.nameEn
    : decodedSlug
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const categoryDescription = category
    ? language === 'hi'
      ? category.descriptionHi
      : category.descriptionEn
    : 'Browse verified and approved local specialists in your city.';

  const handleWaitlistSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!waitlistContact.trim()) {
      pushToast('error', 'Please enter a valid mobile number or email.');
      return;
    }
    setWaitlistSubmitting(true);
    try {
      await joinAreaWaitlist({
        state: selectedLocation.state || 'Delhi (NCT)',
        city: selectedCity,
        pincode: effectivePin || pincodeFilter.trim() || undefined,
        contact: waitlistContact.trim(),
        categorySlug: resolvedSlug,
      });
      setWaitlistDone(true);
      pushToast('success', `We will notify you when ${categoryTitle} launches in your area!`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not join waitlist.');
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Back Button + Category Header */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Categories</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CategoryIcon
                iconKey={category?.iconKey || 'wrench'}
                className="w-7 h-7"
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {selectedCity}
                  {selectedLocation.state ? `, ${selectedLocation.state}` : ''}
                  {effectivePin ? ` (${effectivePin})` : ''}
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setCityModalOpen(true)}
                  className="underline hover:text-blue-800 dark:hover:text-blue-300"
                >
                  Change location
                </button>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {categoryTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
                {categoryDescription}
              </p>
            </div>
          </div>

          {/* Pincode, Rating & Sort Filters */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="relative">
              <label htmlFor="cat-pincode-filter" className="sr-only">
                Filter by 6-digit pincode
              </label>
              <input
                id="cat-pincode-filter"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincodeFilter}
                onChange={(e) => setPincodeFilter(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Pincode (e.g. 201301)"
                className="min-h-[42px] w-40 pl-3.5 pr-7 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white placeholder:font-sans"
              />
              {pincodeFilter && (
                <button
                  type="button"
                  aria-label="Clear pincode filter"
                  onClick={() => setPincodeFilter('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div>
              <label htmlFor="cat-rating-filter" className="sr-only">
                Minimum Rating
              </label>
              <select
                id="cat-rating-filter"
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                <option value={0}>All Ratings</option>
                <option value={4}>4.0 ★ &amp; above</option>
                <option value={4.5}>4.5 ★ &amp; above</option>
                <option value={4.8}>4.8 ★ &amp; above</option>
              </select>
            </div>

            <div className="relative">
              <label htmlFor="cat-sort-select" className="sr-only">
                Sort Professionals
              </label>
              <ArrowUpDown
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <select
                id="cat-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ProviderSortOption)}
                className="min-h-[42px] pl-9 pr-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white"
              >
                <option value="recommended">Sort: Recommended</option>
                <option value="top_rated">Sort: Top Rated</option>
                <option value="price_low">Sort: Price Low to High</option>
                <option value="nearest">Sort: Nearest</option>
              </select>
            </div>
          </div>

          <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEstimatorOpen(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Calculator className="w-3.5 h-3.5" />
                Get a price estimate
              </button>
              <button
                type="button"
                onClick={() => navigate(`/quotes?category=${encodeURIComponent(resolvedSlug)}`)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Get Quotes from Multiple Pros
              </button>
            </div>
            {user?.societyId && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={societyOnly}
                  onChange={(e) => setSocietyOnly(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <Building2 className="w-3.5 h-3.5" />
                <span>Used by my society / neighbours</span>
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Approved Professionals List or Friendly Unavailable Area State */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Verified Professionals ({filteredProviders.length})
          </h2>
          {customerLat !== undefined && customerLng !== undefined && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Distances calculated from {defaultAddr?.area || selectedCity}
            </span>
          )}
        </div>

        {loading ? (
          <CardSkeletonGrid count={6} />
        ) : filteredProviders.length === 0 && !isDemoMode ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 mx-auto flex items-center justify-center">
              <MapPin className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                We are not available in your area yet
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
                {minRating > 0
                  ? `No verified ${categoryTitle} professionals match a ${minRating}+ rating in ${selectedCity}${effectivePin ? ` (${effectivePin})` : ''} right now.`
                  : `We do not have an approved ${categoryTitle} specialist serving ${selectedCity}${effectivePin ? ` - ${effectivePin}` : ''} yet.`}
              </p>
            </div>

            {!waitlistDone ? (
              <form
                onSubmit={handleWaitlistSubmit}
                className="max-w-md mx-auto flex flex-col sm:flex-row items-stretch gap-2 pt-1"
              >
                <input
                  type="text"
                  value={waitlistContact}
                  onChange={(e) => setWaitlistContact(e.target.value)}
                  placeholder="Enter mobile number or email"
                  aria-label="Mobile number or email for area launch alert"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={waitlistSubmitting}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <BellRing className="w-4 h-4" />
                  <span>{waitlistSubmitting ? 'Saving...' : 'Notify me when Service Company launches here'}</span>
                </button>
              </form>
            ) : (
              <div className="max-w-md mx-auto p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>You are on the priority list for {selectedCity}{effectivePin ? ` (${effectivePin})` : ''}!</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {effectivePin && (
                <button
                  type="button"
                  onClick={() => setPincodeFilter('')}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Show All of {selectedCity}
                </button>
              )}
              {minRating > 0 && (
                <button
                  type="button"
                  onClick={() => setMinRating(0)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Clear Rating Filter
                </button>
              )}
              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                Switch Location
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Browse Other Categories
              </button>
            </div>
          </div>
        ) : filteredProviders.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              No {categoryTitle} professionals match these filters
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Try resetting your rating or society filter to view all verified professionals serving {selectedCity}.
            </p>
            <button
              type="button"
              onClick={() => {
                setMinRating(0);
                setSocietyOnly(false);
              }}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProviders.map((pro) => {
              const isToday = (pro.availability || 'Today') === 'Today';
              const distKm = getLocationAwareDistanceKm(
                pro,
                { state: selectedLocation.state, city: selectedCity, pincode: effectivePin },
                customerLat,
                customerLng
              );
              const languagesText = (pro.languages && pro.languages.length > 0 ? pro.languages : ['Hindi', 'English']).join(', ');
              return (
                <article
                  key={pro.uid}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden hover:border-blue-600/50 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <img
                        src={pro.photoUrl}
                        alt={pro.fullName}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Verified</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              isToday
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>Available: {pro.availability || 'Today'}</span>
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                          {pro.fullName}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <Star
                            className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                            {pro.ratingAvg.toFixed(1)}
                          </span>
                          <span className="text-slate-400">
                            ({pro.reviewCount} reviews)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{pro.experienceYears} yrs experience</span>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {pro.skills}
                    </p>

                    {societyStatsByProvider[pro.uid] &&
                      (societyStatsByProvider[pro.uid].bookedCount > 0 ||
                        societyStatsByProvider[pro.uid].recommendedCount > 0) && (
                        <div className="flex flex-wrap gap-1.5">
                          {societyStatsByProvider[pro.uid].bookedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 text-[11px] font-semibold">
                              Booked {societyStatsByProvider[pro.uid].bookedCount}x in your society
                            </span>
                          )}
                          {societyStatsByProvider[pro.uid].recommendedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1">
                              <Award className="w-3 h-3" />
                              Recommended by {societyStatsByProvider[pro.uid].recommendedCount} neighbours
                            </span>
                          )}
                        </div>
                      )}

                    <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                          Serves {selectedCity}{effectivePin ? ` (${effectivePin})` : ''} · {distKm} km away
                        </span>
                      </div>
                      <p className="truncate pl-5 text-[11px] text-slate-500 dark:text-slate-400">
                        Speaks: {languagesText}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        ₹{pro.pricePerVisit}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                        starting
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/provider/${encodeURIComponent(pro.uid)}`)
                        }
                        className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/book/${encodeURIComponent(
                              pro.uid
                            )}?categoryId=${encodeURIComponent(resolvedSlug)}`
                          )
                        }
                        className="min-h-[38px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                      >
                        Book Now
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <PriceEstimatorModal
        open={estimatorOpen}
        onClose={() => setEstimatorOpen(false)}
        defaultCategoryId={resolvedSlug}
      />
    </div>
  );
}
