import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Camera,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  MessageSquarePlus,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { useApp } from '../context/AppContext';
import { TIME_SLOTS } from '../data/seedCatalog';
import type { QuoteRequest } from '../types';
import { getLocalDateString } from '../utils/validation';

type QuoteSortMode = 'price' | 'rating' | 'distance' | 'experience';

export function QuotesPage() {
  const { user, route, categories, selectedLocation, authorizedFetch, uploadMediaFile, pushToast, navigate } = useApp();
  const params = new URLSearchParams(route.split('?')[1] || '');
  const initialCat = params.get('category') || categories[0]?.id || 'plumber';

  const [requests, setRequests] = useState<QuoteRequest[]>([]);
  const [expiryHours, setExpiryHours] = useState(24);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [categoryId, setCategoryId] = useState(initialCat);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [address, setAddress] = useState(
    user ? `${user.houseNo || ''}, ${user.area || ''}, ${user.city || selectedLocation.city}`.replace(/^,\s*/, '') : ''
  );
  const [preferredDate, setPreferredDate] = useState(() => getLocalDateString(new Date(Date.now() + 86400000)));
  const [preferredTimeSlot, setPreferredTimeSlot] = useState(TIME_SLOTS[1]);
  const [budgetInr, setBudgetInr] = useState('');
  const [uploading, setUploading] = useState(false);

  const [sortBy, setSortBy] = useState<QuoteSortMode>('price');
  const [counterDrafts, setCounterDrafts] = useState<Record<string, { price: string; note: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQuotes = useCallback(async () => {
    try {
      const resp = await authorizedFetch('/api/quotes');
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.requests)) setRequests(json.requests);
        if (json.settings?.expiryHours) setExpiryHours(json.settings.expiryHours);
      }
    } finally {
      setLoading(false);
    }
  }, [authorizedFetch]);

  useEffect(() => {
    void loadQuotes();
    const timer = window.setInterval(() => void loadQuotes(), 10000);
    return () => window.clearInterval(timer);
  }, [loadQuotes]);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (photos.length + files.length > 3) {
      pushToast('error', 'Up to 3 photos allowed per quote request.');
      return;
    }
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Only JPG, PNG, and WEBP photos are supported.');
        }
        if (file.size > 3 * 1024 * 1024) {
          throw new Error('Each photo must be under 3 MB.');
        }
        const up = await uploadMediaFile(file, 'public');
        if (up.url || up.dataUrl) urls.push((up.url || up.dataUrl)!);
      }
      setPhotos((prev) => [...prev, ...urls].slice(0, 3));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 5 || address.trim().length < 5) {
      pushToast('error', 'Describe the work and provide your address.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await authorizedFetch('/api/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId,
          description: description.trim(),
          photos,
          address: address.trim(),
          city: user?.city || selectedLocation.city,
          state: user?.state || selectedLocation.state,
          pincode: user?.pincode || selectedLocation.pincode,
          area: user?.area || selectedLocation.area || selectedLocation.city,
          preferredDate,
          preferredTimeSlot,
          budgetInr: budgetInr ? Number(budgetInr) : undefined,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not post quote request');
      pushToast('success', `Quote job ${json.request.requestCode} sent to nearby verified pros!`);
      setDescription('');
      setPhotos([]);
      setBudgetInr('');
      await loadQuotes();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to post quote job');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCounterOffer = async (reqId: string, quoteId: string) => {
    const draft = counterDrafts[quoteId];
    const priceNum = Number(draft?.price || 0);
    if (!priceNum || priceNum < 50) {
      pushToast('error', 'Enter a valid counter-offer amount (₹50+).');
      return;
    }
    setBusyId(quoteId);
    try {
      const resp = await authorizedFetch(`/api/quotes/${encodeURIComponent(reqId)}/counter/${encodeURIComponent(quoteId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ price: priceNum, note: draft?.note || '' }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Counter-offer failed');
      pushToast('success', 'Counter-offer sent to the professional!');
      await loadQuotes();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Counter-offer failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptQuote = async (reqId: string, quoteId: string) => {
    setBusyId(quoteId);
    try {
      const resp = await authorizedFetch(`/api/quotes/${encodeURIComponent(reqId)}/accept/${encodeURIComponent(quoteId)}`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not accept quote');
      pushToast('success', `Quote accepted! Booking ${json.booking.bookingCode} confirmed.`);
      await loadQuotes();
      navigate('/my-bookings');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not accept quote');
    } finally {
      setBusyId(null);
    }
  };

  const sortedQuotesFor = useMemo(() => {
    return (qr: QuoteRequest) => {
      const list = [...qr.quotes];
      list.sort((a, b) => {
        if (sortBy === 'price') return a.price - b.price;
        if (sortBy === 'rating') return b.providerRating - a.providerRating;
        if (sortBy === 'distance') return a.providerDistanceKm - b.providerDistanceKm;
        return b.providerExperienceYears - a.providerExperienceYears;
      });
      return list;
    };
  }, [sortBy]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Get Quotes & Bargain Fairly
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Post your job once, compare up to 5 verified professional quotes side by side, send 1 counter-offer, and confirm instantly.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-800 dark:text-blue-300 shrink-0">
          Quotes expire after {expiryHours} hours
        </div>
      </div>

      {/* Post Job Form */}
      <form
        onSubmit={handleCreateRequest}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <MessageSquarePlus className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          Post a Custom Job for Quotes
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Category *</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Preferred Date *</label>
            <input
              type="date"
              value={preferredDate}
              min={getLocalDateString()}
              onChange={(e) => setPreferredDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">Time Slot *</label>
            <select
              value={preferredTimeSlot}
              onChange={(e) => setPreferredTimeSlot(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {TIME_SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              Target Budget (₹ Optional)
            </label>
            <input
              type="number"
              min={50}
              value={budgetInr}
              onChange={(e) => setBudgetInr(e.target.value)}
              placeholder="e.g. 500"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Work Description *</label>
              <VoiceInputButton
                compact
                buttonLabel="Speak description"
                onConfirm={(p) => {
                  setDescription((prev) => (prev ? `${prev} ${p.transcript}` : p.transcript));
                  if (p.categoryId) setCategoryId(p.categoryId);
                  if (p.date) setPreferredDate(p.date);
                  if (p.timeSlot) setPreferredTimeSlot(p.timeSlot);
                }}
              />
            </div>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe exact repairs, wiring points, or measurements..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">Doorstep Address *</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat / House No, Area, City"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <label className="mt-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer hover:border-blue-600">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{uploading ? 'Uploading...' : `Attach Photos (${photos.length}/3)`}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {photos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {photos.map((src, i) => (
              <div key={`${src}-${i}`} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                <img src={src} alt={`Job ${i + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                  className="absolute top-0.5 right-0.5 p-1 rounded-full bg-slate-950/75 text-white"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>Post for Quotes</span>
          </button>
        </div>
      </form>

      {/* Existing Quote Requests */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Your Quote Requests ({requests.length})
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <ArrowUpDown className="w-4 h-4 text-slate-500" />
            <span className="font-medium text-slate-600 dark:text-slate-400">Sort quotes by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as QuoteSortMode)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
            >
              <option value="price">Lowest Price</option>
              <option value="rating">Highest Rating</option>
              <option value="distance">Nearest Distance</option>
              <option value="experience">Most Experience</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading quote requests...</div>
        ) : requests.length === 0 ? (
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
            No quote requests yet. Post a job above to invite local pros to bid.
          </div>
        ) : (
          requests.map((qr) => {
            const sortedQuotes = sortedQuotesFor(qr);
            return (
              <div
                key={qr.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {qr.requestCode}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{qr.categoryName}</span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${
                          qr.status === 'open'
                            ? 'bg-blue-100 text-blue-800'
                            : qr.status === 'awarded'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {qr.status}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">{qr.description}</p>
                    <div className="text-xs text-slate-500 mt-1">
                      Preferred: {qr.preferredDate} ({qr.preferredTimeSlot}) · {qr.area}
                      {qr.budgetInr ? ` · Target Budget ₹${qr.budgetInr}` : ''}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 text-right">
                    <div>{qr.quotes.length} / 5 quotes received</div>
                    <div>Expires: {new Date(qr.expiresAt).toLocaleString()}</div>
                  </div>
                </div>

                {sortedQuotes.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    Waiting for verified {qr.categoryName} professionals in {qr.city} to submit quotes...
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sortedQuotes.map((qt) => {
                      const draft = counterDrafts[qt.id] || { price: '', note: '' };
                      return (
                        <div
                          key={qt.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                            qt.status === 'accepted'
                              ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold text-sm text-slate-900 dark:text-white">{qt.providerName}</div>
                                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                  <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                                    {qt.providerRating}
                                  </span>
                                  <span>{qt.providerExperienceYears} yrs</span>
                                  <span>{qt.providerDistanceKm} km away</span>
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white flex items-center justify-end">
                                  <IndianRupee className="w-4 h-4" />
                                  {qt.price}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
                                  <Clock className="w-3 h-3" />
                                  {qt.estimatedTime}
                                </div>
                              </div>
                            </div>

                            {qt.overchargeAlert && (
                              <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-[11px] font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Quote is noticeably above typical rate band.
                              </div>
                            )}

                            <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                              {qt.message}
                            </p>
                            <div className="text-[11px] text-slate-500">
                              Proposed Slot: <strong>{qt.proposedTimeSlot}</strong>
                            </div>

                            {qt.counterOfferUsed && (
                              <div className="text-xs p-2 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300">
                                Counter-offer ₹{qt.counterOfferPrice} ({qt.counterStatus})
                              </div>
                            )}
                          </div>

                          {qr.status === 'open' && qt.status === 'pending' && (
                            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                              {!qt.counterOfferUsed && (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={50}
                                    max={qt.price - 1}
                                    placeholder={`Counter < ₹${qt.price}`}
                                    value={draft.price}
                                    onChange={(e) =>
                                      setCounterDrafts((prev) => ({
                                        ...prev,
                                        [qt.id]: { ...draft, price: e.target.value },
                                      }))
                                    }
                                    className="w-full h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyId === qt.id}
                                    onClick={() => void handleCounterOffer(qr.id, qt.id)}
                                    className="h-8 px-2.5 rounded-lg border border-blue-600 text-blue-700 dark:text-blue-300 text-xs font-semibold shrink-0"
                                  >
                                    Offer
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                disabled={busyId === qt.id}
                                onClick={() => void handleAcceptQuote(qr.id, qt.id)}
                                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                                Accept ₹{qt.price} & Book Now
                              </button>
                            </div>
                          )}

                          {qt.status !== 'pending' && (
                            <div className="text-xs font-semibold text-center py-1 rounded-lg bg-slate-100 dark:bg-slate-800 capitalize">
                              {qt.status}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
