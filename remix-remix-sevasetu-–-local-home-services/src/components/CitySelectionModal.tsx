import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, MapPin, Navigation, ShieldAlert, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { INDIAN_CITIES, getCityCoordinates, getStateForCity } from '../data/indianCities';
import { reverseGeocodeCoordinates } from '../utils/location';
import { LocationSelector, type CascadingLocationValue } from './LocationSelector';

export function CitySelectionModal() {
  const {
    selectedCity,
    selectedLocation,
    setSelectedLocation,
    cityModalOpen,
    setCityModalOpen,
    pushToast,
  } = useApp();

  const [cascading, setCascading] = useState<CascadingLocationValue>({
    state: selectedLocation.state || getStateForCity(selectedCity) || 'Delhi (NCT)',
    city: selectedLocation.city || selectedCity || 'Delhi',
    pincode: selectedLocation.pincode || '',
    lat: selectedLocation.lat,
    lng: selectedLocation.lng,
  });
  const [pinError, setPinError] = useState<string | undefined>(undefined);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState('');

  useEffect(() => {
    if (cityModalOpen) {
      setCascading({
        state: selectedLocation.state || getStateForCity(selectedCity) || 'Delhi (NCT)',
        city: selectedLocation.city || selectedCity || 'Delhi',
        pincode: selectedLocation.pincode || '',
        lat: selectedLocation.lat,
        lng: selectedLocation.lng,
      });
      setGeoNotice('');
      setPinError(undefined);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCityModalOpen(false);
      }
    };
    if (cityModalOpen) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [cityModalOpen, selectedCity, selectedLocation, setCityModalOpen]);

  const popularCities = useMemo(() => INDIAN_CITIES.filter((c) => c.popular), []);

  if (!cityModalOpen) return null;

  const handleApplyQuickCity = (cityName: string, stateName: string, lat: number, lng: number) => {
    setSelectedLocation({
      state: stateName,
      city: cityName,
      lat,
      lng,
    });
    setCityModalOpen(false);
    pushToast('success', `Service location set to ${cityName}, ${stateName}`);
  };

  const handleApplyCascading = () => {
    if (!cascading.state || !cascading.city) {
      setGeoNotice('Please select a State and City / District.');
      return;
    }
    if (cascading.pincode && pinError) {
      setGeoNotice(pinError);
      return;
    }
    const fallback = getCityCoordinates(cascading.city, cascading.state);
    setSelectedLocation({
      state: cascading.state,
      city: cascading.city,
      pincode: cascading.pincode || undefined,
      area: cascading.area,
      lat: cascading.lat ?? fallback.lat,
      lng: cascading.lng ?? fallback.lng,
    });
    setCityModalOpen(false);
    pushToast(
      'success',
      `Location set to ${cascading.city}, ${cascading.state}${cascading.pincode ? ` (${cascading.pincode})` : ''}`
    );
  };

  const handleUseCurrentLocation = () => {
    setGeoNotice('');
    if (!('geolocation' in navigator)) {
      setGeoNotice('Geolocation is not supported here. Please select your State & City below.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const result = await reverseGeocodeCoordinates(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
        setCascading({
          state: result.state,
          city: result.city,
          pincode: result.pincode,
          area: result.area,
          lat: result.lat,
          lng: result.lng,
        });
        pushToast('info', `Detected ${result.city}, ${result.state}`);
      },
      (err) => {
        setLocating(false);
        setGeoNotice(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. You can choose any State & City manually below.'
            : 'Unable to fetch GPS location right now. Please select your State & City manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setCityModalOpen(false);
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="city-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Select your service location
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Available across all 28 States and 8 Union Territories of India
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCityModalOpen(false)}
            aria-label="Close location selector"
            className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Detect Current Location Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Detect via GPS or choose State &rarr; City &rarr; Pincode
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Providers and nearest distances update automatically based on your chosen location.
              </p>
            </div>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-blue-50 dark:hover:bg-slate-800 shrink-0"
            >
              {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
              <span>{locating ? 'Detecting...' : 'Use my current location'}</span>
            </button>
          </div>

          {/* Reusable Cascading Location Selector */}
          <LocationSelector
            required
            pincodeRequired={false}
            pincodeLabel="Pincode (Optional)"
            value={cascading}
            onChange={setCascading}
            onPincodeValidityChange={(valid, msg) => setPinError(valid ? undefined : msg)}
            errors={{ pincode: pinError }}
          />

          {geoNotice && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{geoNotice}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleApplyCascading}
              disabled={!cascading.state || !cascading.city}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>
                Apply {cascading.city || 'Location'}
                {cascading.pincode ? ` (${cascading.pincode})` : ''}
              </span>
            </button>
          </div>

          {/* Popular Metro Quick Picks */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Popular Cities
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {popularCities.map((city) => {
                const active = selectedCity.toLowerCase() === city.name.toLowerCase();
                return (
                  <button
                    key={city.name}
                    type="button"
                    onClick={() => handleApplyQuickCity(city.name, city.state, city.lat, city.lng)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-600 dark:hover:border-blue-500'
                    }`}
                  >
                    <span className="truncate">{city.name}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
