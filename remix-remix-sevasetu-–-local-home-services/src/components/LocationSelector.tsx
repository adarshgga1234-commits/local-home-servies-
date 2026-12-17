import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, MapPin, Search, X } from 'lucide-react';
import {
  INDIAN_STATES,
  getCityCoordinates,
  getCitiesByState,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import {
  isValidIndianPincode,
  lookupIndianPincode,
  validatePincodeAgainstSelection,
} from '../utils/location';

export interface CascadingLocationValue {
  state: string;
  city: string;
  pincode: string;
  area?: string;
  lat?: number;
  lng?: number;
}

interface LocationSelectorProps {
  value: CascadingLocationValue;
  onChange: (next: CascadingLocationValue) => void;
  showPincode?: boolean;
  pincodeRequired?: boolean;
  enableReversePincode?: boolean;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
  allowAllOption?: boolean;
  stateLabel?: string;
  cityLabel?: string;
  pincodeLabel?: string;
  errors?: {
    state?: string;
    city?: string;
    pincode?: string;
  };
  onPincodeValidityChange?: (valid: boolean, errorMessage?: string) => void;
  className?: string;
}

export function LocationSelector({
  value,
  onChange,
  showPincode = true,
  pincodeRequired = true,
  enableReversePincode = true,
  required = false,
  disabled = false,
  compact = false,
  allowAllOption = false,
  stateLabel = 'State / Union Territory',
  cityLabel = 'City / District',
  pincodeLabel = 'Pincode (6 digits)',
  errors,
  onPincodeValidityChange,
  className = '',
}: LocationSelectorProps) {
  const uid = useId();
  const [stateOpen, setStateOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [highlightedStateIdx, setHighlightedStateIdx] = useState(0);
  const [highlightedCityIdx, setHighlightedCityIdx] = useState(0);

  const [pinChecking, setPinChecking] = useState(false);
  const [pinStatusMsg, setPinStatusMsg] = useState<string>('');
  const [pinLocalError, setPinLocalError] = useState<string>('');
  const [pinPostOffices, setPinPostOffices] = useState<string[]>([]);
  const lastVerifiedPinRef = useRef<string>('');

  const stateRef = useRef<HTMLDivElement | null>(null);
  const cityRef = useRef<HTMLDivElement | null>(null);

  const normalizedState = normalizeIndianStateName(value.state);
  const citiesForState = useMemo(() => {
    if (!normalizedState || normalizedState === 'all') return [];
    return getCitiesByState(normalizedState);
  }, [normalizedState]);

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    const list = allowAllOption
      ? [{ state: 'all', code: 'ALL', type: 'state' as const, center: { lat: 22.9, lng: 78.6 }, cities: [] }, ...INDIAN_STATES]
      : INDIAN_STATES;
    if (!q) return list;
    return list.filter(
      (s) =>
        (s.state === 'all' ? 'all states' : s.state.toLowerCase()).includes(q) ||
        s.code.toLowerCase().includes(q)
    );
  }, [stateSearch, allowAllOption]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    const base = allowAllOption
      ? [{ name: 'all', state: normalizedState, lat: 0, lng: 0 }, ...citiesForState]
      : citiesForState;
    if (!q) return base;
    return base.filter((c) =>
      (c.name === 'all' ? 'all cities' : c.name.toLowerCase()).includes(q)
    );
  }, [citiesForState, citySearch, allowAllOption, normalizedState]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (stateRef.current && !stateRef.current.contains(e.target as Node)) {
        setStateOpen(false);
      }
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) {
        setCityOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const verifyPinNow = async (
    rawPin: string,
    targetState: string,
    targetCity: string,
    allowReverseAutofill: boolean
  ) => {
    const clean = rawPin.trim();
    if (!clean) {
      setPinLocalError('');
      setPinStatusMsg('');
      setPinPostOffices([]);
      onPincodeValidityChange?.(!pincodeRequired, undefined);
      return;
    }
    if (!/^[0-9]+$/.test(clean)) {
      const msg = 'Invalid pincode';
      setPinLocalError(msg);
      setPinStatusMsg('');
      onPincodeValidityChange?.(false, msg);
      return;
    }
    if (clean.length === 6 && !isValidIndianPincode(clean)) {
      const msg = 'Invalid pincode';
      setPinLocalError(msg);
      setPinStatusMsg('');
      onPincodeValidityChange?.(false, msg);
      return;
    }
    if (clean.length < 6) {
      setPinLocalError('');
      setPinStatusMsg('');
      onPincodeValidityChange?.(false, 'Enter all 6 digits');
      return;
    }

    setPinChecking(true);
    setPinLocalError('');
    const result = await lookupIndianPincode(clean);
    setPinChecking(false);

    if (!result.valid) {
      const errMsg = result.error || 'Invalid pincode';
      setPinLocalError(errMsg);
      setPinStatusMsg('');
      setPinPostOffices([]);
      onPincodeValidityChange?.(false, errMsg);
      return;
    }

    setPinPostOffices(result.areas || []);

    // Reverse flow: auto-fill State, City, and Area if State/City aren't selected yet or user typed pincode directly
    const shouldAutofill = allowReverseAutofill && (!targetState || targetState === 'all' || !targetCity || targetCity === 'all');
    if (shouldAutofill) {
      const nextState = result.state || targetState;
      const nextCity = result.city || result.district || targetCity;
      const nextArea = result.areas[0] || value.area;
      const coords = getCityCoordinates(nextCity, nextState);
      setPinLocalError('');
      setPinStatusMsg(`Verified: ${nextCity}, ${nextState}`);
      onPincodeValidityChange?.(true, undefined);
      onChange({
        state: nextState,
        city: nextCity,
        pincode: clean,
        area: nextArea,
        lat: result.lat || coords.lat,
        lng: result.lng || coords.lng,
      });
      return;
    }

    const mismatch = validatePincodeAgainstSelection(result, targetState, targetCity);
    if (mismatch) {
      setPinLocalError(mismatch);
      setPinStatusMsg('');
      onPincodeValidityChange?.(false, mismatch);
      return;
    }

    setPinLocalError('');
    setPinStatusMsg(
      result.areas.length > 0
        ? `Verified (${result.areas[0]}, ${result.city})`
        : `Verified for ${result.city}`
    );
    onPincodeValidityChange?.(true, undefined);
    onChange({
      ...value,
      state: targetState || result.state,
      city: targetCity || result.city,
      pincode: clean,
      area: value.area || result.areas[0],
      lat: value.lat || result.lat,
      lng: value.lng || result.lng,
    });
  };

  useEffect(() => {
    const clean = (value.pincode || '').trim();
    if (!clean) {
      lastVerifiedPinRef.current = '';
      setPinLocalError('');
      setPinStatusMsg('');
      setPinPostOffices([]);
      onPincodeValidityChange?.(!pincodeRequired, undefined);
      return;
    }
    if (clean.length === 6 && clean !== lastVerifiedPinRef.current) {
      lastVerifiedPinRef.current = clean;
      void verifyPinNow(clean, normalizedState, value.city, enableReversePincode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.pincode]);

  const handleSelectState = (nextState: string) => {
    setStateOpen(false);
    setStateSearch('');
    setPinLocalError('');
    setPinStatusMsg('');
    setPinPostOffices([]);
    lastVerifiedPinRef.current = '';
    onPincodeValidityChange?.(!pincodeRequired, undefined);

    if (nextState === 'all') {
      onChange({ state: 'all', city: 'all', pincode: '', area: '' });
      return;
    }

    const coords = getCityCoordinates('', nextState);
    onChange({
      state: nextState,
      city: '',
      pincode: '',
      area: '',
      lat: coords.lat,
      lng: coords.lng,
    });
  };

  const handleSelectCity = (nextCityName: string) => {
    setCityOpen(false);
    setCitySearch('');
    const resolvedCity = nextCityName === 'all' ? 'all' : normalizeIndianCityName(nextCityName, normalizedState);
    const coords = resolvedCity === 'all' ? getCityCoordinates('', normalizedState) : getCityCoordinates(resolvedCity, normalizedState);

    const nextValue: CascadingLocationValue = {
      ...value,
      state: normalizedState,
      city: resolvedCity,
      lat: coords.lat,
      lng: coords.lng,
    };
    onChange(nextValue);

    if (value.pincode && value.pincode.trim().length === 6) {
      void verifyPinNow(value.pincode, normalizedState, resolvedCity, false);
    }
  };

  const handlePincodeInput = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 6);
    onChange({ ...value, pincode: digitsOnly });
    if (digitsOnly.length < 6) {
      lastVerifiedPinRef.current = '';
      setPinStatusMsg('');
      if (digitsOnly.length > 0 && !/^[1-9]/.test(digitsOnly)) {
        const msg = 'Invalid pincode';
        setPinLocalError(msg);
        onPincodeValidityChange?.(false, msg);
      } else {
        setPinLocalError('');
      }
    } else {
      lastVerifiedPinRef.current = digitsOnly;
      void verifyPinNow(digitsOnly, normalizedState, value.city, enableReversePincode);
    }
  };

  const effectivePinError = errors?.pincode || pinLocalError;
  const inputPad = compact ? 'py-2 px-3 text-xs' : 'py-2.5 px-3.5 text-sm';
  const gridCols = showPincode
    ? compact
      ? 'grid-cols-1 sm:grid-cols-3 gap-2.5'
      : 'grid-cols-1 sm:grid-cols-3 gap-3'
    : 'grid-cols-1 sm:grid-cols-2 gap-3';

  return (
    <div className={`grid ${gridCols} ${className}`}>
      {/* STEP 1: STATE / UT DROPDOWN */}
      <div ref={stateRef} className="relative">
        <label
          htmlFor={`${uid}-state`}
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          {stateLabel}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        <button
          id={`${uid}-state`}
          type="button"
          disabled={disabled}
          aria-expanded={stateOpen}
          aria-haspopup="listbox"
          onClick={() => {
            setStateOpen((o) => !o);
            setCityOpen(false);
            setHighlightedStateIdx(0);
          }}
          className={`w-full ${inputPad} rounded-xl border text-left flex items-center justify-between gap-2 transition-colors bg-slate-50 dark:bg-slate-800 ${
            errors?.state
              ? 'border-red-400 dark:border-red-600'
              : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
          } disabled:opacity-60`}
        >
          <span className={`truncate ${normalizedState ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-400'}`}>
            {normalizedState === 'all' ? 'All States / UTs' : normalizedState || 'Select State'}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        {stateOpen && (
          <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={stateSearch}
                onChange={(e) => {
                  setStateSearch(e.target.value);
                  setHighlightedStateIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHighlightedStateIdx((i) => Math.min(i + 1, Math.max(0, filteredStates.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightedStateIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filteredStates[highlightedStateIdx]) {
                    e.preventDefault();
                    handleSelectState(filteredStates[highlightedStateIdx].state);
                  } else if (e.key === 'Escape') {
                    setStateOpen(false);
                  }
                }}
                placeholder="Search state or UT..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600/20 text-slate-900 dark:text-white"
              />
              {stateSearch && (
                <button
                  type="button"
                  onClick={() => setStateSearch('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear state search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
              {filteredStates.length === 0 ? (
                <li className="px-3 py-2 text-xs text-slate-500">No matching state found</li>
              ) : (
                filteredStates.map((st, idx) => {
                  const selected = st.state === normalizedState;
                  const active = idx === highlightedStateIdx;
                  return (
                    <li key={st.state}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectState(st.state)}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                          selected
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                            : active
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="truncate">{st.state === 'all' ? 'All States / UTs' : st.state}</span>
                        {st.state !== 'all' && (
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 ml-2 shrink-0">
                            {st.type === 'ut' ? 'UT' : st.code}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
        {errors?.state && (
          <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span>{errors.state}</span>
          </p>
        )}
      </div>

      {/* STEP 2: CITY / DISTRICT DROPDOWN */}
      <div ref={cityRef} className="relative">
        <label
          htmlFor={`${uid}-city`}
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          {cityLabel}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        <button
          id={`${uid}-city`}
          type="button"
          disabled={disabled || !normalizedState || (allowAllOption && normalizedState === 'all')}
          aria-expanded={cityOpen}
          aria-haspopup="listbox"
          onClick={() => {
            setCityOpen((o) => !o);
            setStateOpen(false);
            setHighlightedCityIdx(0);
          }}
          className={`w-full ${inputPad} rounded-xl border text-left flex items-center justify-between gap-2 transition-colors bg-slate-50 dark:bg-slate-800 ${
            errors?.city
              ? 'border-red-400 dark:border-red-600'
              : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
          } disabled:opacity-55 disabled:cursor-not-allowed`}
        >
          <span className={`truncate ${value.city ? 'text-slate-900 dark:text-white font-medium' : 'text-slate-400'}`}>
            {!normalizedState
              ? 'Select State first'
              : value.city === 'all'
              ? 'All Cities'
              : value.city || 'Select City / District'}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        {cityOpen && (
          <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden">
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={citySearch}
                onChange={(e) => {
                  setCitySearch(e.target.value);
                  setHighlightedCityIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setHighlightedCityIdx((i) => Math.min(i + 1, Math.max(0, filteredCities.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setHighlightedCityIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filteredCities[highlightedCityIdx]) {
                    e.preventDefault();
                    handleSelectCity(filteredCities[highlightedCityIdx].name);
                  } else if (e.key === 'Escape') {
                    setCityOpen(false);
                  }
                }}
                placeholder={`Search cities in ${normalizedState}...`}
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-blue-600/20 text-slate-900 dark:text-white"
              />
            </div>
            <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
              {filteredCities.length === 0 ? (
                <li className="px-3 py-2 text-xs text-slate-500">No city found in {normalizedState}</li>
              ) : (
                filteredCities.map((c, idx) => {
                  const selected = value.city.toLowerCase() === c.name.toLowerCase();
                  const active = idx === highlightedCityIdx;
                  return (
                    <li key={`${c.state}-${c.name}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectCity(c.name)}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                          selected
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                            : active
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{c.name === 'all' ? 'All Cities' : c.name}</span>
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
        {errors?.city && (
          <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span>{errors.city}</span>
          </p>
        )}
      </div>

      {/* STEP 3: 6-DIGIT PINCODE + REVERSE LOOKUP */}
      {showPincode && (
        <div>
          <label
            htmlFor={`${uid}-pincode`}
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            {pincodeLabel}
            {(required && pincodeRequired) && <span className="text-red-500 ml-0.5">*</span>}
          </label>
          <div className="relative">
            <input
              id={`${uid}-pincode`}
              type="text"
              inputMode="numeric"
              maxLength={6}
              disabled={disabled}
              value={value.pincode || ''}
              onChange={(e) => handlePincodeInput(e.target.value)}
              placeholder={enableReversePincode ? 'e.g. 201301 (auto-fills city)' : '6-digit pincode'}
              className={`w-full ${inputPad} pr-9 rounded-xl border font-mono bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white outline-none transition-colors ${
                effectivePinError
                  ? 'border-red-400 dark:border-red-600'
                  : pinStatusMsg
                  ? 'border-emerald-500 dark:border-emerald-500'
                  : 'border-slate-300 dark:border-slate-700 focus:border-blue-600'
              }`}
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center">
              {pinChecking ? (
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
              ) : pinStatusMsg && !effectivePinError ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : effectivePinError ? (
                <AlertCircle className="w-4 h-4 text-red-500" />
              ) : null}
            </div>
          </div>

          {effectivePinError ? (
            <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 flex items-start gap-1">
              <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
              <span>{effectivePinError}</span>
            </p>
          ) : pinStatusMsg ? (
            <div className="mt-1 flex items-center justify-between gap-2 flex-wrap">
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {pinStatusMsg}
              </p>
              {pinPostOffices.length > 1 && (
                <select
                  aria-label="Choose postal locality"
                  value={value.area || ''}
                  onChange={(e) => onChange({ ...value, area: e.target.value })}
                  className="text-[11px] px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  {pinPostOffices.map((po) => (
                    <option key={po} value={po}>
                      {po}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {enableReversePincode
                ? 'Type pincode first to auto-fill State, City & Area'
                : 'Starts with 1–9 (6 digits)'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
