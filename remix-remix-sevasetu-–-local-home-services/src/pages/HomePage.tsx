import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Building2, Calculator, MapPin, MessageSquarePlus, Search, ShieldAlert, Users } from 'lucide-react';
import { CategoryIcon } from '../components/CategoryIcon';
import { PriceEstimatorModal } from '../components/PriceEstimatorModal';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { useApp } from '../context/AppContext';
import type { Category, EmergencyProblemOption, ServiceGroup } from '../types';
import { filterCategoriesByGroup, getServiceSuggestions } from '../utils/validation';

const SECTION_TABS: Array<{ id: ServiceGroup; label: string; anchor: string }> = [
  { id: 'home', label: 'Home Services', anchor: 'section-home-services' },
  { id: 'men', label: 'Men', anchor: 'section-mens-services' },
  { id: 'women', label: 'Women', anchor: 'section-womens-services' },
];

export function HomePage() {
  const {
    language,
    t,
    selectedCity,
    setCityModalOpen,
    categories,
    services,
    navigate,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeTab, setActiveTab] = useState<ServiceGroup>('home');
  const [estimatorOpen, setEstimatorOpen] = useState(false);

  const EMERGENCY_QUICK_OPTIONS: EmergencyProblemOption[] = [
    'Pipe Leak',
    'Power Cut or Short Circuit',
    'Gas or Water Heater Problem',
    'Lock or Door Problem',
    'Fan or AC Failure',
    'Other',
  ];

  const homeCategories = useMemo(
    () => filterCategoriesByGroup(categories, 'home'),
    [categories]
  );

  const menCategories = useMemo(
    () => filterCategoriesByGroup(categories, 'men'),
    [categories]
  );

  const womenCategories = useMemo(
    () => filterCategoriesByGroup(categories, 'women'),
    [categories]
  );

  const searchSuggestions = useMemo(
    () => getServiceSuggestions(searchQuery, categories, services, 6),
    [searchQuery, categories, services]
  );

  const scrollToSection = (group: ServiceGroup, anchorId: string) => {
    setActiveTab(group);
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      navigate('/services');
      return;
    }
    const firstMatch = searchSuggestions[0];
    if (firstMatch) {
      navigate(`/category/${encodeURIComponent(firstMatch.categoryId)}`);
      return;
    }
    navigate(`/services?q=${encodeURIComponent(trimmed)}`);
  };

  const renderCategoryBox = (cat: Category) => {
    const title = language === 'hi' ? cat.nameHi : cat.nameEn;
    return (
      <button
        key={cat.id}
        type="button"
        data-testid={`category-box-${cat.id}`}
        onClick={() => navigate(`/category/${encodeURIComponent(cat.id)}`)}
        className="group w-full min-h-[124px] p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 dark:hover:border-blue-500 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col items-center justify-center text-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-400 flex items-center justify-center group-hover:bg-blue-700 group-hover:text-white transition-colors shrink-0">
          <CategoryIcon iconKey={cat.iconKey} className="w-6 h-6" />
        </div>
        <span className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
          {title}
        </span>
      </button>
    );
  };

  return (
    <div className="pb-16">
      {/* Compact Header & Category Search */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10 space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Serving {selectedCity}</span>
                <span className="text-slate-400">·</span>
                <span>Change city</span>
              </button>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {language === 'hi'
                  ? 'अपनी सेवा श्रेणी चुनें'
                  : 'What service do you need today?'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
                Choose a service category below to view verified professionals in {selectedCity}.
              </p>
            </div>

            {/* Category Search + Voice Booking Mic */}
            <div className="relative w-full md:w-[440px] z-20 flex items-center gap-2">
              <div className="relative flex-1">
                <form
                  onSubmit={handleSearchSubmit}
                  role="search"
                  aria-label="Search service categories"
                  className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20"
                >
                  <Search
                    className="w-4 h-4 text-slate-400 ml-2.5 shrink-0"
                    aria-hidden="true"
                  />
                  <label htmlFor="home-category-search" className="sr-only">
                    Search for a service category
                  </label>
                  <input
                    id="home-category-search"
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => {
                      window.setTimeout(() => setSearchFocused(false), 180);
                    }}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder="Search Carpenter, AC Repair, Salon..."
                    autoComplete="off"
                    className="w-full min-h-[38px] bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shrink-0 transition-colors"
                  >
                    Find
                  </button>
                </form>

                {searchFocused && searchSuggestions.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Category suggestions"
                    className="absolute left-0 right-0 mt-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-slate-800"
                  >
                    {searchSuggestions.map((item) => (
                      <button
                        key={`${item.type}-${item.id}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchFocused(false);
                          navigate(`/category/${encodeURIComponent(item.categoryId)}`);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-blue-50/70 dark:hover:bg-blue-950/40 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {item.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.sublabel}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <VoiceInputButton
                compact
                buttonLabel={t('voiceSearchTitle')}
                onConfirm={(payload) => {
                  setSearchQuery(payload.transcript);
                  if (payload.categoryId) {
                    const qp = new URLSearchParams();
                    if (payload.date) qp.set('date', payload.date);
                    if (payload.timeSlot) qp.set('slot', payload.timeSlot);
                    if (payload.transcript) qp.set('q', payload.transcript);
                    const suffix = qp.toString() ? `?${qp.toString()}` : '';
                    navigate(`/category/${encodeURIComponent(payload.categoryId)}${suffix}`);
                  } else {
                    navigate(`/services?q=${encodeURIComponent(payload.transcript)}`);
                  }
                }}
              />
            </div>
          </div>

          {/* Emergency SOS Bar + Smart Tools */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-2">
            <div className="lg:col-span-7 rounded-2xl bg-red-600 text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-display font-bold text-base">
                  <ShieldAlert className="w-5 h-5 shrink-0" />
                  <span>{t('emergencyTitle')}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EMERGENCY_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => navigate(`/emergency?type=${encodeURIComponent(opt)}`)}
                      className="px-2.5 py-1 rounded-lg bg-red-700/85 hover:bg-red-800 text-[11px] font-semibold transition-colors"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/emergency')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-red-700 hover:bg-red-50 text-xs sm:text-sm font-extrabold shrink-0"
              >
                {t('emergencyCta')}
              </button>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEstimatorOpen(true)}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-left flex items-center gap-2.5 transition-colors"
              >
                <Calculator className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {t('getPriceEstimate')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/quotes')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-left flex items-center gap-2.5 transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {t('getQuotes')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/society')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-left flex items-center gap-2.5 transition-colors"
              >
                <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {t('societyMode')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/group-bookings')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-600 text-left flex items-center gap-2.5 transition-colors"
              >
                <Users className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {t('groupBookings')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Section Tabs */}
      <div className="sticky top-16 z-30 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          <nav
            aria-label="Service category sections"
            className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
          >
            {SECTION_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => scrollToSection(tab.id, tab.anchor)}
                  className={`min-h-[36px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
          <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400">
            Select a category to browse approved pros
          </span>
        </div>
      </div>

      {/* Main Content: 3 Ordered Sections */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 space-y-14">
        {/* Section 1: Home Services */}
        <section
          id="section-home-services"
          aria-labelledby="heading-home-services"
          className="scroll-mt-36 space-y-5"
        >
          <div className="space-y-1">
            <h2
              id="heading-home-services"
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
            >
              Home Services
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Reliable home repair, electrical, plumbing, appliance care, painting, and deep cleaning.
            </p>
          </div>
          {homeCategories.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {homeCategories.map((cat) => renderCategoryBox(cat))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No active home service categories found.
            </p>
          )}
        </section>

        {/* Section 2: Men's Services */}
        <section
          id="section-mens-services"
          aria-labelledby="heading-mens-services"
          className="scroll-mt-36 pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="space-y-1">
            <h2
              id="heading-mens-services"
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
            >
              Men&apos;s Services
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Haircuts, beard grooming, facials, and relaxing spa therapy delivered at home.
            </p>
          </div>
          {menCategories.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {menCategories.map((cat) => renderCategoryBox(cat))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No active men&apos;s service categories found.
            </p>
          )}
        </section>

        {/* Section 3: Women's Services */}
        <section
          id="section-womens-services"
          aria-labelledby="heading-womens-services"
          className="scroll-mt-36 pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5"
        >
          <div className="space-y-1">
            <h2
              id="heading-womens-services"
              className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white"
            >
              Women&apos;s Services
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Salon care, hair styling, skin facials, nails, waxing, bridal makeup, and home spa.
            </p>
          </div>
          {womenCategories.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {womenCategories.map((cat) => renderCategoryBox(cat))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No active women&apos;s service categories found.
            </p>
          )}
        </section>
      </div>

      <PriceEstimatorModal open={estimatorOpen} onClose={() => setEstimatorOpen(false)} />
    </div>
  );
}
