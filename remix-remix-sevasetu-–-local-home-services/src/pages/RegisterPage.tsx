import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { LocationSelector } from '../components/LocationSelector';
import { PasswordField } from '../components/PasswordField';
import { useApp } from '../context/AppContext';
import {
  getCitiesByState,
  getCityCoordinates,
  getDefaultSamplePincodeForCity,
  getStateForCity,
  normalizeIndianCityName,
  normalizeIndianStateName,
} from '../data/indianCities';
import {
  BUSINESS_PROVIDER_TYPES,
  CITY_AREAS,
  WORKING_DAYS,
} from '../data/seedCatalog';
import type { BusinessProviderType } from '../types';
import { withAppBase } from '../utils/routes';
import { isValidIndianPincode } from '../utils/location';
import {
  MAX_WORK_PHOTOS,
  MIN_WORK_PHOTOS,
  formatFileSize,
  orderPhotosWithCover,
  processPhotoSelection,
  uploadPhotosMultipart,
  validatePhotoFile,
} from '../utils/photoUpload';
import {
  isValidAadhaarLast4,
  isValidEmail,
  isValidMobileNumber,
  isValidPincode,
  maskAadhaarLast4,
  normalizeIndianPhone,
  sanitizeText,
  validateRegistrationInput,
} from '../utils/validation';

interface GalleryPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
  uploadedUrl?: string;
  name: string;
  size: number;
  lastModified: number;
  progress: number;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
}

interface DraftCustomService {
  tempId: string;
  categoryId: string;
  title: string;
  description: string;
  price: string;
  durationMins: string;
  imageUrl?: string;
}

const LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Marathi',
  'Tamil',
  'Telugu',
  'Kannada',
  'Bengali',
  'Gujarati',
  'Punjabi',
];

const PROVIDER_STEPS = [
  { step: 1, title: 'Basic Details' },
  { step: 2, title: 'Business Details' },
  { step: 3, title: 'Services & Pricing' },
  { step: 4, title: 'Photos' },
  { step: 5, title: 'Verification' },
  { step: 6, title: 'Review & Submit' },
] as const;

export function RegisterPage({ defaultPro = false }: { defaultPro?: boolean }) {
  const {
    user: currentUser,
    route,
    selectedCity,
    selectedLocation,
    categories,
    registerAccount,
    uploadMediaFile,
    navigate,
    pushToast,
  } = useApp();
  const params = new URLSearchParams(route.split('?')[1] || '');

  const [isProvider, setIsProvider] = useState(
    defaultPro || params.get('pro') === '1'
  );
  const [proStep, setProStep] = useState<number>(1);
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);

  // Step 1: Basic details
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);

  const initCity = normalizeIndianCityName(selectedLocation.city || selectedCity || 'Delhi', selectedLocation.state);
  const initState = normalizeIndianStateName(selectedLocation.state || getStateForCity(initCity));
  const initCoords = getCityCoordinates(initCity, initState);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [stateName, setStateName] = useState(initState);
  const [city, setCity] = useState(initCity);
  const [houseNo, setHouseNo] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [street, setStreet] = useState('');
  const [area, setArea] = useState(CITY_AREAS[0]);
  const [landmark, setLandmark] = useState('');
  const [pincode, setPincode] = useState(selectedLocation.pincode || '');
  const [lat, setLat] = useState<number>(selectedLocation.lat ?? initCoords.lat);
  const [lng, setLng] = useState<number>(selectedLocation.lng ?? initCoords.lng);
  const [showMapInReg, setShowMapInReg] = useState(false);

  // Step 2: Business details
  const [businessType, setBusinessType] = useState<BusinessProviderType>(
    BUSINESS_PROVIDER_TYPES[0]
  );
  const [experienceYears, setExperienceYears] = useState('3');
  const [pricePerVisit, setPricePerVisit] = useState('299');
  const [languages, setLanguages] = useState<string[]>(['English', 'Hindi']);
  const [selectedCities, setSelectedCities] = useState<string[]>([initCity]);
  const [servicePincodes, setServicePincodes] = useState<string[]>(
    selectedLocation.pincode ? [selectedLocation.pincode] : []
  );
  const [servicePinInput, setServicePinInput] = useState('');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([CITY_AREAS[0]]);
  const [customAreaInput, setCustomAreaInput] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => [
    categories[0]?.id || 'carpenter',
  ]);
  const [skills, setSkills] = useState('');
  const [workingDays, setWorkingDays] = useState<string[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ]);
  const [workingHours, setWorkingHours] = useState('09:00 AM - 07:00 PM');

  // Step 3: Services & Pricing
  const [customServices, setCustomServices] = useState<DraftCustomService[]>([
    {
      tempId: 'svc-1',
      categoryId: categories[0]?.id || 'carpenter',
      title: '',
      description: '',
      price: '399',
      durationMins: '60',
    },
  ]);

  // Step 4: Photos
  const [photoPreview, setPhotoPreview] = useState('');
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhotoItem[]>([]);
  const [coverPhotoId, setCoverPhotoId] = useState<string | null>(null);
  const [galleryRejections, setGalleryRejections] = useState<string[]>([]);
  const [isDragOverGallery, setIsDragOverGallery] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  // Step 5: Identity verification (Last 4 digits ONLY)
  const [aadhaarFrontImage, setAadhaarFrontImage] = useState('');
  const [aadhaarBackImage, setAadhaarBackImage] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [selfieImage, setSelfieImage] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [emailAlreadyRegistered, setEmailAlreadyRegistered] = useState(false);
  const [phoneAlreadyRegistered, setPhoneAlreadyRegistered] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const citiesInSelectedState = useMemo(
    () => getCitiesByState(stateName || 'Delhi (NCT)'),
    [stateName]
  );

  const orderedGalleryPhotos = useMemo(
    () => orderPhotosWithCover(galleryPhotos, coverPhotoId),
    [galleryPhotos, coverPhotoId]
  );

  const workGallery = useMemo(
    () =>
      orderedGalleryPhotos
        .filter((item) => item.status === 'uploaded' && Boolean(item.uploadedUrl))
        .map((item) => item.uploadedUrl as string),
    [orderedGalleryPhotos]
  );

  const isUploadingGallery = useMemo(
    () => galleryPhotos.some((item) => item.status === 'uploading'),
    [galleryPhotos]
  );

  useEffect(() => {
    setIsProvider(defaultPro || params.get('pro') === '1');
  }, [defaultPro, route]);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const checkEmailAvailability = async (rawEmail: string): Promise<boolean> => {
    const cleaned = rawEmail.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      setEmailAlreadyRegistered(false);
      return true;
    }
    try {
      const resp = await fetch(
        `/api/auth/check-email?email=${encodeURIComponent(cleaned)}`
      );
      if (!resp.ok) return true;
      const json = (await resp.json()) as { exists?: boolean };
      if (json.exists) {
        setEmailAlreadyRegistered(true);
        setErrors((prev) => ({
          ...prev,
          email: 'This email is already registered. Please log in.',
        }));
        return false;
      }
      setEmailAlreadyRegistered(false);
      return true;
    } catch {
      return true;
    }
  };

  const handleSendOtp = async () => {
    setErrors((prev) => ({ ...prev, phone: '', phoneOtp: '' }));
    if (!isValidMobileNumber(phone)) {
      setErrors((prev) => ({
        ...prev,
        phone: 'Enter a valid 10-digit Indian mobile number.',
      }));
      return;
    }
    setOtpLoading(true);
    try {
      const resp = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: normalizeIndianPhone(phone) }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not send OTP');
      setOtpSent(true);
      setPreviewOtpHint(json.previewOtp || null);
      pushToast(
        'info',
        json.previewOtp
          ? `Verification OTP sent (sandbox code: ${json.previewOtp})`
          : 'OTP sent to your mobile number.'
      );
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        phoneOtp: err instanceof Error ? err.message : 'Failed to send OTP',
      }));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrors((prev) => ({ ...prev, phoneOtp: '' }));
    if (otpCode.trim().length < 4) {
      setErrors((prev) => ({
        ...prev,
        phoneOtp: 'Enter the 6-digit OTP code.',
      }));
      return;
    }
    setOtpLoading(true);
    try {
      const resp = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizeIndianPhone(phone),
          code: otpCode.trim(),
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Invalid OTP');
      setPhoneVerified(true);
      pushToast('success', 'Mobile number verified');
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        phoneOtp: err instanceof Error ? err.message : 'Verification failed',
      }));
    } finally {
      setOtpLoading(false);
    }
  };

  const uploadSingleImage = async (
    file: File,
    scope: 'public' | 'kyc'
  ): Promise<string> => {
    const res = await uploadMediaFile(file, scope);
    return (scope === 'kyc' ? res.dataUrl : res.url) || res.dataUrl || '';
  };

  const handleProfilePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const validationErr = validatePhotoFile(file);
    if (validationErr) {
      setErrors((prev) => ({ ...prev, photoUrl: validationErr }));
      pushToast('error', validationErr);
      return;
    }
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadSingleImage(file, 'public');
      if (uploaded) {
        setPhotoPreview(uploaded);
        setErrors((prev) => ({ ...prev, photoUrl: '' }));
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const uploadGalleryBatch = async (itemsToUpload: GalleryPhotoItem[]) => {
    if (itemsToUpload.length === 0) return;
    const targetIds = new Set(itemsToUpload.map((item) => item.id));
    setGalleryPhotos((prev) =>
      prev.map((item) =>
        targetIds.has(item.id)
          ? { ...item, status: 'uploading', progress: 10, error: undefined }
          : item
      )
    );

    try {
      const result = await uploadPhotosMultipart(
        itemsToUpload.map((item) => item.file),
        (percent) => {
          setGalleryPhotos((prev) =>
            prev.map((item) =>
              targetIds.has(item.id) && item.status === 'uploading'
                ? { ...item, progress: percent }
                : item
            )
          );
        }
      );

      setGalleryPhotos((prev) =>
        prev.map((item) => {
          const uploadIndex = itemsToUpload.findIndex((t) => t.id === item.id);
          if (uploadIndex === -1) return item;
          const serverUrl = result.urls[uploadIndex];
          if (!serverUrl) {
            return {
              ...item,
              status: 'error',
              progress: 0,
              error: 'Server did not return an image URL. Click Retry.',
            };
          }
          return {
            ...item,
            uploadedUrl: serverUrl,
            status: 'uploaded',
            progress: 100,
            error: undefined,
          };
        })
      );
      setErrors((prev) => ({ ...prev, workGallery: '' }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not upload photos. Please check your connection and retry.';
      setGalleryPhotos((prev) =>
        prev.map((item) =>
          targetIds.has(item.id)
            ? { ...item, status: 'error', progress: 0, error: message }
            : item
        )
      );
      pushToast('error', message);
    }
  };

  const processIncomingGalleryFiles = (incomingFiles: File[]) => {
    if (incomingFiles.length === 0) return;
    const result = processPhotoSelection(galleryPhotos, incomingFiles, MAX_WORK_PHOTOS);

    if (result.exceededMaxLimit) {
      pushToast('info', 'You can upload a maximum of 6 photos.');
    }

    setGalleryRejections(result.rejectedErrors);

    if (result.accepted.length === 0) {
      if (result.rejectedErrors.length > 0) {
        pushToast('error', result.rejectedErrors[0]);
      } else if (result.duplicatesSkipped > 0 && !result.exceededMaxLimit) {
        pushToast('info', 'Selected photo is already added.');
      }
      return;
    }

    const newItems: GalleryPhotoItem[] = result.accepted.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);
      return {
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl,
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        progress: 5,
        status: 'uploading',
      };
    });

    setGalleryPhotos((prev) => [...prev, ...newItems].slice(0, MAX_WORK_PHOTOS));
    setCoverPhotoId((prev) => prev || newItems[0]?.id || null);
    setErrors((prev) => ({ ...prev, workGallery: '' }));

    void uploadGalleryBatch(newItems);
  };

  const handleGalleryPhotosChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    processIncomingGalleryFiles(files);
  };

  const handleGalleryDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOverGallery) setIsDragOverGallery(true);
  };

  const handleGalleryDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOverGallery(false);
  };

  const handleGalleryDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverGallery(false);
    const files = Array.from(e.dataTransfer.files || []);
    processIncomingGalleryFiles(files);
  };

  const handleRemoveGalleryPhoto = (id: string) => {
    const target = galleryPhotos.find((item) => item.id === id);
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
      objectUrlsRef.current.delete(target.previewUrl);
    }
    const remaining = galleryPhotos.filter((item) => item.id !== id);
    setGalleryPhotos(remaining);
    if (coverPhotoId === id) {
      setCoverPhotoId(remaining[0]?.id || null);
    }
  };

  const handleRetryGalleryPhoto = (item: GalleryPhotoItem) => {
    void uploadGalleryBatch([item]);
  };

  const handleServiceImageUpload = async (
    tempId: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadSingleImage(file, 'public');
      if (uploaded) {
        setCustomServices((prev) =>
          prev.map((item) =>
            item.tempId === tempId ? { ...item, imageUrl: uploaded } : item
          )
        );
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Service photo upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleKycUpload = async (
    target: 'front' | 'back' | 'selfie',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await uploadSingleImage(file, 'kyc');
      if (target === 'front') {
        setAadhaarFrontImage(dataUrl);
        setErrors((prev) => ({ ...prev, aadhaarFrontImage: '' }));
      } else if (target === 'back') {
        setAadhaarBackImage(dataUrl);
        setErrors((prev) => ({ ...prev, aadhaarBackImage: '' }));
      } else {
        setSelfieImage(dataUrl);
        setErrors((prev) => ({ ...prev, selfieImage: '' }));
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Document upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const toggleMulti = (
    list: string[],
    setter: (v: string[]) => void,
    value: string
  ) => {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const addCustomArea = () => {
    const clean = sanitizeText(customAreaInput, 50);
    if (!clean) return;
    if (!selectedAreas.includes(clean)) {
      setSelectedAreas((prev) => [...prev, clean]);
    }
    setCustomAreaInput('');
  };

  const addCustomServiceRow = () => {
    setCustomServices((prev) => [
      ...prev,
      {
        tempId: `svc-${Date.now()}`,
        categoryId: selectedCategories[0] || categories[0]?.id || 'carpenter',
        title: '',
        description: '',
        price: '499',
        durationMins: '60',
      },
    ]);
  };

  const removeCustomServiceRow = (tempId: string) => {
    setCustomServices((prev) => (prev.length > 1 ? prev.filter((x) => x.tempId !== tempId) : prev));
  };

  const updateCustomServiceRow = (
    tempId: string,
    patch: Partial<DraftCustomService>
  ) => {
    setCustomServices((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item))
    );
  };

  const validateProviderStep = async (stepNum: number): Promise<boolean> => {
    const stepErrors: Record<string, string> = {};
    if (stepNum === 1) {
      if (sanitizeText(fullName, 100).length < 2) {
        stepErrors.fullName = 'Full name must be at least 2 characters.';
      }
      if (!isValidMobileNumber(phone)) {
        stepErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
      }
      if (!phoneVerified) {
        stepErrors.phoneOtp = 'Please verify your mobile number with OTP.';
      }
      if (!isValidEmail(email)) {
        stepErrors.email = 'Enter a valid email address.';
      }
      if (password.length < 8) {
        stepErrors.password = 'Password must be at least 8 characters.';
      }
      if (password !== confirmPassword) {
        stepErrors.confirmPassword = 'Passwords do not match.';
      }
      if (sanitizeText(city, 80).length < 2) {
        stepErrors.city = 'City is required.';
      }
      if (sanitizeText(houseNo, 120).length < 2) {
        stepErrors.houseNo = 'Full street/building address is required.';
      }
      if (sanitizeText(area, 80).length < 2) {
        stepErrors.area = 'Area is required.';
      }
      if (!isValidPincode(pincode)) {
        stepErrors.pincode = 'Enter a valid 6-digit pincode.';
      }
      if (Object.keys(stepErrors).length === 0) {
        const emailAvailable = await checkEmailAvailability(email);
        if (!emailAvailable) {
          stepErrors.email = 'This email is already registered. Please log in.';
        }
      }
    } else if (stepNum === 2) {
      if (selectedCategories.length === 0) {
        stepErrors.categories = 'Select at least one service category.';
      }
      if (sanitizeText(skills, 600).length < 10) {
        stepErrors.skills = 'Describe your experience and skills (at least 10 characters).';
      }
      const exp = Number(experienceYears);
      if (Number.isNaN(exp) || exp < 0 || exp > 60) {
        stepErrors.experienceYears = 'Enter valid years of experience (0–60).';
      }
      const pv = Number(pricePerVisit);
      if (Number.isNaN(pv) || pv < 99 || pv > 50000) {
        stepErrors.pricePerVisit = 'Starting visit price must be between ₹99 and ₹50,000.';
      }
      if (languages.length === 0) {
        stepErrors.languages = 'Select at least one language.';
      }
      if (selectedAreas.length === 0) {
        stepErrors.areas = 'Select at least one service area.';
      }
      if (workingDays.length === 0) {
        stepErrors.workingDays = 'Select at least one working day.';
      }
    } else if (stepNum === 3) {
      if (customServices.length === 0) {
        stepErrors.customServices = 'Add at least one service with pricing.';
      } else {
        const hasInvalid = customServices.some(
          (cs) =>
            sanitizeText(cs.title, 100).length < 2 ||
            Number(cs.price) < 49 ||
            Number(cs.durationMins) < 10
        );
        if (hasInvalid) {
          stepErrors.customServices =
            'Each service requires a name (2+ chars), valid price (₹49+), and duration (10+ mins).';
        }
      }
    } else if (stepNum === 4) {
      if (isUploadingGallery) {
        stepErrors.workGallery = 'Please wait for all photos to finish uploading.';
      } else if (workGallery.length < MIN_WORK_PHOTOS || workGallery.length > MAX_WORK_PHOTOS) {
        stepErrors.workGallery = 'Please upload 3 to 6 work or shop photos.';
      }
    } else if (stepNum === 5) {
      if (!aadhaarFrontImage) {
        stepErrors.aadhaarFrontImage = 'Please upload the front image of your Aadhaar card.';
      }
      if (!aadhaarBackImage) {
        stepErrors.aadhaarBackImage = 'Please upload the back image of your Aadhaar card.';
      }
      if (!isValidAadhaarLast4(aadhaarLast4)) {
        stepErrors.aadhaarLast4 = 'Enter only the last 4 digits of your Aadhaar card.';
      }
      if (!selfieImage) {
        stepErrors.selfieImage = 'Please upload or capture a live selfie.';
      }
      if (!consentAccepted) {
        stepErrors.consentAccepted =
          'Please accept the privacy consent to proceed with verification.';
      }
    }

    setErrors(stepErrors);
    return Object.keys(stepErrors).length === 0;
  };

  const handleNextProviderStep = async () => {
    setServerError('');
    const ok = await validateProviderStep(proStep);
    if (!ok) {
      pushToast('error', 'Please complete all required fields in this step.');
      return;
    }
    setProStep((s) => Math.min(6, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addServicePincode = () => {
    const clean = servicePinInput.trim();
    if (!isValidIndianPincode(clean)) {
      pushToast('error', 'Enter a valid 6-digit Indian pincode starting with 1–9.');
      return;
    }
    if (!servicePincodes.includes(clean)) {
      setServicePincodes((prev) => [...prev, clean]);
    }
    setServicePinInput('');
  };

  const handleCustomerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError('');
    setPhoneAlreadyRegistered(false);

    const validationErrors = validateRegistrationInput({
      fullName,
      phone,
      email,
      password,
      confirmPassword,
      houseNo,
      area,
      city,
      pincode,
      isProvider: false,
      phoneVerified,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setServerError('Please fix the highlighted fields below.');
      return;
    }

    const emailAvailable = await checkEmailAvailability(email);
    if (!emailAvailable) {
      setServerError(
        'This email is already registered. Please log in.'
      );
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await registerAccount({
        fullName,
        phone: normalizeIndianPhone(phone),
        email,
        password,
        houseNo,
        buildingName,
        street,
        area,
        landmark,
        state: stateName,
        city,
        pincode,
        lat,
        lng,
        isProvider: false,
      });
      pushToast('success', 'Customer account created successfully.');
      navigate('/home');
    } catch (err) {
      const code = (err as Error & { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      if (code === 'EMAIL_EXISTS' || /email.*already/i.test(msg)) {
        setEmailAlreadyRegistered(true);
        setErrors((prev) => ({ ...prev, email: msg }));
      } else if (code === 'PHONE_EXISTS' || /mobile.*already/i.test(msg)) {
        setPhoneAlreadyRegistered(true);
        setErrors((prev) => ({ ...prev, phone: msg }));
      }
      setServerError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleProviderFinalSubmit = async () => {
    setServerError('');
    setPhoneAlreadyRegistered(false);
    setSubmitting(true);
    try {
      const normalizedCities = Array.from(
        new Set([city, ...selectedCities].filter(Boolean))
      );
      const normalizedPincodes = Array.from(
        new Set(
          [
            isValidIndianPincode(pincode) ? pincode.trim() : '',
            ...servicePincodes,
          ].filter(Boolean)
        )
      );

      await registerAccount({
        fullName,
        phone: normalizeIndianPhone(phone),
        email,
        password,
        houseNo,
        buildingName,
        street,
        area,
        landmark,
        state: stateName,
        city,
        pincode,
        lat,
        lng,
        isProvider: true,
        businessType,
        photoUrl: photoPreview || workGallery[0] || '',
        workGallery,
        languages,
        categories: selectedCategories,
        skills,
        bio: skills,
        experienceYears: Number(experienceYears) || 1,
        pricePerVisit: Number(pricePerVisit) || 299,
        cities: normalizedCities,
        areas: selectedAreas,
        servicePincodes: normalizedPincodes,
        workingDays,
        workingHours,
        customServices: customServices.map((cs) => ({
          categoryId: cs.categoryId,
          title: sanitizeText(cs.title, 100),
          description: sanitizeText(cs.description, 300) || sanitizeText(cs.title, 100),
          price: Number(cs.price) || 299,
          durationMins: Number(cs.durationMins) || 45,
          imageUrl: cs.imageUrl,
        })),
        aadhaarLast4,
        aadhaarFrontImage,
        aadhaarBackImage,
        selfieImage,
        consentAccepted,
        idProofType: 'Aadhaar',
        idProofRef: maskAadhaarLast4(aadhaarLast4),
      });
      setApplicationSubmitted(true);
      pushToast('success', 'Application submitted for Admin review.');
    } catch (err) {
      const code = (err as Error & { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'Application submission failed.';
      if (code === 'EMAIL_EXISTS' || /email.*already/i.test(msg)) {
        setEmailAlreadyRegistered(true);
      } else if (code === 'PHONE_EXISTS' || /mobile.*already/i.test(msg)) {
        setPhoneAlreadyRegistered(true);
      }
      setServerError(msg);
      pushToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (applicationSubmitted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Application Submitted
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Your application is under review. You will be notified once it is approved.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current Status: <span className="font-semibold text-amber-700 dark:text-amber-400">Pending Approval</span> — your profile will appear in public listings once an Admin approves it.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/dashboard/provider')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Open Provider Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (currentUser) {
    const dash =
      currentUser.role === 'admin'
        ? '/dashboard/admin'
        : currentUser.role === 'provider'
        ? '/dashboard/provider'
        : '/dashboard/customer';
    return (
      <div className="max-w-lg mx-auto px-4 py-14">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Already Signed In
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            You are signed in as <span className="font-semibold">{currentUser.email}</span>. Sign out first to register a new account.
          </p>
          <button
            type="button"
            onClick={() => navigate(dash)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-12">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
        {/* Role Mode Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {isProvider ? 'Become a Service Provider' : 'Create Your Customer Account'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isProvider
                ? 'Complete the 6-step application to join Service Company and receive local bookings.'
                : 'Sign up in seconds to book verified professionals in your city.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsProvider(false);
                setErrors({});
                setServerError('');
              }}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                !isProvider
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => {
                setIsProvider(true);
                setErrors({});
                setServerError('');
              }}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                isProvider
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Become a Provider
            </button>
          </div>
        </div>

        {serverError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300 space-y-2"
          >
            <p>{serverError}</p>
            {(emailAlreadyRegistered || phoneAlreadyRegistered) && (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/login?email=${encodeURIComponent(
                      emailAlreadyRegistered ? email.trim() : normalizeIndianPhone(phone)
                    )}`
                  )
                }
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Go to Login Instead
              </button>
            )}
          </div>
        )}

        {/* CUSTOMER SIGNUP FORM */}
        {!isProvider ? (
          <form onSubmit={handleCustomerSubmit} className="space-y-5" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-fullname" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name *
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Amit Verma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                {errors.fullName && <p className="text-xs text-red-600">{errors.fullName}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mobile Number (10-digit Indian mobile with OTP verification) *
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    disabled={phoneVerified}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9826012345"
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono disabled:opacity-70"
                  />
                  {!phoneVerified ? (
                    <button
                      type="button"
                      disabled={otpLoading}
                      onClick={handleSendOtp}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold shrink-0"
                    >
                      {otpLoading ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  ) : (
                    <span className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Verified
                    </span>
                  )}
                </div>
                {errors.phone && <p className="text-xs text-red-600">{errors.phone}</p>}
                {otpSent && !phoneVerified && (
                  <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        aria-label="Enter 6-digit OTP"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="Enter 6-digit OTP"
                        className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                      />
                      <button
                        type="button"
                        disabled={otpLoading}
                        onClick={handleVerifyOtp}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                      >
                        Verify OTP
                      </button>
                    </div>
                    {previewOtpHint && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Verification OTP:{' '}
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {previewOtpHint}
                        </span>
                      </p>
                    )}
                  </div>
                )}
                {errors.phoneOtp && <p className="text-xs text-red-600">{errors.phoneOtp}</p>}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => void checkEmailAvailability(email)}
                  placeholder="amit@gmail.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password (8+ chars) *
                </label>
                <PasswordField
                  id="reg-password"
                  value={password}
                  onChange={setPassword}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  showStrength
                />
                {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Confirm Password *
                </label>
                <PasswordField
                  id="reg-confirm-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                />
                {errors.confirmPassword && <p className="text-xs text-red-600">{errors.confirmPassword}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-houseno" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  House / Flat No. *
                </label>
                <input
                  id="reg-houseno"
                  type="text"
                  value={houseNo}
                  onChange={(e) => setHouseNo(e.target.value)}
                  placeholder="42-B, Scheme 54"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                {errors.houseNo && <p className="text-xs text-red-600">{errors.houseNo}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-building" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Building / Society Name
                </label>
                <input
                  id="reg-building"
                  type="text"
                  value={buildingName}
                  onChange={(e) => setBuildingName(e.target.value)}
                  placeholder="Palm Grove Residency"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-area" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Area / Locality *
                </label>
                <input
                  id="reg-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. Sector 62 / Indiranagar"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                {errors.area && <p className="text-xs text-red-600">{errors.area}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-landmark" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Landmark
                </label>
                <input
                  id="reg-landmark"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="Near City Mall"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <LocationSelector
                  required
                  value={{
                    state: stateName,
                    city,
                    pincode,
                    area,
                    lat,
                    lng,
                  }}
                  onChange={(next) => {
                    setStateName(next.state);
                    setCity(next.city);
                    setPincode(next.pincode);
                    if (next.area) setArea(next.area);
                    if (typeof next.lat === 'number') setLat(next.lat);
                    if (typeof next.lng === 'number') setLng(next.lng);
                    if (next.city) setSelectedCities([next.city]);
                    setErrors((prev) => ({ ...prev, state: '', city: '', pincode: '' }));
                  }}
                  errors={{
                    city: errors.city,
                    pincode: errors.pincode,
                  }}
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowMapInReg((v) => !v)}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{showMapInReg ? 'Hide Map Pin Picker' : 'Pin Exact Location on Map (or Use Current GPS Location)'}</span>
                </button>
                {showMapInReg && (
                  <LocationMapPicker
                    lat={lat}
                    lng={lng}
                    city={city}
                    state={stateName}
                    heightClass="h-48"
                    onLocationPicked={(picked) => {
                      setLat(picked.lat);
                      setLng(picked.lng);
                      if (picked.state) setStateName(normalizeIndianStateName(picked.state));
                      if (picked.city) setCity(normalizeIndianCityName(picked.city, picked.state));
                      if (picked.pincode) setPincode(picked.pincode);
                      if (picked.area) setArea(picked.area);
                      if (picked.street) setStreet(picked.street);
                    }}
                  />
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm sm:text-base transition-colors disabled:opacity-60"
            >
              {submitting ? 'Creating Account...' : 'Create Customer Account'}
            </button>
          </form>
        ) : (
          /* 6-STEP BECOME A PROVIDER WIZARD */
          <div className="space-y-6">
            {/* Stepper Progress */}
            <nav aria-label="Provider application progress" className="overflow-x-auto pb-1">
              <ol className="grid grid-cols-6 gap-2 min-w-[540px]">
                {PROVIDER_STEPS.map((item) => {
                  const done = proStep > item.step;
                  const current = proStep === item.step;
                  return (
                    <li key={item.step} className="flex flex-col items-center text-center gap-1.5">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : current
                            ? 'bg-blue-700 text-white ring-4 ring-blue-100 dark:ring-blue-950'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : item.step}
                      </div>
                      <span
                        className={`text-[11px] font-semibold leading-tight ${
                          done || current
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-400'
                        }`}
                      >
                        {item.title}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </nav>

            {/* STEP 1: Basic Details */}
            {proStep === 1 && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Step 1: Basic Details
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="pro-fullname" className="block text-xs font-semibold">
                      Full Name or Business Owner Name *
                    </label>
                    <input
                      id="pro-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Vikram Sharma"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    {errors.fullName && <p className="text-xs text-red-600">{errors.fullName}</p>}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="pro-phone" className="block text-xs font-semibold">
                      Mobile Number (OTP Verification) *
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="pro-phone"
                        type="tel"
                        value={phone}
                        disabled={phoneVerified}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="9826012345"
                        className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                      />
                      {!phoneVerified ? (
                        <button
                          type="button"
                          disabled={otpLoading}
                          onClick={handleSendOtp}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
                        >
                          {otpLoading ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                        </button>
                      ) : (
                        <span className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> Verified
                        </span>
                      )}
                    </div>
                    {errors.phone && <p className="text-xs text-red-600">{errors.phone}</p>}
                    {otpSent && !phoneVerified && (
                      <div className="mt-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            aria-label="Enter 6-digit OTP"
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="Enter 6-digit OTP"
                            className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                          />
                          <button
                            type="button"
                            disabled={otpLoading}
                            onClick={handleVerifyOtp}
                            className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                          >
                            Verify OTP
                          </button>
                        </div>
                        {previewOtpHint && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Verification OTP:{' '}
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {previewOtpHint}
                            </span>
                          </p>
                        )}
                      </div>
                    )}
                    {errors.phoneOtp && <p className="text-xs text-red-600">{errors.phoneOtp}</p>}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="pro-email" className="block text-xs font-semibold">
                      Email Address *
                    </label>
                    <input
                      id="pro-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => void checkEmailAvailability(email)}
                      placeholder="vikram@saloncare.in"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-password" className="block text-xs font-semibold">
                      Password (8+ chars) *
                    </label>
                    <PasswordField
                      id="pro-password"
                      value={password}
                      onChange={setPassword}
                      placeholder="Create a strong password"
                      autoComplete="new-password"
                      showStrength
                    />
                    {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-confirm" className="block text-xs font-semibold">
                      Confirm Password *
                    </label>
                    <PasswordField
                      id="pro-confirm"
                      value={confirmPassword}
                      onChange={setConfirmPassword}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                    />
                    {errors.confirmPassword && <p className="text-xs text-red-600">{errors.confirmPassword}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-houseno" className="block text-xs font-semibold">
                      Full Street / Shop Address *
                    </label>
                    <input
                      id="pro-houseno"
                      type="text"
                      value={houseNo}
                      onChange={(e) => setHouseNo(e.target.value)}
                      placeholder="Shop 12, Main Market Road"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    {errors.houseNo && <p className="text-xs text-red-600">{errors.houseNo}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-area" className="block text-xs font-semibold">
                      Primary Area / Locality *
                    </label>
                    <input
                      id="pro-area"
                      type="text"
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Sector 18 / Gomti Nagar"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    {errors.area && <p className="text-xs text-red-600">{errors.area}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-building" className="block text-xs font-semibold">
                      Building / Complex
                    </label>
                    <input
                      id="pro-building"
                      type="text"
                      value={buildingName}
                      onChange={(e) => setBuildingName(e.target.value)}
                      placeholder="Commercial Plaza"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-landmark" className="block text-xs font-semibold">
                      Landmark
                    </label>
                    <input
                      id="pro-landmark"
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Metro Pillar 14"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <LocationSelector
                      required
                      value={{
                        state: stateName,
                        city,
                        pincode,
                        area,
                        lat,
                        lng,
                      }}
                      onChange={(next) => {
                        setStateName(next.state);
                        setCity(next.city);
                        setPincode(next.pincode);
                        if (next.area) setArea(next.area);
                        if (typeof next.lat === 'number') setLat(next.lat);
                        if (typeof next.lng === 'number') setLng(next.lng);
                        if (next.city) {
                          setSelectedCities((prev) =>
                            prev.includes(next.city) ? prev : [next.city, ...prev]
                          );
                        }
                        if (isValidIndianPincode(next.pincode)) {
                          setServicePincodes((prev) =>
                            prev.includes(next.pincode) ? prev : [next.pincode, ...prev]
                          );
                        }
                        setErrors((prev) => ({ ...prev, city: '', pincode: '' }));
                      }}
                      errors={{
                        city: errors.city,
                        pincode: errors.pincode,
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-950/60">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Pin Your Base Shop / Service Location on Map
                    </p>
                    <LocationMapPicker
                      lat={lat}
                      lng={lng}
                      city={city}
                      state={stateName}
                      heightClass="h-44"
                      onLocationPicked={(picked) => {
                        setLat(picked.lat);
                        setLng(picked.lng);
                        if (picked.state) setStateName(normalizeIndianStateName(picked.state));
                        if (picked.city) setCity(normalizeIndianCityName(picked.city, picked.state));
                        if (picked.pincode) setPincode(picked.pincode);
                        if (picked.area) setArea(picked.area);
                        if (picked.street) setStreet(picked.street);
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Business Details */}
            {proStep === 2 && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Step 2: Business Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5 sm:col-span-3">
                    <label htmlFor="pro-btype" className="block text-xs font-semibold">
                      Business or Provider Type *
                    </label>
                    <select
                      id="pro-btype"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value as BusinessProviderType)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    >
                      {BUSINESS_PROVIDER_TYPES.map((bt) => (
                        <option key={bt} value={bt}>{bt}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-exp" className="block text-xs font-semibold">
                      Years of Experience *
                    </label>
                    <input
                      id="pro-exp"
                      type="number"
                      min={0}
                      max={60}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                    />
                    {errors.experienceYears && <p className="text-xs text-red-600">{errors.experienceYears}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-visit" className="block text-xs font-semibold">
                      Starting Visit Fee (₹) *
                    </label>
                    <input
                      id="pro-visit"
                      type="number"
                      min={99}
                      max={50000}
                      value={pricePerVisit}
                      onChange={(e) => setPricePerVisit(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                    />
                    {errors.pricePerVisit && <p className="text-xs text-red-600">{errors.pricePerVisit}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pro-hours" className="block text-xs font-semibold">
                      Working Hours *
                    </label>
                    <input
                      id="pro-hours"
                      type="text"
                      value={workingHours}
                      onChange={(e) => setWorkingHours(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">Languages Spoken *</span>
                  <div className="flex flex-wrap gap-2">
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleMulti(languages, setLanguages, lang)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border ${
                          languages.includes(lang)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                  {errors.languages && <p className="text-xs text-red-600">{errors.languages}</p>}
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">Service Categories Offered *</span>
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                    {categories.filter((c) => c.active).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleMulti(selectedCategories, setSelectedCategories, cat.id)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border ${
                          selectedCategories.includes(cat.id)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {cat.nameEn}
                      </button>
                    ))}
                  </div>
                  {errors.categories && <p className="text-xs text-red-600">{errors.categories}</p>}
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">
                    Service Cities in {stateName} *
                  </span>
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                    {citiesInSelectedState.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => toggleMulti(selectedCities, setSelectedCities, c.name)}
                        className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium border ${
                          selectedCities.includes(c.name)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">
                    Service Pincodes Covered (Optional, helps match nearby bookings)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {servicePincodes.map((pin) => (
                      <span
                        key={pin}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs font-mono text-blue-800 dark:text-blue-200"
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
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={servicePinInput}
                      onChange={(e) =>
                        setServicePinInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="Add 6-digit pincode (e.g. 201301)"
                      className="w-56 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={addServicePincode}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Add Pincode
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const sample = getDefaultSamplePincodeForCity(city);
                        if (sample && !servicePincodes.includes(sample)) {
                          setServicePincodes((prev) => [...prev, sample]);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      + Use {city} Center Pin
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">Service Areas in {city} *</span>
                  <div className="flex flex-wrap gap-2">
                    {Array.from(new Set([...CITY_AREAS, ...selectedAreas])).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => toggleMulti(selectedAreas, setSelectedAreas, a)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border ${
                          selectedAreas.includes(a)
                            ? 'bg-slate-900 dark:bg-blue-700 text-white border-slate-900 dark:border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1 max-w-sm">
                    <input
                      type="text"
                      value={customAreaInput}
                      onChange={(e) => setCustomAreaInput(e.target.value)}
                      placeholder="Add another area..."
                      className="flex-1 min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addCustomArea}
                      className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Add Area
                    </button>
                  </div>
                  {errors.areas && <p className="text-xs text-red-600">{errors.areas}</p>}
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold">Working Days *</span>
                  <div className="flex flex-wrap gap-2">
                    {WORKING_DAYS.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleMulti(workingDays, setWorkingDays, day)}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border ${
                          workingDays.includes(day)
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                  {errors.workingDays && <p className="text-xs text-red-600">{errors.workingDays}</p>}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pro-skills" className="block text-xs font-semibold">
                    Business Bio, Tools &amp; Specialties *
                  </label>
                  <textarea
                    id="pro-skills"
                    rows={3}
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="Describe your training, tools, hygiene kits, and specialties..."
                    className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                  {errors.skills && <p className="text-xs text-red-600">{errors.skills}</p>}
                </div>
              </div>
            )}

            {/* STEP 3: Services & Pricing */}
            {proStep === 3 && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Step 3: Services &amp; Pricing
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add one or more services with clear price, duration, and optional service photo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCustomServiceRow}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Service
                  </button>
                </div>

                {errors.customServices && (
                  <p className="text-xs font-semibold text-red-600">{errors.customServices}</p>
                )}

                <div className="space-y-4">
                  {customServices.map((svc, idx) => (
                    <div
                      key={svc.tempId}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Service #{idx + 1}
                        </span>
                        {customServices.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCustomServiceRow(svc.tempId)}
                            className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={svc.title}
                          onChange={(e) =>
                            updateCustomServiceRow(svc.tempId, { title: e.target.value })
                          }
                          placeholder="Service Name (e.g. Modular Hinge Repair)"
                          className="min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                        <select
                          value={svc.categoryId}
                          onChange={(e) =>
                            updateCustomServiceRow(svc.tempId, { categoryId: e.target.value })
                          }
                          className="min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.nameEn}</option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={49}
                          value={svc.price}
                          onChange={(e) =>
                            updateCustomServiceRow(svc.tempId, { price: e.target.value })
                          }
                          placeholder="Price (₹)"
                          className="min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                        />
                        <input
                          type="number"
                          min={10}
                          value={svc.durationMins}
                          onChange={(e) =>
                            updateCustomServiceRow(svc.tempId, { durationMins: e.target.value })
                          }
                          placeholder="Duration (minutes)"
                          className="min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                        />
                        <input
                          type="text"
                          value={svc.description}
                          onChange={(e) =>
                            updateCustomServiceRow(svc.tempId, { description: e.target.value })
                          }
                          placeholder="Short description of what is included"
                          className="sm:col-span-2 min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        {svc.imageUrl && (
                          <img
                            src={svc.imageUrl}
                            alt={svc.title || 'Service preview'}
                            className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                          />
                        )}
                        <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Optional service photo:
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleServiceImageUpload(svc.tempId, e)}
                            className="block mt-1 text-xs"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 4: Photos */}
            {proStep === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Step 4: Profile &amp; Work Photos
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Showcase your work quality and tools to build instant trust with customers.
                  </p>
                </div>

                {/* Optional Profile Photo (falls back to cover work photo) */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {photoPreview || workGallery[0] ? (
                      <img
                        src={photoPreview || workGallery[0]}
                        alt="Profile preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Upload className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="pro-photo-upload" className="block text-sm font-semibold">
                      Profile Photo (Optional)
                    </label>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Upload a clear headshot or store logo (JPG, PNG, WEBP up to 5 MB). Defaults to your cover photo if skipped.
                    </p>
                    <input
                      id="pro-photo-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleProfilePhotoChange(e)}
                      className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-700 file:bg-white dark:file:bg-slate-900 file:text-xs file:font-semibold file:cursor-pointer"
                    />
                    {errors.photoUrl && <p className="text-xs text-red-600">{errors.photoUrl}</p>}
                  </div>
                </div>

                {/* Work / Shop Photos Multi-Uploader */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label htmlFor="pro-gallery-upload" className="block text-sm font-semibold text-slate-900 dark:text-white">
                        Work or Shop Photos *
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Minimum 3, maximum 6 · JPG, PNG or WEBP · Max 5 MB per photo
                      </p>
                    </div>
                    <div
                      data-testid="gallery-counter"
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold font-mono ${
                        workGallery.length >= MIN_WORK_PHOTOS
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                          : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800'
                      }`}
                    >
                      {workGallery.length} of {MAX_WORK_PHOTOS} photos uploaded
                    </div>
                  </div>

                  {/* Drag-and-drop & click-to-select zone */}
                  <div
                    onDragEnter={handleGalleryDragOver}
                    onDragOver={handleGalleryDragOver}
                    onDragLeave={handleGalleryDragLeave}
                    onDrop={handleGalleryDrop}
                    className={`relative rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                      isDragOverGallery
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : galleryPhotos.length >= MAX_WORK_PHOTOS
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 opacity-75'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-blue-500'
                    }`}
                  >
                    <input
                      ref={galleryInputRef}
                      id="pro-gallery-upload"
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={galleryPhotos.length >= MAX_WORK_PHOTOS}
                      onChange={handleGalleryPhotosChange}
                      className="sr-only"
                    />
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                        <ImagePlus className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {galleryPhotos.length >= MAX_WORK_PHOTOS
                            ? 'Maximum of 6 photos reached'
                            : 'Drag & drop your work or shop photos here'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          You can select multiple files at once or add more in batches.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={galleryPhotos.length >= MAX_WORK_PHOTOS}
                        onClick={() => galleryInputRef.current?.click()}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {galleryPhotos.length === 0 ? 'Select Photos' : 'Add More Photos'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Per-file validation errors */}
                  {galleryRejections.length > 0 && (
                    <div
                      role="alert"
                      data-testid="gallery-rejection-errors"
                      className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 space-y-1"
                    >
                      {galleryRejections.map((errMsg, idx) => (
                        <p key={`${errMsg}-${idx}`} className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{errMsg}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {errors.workGallery && <p className="text-xs font-medium text-red-600">{errors.workGallery}</p>}

                  {/* Preview Grid */}
                  {galleryPhotos.length > 0 && (
                    <div
                      data-testid="gallery-preview-grid"
                      className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 pt-2"
                    >
                      {galleryPhotos.map((photo, idx) => {
                        const isCover = coverPhotoId ? coverPhotoId === photo.id : idx === 0;
                        return (
                          <div
                            key={photo.id}
                            data-testid="gallery-photo-card"
                            className={`rounded-xl overflow-hidden border bg-white dark:bg-slate-900 flex flex-col ${
                              isCover
                                ? 'border-blue-600 ring-2 ring-blue-600/20'
                                : 'border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                              <img
                                src={photo.uploadedUrl || photo.previewUrl}
                                alt={photo.name}
                                className="w-full h-full object-cover"
                              />

                              <button
                                type="button"
                                aria-label={`Set ${photo.name} as cover photo`}
                                onClick={() => setCoverPhotoId(photo.id)}
                                className={`absolute top-2 left-2 px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs transition-colors ${
                                  isCover
                                    ? 'bg-blue-700 text-white'
                                    : 'bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:bg-blue-700 hover:text-white'
                                }`}
                              >
                                <Star className="w-3 h-3" />
                                <span>{isCover ? 'Cover' : 'Set Cover'}</span>
                              </button>

                              <button
                                type="button"
                                aria-label={`Remove ${photo.name}`}
                                onClick={() => handleRemoveGalleryPhoto(photo.id)}
                                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="p-2.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate" title={photo.name}>
                                  {photo.name}
                                </p>
                                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                                  {formatFileSize(photo.size)}
                                </span>
                              </div>

                              {photo.status === 'uploading' && (
                                <div className="space-y-1">
                                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                    <div
                                      className="h-full bg-blue-700 transition-all duration-150"
                                      style={{ width: `${photo.progress}%` }}
                                    />
                                  </div>
                                  <p className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">
                                    Uploading... {photo.progress}%
                                  </p>
                                </div>
                              )}

                              {photo.status === 'uploaded' && (
                                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Uploaded</span>
                                </p>
                              )}

                              {photo.status === 'error' && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] text-red-600 leading-snug">
                                    {photo.error || 'Upload failed'}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => handleRetryGalleryPhoto(photo)}
                                    className="px-2.5 py-1 rounded-md bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3 h-3" /> Retry
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: Identity Verification */}
            {proStep === 5 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Step 5: Identity Verification
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    For customer safety, verification documents are encrypted and reviewed solely by our internal Admin team. We never store your full Aadhaar number in plain text.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label htmlFor="kyc-front" className="block text-xs font-semibold">
                      Aadhaar Card Front Image *
                    </label>
                    <input
                      id="kyc-front"
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleKycUpload('front', e)}
                      className="text-xs w-full"
                    />
                    {aadhaarFrontImage && (
                      <img
                        src={aadhaarFrontImage}
                        alt="Aadhaar front preview"
                        className="h-24 w-full object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    {errors.aadhaarFrontImage && (
                      <p className="text-xs text-red-600">{errors.aadhaarFrontImage}</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label htmlFor="kyc-back" className="block text-xs font-semibold">
                      Aadhaar Card Back Image *
                    </label>
                    <input
                      id="kyc-back"
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleKycUpload('back', e)}
                      className="text-xs w-full"
                    />
                    {aadhaarBackImage && (
                      <img
                        src={aadhaarBackImage}
                        alt="Aadhaar back preview"
                        className="h-24 w-full object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    {errors.aadhaarBackImage && (
                      <p className="text-xs text-red-600">{errors.aadhaarBackImage}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="kyc-last4" className="block text-xs font-semibold">
                      Last 4 Digits of Aadhaar Only *
                    </label>
                    <input
                      id="kyc-last4"
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={aadhaarLast4}
                      onChange={(e) =>
                        setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="e.g. 4821"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono tracking-widest"
                    />
                    <p className="text-[11px] font-mono text-slate-500">
                      Stored masked as: {maskAadhaarLast4(aadhaarLast4)}
                    </p>
                    {errors.aadhaarLast4 && (
                      <p className="text-xs text-red-600">{errors.aadhaarLast4}</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label htmlFor="kyc-selfie" className="block text-xs font-semibold flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5" /> Live Selfie / Photo *
                    </label>
                    <input
                      id="kyc-selfie"
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={(e) => void handleKycUpload('selfie', e)}
                      className="text-xs w-full"
                    />
                    {selfieImage && (
                      <img
                        src={selfieImage}
                        alt="Live selfie preview"
                        className="h-24 w-24 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                      />
                    )}
                    {errors.selfieImage && (
                      <p className="text-xs text-red-600">{errors.selfieImage}</p>
                    )}
                  </div>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => {
                      setConsentAccepted(e.target.checked);
                      setErrors((prev) => ({ ...prev, consentAccepted: '' }));
                    }}
                    className="mt-1 w-4 h-4 accent-blue-700 shrink-0"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    I consent to Service Company encrypting and securely storing my Aadhaar front/back images, masked last 4 digits ({maskAadhaarLast4(aadhaarLast4)}), and live selfie strictly for internal identity verification and marketplace safety. My full Aadhaar number is never collected or stored in plain text.
                  </span>
                </label>
                {errors.consentAccepted && (
                  <p className="text-xs text-red-600">{errors.consentAccepted}</p>
                )}
              </div>
            )}

            {/* STEP 6: Review & Submit */}
            {proStep === 6 && (
              <div className="space-y-5">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Step 6: Review &amp; Submit Application
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Basic &amp; Contact
                    </p>
                    <p className="font-semibold text-slate-900 dark:text-white">{fullName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                      +91 {normalizeIndianPhone(phone)} (Verified) · {email}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {houseNo}, {area}, {city} - {pincode}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Business Profile
                    </p>
                    <p className="font-semibold text-slate-900 dark:text-white">{businessType}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {experienceYears} yrs exp · Base Visit ₹{pricePerVisit} · Languages: {languages.join(', ')}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Areas: {selectedAreas.join(', ')}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 sm:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Services &amp; Photos
                      </p>
                      <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {workGallery.length} work/shop photos uploaded
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {customServices.length} custom service(s): {customServices.map((s) => `${s.title} (₹${s.price})`).join(', ')}
                    </p>
                    {workGallery.length > 0 && (
                      <div data-testid="review-gallery-thumbnails" className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-1">
                        {workGallery.map((url, idx) => (
                          <div
                            key={`${url}-${idx}`}
                            className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <img
                              src={url}
                              alt={`Review work sample ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {idx === 0 && (
                              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-blue-700/90 text-white text-[10px] font-semibold">
                                Cover
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 sm:col-span-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Identity Verification
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <ShieldCheck className="w-4 h-4" /> Aadhaar Front, Back &amp; Selfie Attached
                    </p>
                    <p className="text-xs font-mono text-slate-600 dark:text-slate-400">
                      Masked ID: {maskAadhaarLast4(aadhaarLast4)} · Consent Confirmed
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Step Footer Navigation */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                {proStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setProStep((s) => Math.max(1, s - 1))}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {proStep === 4 && (isUploadingGallery || workGallery.length < MIN_WORK_PHOTOS) && (
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {isUploadingGallery
                      ? 'Uploading photos, please wait...'
                      : `Upload at least ${MIN_WORK_PHOTOS} valid photos to continue (${MIN_WORK_PHOTOS - workGallery.length} more needed).`}
                  </p>
                )}

                {proStep < 6 ? (
                  <button
                    type="button"
                    disabled={
                      proStep === 4 &&
                      (workGallery.length < MIN_WORK_PHOTOS || isUploadingGallery)
                    }
                    onClick={() => void handleNextProviderStep()}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleProviderFinalSubmit()}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
                  >
                    {submitting ? 'Submitting Application...' : 'Submit Application'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <p className="text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{' '}
          <a
            href={withAppBase('/login')}
            onClick={(e) => {
              e.preventDefault();
              navigate('/login');
            }}
            className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
          >
            Sign In
          </a>
        </p>
      </div>
    </div>
  );
}
