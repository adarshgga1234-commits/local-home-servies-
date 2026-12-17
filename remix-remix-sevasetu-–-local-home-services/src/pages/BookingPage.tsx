import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calculator,
  Calendar,
  CheckCircle2,
  CreditCard,
  Home,
  KeyRound,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Wallet,
} from 'lucide-react';
import { AddressForm, type AddressFormValues } from '../components/AddressForm';
import { PaymentModal, type PaymentSuccessResult } from '../components/PaymentModal';
import { PriceEstimatorModal } from '../components/PriceEstimatorModal';
import { VoiceInputButton } from '../components/VoiceInputButton';
import { useApp } from '../context/AppContext';
import {
  getCityCoordinates,
  getDefaultSamplePincodeForCity,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import { CITY_AREAS, TIME_SLOTS, resolveCategorySlug } from '../data/seedCatalog';
import type { AddressType, Booking, NotificationDispatchRecord, PriceEstimateResult, SavedAddress } from '../types';
import { formatSavedAddressLine, validateAddressFields } from '../utils/location';
import {
  getLocalDateString,
  normalizeIndianPhone,
  validateBookingStep,
} from '../utils/validation';

type StepNumber = 1 | 2 | 3 | 4 | 5;
type PaymentChoiceMode = 'cod' | 'upi' | 'card' | 'wallet';

const BOOKING_STEPS = [
  { step: 1 as const, label: 'Service & Package' },
  { step: 2 as const, label: 'Date & Time Slot' },
  { step: 3 as const, label: 'Address & Contact' },
  { step: 4 as const, label: 'Payment Method' },
  { step: 5 as const, label: 'Confirmation' },
];

export function BookingPage({ presetProviderId }: { presetProviderId?: string }) {
  const {
    route,
    user,
    selectedCity,
    selectedLocation,
    categories,
    services,
    providers,
    loading,
    createBooking,
    addSavedAddress,
    navigate,
    openAuthModal,
    pushToast,
  } = useApp();

  const errorRef = useRef<HTMLDivElement | null>(null);

  const [step, setStep] = useState<StepNumber>(1);
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingCategory, setBookingCategory] = useState('all');

  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedProviderId, setSelectedProviderId] = useState(presetProviderId || '');

  const minDate = getLocalDateString();
  const defaultTomorrow = getLocalDateString(new Date(Date.now() + 24 * 60 * 60 * 1000));

  const [date, setDate] = useState(defaultTomorrow);
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[1]);
  const [slotAvailability, setSlotAvailability] = useState<
    Array<{ slot: string; available: boolean }>
  >(TIME_SLOTS.map((slot) => ({ slot, available: true })));
  const [isHoliday, setIsHoliday] = useState(false);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const initialCity = normalizeIndianCityName(selectedLocation.city || selectedCity || user?.city || 'Delhi', selectedLocation.state);
  const initialState = normalizeIndianStateName(selectedLocation.state || user?.state || getStateForCity(initialCity));
  const initialCoords = getCityCoordinates(initialCity, initialState);

  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [useCustomAddress, setUseCustomAddress] = useState<boolean>(true);
  const [addressDraft, setAddressDraft] = useState<AddressFormValues>({
    label: 'Home',
    customLabel: '',
    fullName: user?.fullName || '',
    phone: normalizeIndianPhone(user?.phone || ''),
    houseNo: user?.houseNo || '',
    buildingName: user?.buildingName || '',
    street: user?.street || '',
    area: user?.area || CITY_AREAS[0],
    landmark: user?.landmark || '',
    state: initialState,
    city: initialCity,
    pincode: selectedLocation.pincode || user?.pincode || getDefaultSamplePincodeForCity(initialCity),
    lat: selectedLocation.lat ?? user?.lat ?? initialCoords.lat,
    lng: selectedLocation.lng ?? user?.lng ?? initialCoords.lng,
    isDefault: false,
    instructions: '',
  });
  const [addressFormErrors, setAddressFormErrors] = useState<Record<string, string>>({});

  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [stateName, setStateName] = useState(initialState);
  const [city, setCity] = useState(initialCity);
  const [pincode, setPincode] = useState(
    selectedLocation.pincode || user?.pincode || getDefaultSamplePincodeForCity(initialCity)
  );
  const [area, setArea] = useState(user?.area || CITY_AREAS[0]);
  const [address, setAddress] = useState(user?.houseNo || '');
  const [buildingName, setBuildingName] = useState(user?.buildingName || '');
  const [street, setStreet] = useState(user?.street || '');
  const [landmark, setLandmark] = useState(user?.landmark || '');
  const [addressType, setAddressType] = useState<AddressType>('Home');
  const [customerLat, setCustomerLat] = useState<number>(selectedLocation.lat ?? initialCoords.lat);
  const [customerLng, setCustomerLng] = useState<number>(selectedLocation.lng ?? initialCoords.lng);
  const [notes, setNotes] = useState('');
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [attachedEstimate, setAttachedEstimate] = useState<PriceEstimateResult | null>(null);
  const [attachedEstimatePhotos, setAttachedEstimatePhotos] = useState<string[]>([]);

  const [paymentChoice, setPaymentChoice] = useState<PaymentChoiceMode>('cod');
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmed, setConfirmed] = useState<{
    booking: Booking;
    notification?: NotificationDispatchRecord;
  } | null>(null);

  const applySavedAddress = (addr: SavedAddress) => {
    setSelectedAddressId(addr.id);
    setUseCustomAddress(false);
    setCustomerName(addr.fullName);
    setCustomerPhone(addr.phone);
    setStateName(normalizeIndianStateName(addr.state));
    setCity(normalizeIndianCityName(addr.city, addr.state));
    setPincode(addr.pincode);
    setArea(addr.area);
    setAddress(addr.houseNo);
    setBuildingName(addr.buildingName || '');
    setStreet(addr.street || '');
    setLandmark(addr.landmark || '');
    setAddressType(addr.label || 'Home');
    setCustomerLat(addr.lat ?? getCityCoordinates(addr.city, addr.state).lat);
    setCustomerLng(addr.lng ?? getCityCoordinates(addr.city, addr.state).lng);
    if (addr.instructions) setNotes(addr.instructions);
  };

  useEffect(() => {
    if (selectedCity && useCustomAddress && !selectedAddressId) {
      const nextCity = normalizeIndianCityName(selectedLocation.city || selectedCity, selectedLocation.state);
      const nextState = normalizeIndianStateName(selectedLocation.state || getStateForCity(nextCity));
      const coords = getCityCoordinates(nextCity, nextState);
      setCity(nextCity);
      setStateName(nextState);
      if (selectedLocation.pincode) setPincode(selectedLocation.pincode);
      setCustomerLat(selectedLocation.lat ?? coords.lat);
      setCustomerLng(selectedLocation.lng ?? coords.lng);
    }
  }, [selectedCity, selectedLocation, useCustomAddress, selectedAddressId]);

  useEffect(() => {
    if (!user) return;
    const saved = user.savedAddresses || [];
    if (saved.length > 0 && !selectedAddressId) {
      const def = saved.find((a) => a.isDefault) || saved[0];
      applySavedAddress(def);
    } else if (saved.length === 0) {
      setUseCustomAddress(true);
      setCustomerName((prev) => prev || user.fullName || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      setArea((prev) => prev || user.area || CITY_AREAS[0]);
      setAddress((prev) => prev || user.houseNo || '');
      setAddressDraft((prev) => ({
        ...prev,
        fullName: prev.fullName || user.fullName || '',
        phone: prev.phone || normalizeIndianPhone(user.phone || ''),
        houseNo: prev.houseNo || user.houseNo || '',
        buildingName: prev.buildingName || user.buildingName || '',
        street: prev.street || user.street || '',
        area: prev.area || user.area || CITY_AREAS[0],
        landmark: prev.landmark || user.landmark || '',
        state: prev.state || normalizeIndianStateName(user.state || getStateForCity(user.city || 'Delhi')),
        city: prev.city || normalizeIndianCityName(user.city || 'Delhi', user.state),
        pincode: prev.pincode || user.pincode || getDefaultSamplePincodeForCity(user.city || 'Delhi'),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    const params = new URLSearchParams(route.split('?')[1] || '');
    const paramServiceId = params.get('serviceId') || '';
    const paramCustomServiceId = params.get('customServiceId') || '';
    const paramProviderId = presetProviderId || params.get('providerId') || '';
    const rawCat = params.get('categoryId') || params.get('category') || '';
    const paramCategoryId = rawCat ? resolveCategorySlug(rawCat) : '';
    const paramPackageId = params.get('packageId') || '';
    const paramDate = params.get('date');
    const paramSlot = params.get('slot');
    const paramQ = params.get('q');

    if (paramDate) setDate(paramDate);
    if (paramSlot && TIME_SLOTS.includes(paramSlot)) setTimeSlot(paramSlot);
    if (paramQ) setNotes((prev) => prev || paramQ);

    if (params.get('estimate') === '1') {
      try {
        const rawEst = window.sessionStorage.getItem('sc_pending_estimate');
        if (rawEst) {
          const parsedEst = JSON.parse(rawEst) as { estimate: PriceEstimateResult; photos: string[] };
          if (parsedEst?.estimate) {
            setAttachedEstimate(parsedEst.estimate);
            setAttachedEstimatePhotos(parsedEst.photos || []);
            if (parsedEst.estimate.description) {
              setNotes((prev) => prev || parsedEst.estimate.description || '');
            }
          }
          window.sessionStorage.removeItem('sc_pending_estimate');
        }
      } catch {
        // ignore storage errors
      }
    }

    if (paramCategoryId) {
      setBookingCategory(paramCategoryId);
    }

    if (paramProviderId) {
      const targetPro = providers.find((p) => p.uid === paramProviderId);
      if (targetPro) {
        setSelectedProviderId(targetPro.uid);
        if (paramCustomServiceId && targetPro.customServices) {
          const cs = targetPro.customServices.find((x) => x.id === paramCustomServiceId);
          if (cs) {
            setSelectedServiceId(`custom:${cs.id}`);
            setBookingCategory(resolveCategorySlug(cs.categoryId));
            return;
          }
        }
        if (!paramServiceId) {
          const matchingService = services.find((s) =>
            paramCategoryId
              ? resolveCategorySlug(s.categoryId) === paramCategoryId
              : targetPro.categories.some(
                  (c) => resolveCategorySlug(c) === resolveCategorySlug(s.categoryId)
                )
          );
          if (matchingService) {
            setSelectedServiceId(matchingService.id);
            setBookingCategory(matchingService.categoryId);
          }
        }
      }
    }

    if (paramServiceId) {
      const targetSvc = services.find((s) => s.id === paramServiceId);
      if (targetSvc) {
        setSelectedServiceId(targetSvc.id);
        setBookingCategory(targetSvc.categoryId);
        if (paramPackageId && targetSvc.packages?.some((pk) => pk.id === paramPackageId)) {
          setSelectedPackageId(paramPackageId);
        }
        if (!paramProviderId) {
          const pro = providers.find((p) =>
            p.categories.some(
              (c) => resolveCategorySlug(c) === resolveCategorySlug(targetSvc.categoryId)
            )
          );
          if (pro) setSelectedProviderId(pro.uid);
        }
      }
    } else if (!paramProviderId && services.length > 0 && !selectedServiceId) {
      const fallbackSvc = paramCategoryId
        ? services.find((s) => resolveCategorySlug(s.categoryId) === paramCategoryId) || services[0]
        : services[0];
      if (fallbackSvc) setSelectedServiceId(fallbackSvc.id);
    }
  }, [route, presetProviderId, services, providers]);

  const activeProviderForCustom = useMemo(
    () => providers.find((p) => p.uid === selectedProviderId) || null,
    [providers, selectedProviderId]
  );

  // Merge catalog services + selected provider's approved custom services
  const combinedServices = useMemo(() => {
    const base = services.filter((s) => s.active);
    const customList = (activeProviderForCustom?.customServices || [])
      .filter((cs) => cs.active !== false && cs.approvalStatus !== 'pending' && cs.approvalStatus !== 'rejected')
      .map((cs) => ({
        id: `custom:${cs.id}`,
        categoryId: resolveCategorySlug(cs.categoryId),
        titleEn: `${cs.title} (Pro Package)`,
        titleHi: cs.title,
        descriptionEn: cs.description,
        descriptionHi: cs.description,
        price: cs.price,
        durationMins: cs.durationMins,
        active: true,
        packages: [
          {
            id: `custom-pkg-${cs.id}`,
            name: cs.title,
            price: cs.price,
            durationMins: cs.durationMins,
            summary: cs.description,
          },
        ],
      }));
    return [...customList, ...base];
  }, [services, activeProviderForCustom]);

  const filteredServices = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return combinedServices.filter((s) => {
      if (
        bookingCategory !== 'all' &&
        resolveCategorySlug(s.categoryId) !== resolveCategorySlug(bookingCategory)
      ) {
        return false;
      }
      if (q) {
        const hay = `${s.titleEn} ${s.titleHi} ${s.descriptionEn} ${s.categoryId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [combinedServices, bookingCategory, bookingSearch]);

  const selectedService = useMemo(
    () =>
      filteredServices.find((s) => s.id === selectedServiceId) ||
      combinedServices.find((s) => s.id === selectedServiceId) ||
      filteredServices[0] ||
      combinedServices[0],
    [filteredServices, combinedServices, selectedServiceId]
  );

  useEffect(() => {
    if (
      filteredServices.length > 0 &&
      !filteredServices.some((s) => s.id === selectedServiceId)
    ) {
      setSelectedServiceId(filteredServices[0].id);
    }
  }, [filteredServices, selectedServiceId]);

  const availablePackages = useMemo(() => {
    if (!selectedService) return [];
    if (selectedService.packages && selectedService.packages.length > 0) {
      return selectedService.packages;
    }
    return [
      {
        id: `${selectedService.id}-std`,
        name: 'Standard Service',
        price: selectedService.price,
        durationMins: selectedService.durationMins,
        summary: selectedService.descriptionEn,
      },
    ];
  }, [selectedService]);

  const selectedPackage = useMemo(
    () =>
      availablePackages.find((pk) => pk.id === selectedPackageId) ||
      availablePackages[0] ||
      null,
    [availablePackages, selectedPackageId]
  );

  useEffect(() => {
    if (
      availablePackages.length > 0 &&
      !availablePackages.some((pk) => pk.id === selectedPackageId)
    ) {
      setSelectedPackageId(availablePackages[0].id);
    }
  }, [availablePackages, selectedPackageId]);

  const eligibleProviders = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    let base = providers;
    if (selectedService) {
      const catSlug = resolveCategorySlug(selectedService.categoryId);
      const byCat = providers.filter((p) =>
        p.categories.some((c) => resolveCategorySlug(c) === catSlug)
      );
      if (byCat.length > 0) base = byCat;
    }
    if (q) {
      const byQuery = base.filter((p) =>
        `${p.fullName} ${p.skills} ${p.areas.join(' ')} ${p.categories.join(' ')}`
          .toLowerCase()
          .includes(q)
      );
      if (byQuery.length > 0) base = byQuery;
    }
    return base;
  }, [providers, selectedService, bookingSearch]);

  const selectedProvider = useMemo(
    () =>
      eligibleProviders.find((p) => p.uid === selectedProviderId) ||
      providers.find((p) => p.uid === selectedProviderId) ||
      eligibleProviders[0] ||
      providers[0],
    [eligibleProviders, providers, selectedProviderId]
  );

  useEffect(() => {
    if (
      eligibleProviders.length > 0 &&
      !eligibleProviders.some((p) => p.uid === selectedProviderId)
    ) {
      setSelectedProviderId(eligibleProviders[0].uid);
    }
  }, [eligibleProviders, selectedProviderId]);

  // Fetch available slots whenever provider or date changes
  useEffect(() => {
    if (!selectedProvider?.uid || !date) return;
    let cancelled = false;
    setLoadingSlots(true);
    fetch(
      `/api/store/slots?providerId=${encodeURIComponent(
        selectedProvider.uid
      )}&date=${encodeURIComponent(date)}`
    )
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((json) => {
        if (cancelled || !json || !Array.isArray(json.slots)) return;
        setSlotAvailability(json.slots);
        setIsHoliday(Boolean(json.isHoliday));
        const firstOpen = json.slots.find((s: { slot: string; available: boolean }) => s.available);
        const currentStillOpen = json.slots.find(
          (s: { slot: string; available: boolean }) => s.slot === timeSlot && s.available
        );
        if (!currentStillOpen && firstOpen) {
          setTimeSlot(firstOpen.slot);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsHoliday(false);
          setSlotAvailability(TIME_SLOTS.map((slot) => ({ slot, available: true })));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProvider?.uid, date]);

  const totalAmount =
    selectedPackage?.price || selectedService?.price || selectedProvider?.pricePerVisit || 299;

  const showValidationError = (msg: string) => {
    setError(msg);
    pushToast('error', msg);
    window.setTimeout(() => {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleNextStep = () => {
    setError('');
    if (step === 1) {
      const msg = validateBookingStep(1, {
        serviceId: selectedService?.id,
        providerId: selectedProvider?.uid,
      });
      if (msg) {
        showValidationError(msg);
        return;
      }
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (step === 2) {
      if (isHoliday) {
        showValidationError(
          'The selected professional has marked this date as a holiday. Please choose another date.'
        );
        return;
      }
      const slotInfo = slotAvailability.find((s) => s.slot === timeSlot);
      if (slotInfo && !slotInfo.available) {
        showValidationError('Selected time slot is no longer available. Pick another open slot.');
        return;
      }
      const msg = validateBookingStep(2, { date, timeSlot });
      if (msg) {
        showValidationError(msg);
        return;
      }
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (step === 3) {
      if (useCustomAddress) {
        const mergedErrors = {
          ...validateAddressFields(addressDraft),
          ...addressFormErrors,
        };
        const firstErr = Object.values(mergedErrors).find(Boolean);
        if (firstErr) {
          showValidationError(firstErr);
          return;
        }
        setCustomerName(addressDraft.fullName);
        setCustomerPhone(addressDraft.phone);
        setStateName(addressDraft.state);
        setCity(addressDraft.city);
        setPincode(addressDraft.pincode);
        setArea(addressDraft.area);
        setAddress(addressDraft.houseNo);
        setBuildingName(addressDraft.buildingName);
        setStreet(addressDraft.street);
        setLandmark(addressDraft.landmark);
        setAddressType(addressDraft.label);
        setCustomerLat(addressDraft.lat);
        setCustomerLng(addressDraft.lng);
        setNotes(addressDraft.instructions);
      } else {
        const msg = validateBookingStep(3, {
          customerName,
          customerPhone,
          city,
          address,
        });
        if (msg) {
          showValidationError(msg);
          return;
        }
      }
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const finalizeBooking = async (payment?: PaymentSuccessResult) => {
    if (!selectedProvider || !selectedService) {
      showValidationError('Select a service and a verified professional.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const effectiveName = (useCustomAddress ? addressDraft.fullName : customerName).trim();
      const effectivePhone = normalizeIndianPhone(useCustomAddress ? addressDraft.phone : customerPhone);
      const effectiveState = (useCustomAddress ? addressDraft.state : stateName).trim();
      const effectiveCity = (useCustomAddress ? addressDraft.city : city).trim();
      const effectivePin = (useCustomAddress ? addressDraft.pincode : pincode).trim();
      const effectiveArea = (useCustomAddress ? addressDraft.area : area).trim();
      const effectiveHouse = (useCustomAddress ? addressDraft.houseNo : address).trim();
      const effectiveBldg = (useCustomAddress ? addressDraft.buildingName : buildingName).trim();
      const effectiveStreet = (useCustomAddress ? addressDraft.street : street).trim();
      const effectiveLandmark = (useCustomAddress ? addressDraft.landmark : landmark).trim();
      const effectiveType = useCustomAddress ? addressDraft.label : addressType;
      const effectiveNotes = (useCustomAddress ? addressDraft.instructions : notes).trim();
      const effectiveLat = useCustomAddress ? addressDraft.lat : customerLat;
      const effectiveLng = useCustomAddress ? addressDraft.lng : customerLng;

      if (useCustomAddress && addressDraft.isDefault && user) {
        try {
          await addSavedAddress({
            ...addressDraft,
            fullName: effectiveName,
            phone: effectivePhone,
            isDefault: false,
          });
        } catch {
          // Non-fatal if address save fails
        }
      }

      const fullAddress =
        formatSavedAddressLine({
          houseNo: effectiveHouse,
          buildingName: effectiveBldg,
          street: effectiveStreet,
          area: effectiveArea,
          landmark: effectiveLandmark,
          city: effectiveCity,
          state: effectiveState,
          pincode: effectivePin,
        }) || `${effectiveHouse}, ${effectiveArea}, ${effectiveCity}`;

      const result = await createBooking({
        providerId: selectedProvider.uid,
        serviceId: selectedService.id,
        serviceTitle: selectedService.titleEn.replace(' (Pro Package)', ''),
        packageName: selectedPackage?.name,
        categoryId: selectedService.categoryId,
        price: totalAmount,
        date,
        timeSlot,
        state: effectiveState,
        city: effectiveCity,
        pincode: effectivePin,
        address: fullAddress,
        area: `${effectiveArea}, ${effectiveCity}`,
        buildingName: effectiveBldg,
        street: effectiveStreet,
        landmark: effectiveLandmark,
        addressType: effectiveType,
        instructions: effectiveNotes,
        customerLat: effectiveLat,
        customerLng: effectiveLng,
        notes: effectiveNotes,
        customerName: effectiveName,
        customerPhone: effectivePhone,
        paymentMethod: payment ? payment.paymentMethod : 'pay_after_service',
        paymentStatus: payment ? 'Paid' : 'Pay on Visit',
        paymentRef: payment?.paymentRef,
        paidAt: payment?.paidAt,
        estimateData: attachedEstimate || undefined,
        estimatePhotos: attachedEstimatePhotos.length > 0 ? attachedEstimatePhotos : undefined,
        societyId: user?.societyId,
      });
      setShowPaymentModal(false);
      setConfirmed(result);
      setStep(5);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      pushToast(
        'success',
        payment
          ? `Payment verified & Booking ${result.booking.bookingCode} confirmed!`
          : `Booking ${result.booking.bookingCode} confirmed!`
      );
    } catch (err) {
      setShowPaymentModal(false);
      showValidationError(
        err instanceof Error ? err.message : 'Booking could not be completed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStep4 = async () => {
    setError('');
    if (!user) {
      pushToast('info', 'Please sign in or sign up to confirm your booking.');
      openAuthModal('login');
      return;
    }
    const msg = validateBookingStep(4, { paymentChoice });
    if (msg) {
      showValidationError(msg);
      return;
    }
    if (paymentChoice !== 'cod') {
      setShowPaymentModal(true);
      return;
    }
    await finalizeBooking();
  };

  const activeProgressIndex = step;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-6">
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Book Your Home Service
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Step {step} of 5 · Fast, transparent booking in {city}
          </p>
        </div>

        <nav
          aria-label="Booking progress"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"
        >
          <ol className="grid grid-cols-5 gap-2">
            {BOOKING_STEPS.map((item) => {
              const isCompleted = activeProgressIndex > item.step || (step === 5 && item.step === 5);
              const isCurrent = activeProgressIndex === item.step;
              return (
                <li key={item.step} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-blue-700 text-white ring-4 ring-blue-100 dark:ring-blue-950'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : item.step}
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                      isCurrent || isCompleted
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {error && (
        <div
          ref={errorRef}
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {step === 5 && confirmed ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                Booking Confirmed
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Booking ID:{' '}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {confirmed.booking.bookingCode}
                </span>{' '}
                · Timeline Stage:{' '}
                <span className="font-semibold text-blue-700 dark:text-blue-400">
                  {confirmed.booking.liveStage || 'Booking Confirmed'}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-y border-slate-200 dark:border-slate-800 py-5">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Service &amp; Package</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {confirmed.booking.serviceTitle}
                {confirmed.booking.packageName ? ` · ${confirmed.booking.packageName}` : ''}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Verified Professional</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {confirmed.booking.providerName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                +91 {confirmed.booking.providerPhone}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled Date &amp; Slot</p>
              <p className="font-mono font-semibold text-slate-900 dark:text-white">
                {confirmed.booking.date} · {confirmed.booking.timeSlot}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Service Address</p>
              <p className="text-slate-900 dark:text-white">{confirmed.booking.address}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Amount &amp; Payment</p>
              <p className="font-mono font-bold text-slate-900 dark:text-white">
                ₹{confirmed.booking.price}{' '}
                <span
                  className={`ml-1 text-xs font-sans font-semibold ${
                    confirmed.booking.paymentStatus === 'Paid'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  · {confirmed.booking.paymentStatus}
                </span>
              </p>
              {confirmed.booking.paymentRef && (
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  Ref: {confirmed.booking.paymentRef}
                </p>
              )}
            </div>
          </div>

          {confirmed.booking.completionOtp && (
            <div className="p-4 sm:p-5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <KeyRound
                  className="w-6 h-6 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-blue-950 dark:text-blue-200">
                    Service Completion OTP
                  </p>
                  <p className="text-xs text-blue-900 dark:text-blue-300 mt-1">
                    Share this OTP with the professional only after the service is completed.
                  </p>
                </div>
              </div>
              <div
                data-testid="confirmed-completion-otp"
                className="px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 font-mono text-2xl font-extrabold tracking-widest text-blue-800 dark:text-blue-300 text-center shrink-0"
              >
                {confirmed.booking.completionOtp}
              </div>
            </div>
          )}

          {confirmed.notification && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                <span>Booking Alerts Dispatched</span>
              </h3>
              <div className="space-y-2">
                {confirmed.notification.channels.map((ch, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span className="capitalize">
                        {ch.recipientRole} ({ch.phone})
                      </span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400">
                        {ch.delivered ? `Delivered (${ch.channel})` : 'Logged in Dispatch'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{ch.messagePreview}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/my-bookings')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              View in My Bookings
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Browse Categories
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            {step === 1 && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Step 1: Select Service, Package &amp; Professional
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pick your exact service tier, speak your request, get a fair estimate, or invite competing quotes.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEstimatorOpen(true)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      Get a price estimate
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/quotes?category=${encodeURIComponent(
                            bookingCategory !== 'all' ? bookingCategory : selectedService?.categoryId || 'plumber'
                          )}`
                        )
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Get Quotes
                    </button>
                  </div>
                </div>

                {attachedEstimate && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-emerald-800 dark:text-emerald-300">
                        Attached Fair Estimate: ₹{attachedEstimate.minPriceInr} – ₹{attachedEstimate.maxPriceInr}
                      </span>
                      <p className="text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {attachedEstimate.probableProblem} ({attachedEstimatePhotos.length} photos attached)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedEstimate(null);
                        setAttachedEstimatePhotos([]);
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="relative sm:col-span-2 flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={bookingSearch}
                        onChange={(e) => setBookingSearch(e.target.value)}
                        placeholder="Filter services or professionals..."
                        className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                    <VoiceInputButton
                      compact
                      buttonLabel="Voice booking pre-fill"
                      onConfirm={(p) => {
                        setBookingSearch('');
                        if (p.categoryId) setBookingCategory(p.categoryId);
                        if (p.date) setDate(p.date);
                        if (p.timeSlot) setTimeSlot(p.timeSlot);
                        setNotes(p.transcript);
                        pushToast('success', 'Voice booking details pre-filled!');
                      }}
                    />
                  </div>
                  <select
                    value={bookingCategory}
                    onChange={(e) => setBookingCategory(e.target.value)}
                    aria-label="Filter by category"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="all">All Categories</option>
                    {categories
                      .filter((c) => c.active)
                      .map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.nameEn}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="book-service"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Service *
                  </label>
                  <select
                    id="book-service"
                    value={selectedService?.id || ''}
                    onChange={(e) => {
                      const nextSvcId = e.target.value;
                      setSelectedServiceId(nextSvcId);
                      const svc = combinedServices.find((s) => s.id === nextSvcId);
                      if (svc && !presetProviderId) {
                        const pro = providers.find((p) =>
                          p.categories.some(
                            (c) => resolveCategorySlug(c) === resolveCategorySlug(svc.categoryId)
                          )
                        );
                        if (pro) setSelectedProviderId(pro.uid);
                      }
                    }}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    {(filteredServices.length > 0 ? filteredServices : combinedServices).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.titleEn} — From ₹{s.price}
                      </option>
                    ))}
                  </select>
                </div>

                {availablePackages.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Choose Package *
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {availablePackages.map((pkg) => {
                        const active = selectedPackage?.id === pkg.id;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => setSelectedPackageId(pkg.id)}
                            className={`p-3.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-blue-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                {pkg.name}
                              </span>
                              <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400">
                                ₹{pkg.price}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                              {pkg.summary}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1.5">
                              {pkg.durationMins} mins
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor="book-provider"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Verified Professional * ({eligibleProviders.length} matched)
                  </label>
                  <select
                    id="book-provider"
                    value={selectedProvider?.uid || ''}
                    onChange={(e) => setSelectedProviderId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    {eligibleProviders.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        {p.fullName} ({p.ratingAvg.toFixed(1)} ★ · {p.experienceYears} yrs · Available {p.availability || 'Today'})
                      </option>
                    ))}
                  </select>

                  {selectedProvider && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center gap-3.5">
                      <img
                        src={selectedProvider.photoUrl}
                        alt={selectedProvider.fullName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {selectedProvider.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span>{selectedProvider.ratingAvg.toFixed(1)}</span>
                          <span>·</span>
                          <span>{(selectedProvider.languages || ['English', 'Hindi']).join(', ')}</span>
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Step 2: Select Date &amp; Available Time Slot
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Showing open arrival slots for {selectedProvider?.fullName}. Already booked or holiday dates are disabled automatically.
                  </p>
                </div>

                <div className="space-y-1.5 max-w-xs">
                  <label
                    htmlFor="book-date"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Service Date *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="book-date"
                      type="date"
                      min={minDate}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                    />
                  </div>
                </div>

                {isHoliday ? (
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
                    {selectedProvider?.fullName} is unavailable on {date}. Please choose another date.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Available Time Slots * {loadingSlots ? '(Checking...)' : ''}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {slotAvailability.map(({ slot, available }) => {
                        const active = timeSlot === slot && available;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={!available}
                            onClick={() => setTimeSlot(slot)}
                            className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between text-xs sm:text-sm font-medium transition-colors ${
                              !available
                                ? 'bg-slate-100 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed line-through'
                                : active
                                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 font-semibold ring-2 ring-blue-600/20'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <span className="font-mono">{slot}</span>
                            <span
                              className={`text-[11px] font-semibold ${
                                available ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                              }`}
                            >
                              {available ? 'Available' : 'Booked'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Step 3: Service Address &amp; Map Pin
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose a saved address or enter a new doorstep address with pincode &amp; map coordinates.
                  </p>
                </div>

                {user?.savedAddresses && user.savedAddresses.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Your Saved Addresses
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setUseCustomAddress((prev) => !prev);
                          if (useCustomAddress && user.savedAddresses?.[0]) {
                            applySavedAddress(user.savedAddresses[0]);
                          } else {
                            setSelectedAddressId('');
                          }
                        }}
                        className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{useCustomAddress ? 'Pick from Saved Addresses' : 'Use New / Custom Address'}</span>
                      </button>
                    </div>

                    {!useCustomAddress && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {user.savedAddresses.map((addr) => {
                          const active = selectedAddressId === addr.id;
                          const Icon =
                            addr.label === 'Work' ? Briefcase : addr.label === 'Home' ? Home : MapPin;
                          return (
                            <button
                              key={addr.id}
                              type="button"
                              onClick={() => applySavedAddress(addr)}
                              className={`p-3.5 rounded-xl border text-left transition-all space-y-1.5 ${
                                active
                                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-600/20'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                                  <Icon className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                                  <span>{addr.label === 'Other' && addr.customLabel ? addr.customLabel : addr.label}</span>
                                </span>
                                {addr.isDefault && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                    Default
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                {addr.fullName} · <span className="font-mono">+91 {addr.phone}</span>
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                {formatSavedAddressLine(addr)}
                              </p>
                              {typeof addr.lat === 'number' && typeof addr.lng === 'number' && (
                                <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                                  ✓ Map coordinates saved ({addr.lat.toFixed(3)}, {addr.lng.toFixed(3)})
                                </p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {(!user?.savedAddresses || user.savedAddresses.length === 0 || useCustomAddress) && (
                  <AddressForm
                    initialValues={addressDraft}
                    showSaveActions={false}
                    showDefaultCheckbox={Boolean(user)}
                    defaultCheckboxLabel="Save this address to my account"
                    onChange={(values, errs) => {
                      setAddressDraft(values);
                      setAddressFormErrors(errs);
                      setCity(values.city || city);
                      setPincode(values.pincode || pincode);
                    }}
                  />
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Step 4: Choose Payment Option
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select how you prefer to pay ₹{totalAmount} for this visit.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentChoice === 'cod'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-option"
                      checked={paymentChoice === 'cod'}
                      onChange={() => setPaymentChoice('cod')}
                      className="mt-1 accent-blue-700"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>Cash on Delivery</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Pay after service completion with your 4-digit OTP
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentChoice === 'upi'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-option"
                      checked={paymentChoice === 'upi'}
                      onChange={() => setPaymentChoice('upi')}
                      className="mt-1 accent-blue-700"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>UPI</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Pay instantly with GPay, PhonePe, Paytm or UPI QR
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentChoice === 'card'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-option"
                      checked={paymentChoice === 'card'}
                      onChange={() => setPaymentChoice('card')}
                      className="mt-1 accent-blue-700"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>Credit / Debit Card</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Visa, Mastercard, and RuPay cards accepted
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentChoice === 'wallet'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment-option"
                      checked={paymentChoice === 'wallet'}
                      onChange={() => setPaymentChoice('wallet')}
                      className="mt-1 accent-blue-700"
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Wallet className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                        <span>Wallet</span>
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Paytm, PhonePe Wallet, Amazon Pay, or MobiKwik
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep((s) => Math.max(1, s - 1) as StepNumber);
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Back</span>
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleNextStep}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || loading}
                  onClick={handleConfirmStep4}
                  className="min-h-[48px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <span>
                    {submitting
                      ? 'Confirming Booking...'
                      : paymentChoice === 'cod'
                      ? `Confirm Booking (₹${totalAmount} COD)`
                      : `Proceed to Pay ₹${totalAmount}`}
                  </span>
                </button>
              )}
            </div>
          </div>

          <aside className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 lg:sticky lg:top-24">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Booking Summary
            </h2>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Service</span>
                <span className="font-medium text-right text-slate-900 dark:text-white">
                  {selectedService?.titleEn || 'Select service'}
                </span>
              </div>
              {selectedPackage && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-slate-400">Package</span>
                  <span className="font-medium text-right text-slate-900 dark:text-white">
                    {selectedPackage.name}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Professional</span>
                <span className="font-medium text-right text-slate-900 dark:text-white">
                  {selectedProvider?.fullName || 'Select professional'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Date &amp; Slot</span>
                <span className="font-mono text-xs text-right text-slate-900 dark:text-white">
                  {date} · {timeSlot}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Location</span>
                <span className="font-medium text-right text-slate-900 dark:text-white">
                  {city}
                  {pincode ? ` · ${pincode}` : ''}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">Payment</span>
                <span className="font-semibold text-right text-slate-900 dark:text-white">
                  {paymentChoice === 'cod'
                    ? 'Cash on Delivery'
                    : paymentChoice === 'upi'
                    ? 'UPI'
                    : paymentChoice === 'card'
                    ? 'Credit / Debit Card'
                    : 'Wallet'}
                </span>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-baseline">
                <span className="font-semibold text-slate-900 dark:text-white">Total Payable</span>
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
                  ₹{totalAmount}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              <span>Includes 4-digit OTP protection &amp; 30-day warranty</span>
            </p>
          </aside>
        </div>
      )}

      <PaymentModal
        open={showPaymentModal}
        initialTab={
          paymentChoice === 'card'
            ? 'card'
            : paymentChoice === 'wallet'
            ? 'wallet'
            : 'upi'
        }
        amount={totalAmount}
        serviceTitle={`${selectedService?.titleEn || 'Home Service'}${
          selectedPackage ? ` (${selectedPackage.name})` : ''
        }`}
        customerName={customerName.trim() || user?.fullName || 'Customer'}
        customerPhone={normalizeIndianPhone(customerPhone) || user?.phone || '9826000000'}
        onClose={() => setShowPaymentModal(false)}
        onPaymentSuccess={finalizeBooking}
      />

      <PriceEstimatorModal
        open={estimatorOpen}
        onClose={() => setEstimatorOpen(false)}
        defaultCategoryId={bookingCategory !== 'all' ? bookingCategory : selectedService?.categoryId}
        onBookWithEstimate={(est, imgs) => {
          setAttachedEstimate(est);
          setAttachedEstimatePhotos(imgs);
          setBookingCategory(resolveCategorySlug(est.categoryId));
          setNotes((prev) => prev || est.description || '');
          pushToast('success', `Estimate attached (₹${est.minPriceInr}–₹${est.maxPriceInr}).`);
        }}
      />
    </div>
  );
}
