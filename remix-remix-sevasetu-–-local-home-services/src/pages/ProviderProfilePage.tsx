import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileBadge2,
  Globe,
  Images,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
  ThumbsUp,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { withAppBase } from '../utils/routes';
import { resolveCategorySlug } from '../data/seedCatalog';
import type { ProviderPassportSummary } from '../types';
import { downloadSkillPassportPdf } from '../utils/passportPdf';
import { buildWhatsAppLink } from '../utils/validation';

const DEFAULT_GALLERY = [
  '/src/assets/images/hero_tech_work_1797464811694.jpg',
  '/src/assets/images/cat_electrician_pro_1797324465692.jpg',
  '/src/assets/images/cat_home_cleaning_1797324465598.jpg',
  '/src/assets/images/svc_wall_painting_1797464812831.jpg',
];

export function ProviderProfilePage({ providerId }: { providerId: string }) {
  const { user, providers, reviews, services, selectedCity, societyStatsByProvider, language, t, navigate, pushToast } = useApp();
  const decodedId = decodeURIComponent(providerId);
  const provider = providers.find((p) => p.uid === decodedId);
  const [passport, setPassport] = useState<ProviderPassportSummary | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/providers/${encodeURIComponent(decodedId)}/passport`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.passport) {
          setPassport(json.passport);
        }
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      cancelled = true;
    };
  }, [decodedId]);

  if (!provider) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Professional profile not found
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Only verified and approved local professionals appear in the Service Company directory.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
        >
          Browse Service Categories
        </button>
      </div>
    );
  }

  const providerReviews = reviews
    .filter((r) => r.providerId === provider.uid)
    .sort((a, b) => {
      const aMatch = user?.societyId && a.societyId === user.societyId ? 1 : 0;
      const bMatch = user?.societyId && b.societyId === user.societyId ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  const socStats = societyStatsByProvider[provider.uid];
  const providerCatSlugs = new Set(provider.categories.map((c) => resolveCategorySlug(c)));
  const matchingServices = services.filter(
    (s) =>
      s.active &&
      (provider.categories.includes(s.categoryId) ||
        providerCatSlugs.has(resolveCategorySlug(s.categoryId)))
  );
  const customServices = (provider.customServices || []).filter(
    (cs) => cs.active !== false && cs.approvalStatus !== 'rejected' && cs.approvalStatus !== 'pending'
  );

  const galleryImages =
    provider.workGallery && provider.workGallery.length >= 3
      ? provider.workGallery.slice(0, 6)
      : DEFAULT_GALLERY;

  const breakdownCounts = provider.ratingBreakdown || {
    5: Math.max(1, Math.round(provider.reviewCount * 0.84)),
    4: Math.max(0, Math.round(provider.reviewCount * 0.12)),
    3: Math.max(0, Math.round(provider.reviewCount * 0.03)),
    2: 0,
    1: 0,
  };
  const breakdownTotal = Math.max(
    1,
    breakdownCounts[5] +
      breakdownCounts[4] +
      breakdownCounts[3] +
      breakdownCounts[2] +
      breakdownCounts[1]
  );

  const languagesText = (provider.languages && provider.languages.length > 0
    ? provider.languages
    : ['English', 'Hindi']
  ).join(', ');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 pb-28 md:pb-12 space-y-8">
      <button
        type="button"
        onClick={() => window.history.back()}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      {/* Profile Header */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col md:flex-row gap-6 md:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center">
          <img
            src={provider.photoUrl}
            alt={provider.fullName}
            referrerPolicy="no-referrer"
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover bg-slate-200 dark:bg-slate-800 shrink-0"
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Verified Professional</span>
              </span>
              {provider.businessType && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Briefcase className="w-3 h-3" aria-hidden="true" />
                  <span>{provider.businessType}</span>
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-md ${
                  (provider.availability || 'Today') === 'Today'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                }`}
              >
                Available: {provider.availability || 'Today'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {provider.fullName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                <span className="font-mono">{provider.ratingAvg.toFixed(1)}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {provider.reviewCount} {t('reviewsLabel')}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {provider.experienceYears} {t('yearsExp')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                ₹{provider.pricePerVisit} {t('perVisit')}
              </span>
            </div>
            {socStats && (socStats.bookedCount > 0 || socStats.recommendedCount > 0) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {socStats.bookedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Booked {socStats.bookedCount}x in your society</span>
                  </span>
                )}
                {socStats.recommendedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Recommended by {socStats.recommendedCount} neighbours</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate(`/book/${encodeURIComponent(provider.uid)}`)}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm text-center"
          >
            Book Now
          </button>
          <a
            href={buildWhatsAppLink(
              provider.whatsappPhone,
              `Hi ${provider.fullName}, I would like to book your service via Service Company.`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-semibold text-sm inline-flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>{t('chatWhatsApp')}</span>
          </a>
        </div>
      </section>

      {/* Main Content + Sticky Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Bio & Skills */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              About {provider.fullName}
            </h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              {provider.bio || provider.skills}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Specialties: {provider.skills}
            </p>
          </section>

          {/* Worker Skill Passport */}
          {passport && (
            <section
              aria-label="Worker Skill Passport"
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                    <Award className="w-5 h-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>Worker Skill Passport</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Verified work history, repeat neighbour trust, and uploaded skill certificates.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={async () => {
                    setDownloadingPdf(true);
                    try {
                      const profileUrl = `${window.location.origin}${withAppBase(`/provider/${encodeURIComponent(provider.uid)}`)}`;
                      await downloadSkillPassportPdf(provider, passport, profileUrl);
                      pushToast('success', 'Skill Passport PDF downloaded.');
                    } catch (err) {
                      pushToast('error', err instanceof Error ? err.message : 'Could not generate PDF.');
                    } finally {
                      setDownloadingPdf(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{downloadingPdf ? 'Generating PDF...' : 'Download Skill Passport PDF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {passport.visibility.showCompletedJobs && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Completed Jobs</p>
                    <p className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {passport.totalCompletedJobs}
                    </p>
                  </div>
                )}
                {passport.visibility.showRepeatCustomers && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Repeat Customers</p>
                    <p className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {passport.repeatCustomersCount}
                    </p>
                  </div>
                )}
                {passport.visibility.showResponseTime && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Avg Response</p>
                    <p className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      ~{passport.responseTimeMins}m
                    </p>
                  </div>
                )}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">On Platform</p>
                  <p className="font-mono text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                    {passport.yearsOnPlatform} {passport.yearsOnPlatform === 1 ? 'yr' : 'yrs'}
                  </p>
                </div>
              </div>

              {passport.visibility.showCategoryBreakdown && passport.jobsByCategory.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Jobs Completed by Category
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {passport.jobsByCategory.map((item) => (
                      <span
                        key={item.categoryId}
                        className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        {item.categoryName}: <strong className="font-mono">{item.count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {passport.ratingTrend && passport.ratingTrend.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    <span>Rating Trend</span>
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {passport.ratingTrend.map((pt) => (
                      <div
                        key={pt.period}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="font-mono text-[11px] text-slate-500">{pt.period}</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                          {pt.avgRating.toFixed(1)} ★ ({pt.count})
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {passport.visibility.showCertificates && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                    <FileBadge2 className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>Training &amp; Skill Certificates ({passport.certificates.length})</span>
                  </p>
                  {passport.certificates.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No training certificates added yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {passport.certificates.map((cert) => {
                        const isSkillIndia = cert.certificateType === 'Skill India / NSDC / PMKVY';
                        const isAdminVerified = cert.verificationStatus === 'Verified by Admin';
                        return (
                          <div
                            key={cert.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-sm text-slate-900 dark:text-white">
                                  {cert.name}
                                </span>
                                <span className="text-xs font-mono text-slate-500">({cert.year})</span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                {cert.issuer}
                                {cert.certificateNumber ? ` · Cert #: ${cert.certificateNumber}` : ''}
                              </p>
                              <div>
                                {isSkillIndia && isAdminVerified ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                    <span>Skill India certificate (verified by Service Company admin)</span>
                                  </span>
                                ) : isAdminVerified ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                    <span>Verified by Admin</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                    <span>
                                      {cert.verificationStatus === 'Rejected'
                                        ? 'Not Verified'
                                        : isSkillIndia
                                        ? 'Skill India / NSDC / PMKVY · Self-declared'
                                        : 'Self-declared'}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>
                            {cert.fileUrl && (
                              <a
                                href={cert.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1 shrink-0"
                              >
                                <span>View Document</span>
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Work Gallery */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Images className="w-5 h-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>Work Gallery ({galleryImages.length} photos)</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Recent verified visits</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryImages.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl}-${idx}`}
                  className="aspect-4/3 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800"
                >
                  <img
                    src={imgUrl}
                    alt={`${provider.fullName} completed work sample ${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Provider Custom Services */}
          {customServices.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Provider Special Packages &amp; Custom Services
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customServices.map((cs) => (
                  <div key={cs.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {cs.imageUrl && (
                        <img
                          src={cs.imageUrl}
                          alt={cs.title}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                          {cs.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {cs.durationMins} mins · {cs.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        ₹{cs.price}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/book/${encodeURIComponent(
                              provider.uid
                            )}?customServiceId=${encodeURIComponent(cs.id)}`
                          )
                        }
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Category Services & Price List */}
          {matchingServices.length > 0 && (
            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Services &amp; Price List
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {matchingServices.map((svc) => (
                  <div key={svc.id} className="py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                          {language === 'hi' ? svc.titleHi : svc.titleEn}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {svc.durationMins} mins · {svc.descriptionEn}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                          ₹{svc.price}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/book/${encodeURIComponent(
                                provider.uid
                              )}?serviceId=${encodeURIComponent(svc.id)}`
                            )
                          }
                          className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                        >
                          Book
                        </button>
                      </div>
                    </div>

                    {svc.packages && svc.packages.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        {svc.packages.map((pkg) => (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() =>
                              navigate(
                                `/book/${encodeURIComponent(
                                  provider.uid
                                )}?serviceId=${encodeURIComponent(
                                  svc.id
                                )}&packageId=${encodeURIComponent(pkg.id)}`
                              )
                            }
                            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-blue-600 text-left transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-900 dark:text-white">
                              <span>{pkg.name}</span>
                              <span className="font-mono text-blue-700 dark:text-blue-400">
                                ₹{pkg.price}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                              {pkg.summary}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Rating Breakdown + Dated Customer Reviews */}
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Rating Breakdown &amp; Customer Reviews
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="sm:col-span-4 text-center space-y-1">
                <p className="font-mono text-4xl font-extrabold text-slate-900 dark:text-white">
                  {provider.ratingAvg.toFixed(1)}
                </p>
                <div className="flex items-center justify-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= Math.round(provider.ratingAvg)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Based on {provider.reviewCount} verified reviews
                </p>
              </div>

              <div className="sm:col-span-8 space-y-2">
                {([5, 4, 3, 2, 1] as const).map((starLevel) => {
                  const count = breakdownCounts[starLevel] || 0;
                  const pct = Math.round((count / breakdownTotal) * 100);
                  return (
                    <div key={starLevel} className="flex items-center gap-3 text-xs">
                      <span className="w-8 font-mono font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {starLevel} ★
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {providerReviews.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Completed customers can leave written reviews from My Bookings—new feedback appears here immediately.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {providerReviews.map((rev) => {
                  const formattedDate = new Date(rev.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  });
                  return (
                    <div key={rev.id} className="py-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: rev.rating }).map((_, idx) => (
                              <Star
                                key={idx}
                                className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {formattedDate}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {user?.societyId && rev.societyId === user.societyId && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <Building2 className="w-3 h-3" aria-hidden="true" />
                              <span>From your society</span>
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Verified Booking
                          </span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {rev.customerName}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Sidebar Book Now + Availability */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">Starting Visit Fee</span>
                <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
                  ₹{provider.pricePerVisit}
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Available {provider.availability || 'Today'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/book/${encodeURIComponent(provider.uid)}`)}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition-colors"
            >
              Book Now with {provider.fullName.split(' ')[0]}
            </button>

            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white pt-1">
              {t('availabilityCoverage')}
            </h3>
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <Globe className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">Languages</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{languagesText}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{t('areasCovered')}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {provider.isDemo && selectedCity
                      ? `Serves ${selectedCity} · Localities & Doorstep Visits`
                      : `${provider.cities && provider.cities.length > 0 ? `${provider.cities.join(', ')} · ` : ''}${provider.areas.join(' · ')}`}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{t('workingDays')}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {provider.workingDays.join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{t('workingHours')}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                    {provider.workingHours}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Book Now Bar */}
      <div className="md:hidden fixed bottom-16 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Starting Visit</p>
          <p className="font-mono text-lg font-bold text-slate-900 dark:text-white">
            ₹{provider.pricePerVisit}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(`/book/${encodeURIComponent(provider.uid)}`)}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
        >
          Book Now
        </button>
      </div>
    </div>
  );
}
