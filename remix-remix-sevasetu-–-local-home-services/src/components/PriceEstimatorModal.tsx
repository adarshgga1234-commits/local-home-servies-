import { useState, type ChangeEvent } from 'react';
import { AlertTriangle, Camera, CheckCircle2, Clock, IndianRupee, Loader2, Sparkles, Trash2, Wrench, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PriceEstimateResult } from '../types';
import { VoiceInputButton } from './VoiceInputButton';

interface PriceEstimatorModalProps {
  open: boolean;
  onClose: () => void;
  defaultCategoryId?: string;
  onBookWithEstimate?: (estimate: PriceEstimateResult, photos: string[]) => void;
}

const MAX_FILE_SIZE_BYTES = 3 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export function PriceEstimatorModal({
  open,
  onClose,
  defaultCategoryId,
  onBookWithEstimate,
}: PriceEstimatorModalProps) {
  const { categories, uploadMediaFile, pushToast, navigate } = useApp();
  const [categoryId, setCategoryId] = useState(defaultCategoryId || 'auto');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<PriceEstimateResult | null>(null);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (photos.length + files.length > 3) {
      setErrorMsg('You can attach at most 3 photos of the problem.');
      return;
    }

    setErrorMsg('');
    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
          throw new Error(`"${file.name}" must be JPG, PNG, or WEBP.`);
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          throw new Error(`"${file.name}" exceeds the 3 MB size limit.`);
        }
        const res = await uploadMediaFile(file, 'public');
        const ref = res.url || res.dataUrl;
        if (ref) uploaded.push(ref);
      }
      setPhotos((prev) => [...prev, ...uploaded].slice(0, 3));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerate = async () => {
    setErrorMsg('');
    if (photos.length < 1) {
      setErrorMsg('Please upload 1 to 3 clear photos of the problem.');
      return;
    }
    if (description.trim().length < 4) {
      setErrorMsg('Please write or speak a brief description of the issue.');
      return;
    }
    setEstimating(true);
    try {
      const resp = await fetch('/api/estimator/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: categoryId || 'auto',
          description: description.trim(),
          photos,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not calculate estimate');
      setResult(json.estimate as PriceEstimateResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Estimate failed');
    } finally {
      setEstimating(false);
    }
  };

  const handleBookNow = () => {
    if (!result) return;
    try {
      window.sessionStorage.setItem(
        'sc_pending_estimate',
        JSON.stringify({ estimate: result, photos })
      );
    } catch {
      // ignore storage errors
    }
    if (onBookWithEstimate) {
      onBookWithEstimate(result, photos);
      onClose();
      return;
    }
    pushToast('success', `Estimate attached (${result.categoryName}: ₹${result.minPriceInr}–₹${result.maxPriceInr}).`);
    onClose();
    navigate(`/book?category=${encodeURIComponent(result.categoryId)}&estimate=1`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Fair Price Estimator"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-5 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              Fair Price Estimator
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Upload 1–3 photos and describe the issue to get an instant fair INR range before booking.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close estimator"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
              Service Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="auto">Auto-detect from description</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
              Upload 1–3 Problem Photos (JPG/PNG/WEBP, max 3 MB)
            </label>
            <label className="h-10 px-3 rounded-xl border border-dashed border-blue-400 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-50 flex items-center justify-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300 cursor-pointer">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{uploading ? 'Uploading...' : `Add Photos (${photos.length}/3)`}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading || photos.length >= 3}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {photos.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {photos.map((src, idx) => (
              <div key={`${src}-${idx}`} className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <img src={src} alt={`Problem ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 p-1 rounded-full bg-slate-950/75 text-white hover:bg-red-600"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="estimator-desc" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Describe the Problem (type or speak)
            </label>
            <VoiceInputButton
              compact
              buttonLabel="Speak problem"
              onConfirm={(p) => {
                setDescription((prev) => (prev ? `${prev} ${p.transcript}` : p.transcript));
                if (p.categoryId && categoryId === 'auto') setCategoryId(p.categoryId);
              }}
            />
          </div>
          <textarea
            id="estimator-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Example: Kitchen sink pipe is leaking near the elbow joint and draining slowly."
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={estimating || uploading}
            onClick={handleGenerate}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            {estimating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{estimating ? 'Analyzing Photos...' : 'Calculate Fair Estimate'}</span>
          </button>
        </div>

        {result && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                  {result.categoryName} · {result.source === 'rule_based_fallback' ? 'Rate-Table Estimate' : 'AI Vision Estimate'}
                </div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  {result.probableProblem}
                </p>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-right">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">Estimated Price Range</div>
                <div className="font-mono text-lg font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-end">
                  <IndianRupee className="w-4 h-4" />
                  {result.minPriceInr} – ₹{result.maxPriceInr}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <div>
                  <span className="text-slate-500 block">Estimated Time</span>
                  <strong className="text-slate-900 dark:text-white">{result.estimatedTime}</strong>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-2">
                <Wrench className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-500 block">Likely Parts Needed</span>
                  <strong className="text-slate-900 dark:text-white">{result.partsNeeded.join(', ')}</strong>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{result.disclaimer}</span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleBookNow}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                Book with this estimate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
