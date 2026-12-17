import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileBadge2,
  IndianRupee,
  KeyRound,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Plus,
  Radio,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { LocationSelector } from '../components/LocationSelector';
import { useApp } from '../context/AppContext';
import {
  getCitiesByState,
  getCityCoordinates,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import { CITY_AREAS, WORKING_DAYS } from '../data/seedCatalog';
import type {
  BookingStage,
  BookingStatus,
  CertificateType,
  GroupBooking,
  PassportVisibilitySettings,
  QuoteRequest,
} from '../types';
import { isValidIndianPincode } from '../utils/location';
import { isValidServiceOtpFormat } from '../utils/validation';

type ProviderTab =
  | 'requests'
  | 'quotes'
  | 'groups'
  | 'passport'
  | 'services'
  | 'schedule'
  | 'earnings'
  | 'reviews'
  | 'profile';

export function ProviderDashboard() {
  const {
    user,
    providerProfile,
    bookings,
    reviews,
    categories,
    liveEmergencyAlerts,
    toggleEmergencyAvailability,
    authorizedFetch,
    refreshData,
    updateBookingStatus,
    updateBookingStage,
    completeBookingWithOtp,
    shareBookingLocation,
    stopBookingLocation,
    updateOwnProviderProfile,
    providerAddService,
    providerUpdateService,
    providerDeleteService,
    providerUpdateSchedule,
    uploadMediaFile,
    logout,
    navigate,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<ProviderTab>('requests');

  // Emergency, Quotes, Group Bookings & Skill Passport state
  const [togglingEmergency, setTogglingEmergency] = useState(false);
  const [acceptingEmergencyId, setAcceptingEmergencyId] = useState<string | null>(null);
  const [quoteRequests, setQuoteRequests] = useState<QuoteRequest[]>([]);
  const [quoteDrafts, setQuoteDrafts] = useState<
    Record<string, { price: string; estimatedTime: string; message: string; proposedTimeSlot: string }>
  >({});
  const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);
  const [groupBookings, setGroupBookings] = useState<GroupBooking[]>([]);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  // Skill Passport cert upload & visibility state
  const [certName, setCertName] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certYear, setCertYear] = useState(String(new Date().getFullYear()));
  const [certType, setCertType] = useState<CertificateType>('General');
  const [certNumber, setCertNumber] = useState('');
  const [certFileUrl, setCertFileUrl] = useState('');
  const [certFileMime, setCertFileMime] = useState('');
  const [uploadingCert, setUploadingCert] = useState(false);
  const [savingCert, setSavingCert] = useState(false);
  const [visibility, setVisibility] = useState<PassportVisibilitySettings>({
    showCompletedJobs: providerProfile?.passportVisibility?.showCompletedJobs ?? true,
    showRepeatCustomers: providerProfile?.passportVisibility?.showRepeatCustomers ?? true,
    showCategoryBreakdown: providerProfile?.passportVisibility?.showCategoryBreakdown ?? true,
    showResponseTime: providerProfile?.passportVisibility?.showResponseTime ?? true,
    showWorkGallery: providerProfile?.passportVisibility?.showWorkGallery ?? true,
    showCertificates: providerProfile?.passportVisibility?.showCertificates ?? true,
  });
  const [savingVisibility, setSavingVisibility] = useState(false);

  // Booking OTP & busy states
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [otpErrors, setOtpErrors] = useState<Record<string, string>>({});

  // Live GPS Sharing with Consent
  const [sharingBookingId, setSharingBookingId] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string>('');
  const [manualMapBookingId, setManualMapBookingId] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const activeShareBookingRef = useRef<string | null>(null);

  // Custom Service Form
  const [newSvcTitle, setNewSvcTitle] = useState('');
  const [newSvcCategory, setNewSvcCategory] = useState(categories[0]?.id || 'plumber');
  const [newSvcPrice, setNewSvcPrice] = useState('399');
  const [newSvcDuration, setNewSvcDuration] = useState('45');
  const [newSvcDesc, setNewSvcDesc] = useState('');
  const [newSvcImg, setNewSvcImg] = useState('');
  const [addingSvc, setAddingSvc] = useState(false);

  // Schedule state
  const [schedDays, setSchedDays] = useState<string[]>(
    providerProfile?.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  );
  const [schedHours, setSchedHours] = useState(
    providerProfile?.workingHours || '09:00 AM - 07:00 PM'
  );
  const [schedAvailability, setSchedAvailability] = useState<'Today' | 'Tomorrow'>(
    providerProfile?.availability || 'Today'
  );
  const [holidays, setHolidays] = useState<string[]>(providerProfile?.holidays || []);
  const [holidayInput, setHolidayInput] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Profile & Photos state
  const initCity = normalizeIndianCityName(providerProfile?.cities?.[0] || 'Delhi', providerProfile?.state);
  const initState = normalizeIndianStateName(providerProfile?.state || getStateForCity(initCity));
  const initCoords = getCityCoordinates(initCity, initState);

  const [skills, setSkills] = useState(providerProfile?.skills || '');
  const [bio, setBio] = useState(providerProfile?.bio || '');
  const [pricePerVisit, setPricePerVisit] = useState(
    String(providerProfile?.pricePerVisit || 299)
  );
  const [proState, setProState] = useState<string>(initState);
  const [proPrimaryCity, setProPrimaryCity] = useState<string>(initCity);
  const [proPincode, setProPincode] = useState<string>(providerProfile?.servicePincodes?.[0] || '');
  const [proLat, setProLat] = useState<number>(providerProfile?.lat ?? initCoords.lat);
  const [proLng, setProLng] = useState<number>(providerProfile?.lng ?? initCoords.lng);
  const [selectedCities, setSelectedCities] = useState<string[]>(
    providerProfile?.cities || [initCity]
  );
  const [selectedAreas, setSelectedAreas] = useState<string[]>(
    providerProfile?.areas || [CITY_AREAS[0]]
  );
  const [servicePincodes, setServicePincodes] = useState<string[]>(
    providerProfile?.servicePincodes || []
  );
  const [servicePinInput, setServicePinInput] = useState('');
  const [selectedCats, setSelectedCats] = useState<string[]>(
    providerProfile?.categories || ['plumber']
  );
  const [photoUrl, setPhotoUrl] = useState(providerProfile?.photoUrl || '');
  const [workGallery, setWorkGallery] = useState<string[]>(providerProfile?.workGallery || []);
  const [savingProfile, setSavingProfile] = useState(false);

  const citiesForProState = useMemo(
    () => getCitiesByState(proState || 'Delhi (NCT)'),
    [proState]
  );

  useEffect(() => {
    if (!providerProfile) return;
    const c0 = normalizeIndianCityName(providerProfile.cities?.[0] || 'Delhi', providerProfile.state);
    const st0 = normalizeIndianStateName(providerProfile.state || getStateForCity(c0));
    const coords = getCityCoordinates(c0, st0);
    setSkills(providerProfile.skills || '');
    setBio(providerProfile.bio || '');
    setPricePerVisit(String(providerProfile.pricePerVisit || 299));
    setSchedHours(providerProfile.workingHours || '09:00 AM - 07:00 PM');
    setSchedDays(providerProfile.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    setSchedAvailability(providerProfile.availability || 'Today');
    setHolidays(providerProfile.holidays || []);
    setSelectedAreas(providerProfile.areas || [CITY_AREAS[0]]);
    setSelectedCities(providerProfile.cities || [c0]);
    setServicePincodes(providerProfile.servicePincodes || []);
    setProState(st0);
    setProPrimaryCity(c0);
    setProPincode(providerProfile.servicePincodes?.[0] || '');
    setProLat(typeof providerProfile.lat === 'number' ? providerProfile.lat : coords.lat);
    setProLng(typeof providerProfile.lng === 'number' ? providerProfile.lng : coords.lng);
    setSelectedCats(providerProfile.categories || ['plumber']);
    setPhotoUrl(providerProfile.photoUrl || '');
    setWorkGallery(providerProfile.workGallery || []);
    if (providerProfile.passportVisibility) {
      setVisibility(providerProfile.passportVisibility);
    }
  }, [providerProfile]);

  const loadProviderExtras = useCallback(async () => {
    if (!user || user.role !== 'provider') return;
    try {
      const [qRes, gRes] = await Promise.all([
        authorizedFetch('/api/quotes'),
        fetch('/api/group-bookings'),
      ]);
      if (qRes.ok) {
        const qJson = await qRes.json();
        if (Array.isArray(qJson.requests)) setQuoteRequests(qJson.requests);
      }
      if (gRes.ok) {
        const gJson = await gRes.json();
        if (Array.isArray(gJson.groupBookings)) setGroupBookings(gJson.groupBookings);
      }
    } catch {
      // non-fatal
    }
  }, [authorizedFetch, user]);

  useEffect(() => {
    void loadProviderExtras();
    const timer = window.setInterval(() => void loadProviderExtras(), 12000);
    return () => window.clearInterval(timer);
  }, [loadProviderExtras]);

  const stopGpsSharing = async (bookingId?: string) => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    const targetId = bookingId || activeShareBookingRef.current;
    activeShareBookingRef.current = null;
    setSharingBookingId(null);
    if (targetId) {
      try {
        await stopBookingLocation(targetId);
      } catch {
        // non-fatal
      }
    }
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  // Automatically stop GPS sharing once the shared booking completes or is cancelled
  useEffect(() => {
    if (!sharingBookingId) return;
    const sharedBk = bookings.find((b) => b.id === sharingBookingId);
    if (!sharedBk || sharedBk.status !== 'Accepted') {
      void stopGpsSharing(sharingBookingId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, sharingBookingId]);

  if (!user || user.role !== 'provider') {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Service Provider Portal
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in with your Service Provider account to manage booking requests, services, schedule, and earnings.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const completedBookings = bookings.filter((b) => b.status === 'Completed');
  const totalEarnings = completedBookings.reduce((sum, b) => sum + b.price, 0);
  const pendingPayouts = bookings
    .filter((b) => b.status === 'Accepted' || b.status === 'Pending')
    .reduce((sum, b) => sum + b.price, 0);
  const pendingCount = bookings.filter((b) => b.status === 'Pending').length;
  const activeCount = bookings.filter((b) => b.status === 'Accepted').length;
  const myReviews = reviews.filter((r) => r.providerId === user.uid);
  const customServices = providerProfile?.customServices || [];

  const handleStatusChange = async (bookingId: string, nextStatus: BookingStatus) => {
    setBusyBookingId(bookingId);
    try {
      await updateBookingStatus(bookingId, nextStatus);
      pushToast('success', `Booking marked ${nextStatus}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleStageUpdate = async (bookingId: string, stage: BookingStage) => {
    setBusyBookingId(bookingId);
    try {
      await updateBookingStage(bookingId, stage);
      pushToast('info', `Booking updated to "${stage}".`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Stage update failed');
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleCompleteWithOtp = async (e: FormEvent, bookingId: string) => {
    e.preventDefault();
    const enteredOtp = (otpInputs[bookingId] || '').trim();
    if (!isValidServiceOtpFormat(enteredOtp)) {
      const msg = 'Enter the 4-digit Completion OTP provided by the customer.';
      setOtpErrors((prev) => ({ ...prev, [bookingId]: msg }));
      pushToast('error', msg);
      return;
    }
    setBusyBookingId(bookingId);
    setOtpErrors((prev) => ({ ...prev, [bookingId]: '' }));
    try {
      await completeBookingWithOtp(bookingId, enteredOtp);
      setOtpInputs((prev) => ({ ...prev, [bookingId]: '' }));
      pushToast('success', 'Customer OTP verified! Service completed and earnings credited.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OTP verification failed';
      setOtpErrors((prev) => ({ ...prev, [bookingId]: msg }));
      pushToast('error', msg);
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleAddService = async (e: FormEvent) => {
    e.preventDefault();
    if (newSvcTitle.trim().length < 2) {
      pushToast('error', 'Enter a valid service name.');
      return;
    }
    setAddingSvc(true);
    try {
      await providerAddService({
        categoryId: newSvcCategory,
        title: newSvcTitle.trim(),
        description: newSvcDesc.trim() || newSvcTitle.trim(),
        price: Number(newSvcPrice) || 299,
        durationMins: Number(newSvcDuration) || 45,
        imageUrl: newSvcImg || undefined,
      });
      setNewSvcTitle('');
      setNewSvcDesc('');
      setNewSvcImg('');
      pushToast('success', 'Service saved to your offerings.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not add service');
    } finally {
      setAddingSvc(false);
    }
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      await providerUpdateSchedule({
        workingDays: schedDays,
        workingHours: schedHours,
        holidays,
        availability: schedAvailability,
      });
      pushToast('success', 'Schedule and holidays updated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not save schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleStartGpsSharing = async (bookingId: string) => {
    setGpsNotice('');
    if (!('geolocation' in navigator)) {
      setGpsNotice('GPS tracking is unavailable in this browser. You can pin your current location manually below.');
      setManualMapBookingId(bookingId);
      return;
    }
    if (sharingBookingId && sharingBookingId !== bookingId) {
      await stopGpsSharing(sharingBookingId);
    }
    activeShareBookingRef.current = bookingId;
    setSharingBookingId(bookingId);
    pushToast('info', 'Live GPS location sharing started for this active booking.');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void shareBookingLocation(bookingId, pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setGpsNotice(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission denied. Grant browser location permission or pin your position manually on the map.'
            : 'Unable to acquire live GPS signal. Pin your position manually on the map.'
        );
        setManualMapBookingId(bookingId);
        void stopGpsSharing(bookingId);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const mergedCities = Array.from(new Set([proPrimaryCity, ...selectedCities].filter(Boolean)));
      await updateOwnProviderProfile({
        skills,
        bio: bio || skills,
        pricePerVisit: Number(pricePerVisit) || 299,
        state: proState,
        cities: mergedCities,
        areas: selectedAreas,
        servicePincodes: Array.from(
          new Set(
            [isValidIndianPincode(proPincode) ? proPincode.trim() : '', ...servicePincodes].filter(Boolean)
          )
        ),
        lat: proLat,
        lng: proLng,
        categories: selectedCats,
        photoUrl,
        workGallery,
      });
      pushToast('success', 'Provider profile & locations updated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to update provider profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadImage = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'svc' | 'profile' | 'gallery'
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      if (target === 'gallery') {
        const remaining = Math.max(0, 6 - workGallery.length);
        const uploaded = await Promise.all(
          files.slice(0, remaining).map((f) => uploadMediaFile(f, 'public'))
        );
        setWorkGallery((prev) =>
          [...prev, ...uploaded.map((u) => u.url || u.dataUrl || '').filter(Boolean)].slice(0, 6)
        );
      } else {
        const res = await uploadMediaFile(files[0], 'public');
        const url = res.url || res.dataUrl || '';
        if (target === 'svc') setNewSvcImg(url);
        else setPhotoUrl(url);
      }
      pushToast('success', 'Photo uploaded.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Upload failed');
    }
  };

  const toggleArr = (arr: string[], setter: (v: string[]) => void, val: string) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const handleAcceptEmergency = async (emergencyId: string) => {
    setAcceptingEmergencyId(emergencyId);
    try {
      const resp = await authorizedFetch(`/api/emergency/${encodeURIComponent(emergencyId)}/accept`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not accept emergency request');
      pushToast('success', 'Emergency request locked and assigned to you!');
      await refreshData();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to accept emergency');
    } finally {
      setAcceptingEmergencyId(null);
    }
  };

  const handleSubmitQuoteBid = async (qr: QuoteRequest) => {
    const draft = quoteDrafts[qr.id] || {
      price: String(providerProfile?.pricePerVisit || 399),
      estimatedTime: '45-60 mins',
      message: '',
      proposedTimeSlot: qr.preferredTimeSlot,
    };
    setBusyQuoteId(qr.id);
    try {
      const resp = await authorizedFetch(`/api/quotes/${encodeURIComponent(qr.id)}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: Number(draft.price),
          estimatedTime: draft.estimatedTime,
          message: draft.message,
          proposedTimeSlot: draft.proposedTimeSlot,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not submit quote');
      pushToast('success', `Quote sent for ${qr.requestCode}!`);
      await loadProviderExtras();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to send quote');
    } finally {
      setBusyQuoteId(null);
    }
  };

  const handleRespondCounter = async (qrId: string, quoteId: string, decision: 'accept' | 'reject') => {
    setBusyQuoteId(quoteId);
    try {
      const resp = await authorizedFetch(
        `/api/quotes/${encodeURIComponent(qrId)}/respond-counter/${encodeURIComponent(quoteId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        }
      );
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Failed to respond to counter-offer');
      pushToast('success', decision === 'accept' ? 'Counter-offer accepted!' : 'Kept your original quote.');
      await loadProviderExtras();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusyQuoteId(null);
    }
  };

  const handleAcceptGroupBooking = async (groupId: string) => {
    setBusyGroupId(groupId);
    try {
      const resp = await authorizedFetch(`/api/group-bookings/${encodeURIComponent(groupId)}/accept`, {
        method: 'POST',
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not accept group booking');
      pushToast('success', `Accepted group booking! Created ${json.bookingsCreated || 1} customer bookings.`);
      await Promise.all([loadProviderExtras(), refreshData()]);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to accept group booking');
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleUploadCertificateFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCert(true);
    try {
      const res = await uploadMediaFile(file, 'certificate');
      setCertFileUrl(res.url || res.dataUrl || '');
      setCertFileMime(file.type || 'application/pdf');
      pushToast('success', 'Certificate document uploaded.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Certificate upload failed');
    } finally {
      setUploadingCert(false);
    }
  };

  const handleAddCertificate = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCert(true);
    try {
      const resp = await authorizedFetch('/api/provider/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: certName,
          issuer: certIssuer,
          year: Number(certYear) || new Date().getFullYear(),
          certificateType: certType,
          certificateNumber: certNumber || undefined,
          fileUrl: certFileUrl,
          fileMimeType: certFileMime,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not save certificate');
      setCertName('');
      setCertIssuer('');
      setCertNumber('');
      setCertFileUrl('');
      pushToast('success', 'Certificate added as Self-declared and queued for Admin review.');
      await refreshData();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to add certificate');
    } finally {
      setSavingCert(false);
    }
  };

  const handleDeleteCertificate = async (certId: string) => {
    try {
      const resp = await authorizedFetch(`/api/provider/certificates/${encodeURIComponent(certId)}`, {
        method: 'DELETE',
      });
      if (!resp.ok) throw new Error('Could not remove certificate');
      pushToast('info', 'Certificate removed.');
      await refreshData();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleToggleVisibility = async (key: keyof PassportVisibilitySettings) => {
    const next = { ...visibility, [key]: !visibility[key] };
    setVisibility(next);
    setSavingVisibility(true);
    try {
      const resp = await authorizedFetch('/api/provider/passport-settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!resp.ok) throw new Error('Could not save visibility settings');
      pushToast('success', 'Public Skill Passport visibility updated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to update');
    } finally {
      setSavingVisibility(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Service Provider Workspace {providerProfile?.businessType ? `· ${providerProfile.businessType}` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
            {user.fullName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-xs font-semibold text-red-800 dark:text-red-200 inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={togglingEmergency}
              checked={Boolean(providerProfile?.availableForEmergency)}
              onChange={async (e) => {
                setTogglingEmergency(true);
                try {
                  await toggleEmergencyAvailability(e.target.checked);
                  pushToast(
                    'success',
                    e.target.checked
                      ? 'You are now live for instant Emergency alerts!'
                      : 'Emergency availability paused.'
                  );
                } catch (err) {
                  pushToast('error', err instanceof Error ? err.message : 'Failed to toggle emergency status');
                } finally {
                  setTogglingEmergency(false);
                }
              }}
              className="w-4 h-4 accent-red-600"
            />
            <ShieldAlert className="w-4 h-4 text-red-600" aria-hidden="true" />
            <span>Available for emergencies</span>
          </label>
          <button
            type="button"
            onClick={() => navigate(`/provider/${encodeURIComponent(user.uid)}`)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs sm:text-sm font-semibold"
          >
            Public Passport
          </button>
          <button
            type="button"
            onClick={logout}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Approval Status Notice */}
      {providerProfile && providerProfile.status !== 'approved' && (
        <div
          role="status"
          className={`p-4 rounded-2xl border text-sm space-y-1 ${
            providerProfile.status === 'pending' || providerProfile.status === 'info_requested'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
          }`}
        >
          <p>
            Application Status: <strong className="uppercase">{providerProfile.status.replace('_', ' ')}</strong> —{' '}
            {providerProfile.status === 'pending'
              ? 'Your application is under review. You will be notified once it is approved.'
              : providerProfile.status === 'info_requested'
              ? 'Our onboarding team requested additional details before approval.'
              : 'Please review the note below or contact Service Company support.'}
          </p>
          {providerProfile.reviewComment && (
            <p className="text-xs font-medium">Admin Note: {providerProfile.reviewComment}</p>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">New Requests</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Accepted Jobs</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {activeCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Completed Earnings</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            ₹{totalEarnings}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Rating ({myReviews.length} reviews)</p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {(providerProfile?.ratingAvg || 0).toFixed(1)} ★
          </p>
        </div>
      </div>

      {/* Live Emergency Dispatch Alerts */}
      {liveEmergencyAlerts.filter((e) => e.status === 'searching').length > 0 && (
        <div
          role="alert"
          className="rounded-2xl bg-red-600 text-white p-4 sm:p-5 space-y-3 shadow-lg"
        >
          <div className="flex items-center gap-2 font-display font-bold text-base">
            <ShieldAlert className="w-5 h-5 animate-pulse shrink-0" aria-hidden="true" />
            <span>URGENT EMERGENCY REQUEST NEAR YOU — FIRST TO ACCEPT GETS THE JOB</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {liveEmergencyAlerts
              .filter((e) => e.status === 'searching')
              .map((em) => (
                <div
                  key={em.id}
                  className="rounded-xl bg-red-950/50 border border-red-400/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-sm">
                      {em.problemType} ({em.emergencyCode})
                    </div>
                    <p className="text-red-100">
                      {em.address} · Radius: {em.currentRadiusKm} km · Surcharge +₹{em.surchargeInr}
                    </p>
                    {em.description && <p className="text-red-100/90">{em.description}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={acceptingEmergencyId === em.id}
                    onClick={() => void handleAcceptEmergency(em.id)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white text-red-700 hover:bg-red-50 text-xs font-extrabold shrink-0"
                  >
                    {acceptingEmergencyId === em.id ? 'Locking...' : 'Accept Emergency Now'}
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit">
        {(
          [
            { id: 'requests', label: `Bookings (${bookings.length})` },
            { id: 'quotes', label: `Quotes (${quoteRequests.filter((q) => q.status === 'open').length})` },
            { id: 'groups', label: `Group Bookings (${groupBookings.length})` },
            { id: 'passport', label: `Skill Passport (${providerProfile?.certificates?.length || 0})` },
            { id: 'services', label: `Services (${customServices.length})` },
            { id: 'schedule', label: 'Schedule' },
            { id: 'earnings', label: 'Earnings' },
            { id: 'reviews', label: `Reviews (${myReviews.length})` },
            { id: 'profile', label: 'Profile & Photos' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
              tab === item.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Booking Requests */}
      {tab === 'requests' && (
        bookings.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No booking requests assigned yet. Once approved, customers in your city can book you directly.
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((bk) => (
              <article
                key={bk.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {bk.bookingCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{bk.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{bk.timeSlot}</span>
                      {bk.liveStage && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-blue-700 dark:text-blue-400">
                            {bk.liveStage}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                      {bk.serviceTitle}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Customer: {bk.customerName} ({bk.customerPhone}) · {bk.address}
                    </p>
                    {bk.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Notes: {bk.notes}
                      </p>
                    )}
                    {Boolean(bk.emergencyId) && (
                      <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[11px] font-bold">
                        <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                        Emergency Dispatch
                      </span>
                    )}
                    {bk.estimateData && (
                      <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          Customer Fair Estimate: ₹{bk.estimateData.minPriceInr}–₹{bk.estimateData.maxPriceInr} ·{' '}
                          {bk.estimateData.probableProblem} ({bk.estimateData.estimatedTime})
                        </p>
                        {(bk.overchargeAlert || bk.price > bk.estimateData.maxPriceInr * 1.25) && (
                          <p
                            role="alert"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Overcharge Alert: Quoted price (₹{bk.price}) is above the estimated range.</span>
                          </p>
                        )}
                        {bk.estimatePhotos && bk.estimatePhotos.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {bk.estimatePhotos.map((imgUrl, idx) => (
                              <a key={`${imgUrl}-${idx}`} href={imgUrl} target="_blank" rel="noopener noreferrer">
                                <img
                                  src={imgUrl}
                                  alt={`Problem detail ${idx + 1}`}
                                  className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="text-left sm:text-right space-y-1">
                    <p className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                      ₹{bk.price}
                    </p>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {bk.status === 'Completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : bk.status === 'Cancelled' || bk.status === 'Rejected' ? (
                        <XCircle className="w-4 h-4 text-red-600" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600" />
                      )}
                      <span>{bk.status}</span>
                    </span>
                    <p
                      className={`text-xs font-medium ${
                        bk.paymentStatus === 'Paid'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {bk.paymentStatus || 'Pay on Visit'}
                      {bk.paymentRef ? ` · ${bk.paymentRef}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {bk.status === 'Pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyBookingId === bk.id}
                        onClick={() => handleStatusChange(bk.id, 'Accepted')}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {busyBookingId === bk.id ? 'Updating...' : 'Accept Request'}
                      </button>
                      <button
                        type="button"
                        disabled={busyBookingId === bk.id}
                        onClick={() => handleStatusChange(bk.id, 'Rejected')}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {bk.status === 'Accepted' && (
                    <div className="w-full space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {bk.liveStage !== 'On the Way' && bk.liveStage !== 'Service Started' && (
                          <button
                            type="button"
                            disabled={busyBookingId === bk.id}
                            onClick={() => void handleStageUpdate(bk.id, 'On the Way')}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-400 text-xs font-semibold"
                          >
                            Mark: On the Way
                          </button>
                        )}
                        {bk.liveStage !== 'Service Started' && (
                          <button
                            type="button"
                            disabled={busyBookingId === bk.id}
                            onClick={() => void handleStageUpdate(bk.id, 'Service Started')}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                          >
                            Mark: Service Started
                          </button>
                        )}
                      </div>

                      {/* Consent-based Live Location Sharing Control */}
                      {(bk.liveStage === 'On the Way' || bk.liveStage === 'Service Started' || bk.trackingActive) && (
                        <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <Radio
                                className={`w-4 h-4 mt-0.5 ${
                                  sharingBookingId === bk.id || bk.trackingActive
                                    ? 'text-emerald-600 animate-pulse'
                                    : 'text-blue-700 dark:text-blue-400'
                                }`}
                              />
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  Live Location Sharing (Customer Arrival Tracking)
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                  Shared only while this booking is active with your consent. Stops automatically on completion.
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {sharingBookingId === bk.id || bk.trackingActive ? (
                                <button
                                  type="button"
                                  onClick={() => void stopGpsSharing(bk.id)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                                >
                                  Stop Sharing GPS
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleStartGpsSharing(bk.id)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <Navigation className="w-3.5 h-3.5" />
                                  <span>Start Sharing Live Location</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setManualMapBookingId(manualMapBookingId === bk.id ? null : bk.id)
                                }
                                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <MapPin className="w-3.5 h-3.5" />
                                <span>{manualMapBookingId === bk.id ? 'Hide Map Pin' : 'Update Position on Map'}</span>
                              </button>
                            </div>
                          </div>

                          {typeof bk.providerLat === 'number' && typeof bk.providerLng === 'number' && (
                            <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                              Live pin active: {bk.providerLat.toFixed(5)}, {bk.providerLng.toFixed(5)}
                              {bk.etaMinutes ? ` · ETA ~${bk.etaMinutes} min` : ''}
                            </p>
                          )}

                          {gpsNotice && (
                            <p className="text-[11px] text-amber-800 dark:text-amber-300">
                              {gpsNotice}
                            </p>
                          )}

                          {manualMapBookingId === bk.id && (
                            <div className="pt-1">
                              <LocationMapPicker
                                lat={bk.providerLat ?? proLat}
                                lng={bk.providerLng ?? proLng}
                                city={bk.city || proPrimaryCity}
                                state={bk.state || proState}
                                showSearch={false}
                                heightClass="h-44"
                                onLocationPicked={(picked) => {
                                  void shareBookingLocation(bk.id, picked.lat, picked.lng);
                                  pushToast('success', 'Live arrival pin sent to customer map.');
                                }}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <form
                        onSubmit={(e) => handleCompleteWithOtp(e, bk.id)}
                        className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                          <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                          <span>Finish Service with Customer Completion OTP</span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={otpInputs[bk.id] || ''}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setOtpInputs((prev) => ({ ...prev, [bk.id]: digits }));
                              setOtpErrors((prev) => ({ ...prev, [bk.id]: '' }));
                            }}
                            placeholder="4-digit OTP"
                            className="sm:w-44 min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono tracking-widest"
                          />
                          <button
                            type="submit"
                            disabled={busyBookingId === bk.id}
                            className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                          >
                            Verify OTP &amp; Complete Service
                          </button>
                        </div>
                        {otpErrors[bk.id] && (
                          <p role="alert" className="text-xs text-red-600 font-medium">
                            {otpErrors[bk.id]}
                          </p>
                        )}
                      </form>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {/* TAB: QUOTES & COUNTER-OFFERS */}
      {tab === 'quotes' && (
        <div className="space-y-4">
          {quoteRequests.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No open quote requests in your categories right now.
            </div>
          ) : (
            quoteRequests.map((qr) => {
              const myQuote = qr.quotes.find((q) => q.providerId === user.uid);
              const draft = quoteDrafts[qr.id] || {
                price: String(qr.budgetInr || providerProfile?.pricePerVisit || 399),
                estimatedTime: '45-60 mins',
                message: '',
                proposedTimeSlot: qr.preferredTimeSlot,
              };
              const updateDraft = (patch: Partial<typeof draft>) =>
                setQuoteDrafts((prev) => ({ ...prev, [qr.id]: { ...draft, ...patch } }));

              return (
                <article
                  key={qr.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{qr.requestCode}</span>
                        <span>· {qr.categoryName}</span>
                        <span>· {qr.area}, {qr.city}</span>
                        <span className="uppercase font-semibold">{qr.status}</span>
                      </div>
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {qr.description}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Preferred: {qr.preferredDate} ({qr.preferredTimeSlot})
                        {qr.budgetInr ? ` · Customer Budget: ₹${qr.budgetInr}` : ''} · {qr.quotes.length}/5 quotes submitted
                      </p>
                    </div>
                  </div>

                  {myQuote ? (
                    <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          Your Quote: ₹{myQuote.price} ({myQuote.estimatedTime}) · Status: {myQuote.status}
                        </span>
                        {myQuote.overchargeAlert && (
                          <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-semibold">
                            Overcharge Warning vs Fair Estimate
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{myQuote.message}</p>

                      {myQuote.counterOfferUsed && myQuote.counterStatus === 'pending' && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2">
                          <p className="font-bold text-amber-900 dark:text-amber-200">
                            Customer Counter-Offer: ₹{myQuote.counterOfferPrice}
                            {myQuote.counterOfferNote ? ` — "${myQuote.counterOfferNote}"` : ''}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={busyQuoteId === myQuote.id}
                              onClick={() => void handleRespondCounter(qr.id, myQuote.id, 'accept')}
                              className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                              Accept ₹{myQuote.counterOfferPrice}
                            </button>
                            <button
                              type="button"
                              disabled={busyQuoteId === myQuote.id}
                              onClick={() => void handleRespondCounter(qr.id, myQuote.id, 'reject')}
                              className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                            >
                              Decline Counter
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : qr.status === 'open' && qr.quotes.length < 5 ? (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <p className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <MessageSquarePlus className="w-4 h-4 text-blue-700" aria-hidden="true" />
                        <span>Send Your Competitive Quote</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="number"
                          value={draft.price}
                          onChange={(e) => updateDraft({ price: e.target.value })}
                          placeholder="Price (₹)"
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={draft.estimatedTime}
                          onChange={(e) => updateDraft({ estimatedTime: e.target.value })}
                          placeholder="Est. duration (e.g. 45 mins)"
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <input
                          type="text"
                          value={draft.proposedTimeSlot}
                          onChange={(e) => updateDraft({ proposedTimeSlot: e.target.value })}
                          placeholder="Time slot"
                          className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={draft.message}
                        onChange={(e) => updateDraft({ message: e.target.value })}
                        placeholder="Describe scope, warranty, and what's included in your quote..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyQuoteId === qr.id}
                        onClick={() => void handleSubmitQuoteBid(qr)}
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                      >
                        {busyQuoteId === qr.id ? 'Submitting...' : 'Submit Quote'}
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB: GROUP BOOKINGS */}
      {tab === 'groups' && (
        <div className="space-y-4">
          {groupBookings.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No active group bookings available right now.
            </div>
          ) : (
            groupBookings.map((gb) => {
              const ready = gb.participants.length >= gb.minParticipants;
              return (
                <article
                  key={gb.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{gb.inviteCode}</span>
                      <span className="uppercase font-semibold text-slate-500">{gb.status.replace(/_/g, ' ')}</span>
                      <span>· {gb.area}, {gb.city}</span>
                    </div>
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-blue-700" aria-hidden="true" />
                      <span>{gb.title} — {gb.serviceTitle}</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {gb.participants.length} of {gb.minParticipants} minimum joined · Discount tier: {gb.appliedDiscountPercent}% off ₹{gb.basePrice} · Window: {gb.startDate} to {gb.endDate}
                    </p>
                  </div>

                  {gb.status !== 'confirmed' && gb.status !== 'cancelled' && gb.status !== 'expired' && ready ? (
                    <button
                      type="button"
                      disabled={busyGroupId === gb.id}
                      onClick={() => void handleAcceptGroupBooking(gb.id)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                    >
                      {busyGroupId === gb.id ? 'Creating Bookings...' : `Accept All (${gb.participants.length} Homes)`}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">
                      {gb.status === 'confirmed'
                        ? `Confirmed (${gb.acceptedProviderName})`
                        : `Waiting (${gb.minParticipants - gb.participants.length} more needed)`}
                    </span>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB: WORKER SKILL PASSPORT */}
      {tab === 'passport' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddCertificate}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <FileBadge2 className="w-5 h-5 text-blue-700" aria-hidden="true" />
              <span>Upload Skill Certificate</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload a PDF or image certificate. Newly uploaded certificates start as <strong>Self-declared</strong> until verified by a Service Company Admin.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={certName}
                onChange={(e) => setCertName(e.target.value)}
                placeholder="Certificate Name (e.g. NSDC Plumbing)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
              />
              <input
                type="text"
                required
                value={certIssuer}
                onChange={(e) => setCertIssuer(e.target.value)}
                placeholder="Issuer (e.g. NSDC / ITI Delhi)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
              />
              <select
                value={certType}
                onChange={(e) => setCertType(e.target.value as CertificateType)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
              >
                <option value="General">General Training Certificate</option>
                <option value="Skill India / NSDC / PMKVY">Skill India / NSDC / PMKVY</option>
              </select>
              <input
                type="number"
                value={certYear}
                onChange={(e) => setCertYear(e.target.value)}
                placeholder="Year"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono"
              />
              <input
                type="text"
                value={certNumber}
                onChange={(e) => setCertNumber(e.target.value)}
                placeholder="Optional Certificate Number"
                className="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono"
              />
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold">Upload Certificate (PDF / JPG / PNG / WebP)</label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleUploadCertificateFile(e)}
                  className="text-xs"
                />
                {uploadingCert && <p className="text-xs text-blue-600">Uploading document...</p>}
                {certFileUrl && <p className="text-xs text-emerald-700 font-semibold">File ready: {certFileUrl}</p>}
              </div>
            </div>
            <button
              type="submit"
              disabled={savingCert || uploadingCert || !certFileUrl}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              {savingCert ? 'Saving...' : 'Submit Certificate'}
            </button>
          </form>

          <div className="space-y-6">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-700" aria-hidden="true" />
                <span>Your Uploaded Certificates ({providerProfile?.certificates?.length || 0})</span>
              </h2>
              {(!providerProfile?.certificates || providerProfile.certificates.length === 0) ? (
                <p className="text-xs text-slate-500">No certificates uploaded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {providerProfile.certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {cert.name} ({cert.year})
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          {cert.issuer} · {cert.certificateType}
                          {cert.certificateNumber ? ` · #${cert.certificateNumber}` : ''}
                        </p>
                        <p className="font-semibold text-blue-700 dark:text-blue-300">
                          Status:{' '}
                          {cert.certificateType === 'Skill India / NSDC / PMKVY' &&
                          cert.verificationStatus === 'Verified by Admin'
                            ? 'Skill India certificate (verified by Service Company admin)'
                            : cert.verificationStatus}
                        </p>
                        {cert.fileUrl && (
                          <a
                            href={cert.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          >
                            <span>Open file</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCertificate(cert.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label={`Remove ${cert.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Public Skill Passport Visibility Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose which metrics appear on your public profile &amp; downloadable QR passport. Your private earnings are never shown publicly.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ['showCompletedJobs', 'Show total completed jobs'],
                    ['showRepeatCustomers', 'Show repeat customer count'],
                    ['showCategoryBreakdown', 'Show jobs by category'],
                    ['showResponseTime', 'Show average response time'],
                    ['showWorkGallery', 'Show work photo gallery'],
                    ['showCertificates', 'Show verified & self-declared certificates'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-2 cursor-pointer p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                    <input
                      type="checkbox"
                      disabled={savingVisibility}
                      checked={visibility[key]}
                      onChange={() => void handleToggleVisibility(key)}
                      className="w-4 h-4 accent-blue-700"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: My Services CRUD */}
      {tab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddService}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-700" />
              <span>Add Custom Service</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newSvcTitle}
                onChange={(e) => setNewSvcTitle(e.target.value)}
                placeholder="Service Name"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <select
                value={newSvcCategory}
                onChange={(e) => setNewSvcCategory(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameEn}</option>
                ))}
              </select>
              <input
                type="number"
                value={newSvcPrice}
                onChange={(e) => setNewSvcPrice(e.target.value)}
                placeholder="Price (₹)"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
              <input
                type="number"
                value={newSvcDuration}
                onChange={(e) => setNewSvcDuration(e.target.value)}
                placeholder="Duration (mins)"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
              <textarea
                rows={2}
                value={newSvcDesc}
                onChange={(e) => setNewSvcDesc(e.target.value)}
                placeholder="Service description..."
                className="sm:col-span-2 p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <div className="sm:col-span-2 flex items-center gap-3">
                {newSvcImg && (
                  <img src={newSvcImg} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadImage(e, 'svc')}
                  className="text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={addingSvc}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              {addingSvc ? 'Adding...' : 'Add Service'}
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Your Published Services ({customServices.length})
            </h2>
            {customServices.length === 0 ? (
              <p className="text-sm text-slate-500">
                No custom services added yet. Add services on the left to show custom packages on your profile.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customServices.map((cs) => (
                  <div key={cs.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white">
                        {cs.title}
                        <span className="ml-2 text-xs font-mono text-blue-700 dark:text-blue-400">
                          ₹{cs.price} · {cs.durationMins}m
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">{cs.description}</p>
                      <p className="text-[11px] font-semibold uppercase text-slate-400 mt-0.5">
                        {cs.approvalStatus || 'approved'} · {cs.active === false ? 'Paused' : 'Active'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void providerUpdateService(cs.id, { active: cs.active === false })
                        }
                        className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                      >
                        {cs.active === false ? 'Activate' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${cs.title}`}
                        onClick={() => void providerDeleteService(cs.id)}
                        className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: My Schedule */}
      {tab === 'schedule' && (
        <form
          onSubmit={handleSaveSchedule}
          className="max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
        >
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-700" />
            <span>Working Days, Hours &amp; Holidays</span>
          </h2>

          <div className="space-y-2">
            <span className="block text-xs font-semibold">Working Days</span>
            <div className="flex flex-wrap gap-2">
              {WORKING_DAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleArr(schedDays, setSchedDays, day)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border ${
                    schedDays.includes(day)
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="sched-hours" className="block text-xs font-semibold">
                Working Hours
              </label>
              <input
                id="sched-hours"
                type="text"
                value={schedHours}
                onChange={(e) => setSchedHours(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sched-avail" className="block text-xs font-semibold">
                Next Availability Badge
              </label>
              <select
                id="sched-avail"
                value={schedAvailability}
                onChange={(e) => setSchedAvailability(e.target.value as 'Today' | 'Tomorrow')}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="Today">Today</option>
                <option value="Tomorrow">Tomorrow</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold">Holidays / Unavailable Dates</span>
            <div className="flex gap-2">
              <input
                type="date"
                value={holidayInput}
                onChange={(e) => setHolidayInput(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  if (holidayInput && !holidays.includes(holidayInput)) {
                    setHolidays((prev) => [...prev, holidayInput]);
                    setHolidayInput('');
                  }
                }}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Mark Unavailable
              </button>
            </div>
            {holidays.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {holidays.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono"
                  >
                    {h}
                    <button
                      type="button"
                      onClick={() => setHolidays((prev) => prev.filter((x) => x !== h))}
                      className="text-red-600 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingSchedule}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
          >
            {savingSchedule ? 'Saving...' : 'Save Schedule'}
          </button>
        </form>
      )}

      {/* TAB 4: Earnings */}
      {tab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500">Completed Earnings</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1 tabular-nums">
                <IndianRupee className="w-5 h-5" /> {totalEarnings}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500">Pending Payouts (Scheduled/Active)</p>
              <p className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
                ₹{pendingPayouts}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <p className="text-xs text-slate-500">Completed Bookings</p>
              <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {completedBookings.length}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="p-4">Booking</th>
                  <th className="p-4">Service</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Payment</th>
                  <th className="p-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {completedBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      Completed jobs will appear in your earnings ledger here.
                    </td>
                  </tr>
                ) : (
                  completedBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="p-4 font-mono font-semibold">{b.bookingCode}</td>
                      <td className="p-4">{b.serviceTitle}</td>
                      <td className="p-4">{b.customerName}</td>
                      <td className="p-4 font-mono">{b.date}</td>
                      <td className="p-4 text-xs">{b.paymentStatus || 'Settled'}</td>
                      <td className="p-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        ₹{b.price}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: My Reviews */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          {myReviews.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              No customer reviews yet.
            </div>
          ) : (
            myReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
                <p className="text-xs font-semibold text-slate-500">{rev.customerName}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 6: Profile & Photos */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
        >
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
              {photoUrl ? (
                <img src={photoUrl} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <Upload className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Profile Photo</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleUploadImage(e, 'profile')}
                className="text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold">Service Categories</span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleArr(selectedCats, setSelectedCats, cat.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border ${
                    selectedCats.includes(cat.id)
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {cat.nameEn}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <LocationSelector
              value={{
                state: proState,
                city: proPrimaryCity,
                pincode: proPincode,
                lat: proLat,
                lng: proLng,
              }}
              onChange={(next) => {
                setProState(next.state);
                setProPrimaryCity(next.city);
                setProPincode(next.pincode);
                if (typeof next.lat === 'number') setProLat(next.lat);
                if (typeof next.lng === 'number') setProLng(next.lng);
                if (next.city && !selectedCities.includes(next.city)) {
                  setSelectedCities((prev) => [next.city, ...prev]);
                }
              }}
            />

            <div className="space-y-2">
              <span className="block text-xs font-semibold">
                Cities Served in {proState}
              </span>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                {citiesForProState.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => toggleArr(selectedCities, setSelectedCities, c.name)}
                    className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium border ${
                      selectedCities.includes(c.name)
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold">Service Pincodes</span>
              <div className="flex flex-wrap gap-2">
                {servicePincodes.map((pin) => (
                  <span
                    key={pin}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-mono"
                  >
                    {pin}
                    <button
                      type="button"
                      onClick={() =>
                        setServicePincodes((prev) => prev.filter((p) => p !== pin))
                      }
                      className="text-red-500 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 max-w-sm">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={servicePinInput}
                  onChange={(e) =>
                    setServicePinInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="Add 6-digit pincode"
                  className="flex-1 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = servicePinInput.trim();
                    if (!isValidIndianPincode(clean)) {
                      pushToast('error', 'Enter a valid 6-digit Indian pincode.');
                      return;
                    }
                    if (!servicePincodes.includes(clean)) {
                      setServicePincodes((prev) => [...prev, clean]);
                    }
                    setServicePinInput('');
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-950/60">
              <p className="text-xs font-semibold mb-2">Base Location on Map</p>
              <LocationMapPicker
                lat={proLat}
                lng={proLng}
                city={proPrimaryCity}
                state={proState}
                heightClass="h-44"
                onLocationPicked={(picked) => {
                  setProLat(picked.lat);
                  setProLng(picked.lng);
                  if (picked.state) setProState(normalizeIndianStateName(picked.state));
                  if (picked.city) setProPrimaryCity(normalizeIndianCityName(picked.city, picked.state));
                  if (picked.pincode) setProPincode(picked.pincode);
                }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pro-bio" className="block text-xs font-semibold">
              Business Bio
            </label>
            <textarea
              id="pro-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pro-skills" className="block text-xs font-semibold">
              Skills &amp; Equipment Summary
            </label>
            <textarea
              id="pro-skills"
              rows={2}
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="space-y-1.5 max-w-xs">
            <label htmlFor="pro-price" className="block text-xs font-semibold">
              Starting Visit Price (₹)
            </label>
            <input
              id="pro-price"
              type="number"
              value={pricePerVisit}
              onChange={(e) => setPricePerVisit(e.target.value)}
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold">Work Gallery ({workGallery.length} / 6)</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={workGallery.length >= 6}
              onChange={(e) => void handleUploadImage(e, 'gallery')}
              className="text-xs"
            />
            {workGallery.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                {workGallery.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative aspect-square rounded-lg overflow-hidden">
                    <img src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setWorkGallery((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/80 text-white text-xs"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
          >
            {savingProfile ? 'Saving...' : 'Save Profile & Photos'}
          </button>
        </form>
      )}
    </div>
  );
}
