import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Flame,
  KeyRound,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Radio,
  ShieldAlert,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { LiveTrackingMap } from '../components/LiveTrackingMap';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { useApp } from '../context/AppContext';
import type { EmergencyProblemOption, EmergencyRequest, EmergencySettings } from '../types';

const PROBLEM_CARDS: Array<{
  id: EmergencyProblemOption;
  label: string;
  sub: string;
  icon: typeof Droplets;
}> = [
  { id: 'Pipe Leak', label: 'Pipe Leak', sub: 'Burst pipe, flooding, main valve', icon: Droplets },
  { id: 'Power Cut or Short Circuit', label: 'Power Cut or Short Circuit', sub: 'MCB trip, sparking, blackouts', icon: Zap },
  { id: 'Gas or Water Heater Problem', label: 'Gas or Water Heater Problem', sub: 'Geyser leak or burner fault', icon: Flame },
  { id: 'Lock or Door Problem', label: 'Lock or Door Problem', sub: 'Stuck door, broken latch, lockout', icon: KeyRound },
  { id: 'Fan or AC Failure', label: 'Fan or AC Failure', sub: 'No cooling, water drip, fan spark', icon: Wind },
  { id: 'Other', label: 'Other', sub: 'Any urgent home repair need', icon: Wrench },
];

export function EmergencyPage() {
  const { user, route, selectedLocation, authorizedFetch, bookings, pushToast, navigate } = useApp();
  const queryProblem = new URLSearchParams(route.split('?')[1] || '').get('type') as EmergencyProblemOption | null;

  const [settings, setSettings] = useState<EmergencySettings>({
    enabled: true,
    surchargeInr: 199,
    widenIntervalSeconds: 120,
  });
  const [problemType, setProblemType] = useState<EmergencyProblemOption>(
    queryProblem && PROBLEM_CARDS.some((c) => c.id === queryProblem) ? queryProblem : 'Pipe Leak'
  );
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState(
    user ? `${user.houseNo || ''} ${user.area || ''}, ${user.city || selectedLocation.city}`.trim() : ''
  );
  const [lat, setLat] = useState<number | undefined>(user?.lat ?? selectedLocation.lat);
  const [lng, setLng] = useState<number | undefined>(user?.lng ?? selectedLocation.lng);
  const [city, setCity] = useState(user?.city || selectedLocation.city);
  const [state, setState] = useState(user?.state || selectedLocation.state);
  const [pincode, setPincode] = useState(user?.pincode || selectedLocation.pincode || '');

  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const loadEmergencyState = useCallback(async () => {
    try {
      const [setResp, actResp] = await Promise.all([
        fetch('/api/emergency/settings'),
        user ? authorizedFetch('/api/emergency/active') : Promise.resolve(null),
      ]);
      if (setResp.ok) {
        const j = await setResp.json();
        if (j?.settings) setSettings(j.settings);
      }
      if (actResp && actResp.ok) {
        const a = await actResp.json();
        if (Array.isArray(a.emergencies)) setEmergencies(a.emergencies);
      }
    } finally {
      setLoading(false);
    }
  }, [authorizedFetch, user]);

  useEffect(() => {
    void loadEmergencyState();
    const timer = window.setInterval(() => {
      void loadEmergencyState();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadEmergencyState]);

  const activeEmergency = emergencies.find((e) => e.status === 'searching' || e.status === 'accepted');
  const linkedBooking = activeEmergency?.bookingId
    ? bookings.find((b) => b.id === activeEmergency.bookingId)
    : undefined;

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      pushToast('error', 'Geolocation is not supported in this browser. Pick your pin on the map below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        pushToast('success', 'Current GPS coordinates captured. Confirm your street/flat address below.');
      },
      () => {
        pushToast('error', 'Location permission denied. Pin your doorstep on the map manually.');
      }
    );
  };

  const handleCreateEmergency = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings.enabled) {
      pushToast('error', 'Emergency dispatch is temporarily paused.');
      return;
    }
    if (address.trim().length < 5) {
      pushToast('error', 'Please confirm your full emergency address.');
      return;
    }
    setSubmitting(true);
    try {
      const resp = await authorizedFetch('/api/emergency/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemType,
          description: description.trim() || `Urgent ${problemType} support needed`,
          address: address.trim(),
          city,
          state,
          pincode,
          lat,
          lng,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not dispatch emergency alert');
      pushToast('success', `SOS ${json.emergency.emergencyCode} broadcasted to nearby pros (${json.emergency.currentRadiusKm} km)!`);
      await loadEmergencyState();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Emergency submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWiden = async (id: string) => {
    setActionBusy(true);
    try {
      const resp = await authorizedFetch(`/api/emergency/${encodeURIComponent(id)}/widen`, { method: 'POST' });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not widen radius');
      pushToast('info', `Search radius expanded to ${json.emergency.currentRadiusKm} km.`);
      await loadEmergencyState();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to widen search');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async (id: string) => {
    setActionBusy(true);
    try {
      const resp = await authorizedFetch(`/api/emergency/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
      if (!resp.ok) throw new Error('Cancel failed');
      pushToast('info', 'Emergency request cancelled.');
      await loadEmergencyState();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 flex items-center justify-center gap-2 text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-red-600" />
        <span>Loading Emergency Dispatch...</span>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="rounded-2xl bg-red-600 text-white p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-red-700/80 text-xs font-semibold uppercase tracking-wide">
            <ShieldAlert className="w-4 h-4" />
            Priority Rapid Dispatch
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Emergency Home Help
          </h1>
          <p className="text-sm text-red-100">
            First nearest verified technician to accept gets locked onto your job with live GPS ETA and OTP security.
          </p>
        </div>
        <div className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-right shrink-0">
          <div className="text-xs text-red-100">Emergency Surcharge</div>
          <div className="font-mono text-2xl font-bold">
            {settings.surchargeInr > 0 ? `+₹${settings.surchargeInr}` : '₹0 (Waived)'}
          </div>
        </div>
      </div>

      {activeEmergency ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 shadow-lg p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300">
                {activeEmergency.emergencyCode}
              </span>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-2">
                {activeEmergency.problemType}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{activeEmergency.address}</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Current Stage</div>
              <div className="text-sm font-bold text-red-600 dark:text-red-400">
                {activeEmergency.status === 'searching'
                  ? `Searching within ${activeEmergency.currentRadiusKm} km`
                  : linkedBooking?.liveStage === 'On the Way'
                  ? 'On the way'
                  : 'Provider accepted'}
              </div>
            </div>
          </div>

          {/* 3-Step Live Progress */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Searching', active: true },
              { label: 'Provider accepted', active: activeEmergency.status === 'accepted' },
              {
                label: 'On the way',
                active: activeEmergency.status === 'accepted' && (linkedBooking?.liveStage === 'On the Way' || Boolean(linkedBooking)),
              },
            ].map((st, idx) => (
              <div
                key={st.label}
                className={`p-3 rounded-xl border text-center text-xs font-semibold ${
                  st.active
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                {idx + 1}. {st.label}
              </div>
            ))}
          </div>

          {activeEmergency.status === 'searching' ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <Radio className="w-5 h-5 text-red-600 animate-spin shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Alerted {activeEmergency.alertedProviderUids.length} nearby verified professional(s) within {activeEmergency.currentRadiusKm} km
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Search automatically widens (5 km → 10 km → 20 km) every {settings.widenIntervalSeconds} seconds if unaccepted.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeEmergency.currentRadiusKm < 20 && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleWiden(activeEmergency.id)}
                    className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    Widen Search to {activeEmergency.currentRadiusKm < 10 ? 10 : 20} km Now
                  </button>
                )}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => void handleCancel(activeEmergency.id)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Cancel Request
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Assigned Emergency Technician
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {activeEmergency.acceptedProviderName}
                  </div>
                  {activeEmergency.acceptedProviderPhone && (
                    <a
                      href={`tel:${activeEmergency.acceptedProviderPhone}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-400"
                    >
                      <Phone className="w-4 h-4" />
                      {activeEmergency.acceptedProviderPhone}
                    </a>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    ETA: <strong>~{linkedBooking?.etaMinutes || 15} mins</strong> · Distance:{' '}
                    <strong>{linkedBooking?.distanceKm ?? 2.5} km</strong>
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold uppercase text-blue-700 dark:text-blue-400">
                      Completion Security OTP
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      Share this 4-digit PIN with {activeEmergency.acceptedProviderName} only after work is completed.
                    </p>
                  </div>
                  <div className="font-mono text-2xl font-extrabold px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300">
                    {linkedBooking?.completionOtp || activeEmergency.completionOtp}
                  </div>
                </div>
              </div>

              <LiveTrackingMap
                customerLat={activeEmergency.lat}
                customerLng={activeEmergency.lng}
                providerLat={linkedBooking?.providerLat ?? activeEmergency.lat + 0.014}
                providerLng={linkedBooking?.providerLng ?? activeEmergency.lng + 0.014}
                providerName={activeEmergency.acceptedProviderName || 'Assigned Pro'}
                customerAddress={activeEmergency.address}
                trackingActive={true}
                updatedAt={linkedBooking?.providerLocationUpdatedAt || activeEmergency.updatedAt}
                distanceKm={linkedBooking?.distanceKm}
                etaMinutes={linkedBooking?.etaMinutes}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate('/my-bookings')}
                  className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
                >
                  Open in My Bookings
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleCreateEmergency} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-6 shadow-xs">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-3">
              1. Select Your Emergency
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PROBLEM_CARDS.map((card) => {
                const Icon = card.icon;
                const active = problemType === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setProblemType(card.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                      active
                        ? 'border-red-600 bg-red-50 dark:bg-red-950/30 ring-2 ring-red-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-red-300'
                    }`}
                  >
                    <div className={`p-2 rounded-lg shrink-0 ${active ? 'bg-red-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{card.label}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{card.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="emg-desc" className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                2. Quick Details (Optional)
              </label>
              <VoiceInputButton
                compact
                buttonLabel="Speak issue"
                onConfirm={(p) => setDescription((prev) => (prev ? `${prev} ${p.transcript}` : p.transcript))}
              />
            </div>
            <input
              id="emg-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Main kitchen pipe valve is spraying water."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-5 h-5 text-red-600" />
                3. Confirm GPS Location & Address
              </h2>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                Use Current GPS
              </button>
            </div>

            <LocationMapPicker
              lat={lat}
              lng={lng}
              city={city}
              state={state}
              onLocationPicked={(loc) => {
                setLat(loc.lat);
                setLng(loc.lng);
                if (loc.city) setCity(loc.city);
                if (loc.state) setState(loc.state);
                if (loc.pincode) setPincode(loc.pincode);
                if (loc.displayName) setAddress(loc.displayName);
              }}
              heightClass="h-52"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Confirmed Flat / House / Street Address *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat No, Floor, Landmark, Area"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-900 dark:text-red-200">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>
                Priority emergency dispatch includes a <strong>₹{settings.surchargeInr}</strong> emergency surcharge on top of the standard visit fee.
              </span>
            </div>
            <button
              type="submit"
              disabled={submitting || !settings.enabled}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shrink-0 shadow-sm"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
              <span>{submitting ? 'Alerting Nearby Pros...' : 'Confirm & Alert Nearest Pros'}</span>
            </button>
          </div>
        </form>
      )}

      {/* History */}
      {emergencies.filter((e) => e.status === 'completed' || e.status === 'cancelled').length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Recent Emergency History
          </h3>
          <div className="space-y-2">
            {emergencies
              .filter((e) => e.status === 'completed' || e.status === 'cancelled')
              .map((emg) => (
                <div key={emg.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200 mr-2">{emg.emergencyCode}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{emg.problemType}</span>
                    <span className="text-slate-500 ml-2">· {emg.address}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-lg font-semibold ${emg.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                    {emg.status}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
