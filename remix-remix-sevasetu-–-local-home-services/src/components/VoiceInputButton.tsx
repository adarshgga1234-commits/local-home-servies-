import { useEffect, useRef, useState } from 'react';
import { Check, Languages, Mic, MicOff, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TIME_SLOTS } from '../data/seedCatalog';
import { parseVoiceServiceQuery, type VoiceMode, type VoiceParseResult } from '../utils/voiceBooking';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface VoiceConfirmPayload {
  transcript: string;
  categoryId?: string;
  categoryLabel?: string;
  date?: string;
  timeSlot?: string;
  mode: VoiceMode;
}

interface VoiceInputButtonProps {
  onConfirm: (payload: VoiceConfirmPayload) => void;
  compact?: boolean;
  buttonLabel?: string;
  defaultCategoryId?: string;
}

export function VoiceInputButton({
  onConfirm,
  compact = false,
  buttonLabel,
  defaultCategoryId,
}: VoiceInputButtonProps) {
  const { categories, t } = useApp();
  const [open, setOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('hinglish');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsed, setParsed] = useState<VoiceParseResult | null>(null);
  const [selectedCatId, setSelectedCatId] = useState<string>(defaultCategoryId || '');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');
  const [noMatchWarn, setNoMatchWarn] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const SpeechCtor =
    typeof window !== 'undefined'
      ? ((window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition)
      : undefined;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const analyzeText = (text: string) => {
    const res = parseVoiceServiceQuery(text);
    setParsed(res);
    setNoMatchWarn(Boolean(text.trim()) && !res.categoryId);
    if (res.categoryId) setSelectedCatId(res.categoryId);
    if (res.date) setSelectedDate(res.date);
    if (res.timeSlot) setSelectedSlot(res.timeSlot);
  };

  const startListening = () => {
    setErrorMsg('');
    setNoMatchWarn(false);
    if (!SpeechCtor) {
      setErrorMsg(t('voiceUnsupported'));
      return;
    }
    try {
      const rec = new SpeechCtor();
      recognitionRef.current = rec;
      rec.lang = voiceMode === 'en' ? 'en-IN' : 'hi-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += `${event.results[i][0]?.transcript || ''} `;
        }
        const cleaned = combined.trim();
        setTranscript(cleaned);
        analyzeText(cleaned);
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setErrorMsg(t('voiceMicDenied'));
        } else if (ev.error === 'no-speech') {
          setErrorMsg('No speech detected. Try speaking closer to the microphone or type below.');
        } else {
          setErrorMsg(`Voice recognition paused (${ev.error}). You can type your request below.`);
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg(t('voiceUnsupported'));
    }
  };

  const stopListening = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  };

  const handleOpen = () => {
    setOpen(true);
    setErrorMsg('');
    setNoMatchWarn(false);
    if (SpeechCtor) {
      startListening();
    } else {
      setErrorMsg(t('voiceUnsupported'));
    }
  };

  const handleConfirm = () => {
    const cleanText = transcript.trim();
    if (!cleanText && !selectedCatId) {
      setErrorMsg('Please speak or type what service you need.');
      return;
    }
    const catObj = categories.find((c) => c.id === selectedCatId);
    onConfirm({
      transcript: cleanText || catObj?.nameEn || 'Home service request',
      categoryId: selectedCatId || parsed?.categoryId || undefined,
      categoryLabel: catObj?.nameEn || parsed?.categoryLabel || undefined,
      date: selectedDate || parsed?.date || undefined,
      timeSlot: selectedSlot || parsed?.timeSlot || undefined,
      mode: voiceMode,
    });
    stopListening();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={buttonLabel || t('voiceSearchTitle')}
        title={buttonLabel || t('voiceSearchTitle')}
        className={
          compact
            ? 'h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-600 text-blue-700 dark:text-blue-400 inline-flex items-center justify-center transition-colors shrink-0'
            : 'min-h-[42px] px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-800 dark:text-blue-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0'
        }
      >
        <Mic className="w-4 h-4 shrink-0" />
        {!compact && <span>{buttonLabel || 'Speak (हिन्दी / EN)'}</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('voiceSearchTitle')}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Mic className="w-5 h-5 text-blue-700 dark:text-blue-400" />
                  {t('voiceSearchTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Try: “pankha theek karana hai” or “AC ki service chahiye kal subah”
                </p>
              </div>
              <button
                type="button"
                aria-label="Close voice dialog"
                onClick={() => {
                  stopListening();
                  setOpen(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Language Mode Toggle */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                <Languages className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                Voice Language:
              </span>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-semibold">
                {(
                  [
                    { id: 'hi', label: 'हिन्दी (hi-IN)' },
                    { id: 'hinglish', label: 'Hinglish' },
                    { id: 'en', label: 'English (en-IN)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVoiceMode(item.id)}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      voiceMode === item.id
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mic Control */}
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={listening ? stopListening : startListening}
                className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  listening
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-blue-700 hover:bg-blue-800 text-white'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  {listening ? t('voiceListening') : SpeechCtor ? 'Tap mic to speak again or edit text below' : 'Typing Fallback Active'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {listening ? `Listening in ${voiceMode === 'en' ? 'en-IN' : 'hi-IN'}...` : 'Confirm or edit the recognized details before applying.'}
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                {errorMsg}
              </div>
            )}

            {/* Recognized / Editable Transcript */}
            <div className="space-y-1.5">
              <label htmlFor="voice-transcript-box" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Recognized / Typed Request
              </label>
              <textarea
                id="voice-transcript-box"
                rows={2}
                value={transcript}
                onChange={(e) => {
                  setTranscript(e.target.value);
                  analyzeText(e.target.value);
                }}
                placeholder="Type or speak: e.g., AC ki service chahiye kal subah"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            {noMatchWarn && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                We couldn&apos;t auto-match a category from that phrase — pick one below or refine your text.
              </p>
            )}

            {/* Detected Category + Date + Time */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1 mb-1">
                  <Sparkles className="w-3 h-3 text-blue-600" />
                  Service
                </label>
                <select
                  value={selectedCatId}
                  onChange={(e) => setSelectedCatId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                >
                  <option value="">All / Auto</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">
                  Detected Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block mb-1">
                  Time Slot
                </label>
                <select
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="">Any slot</option>
                  {TIME_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  setOpen(false);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                Confirm & Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
