import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  Award,
  BellRing,
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { PriceEstimatorModal } from '../components/PriceEstimatorModal';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { useApp } from '../context/AppContext';
import { CITY_AREAS, resolveCategorySlug } from '../data/seedCatalog';
import { CardSkeletonGrid } from '../components/Skeletons';
import {
  buildWhatsAppLink,
  filterProviders,
  filterServices,
  getLocationAwareDistanceKm,
  getSessionDemoSeed,
  isValidPincode,
  type ProviderSortOption,
} from '../utils/validation';

export function ServicesPage() {
  const {
    language,
    t,
    route,
    user,
    categories,
    services,
    providers,
    loading,
    selectedCity,
    selectedLocation,
    societyStatsByProvider,
    setCityModalOpen,
    joinAreaWaitlist,
    platformSettings,
    pushToast,
    navigate,
  } = useApp();
  const params = new URLSearchParams(route.split('?')[1] || '');
  const isDemoMode = platformSettings.demoMode !== false;
  const sessionSeed = useMemo(() => getSessionDemoSeed(), []);

  const [query, setQuery] = useState(params.get('q') || '');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const rawCat = params.get('category') || 'all';
    return rawCat === 'all' ? 'all' : resolveCategorySlug(rawCat);
  });
  const [selectedArea, setSelectedArea] = useState(params.get('area') || 'all');
  const [pincodeFilter, setPincodeFilter] = useState(selectedLocation.pincode || '');
  const [cityOnly, setCityOnly] = useState(true);
  const [societyOnly, setSocietyOnly] = useState(false);
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number>(5000);
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<ProviderSortOption>('recommended');
  const [waitlistContact, setWaitlistContact] = useState(user?.phone || user?.email || '');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistDone, setWaitlistDone] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(route.split('?')[1] || '');
    setQuery(sp.get('q') || '');
    const rawCat = sp.get('category') || 'all';
    setSelectedCategory(rawCat === 'all' ? 'all' : resolveCategorySlug(rawCat));
    setSelectedArea(sp.get('area') || 'all');
  }, [route]);

  useEffect(() => {
    setPincodeFilter(selectedLocation.pincode || '');
    setWaitlistDone(false);
  }, [selectedLocation.city, selectedLocation.pincode]);

  const defaultAddr = useMemo(
    () => user?.savedAddresses?.find((a) => a.isDefault) || user?.savedAddresses?.[0],
    [user]
  );
  const customerLat = defaultAddr?.lat ?? selectedLocation.lat;
  const customerLng = defaultAddr?.lng ?? selectedLocation.lng;
  const effectivePin = isValidPincode(pincodeFilter) ? pincodeFilter.trim() : '';

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.id === selectedCategory),
    [categories, selectedCategory]
  );

  const filteredProviders = useMemo(() => {
    const base = filterProviders(providers, {
      query,
      category: selectedCategory,
      state: cityOnly ? selectedLocation.state : 'all',
      city: cityOnly ? selectedCity : 'all',
      pincode: cityOnly && effectivePin ? effectivePin : undefined,
      demoMode: isDemoMode,
      sessionSeed,
      customerLat,
      customerLng,
      area: selectedArea,
      maxPrice,
      minRating,
      sortBy,
    });
    if (!societyOnly) return base;
    return base.filter((p) => {
      const st = societyStatsByProvider[p.uid];
      return Boolean(st && (st.bookedCount > 0 || st.recommendedCount > 0));
    });
  }, [providers, query, selectedCategory, cityOnly, selectedLocation.state, selectedCity, effectivePin, isDemoMode, sessionSeed, customerLat, customerLng, selectedArea, maxPrice, minRating, sortBy, societyOnly, societyStatsByProvider]);

  const filteredServices = useMemo(
    () => filterServices(services, query, selectedCategory, maxPrice),
    [services, query, selectedCategory, maxPrice]
  );

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('all');
    setSelectedArea('all');
    setPincodeFilter('');
    setMaxPrice(5000);
    setMinRating(0);
    setSortBy('recommended');
    setCityOnly(true);
    setSocietyOnly(false);
  };

  const handleWaitlistSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!waitlistContact.trim()) {
      pushToast('error', 'Please enter a mobile number or email.');
      return;
    }
    setWaitlistSubmitting(true);
    try {
      await joinAreaWaitlist({
        state: selectedLocation.state || 'Delhi (NCT)',
        city: selectedCity,
        pincode: effectivePin || pincodeFilter || undefined,
        contact: waitlistContact.trim(),
        categorySlug: selectedCategory !== 'all' ? selectedCategory : undefined,
      });
      setWaitlistDone(true);
      pushToast('success', `Saved! We will notify you when professionals launch in ${selectedCity}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not join waitlist.');
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setCityModalOpen(true)}
            className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Serving {selectedCity}
              {selectedLocation.state ? `, ${selectedLocation.state}` : ''}
              {effectivePin ? ` (${effectivePin})` : ''} · Change Location
            </span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {activeCategoryObj
              ? `${language === 'hi' ? activeCategoryObj.nameHi : activeCategoryObj.nameEn} Professionals`
              : 'Verified Services & Local Professionals'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            {activeCategoryObj
              ? activeCategoryObj.descriptionEn
              : 'Compare verified specialists by experience, rating, languages spoken, availability, and transparent visit pricing.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEstimatorOpen(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/30 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Calculator className="w-3.5 h-3.5" />
            {t('getPriceEstimate')}
          </button>
          <button
            type="button"
            onClick={() => navigate(`/quotes${selectedCategory !== 'all' ? `?category=${encodeURIComponent(selectedCategory)}` : ''}`)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            {t('getQuotes')}
          </button>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer shrink-0 ml-1">
            <input
              type="checkbox"
              checked={cityOnly}
              onChange={(e) => setCityOnly(e.target.checked)}
              className="w-4 h-4 accent-blue-700 rounded"
            />
            <span>Only show {selectedCity} pros</span>
          </label>
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <section
        aria-label="Service and professional filters"
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="filter-search" className="sr-only">
                Search services or professionals
              </label>
              <input
                id="filter-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search salon, AC repair, name, language..."
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <VoiceInputButton
              compact
              onConfirm={(p) => {
                setQuery(p.transcript);
                if (p.categoryId) setSelectedCategory(p.categoryId);
              }}
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="sr-only">
              Category
            </label>
            <select
              id="filter-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="all">All Categories</option>
              {categories.filter((c) => c.active).map((c) => (
                <option key={c.id} value={c.id}>
                  {language === 'hi' ? c.nameHi : c.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-area" className="sr-only">
              Neighborhood Area
            </label>
            <select
              id="filter-area"
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="all">All Areas</option>
              {CITY_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="filter-rating" className="sr-only">
              Minimum Rating
            </label>
            <select
              id="filter-rating"
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value={0}>Any Rating</option>
              <option value={4}>4.0 ★ &amp; above</option>
              <option value={4.5}>4.5 ★ &amp; above</option>
              <option value={4.8}>4.8 ★ &amp; above</option>
            </select>
          </div>

          <div className="relative">
            <label htmlFor="sort-providers" className="sr-only">
              Sort professionals
            </label>
            <ArrowUpDown
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <select
              id="sort-providers"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProviderSortOption)}
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white"
            >
              <option value="recommended">Sort: Recommended</option>
              <option value="top_rated">Sort: Top Rated</option>
              <option value="price_low">Sort: Price Low to High</option>
              <option value="nearest">Sort: Nearest</option>
            </select>
          </div>
        </div>

        {/* Quick Category Strip */}
        <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
              selectedCategory === 'all'
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            All Categories
          </button>
          {categories
            .filter((c) => c.active)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border transition-colors ${
                  selectedCategory === c.id
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {language === 'hi' ? c.nameHi : c.nameEn}
              </button>
            ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <label htmlFor="filter-price" className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
                Max Price:{' '}
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  ₹{maxPrice}
                </span>
              </label>
              <input
                id="filter-price"
                type="range"
                min={200}
                max={5000}
                step={50}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-36 accent-blue-700"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="services-pincode-filter" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Pincode:
              </label>
              <input
                id="services-pincode-filter"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincodeFilter}
                onChange={(e) => setPincodeFilter(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="e.g. 201301"
                className="w-28 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            {user && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={societyOnly}
                  onChange={(e) => setSocietyOnly(e.target.checked)}
                  className="w-4 h-4 accent-blue-700"
                />
                <span>Used by my society / neighbours</span>
              </label>
            )}
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {filteredProviders.length} verified pros · {filteredServices.length} packages
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Reset filters
            </button>
          </div>
        </div>
      </section>

      {/* Approved Professionals List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Available Professionals ({filteredProviders.length})
          </h2>
        </div>

        {loading ? (
          <CardSkeletonGrid count={6} />
        ) : filteredProviders.length === 0 && !isDemoMode ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              We are not available in your area yet
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              No verified specialists match {selectedCity}
              {effectivePin ? ` (${effectivePin})` : ''} with your current filters.
            </p>
            {cityOnly && !waitlistDone && (
              <form
                onSubmit={handleWaitlistSubmit}
                className="max-w-md mx-auto flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={waitlistContact}
                  onChange={(e) => setWaitlistContact(e.target.value)}
                  placeholder="Mobile number or email"
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="submit"
                  disabled={waitlistSubmitting}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>{waitlistSubmitting ? 'Saving...' : 'Notify me when Service Company launches here'}</span>
                </button>
              </form>
            )}
            {waitlistDone && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Saved! You will be notified as soon as we launch in {selectedCity}.</span>
              </div>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold"
              >
                Clear Filters
              </button>
              {cityOnly && (
                <button
                  type="button"
                  onClick={() => setCityOnly(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
                >
                  Show All Cities
                </button>
              )}
            </div>
          </div>
        ) : filteredProviders.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              No professionals match your search filters
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Clear your search query, price range, or rating filter to see verified professionals serving {selectedCity}.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-sm font-semibold"
            >
              Clear Filters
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
              const languagesText = (pro.languages && pro.languages.length > 0
                ? pro.languages
                : ['English', 'Hindi']
              ).join(', ');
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
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                          <span className="font-mono font-semibold text-slate-900 dark:text-white">
                            {pro.ratingAvg.toFixed(1)}
                          </span>
                          <span className="text-slate-400">
                            ({pro.reviewCount} {t('reviewsLabel')})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {pro.experienceYears} {t('yearsExp')}
                          </span>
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

                    <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-start gap-1.5">
                        <Globe className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                        <span>Speaks: {languagesText}</span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span>
                          Serves {selectedCity}{effectivePin ? ` (${effectivePin})` : ''} · {distKm} km away
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                        ₹{pro.pricePerVisit}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                        starting
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <a
                        href={buildWhatsAppLink(
                          pro.whatsappPhone,
                          `Hi ${pro.fullName}, I would like to inquire about a booking on Service Company.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp ${pro.fullName}`}
                        className="min-h-[38px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => navigate(`/provider/${encodeURIComponent(pro.uid)}`)}
                        className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/book/${encodeURIComponent(pro.uid)}${
                              selectedCategory !== 'all'
                                ? `?categoryId=${encodeURIComponent(selectedCategory)}`
                                : ''
                            }`
                          )
                        }
                        className="min-h-[38px] px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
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

      {/* Standardized Service Packages */}
      {filteredServices.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Fixed-Price Service Packages
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.map((svc) => (
              <div
                key={svc.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                    {language === 'hi' ? svc.titleHi : svc.titleEn}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {svc.categoryId} · <span className="font-mono">{svc.durationMins} mins</span>
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {language === 'hi' ? svc.descriptionHi : svc.descriptionEn}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-2">
                  <div className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                    ₹{svc.price}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/book?serviceId=${encodeURIComponent(svc.id)}`)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-800"
                  >
                    Book Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <PriceEstimatorModal
        open={estimatorOpen}
        onClose={() => setEstimatorOpen(false)}
        defaultCategoryId={selectedCategory !== 'all' ? selectedCategory : undefined}
      />
    </div>
  );
}
