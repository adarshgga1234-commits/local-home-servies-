import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Building2,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Home,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Radio,
  Star,
  ThumbsUp,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AddressForm, type AddressFormValues } from '../components/AddressForm';
import { LiveTrackingMap } from '../components/LiveTrackingMap';
import { LocationMapPicker } from '../components/LocationMapPicker';
import { LocationSelector } from '../components/LocationSelector';
import { PaymentModal, type PaymentSuccessResult } from '../components/PaymentModal';
import { PasswordField } from '../components/PasswordField';
import { useApp } from '../context/AppContext';
import { getCityCoordinates, getStateForCity, normalizeIndianCityName, normalizeIndianStateName } from '../data/indianCities';
import { TIME_SLOTS } from '../data/seedCatalog';
import type { Booking, BookingStage, SavedAddress } from '../types';
import { formatSavedAddressLine } from '../utils/location';
import {
  BOOKING_TIMELINE_STAGES,
  canCustomerCancelBooking,
  deriveBookingStage,
  getBookingStageIndex,
  getLocalDateString,
  isValidEmail,
  isValidMobileNumber,
  normalizeIndianPhone,
} from '../utils/validation';

type BookingFilterTab = 'upcoming' | 'completed' | 'cancelled';

export function CustomerDashboard() {
  const {
    user,
    bookings,
    societies,
    selectedLocation,
    setSelectedLocation,
    updateBookingStatus,
    rescheduleBooking,
    updateBookingStage,
    completeBookingWithOtp,
    markBookingPaid,
    submitReview,
    updateUserProfile,
    setUserSociety,
    recommendProviderToSociety,
    toggleWhatsappOptIn,
    addSavedAddress,
    updateSavedAddress,
    deleteSavedAddress,
    linkPhoneWithOtp,
    linkEmailAndPassword,
    logout,
    navigate,
    openAuthModal,
    pushToast,
  } = useApp();

  const [section, setSection] = useState<'bookings' | 'addresses' | 'profile'>('bookings');
  const [bookingTab, setBookingTab] = useState<BookingFilterTab>('upcoming');

  const [reviewingBookingId, setReviewingBookingId] = useState<string | null>(null);
  const [payingBooking, setPayingBooking] = useState<Booking | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Reschedule state
  const [reschedulingBookingId, setReschedulingBookingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(getLocalDateString());
  const [rescheduleSlot, setRescheduleSlot] = useState(TIME_SLOTS[0]);
  const [savingReschedule, setSavingReschedule] = useState(false);

  // OTP Verification Demo state per booking
  const [otpModalBookingId, setOtpModalBookingId] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [recommendedIds, setRecommendedIds] = useState<Record<string, boolean>>({});
  const [togglingWhatsapp, setTogglingWhatsapp] = useState(false);
  const [updatingSociety, setUpdatingSociety] = useState(false);

  // Saved Addresses CRUD state
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [houseNo, setHouseNo] = useState(user?.houseNo || '');
  const [buildingName, setBuildingName] = useState(user?.buildingName || '');
  const [street, setStreet] = useState(user?.street || '');
  const [area, setArea] = useState(user?.area || '');
  const [landmark, setLandmark] = useState(user?.landmark || '');
  const [stateName, setStateName] = useState(user?.state || getStateForCity(user?.city || 'Delhi'));
  const [city, setCity] = useState(user?.city || 'Delhi');
  const [pincode, setPincode] = useState(user?.pincode || '110001');
  const [lat, setLat] = useState<number>(
    user?.lat ?? getCityCoordinates(user?.city || 'Delhi', user?.state).lat
  );
  const [lng, setLng] = useState<number>(
    user?.lng ?? getCityCoordinates(user?.city || 'Delhi', user?.state).lng
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Connected Sign-In Linking State (Email <-> Phone OTP)
  const [linkPhoneInput, setLinkPhoneInput] = useState(user?.phone || '');
  const [linkPhoneOtpSent, setLinkPhoneOtpSent] = useState(false);
  const [linkPhoneOtpCode, setLinkPhoneOtpCode] = useState('');
  const [linkPhonePreviewOtp, setLinkPhonePreviewOtp] = useState<string | null>(null);
  const [linkingPhone, setLinkingPhone] = useState(false);

  const [linkEmailInput, setLinkEmailInput] = useState(
    user?.email && !user.email.endsWith('@mobile.servicecompany.in') ? user.email : ''
  );
  const [linkNewPassword, setLinkNewPassword] = useState('');
  const [linkingEmail, setLinkingEmail] = useState(false);

  useEffect(() => {
    if (user) {
      const nextCity = normalizeIndianCityName(user.city || 'Delhi', user.state);
      const nextState = normalizeIndianStateName(user.state || getStateForCity(nextCity));
      const coords = getCityCoordinates(nextCity, nextState);
      setFullName(user.fullName || '');
      setHouseNo(user.houseNo || '');
      setBuildingName(user.buildingName || '');
      setStreet(user.street || '');
      setArea(user.area || '');
      setLandmark(user.landmark || '');
      setStateName(nextState);
      setCity(nextCity);
      setPincode(user.pincode || '110001');
      setLat(typeof user.lat === 'number' ? user.lat : coords.lat);
      setLng(typeof user.lng === 'number' ? user.lng : coords.lng);
      setLinkPhoneInput(user.phone || '');
      if (user.email && !user.email.endsWith('@mobile.servicecompany.in')) {
        setLinkEmailInput(user.email);
      }
    }
  }, [user]);

  const uniqueBookings = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) {
      if (b?.id) map.set(b.id, b);
    }
    return Array.from(map.values());
  }, [bookings]);

  const upcomingBookings = useMemo(
    () => uniqueBookings.filter((b) => b.status === 'Pending' || b.status === 'Accepted'),
    [uniqueBookings]
  );
  const completedBookings = useMemo(
    () => uniqueBookings.filter((b) => b.status === 'Completed'),
    [uniqueBookings]
  );
  const cancelledBookings = useMemo(
    () => uniqueBookings.filter((b) => b.status === 'Cancelled' || b.status === 'Rejected'),
    [uniqueBookings]
  );

  const displayedBookings = useMemo(() => {
    if (bookingTab === 'completed') return completedBookings;
    if (bookingTab === 'cancelled') return cancelledBookings;
    return upcomingBookings;
  }, [bookingTab, upcomingBookings, completedBookings, cancelledBookings]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Sign in to view My Bookings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Track live service status, manage reschedules, view completion OTPs, and submit reviews.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
        >
          Sign In / Sign Up
        </button>
      </div>
    );
  }

  const handleCancel = async (bookingId: string) => {
    try {
      await updateBookingStatus(bookingId, 'Cancelled');
      pushToast('info', 'Booking cancelled.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to cancel booking');
    }
  };

  const openReschedule = (bk: Booking) => {
    setReschedulingBookingId(reschedulingBookingId === bk.id ? null : bk.id);
    setRescheduleDate(bk.date);
    setRescheduleSlot(bk.timeSlot);
  };

  const handleSaveReschedule = async (e: FormEvent, bookingId: string) => {
    e.preventDefault();
    setSavingReschedule(true);
    try {
      await rescheduleBooking(bookingId, rescheduleDate, rescheduleSlot);
      pushToast('success', `Rescheduled to ${rescheduleDate} (${rescheduleSlot}).`);
      setReschedulingBookingId(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to reschedule');
    } finally {
      setSavingReschedule(false);
    }
  };

  const handleAdvanceStage = async (bk: Booking) => {
    const currentIdx = getBookingStageIndex(bk);
    const liveStages: BookingStage[] = [
      'Booking Confirmed',
      'Professional Assigned',
      'On the Way',
      'Service Started',
    ];
    const nextIdx = Math.min(liveStages.length - 1, currentIdx + 1);
    const nextStage = liveStages[nextIdx];
    try {
      await updateBookingStage(bk.id, nextStage);
      pushToast('info', `Live status updated: ${nextStage}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update stage');
    }
  };

  const handleVerifyCompletionOtp = async (e: FormEvent, bookingId: string) => {
    e.preventDefault();
    setOtpError('');
    setVerifyingOtp(true);
    try {
      await completeBookingWithOtp(bookingId, otpInput.trim(), true);
      pushToast('success', 'Completion OTP verified! Booking marked Completed.');
      setOtpModalBookingId(null);
      setOtpInput('');
      setBookingTab('completed');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Incorrect Completion OTP';
      setOtpError(msg);
      pushToast('error', msg);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleBookingPaid = async (payment: PaymentSuccessResult) => {
    if (!payingBooking) return;
    try {
      await markBookingPaid(payingBooking.id, payment);
      pushToast('success', `Payment received (${payment.paymentRef}).`);
      setPayingBooking(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not update payment status');
    }
  };

  const handleSubmitReview = async (e: FormEvent, bookingId: string) => {
    e.preventDefault();
    if (comment.trim().length < 2) {
      pushToast('error', 'Please enter a short review comment.');
      return;
    }
    try {
      await submitReview(bookingId, rating, comment.trim());
      pushToast('success', 'Thank you! Your review now appears on the professional’s profile.');
      setReviewingBookingId(null);
      setComment('');
      setRating(5);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to submit review');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile({
        fullName,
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
      });
      pushToast('success', 'Profile updated successfully.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendLinkPhoneOtp = async () => {
    const cleanPhone = normalizeIndianPhone(linkPhoneInput);
    if (!isValidMobileNumber(cleanPhone)) {
      pushToast('error', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setLinkingPhone(true);
    try {
      const resp = await fetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not send OTP.');
      setLinkPhoneOtpSent(true);
      setLinkPhonePreviewOtp(json.previewOtp || null);
      pushToast('info', json.previewOtp ? `OTP sent (preview: ${json.previewOtp})` : 'OTP sent to your mobile.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLinkingPhone(false);
    }
  };

  const handleVerifyLinkPhone = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizeIndianPhone(linkPhoneInput);
    if (!isValidMobileNumber(cleanPhone) || linkPhoneOtpCode.trim().length !== 6) {
      pushToast('error', 'Enter your 10-digit mobile number and 6-digit OTP.');
      return;
    }
    setLinkingPhone(true);
    try {
      await linkPhoneWithOtp(cleanPhone, linkPhoneOtpCode.trim());
      setLinkPhoneOtpSent(false);
      setLinkPhoneOtpCode('');
      setLinkPhonePreviewOtp(null);
      pushToast('success', 'Mobile number verified & linked to your account.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not link mobile number.');
    } finally {
      setLinkingPhone(false);
    }
  };

  const handleLinkEmailPassword = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = linkEmailInput.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      pushToast('error', 'Please enter a valid email');
      return;
    }
    if (linkNewPassword && linkNewPassword.length < 8) {
      pushToast('error', 'Password must be at least 8 characters long.');
      return;
    }
    setLinkingEmail(true);
    try {
      await linkEmailAndPassword(cleanEmail, linkNewPassword || undefined);
      setLinkNewPassword('');
      pushToast('success', 'Email linked! You can now log in with Email & Password or Google using this same account.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not link email.');
    } finally {
      setLinkingEmail(false);
    }
  };

  const handleAddressFormSubmit = async (values: AddressFormValues) => {
    setSavingAddress(true);
    try {
      if (editingAddress) {
        await updateSavedAddress(editingAddress.id, values);
        pushToast('success', 'Address updated.');
      } else {
        await addSavedAddress(values);
        pushToast('success', 'New address added to your address book.');
      }
      setAddressFormOpen(false);
      setEditingAddress(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not save address');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    try {
      await deleteSavedAddress(addrId);
      pushToast('info', 'Address deleted.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to delete address');
    }
  };

  const handleSetDefaultAddress = async (addr: SavedAddress) => {
    try {
      await updateSavedAddress(addr.id, { isDefault: true });
      setSelectedLocation({
        state: addr.state,
        city: addr.city,
        pincode: addr.pincode,
        lat: addr.lat,
        lng: addr.lng,
      });
      pushToast('success', `Default address updated to ${addr.city} (${addr.pincode}).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to update default address');
    }
  };

  const savedAddresses = user.savedAddresses || [];
  const defaultAddress = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Live Real-Time Tracking Active · {user.city}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
            My Bookings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Signed in as {user.fullName}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/book')}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            New Booking
          </button>
          <button
            type="button"
            onClick={logout}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Section Switcher + Upcoming / Completed / Cancelled Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {section === 'bookings' ? (
          <div
            role="tablist"
            aria-label="Booking categories"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl w-fit"
          >
            <button
              type="button"
              role="tab"
              aria-selected={bookingTab === 'upcoming'}
              onClick={() => setBookingTab('upcoming')}
              className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                bookingTab === 'upcoming'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Upcoming ({upcomingBookings.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bookingTab === 'completed'}
              onClick={() => setBookingTab('completed')}
              className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                bookingTab === 'completed'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Completed ({completedBookings.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bookingTab === 'cancelled'}
              onClick={() => setBookingTab('cancelled')}
              className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                bookingTab === 'cancelled'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Cancelled ({cancelledBookings.length})
            </button>
          </div>
        ) : section === 'addresses' ? (
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Saved Addresses ({savedAddresses.length})
          </h2>
        ) : (
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Account Profile Settings
          </h2>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('bookings')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold ${
              section === 'bookings'
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            My Bookings
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('addresses');
              setAddressFormOpen(false);
              setEditingAddress(null);
            }}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold ${
              section === 'addresses'
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            Saved Addresses ({savedAddresses.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold ${
              section === 'profile'
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            Edit Profile
          </button>
        </div>
      </div>

      {section === 'bookings' ? (
        displayedBookings.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              No {bookingTab} bookings found
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {bookingTab === 'upcoming'
                ? 'Book verified salon, repair, painting, or home cleaning professionals in your city.'
                : `Bookings you mark as ${bookingTab} will appear here automatically.`}
            </p>
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
            >
              Explore Services
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {displayedBookings.map((bk) => {
              const stageIndex = getBookingStageIndex(bk);
              const currentStageLabel = deriveBookingStage(bk);
              const isCancelled = bk.status === 'Cancelled' || bk.status === 'Rejected';
              const isCompleted = bk.status === 'Completed';

              return (
                <article
                  key={bk.id}
                  data-testid={`booking-card-${bk.bookingCode}`}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
                >
                  {/* Top Info Row */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {bk.bookingCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{bk.date}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{bk.timeSlot}</span>
                      </div>
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                        {bk.serviceTitle}
                        {bk.packageName ? ` · ${bk.packageName}` : ''}
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        Professional:{' '}
                        <button
                          type="button"
                          onClick={() => navigate(`/provider/${encodeURIComponent(bk.providerId)}`)}
                          className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          {bk.providerName}
                        </button>{' '}
                        · {bk.area}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Address: {bk.address}
                      </p>
                      {bk.estimateData && (
                        <div className="mt-2 p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs space-y-1">
                          <p className="font-semibold text-blue-900 dark:text-blue-200 inline-flex items-center gap-1.5">
                            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Fair Estimate: ₹{bk.estimateData.minPriceInr}–₹{bk.estimateData.maxPriceInr} ·{' '}
                              {bk.estimateData.probableProblem}
                            </span>
                          </p>
                          {bk.estimatePhotos && bk.estimatePhotos.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {bk.estimatePhotos.map((pUrl, idx) => (
                                <img
                                  key={`${pUrl}-${idx}`}
                                  src={pUrl}
                                  alt={`Problem sample ${idx + 1}`}
                                  className="w-10 h-10 rounded-lg object-cover border border-blue-200 dark:border-blue-800"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                      <span className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                        ₹{bk.price}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          isCompleted
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isCancelled
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : isCancelled ? (
                          <XCircle className="w-4 h-4" />
                        ) : (
                          <Clock className="w-4 h-4" />
                        )}
                        <span>{isCancelled ? bk.status : currentStageLabel}</span>
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          bk.paymentStatus === 'Paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Payment: {bk.paymentStatus || 'Pay on Visit'}
                        {bk.paymentRef ? ` · ${bk.paymentRef}` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Real-Time 5-Stage Status Timeline */}
                  {!isCancelled && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Live Service Timeline
                        </span>
                        <span className="font-mono text-blue-700 dark:text-blue-400 font-semibold">
                          Stage {stageIndex + 1} of 5
                        </span>
                      </div>
                      <ol className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {BOOKING_TIMELINE_STAGES.map((stageName, idx) => {
                          const reached = idx <= stageIndex;
                          return (
                            <li
                              key={stageName}
                              className={`p-2 rounded-lg border text-center transition-colors ${
                                reached
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              <div className="text-[11px] font-mono font-bold mb-0.5">
                                0{idx + 1}
                              </div>
                              <div className="text-[11px] font-semibold leading-tight">
                                {stageName}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  )}

                  {/* Real-Time Live Arrival Map when On the Way or tracking is active */}
                  {!isCancelled && !isCompleted && (currentStageLabel === 'On the Way' || bk.trackingActive) && (
                    <LiveTrackingMap
                      customerLat={
                        bk.customerLat ??
                        defaultAddress?.lat ??
                        selectedLocation.lat ??
                        getCityCoordinates(bk.city || selectedLocation.city, bk.state).lat
                      }
                      customerLng={
                        bk.customerLng ??
                        defaultAddress?.lng ??
                        selectedLocation.lng ??
                        getCityCoordinates(bk.city || selectedLocation.city, bk.state).lng
                      }
                      providerLat={bk.providerLat}
                      providerLng={bk.providerLng}
                      providerName={bk.providerName}
                      customerAddress={bk.address}
                      trackingActive={bk.trackingActive}
                      updatedAt={bk.providerLocationUpdatedAt}
                      distanceKm={bk.distanceKm}
                      etaMinutes={bk.etaMinutes}
                    />
                  )}

                  {/* Service Completion OTP Display */}
                  {(bk.status === 'Pending' || bk.status === 'Accepted') && bk.completionOtp && (
                    <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <KeyRound
                          className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-xs font-bold text-blue-950 dark:text-blue-200">
                            Service Completion OTP
                          </p>
                          <p className="text-xs text-blue-900 dark:text-blue-300 mt-0.5">
                            Share this OTP with the professional only after the service is completed.
                          </p>
                        </div>
                      </div>
                      <span
                        data-testid={`booking-otp-${bk.bookingCode}`}
                        className="px-4 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 font-mono text-xl font-bold tracking-widest text-blue-800 dark:text-blue-300 self-start sm:self-center"
                      >
                        {bk.completionOtp}
                      </span>
                    </div>
                  )}

                  {isCompleted && bk.completionOtpVerified && (
                    <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5 w-fit">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Completed · Verified with your 4-digit Completion OTP</span>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                    {bk.paymentStatus !== 'Paid' && !isCancelled && (
                      <button
                        type="button"
                        onClick={() => setPayingBooking(bk)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pay Now (₹{bk.price})</span>
                      </button>
                    )}

                    {!isCancelled && !isCompleted && (
                      <>
                        {stageIndex < 3 && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStage(bk)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30"
                          >
                            Advance Live Stage
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOtpModalBookingId(otpModalBookingId === bk.id ? null : bk.id);
                            setOtpInput('');
                            setOtpError('');
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Verify Completion OTP</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openReschedule(bk)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reschedule</span>
                        </button>
                        {canCustomerCancelBooking(bk) ? (
                          <button
                            type="button"
                            onClick={() => handleCancel(bk.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            Cancel Booking
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-amber-700 dark:text-amber-400 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30">
                            Service started — cannot cancel
                          </span>
                        )}
                      </>
                    )}

                    {isCompleted && !bk.reviewed && (
                      <button
                        type="button"
                        onClick={() =>
                          setReviewingBookingId(reviewingBookingId === bk.id ? null : bk.id)
                        }
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                      >
                        Rate & Review
                      </button>
                    )}

                    {bk.reviewed && (
                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                        Review published on profile
                      </span>
                    )}

                    {isCompleted && user.societyId && (
                      <button
                        type="button"
                        disabled={Boolean(recommendedIds[bk.id])}
                        onClick={async () => {
                          try {
                            await recommendProviderToSociety(bk.providerId);
                            setRecommendedIds((prev) => ({ ...prev, [bk.id]: true }));
                            pushToast('success', 'Recommendation shared with your society neighbours!');
                          } catch (err) {
                            pushToast('error', err instanceof Error ? err.message : 'Could not recommend.');
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{recommendedIds[bk.id] ? 'Recommended to neighbours' : 'Recommend to neighbours'}</span>
                      </button>
                    )}
                  </div>

                  {/* Inline Reschedule Panel */}
                  {reschedulingBookingId === bk.id && (
                    <form
                      onSubmit={(e) => handleSaveReschedule(e, bk.id)}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Reschedule Booking {bk.bookingCode}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="date"
                          min={getLocalDateString()}
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                        />
                        <select
                          value={rescheduleSlot}
                          onChange={(e) => setRescheduleSlot(e.target.value)}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                        >
                          {TIME_SLOTS.map((slot) => (
                            <option key={slot} value={slot}>
                              {slot}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingReschedule}
                          className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                        >
                          {savingReschedule ? 'Saving...' : 'Confirm New Slot'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReschedulingBookingId(null)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Inline Professional OTP Verification Form (Customer Demo / Verification Test) */}
                  {otpModalBookingId === bk.id && (
                    <form
                      onSubmit={(e) => handleVerifyCompletionOtp(e, bk.id)}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Enter Customer&apos;s 4-Digit Completion OTP (Professional Verification)
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Only exact match marks the service as Completed. Wrong codes are rejected with an error.
                        </p>
                      </div>
                      {otpError && (
                        <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                          {otpError}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={otpInput}
                          onChange={(e) => {
                            setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                            setOtpError('');
                          }}
                          placeholder="Enter 4-digit OTP"
                          className="w-40 min-h-[42px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base tracking-widest text-center"
                        />
                        <button
                          type="submit"
                          disabled={verifyingOtp || otpInput.length !== 4}
                          className="min-h-[42px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {verifyingOtp ? 'Verifying...' : 'Complete Service'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Rate & Review Form */}
                  {reviewingBookingId === bk.id && (
                    <form
                      onSubmit={(e) => handleSubmitReview(e, bk.id)}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Your Rating:
                        </span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            aria-label={`Rate ${star} stars`}
                            onClick={() => setRating(star)}
                            className="p-1"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                star <= rating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Share how the service went..."
                        className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                      <button
                        type="submit"
                        className="min-h-[38px] px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold"
                      >
                        Submit Review
                      </button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : section === 'addresses' ? (
        <div className="space-y-6">
          {!addressFormOpen && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Save multiple Home, Work, or custom locations with exact map coordinates for faster checkout.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingAddress(null);
                  setAddressFormOpen(true);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Address</span>
              </button>
            </div>
          )}

          {addressFormOpen && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {editingAddress ? 'Edit Saved Address' : 'Add a New Service Address'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setAddressFormOpen(false);
                    setEditingAddress(null);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Close
                </button>
              </div>
              <AddressForm
                initialValues={
                  editingAddress || {
                    fullName: user.fullName,
                    phone: user.phone,
                    state: selectedLocation.state || stateName,
                    city: selectedLocation.city || city,
                    pincode: selectedLocation.pincode || user.pincode || '',
                  }
                }
                submitting={savingAddress}
                submitLabel={editingAddress ? 'Update Address' : 'Save Address'}
                onSubmit={handleAddressFormSubmit}
                onCancel={() => {
                  setAddressFormOpen(false);
                  setEditingAddress(null);
                }}
              />
            </div>
          )}

          {savedAddresses.length === 0 && !addressFormOpen ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                No saved addresses yet
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Add your doorstep address with State, City, 6-digit Pincode, and map pin for instant booking.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedAddresses.map((addr) => {
                const LabelIcon =
                  addr.label === 'Work' ? Briefcase : addr.label === 'Home' ? Home : MapPin;
                const badgeText =
                  addr.label === 'Other' && addr.customLabel ? addr.customLabel : addr.label;
                return (
                  <article
                    key={addr.id}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 space-y-3 flex flex-col justify-between ${
                      addr.isDefault
                        ? 'border-blue-600 ring-1 ring-blue-600/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200">
                          <LabelIcon className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                          <span>{badgeText}</span>
                        </span>
                        {addr.isDefault && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Default Address
                          </span>
                        )}
                      </div>

                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {addr.fullName}{' '}
                        <span className="font-mono text-xs font-normal text-slate-500 ml-1">
                          +91 {addr.phone}
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {formatSavedAddressLine(addr)}
                      </p>

                      {addr.instructions && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Note: {addr.instructions}
                        </p>
                      )}

                      {typeof addr.lat === 'number' && typeof addr.lng === 'number' && (
                        <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                          Map Pin: {addr.lat.toFixed(4)}, {addr.lng.toFixed(4)}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefaultAddress(addr)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddress(addr);
                          setAddressFormOpen(true);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(addr.id)}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-400 inline-flex items-center gap-1 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleProfileSave}
          className="max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Full Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prof-house" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                House / Flat No.
              </label>
              <input
                id="prof-house"
                type="text"
                value={houseNo}
                onChange={(e) => setHouseNo(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="prof-bldg" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Building / Society
              </label>
              <input
                id="prof-bldg"
                type="text"
                value={buildingName}
                onChange={(e) => setBuildingName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="prof-area" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Area / Locality
              </label>
              <input
                id="prof-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="prof-landmark" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Landmark
              </label>
              <input
                id="prof-landmark"
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <LocationSelector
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
              if (next.area && !area) setArea(next.area);
              if (typeof next.lat === 'number') setLat(next.lat);
              if (typeof next.lng === 'number') setLng(next.lng);
            }}
          />

          <div className="pt-2">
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
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {section === 'profile' && (
        <div className="max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Connected Sign-In Methods
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Link your mobile number and email to sign in with either OTP, Password, or Google without creating a second account.
            </p>
          </div>

          {/* Link / Verify Phone Number */}
          <form onSubmit={handleVerifyLinkPhone} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label htmlFor="link-phone-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Mobile Number (+91 OTP Login)
              </label>
              {user.phone && user.phoneVerified && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Verified: +91 {user.phone}
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="link-phone-input"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={linkPhoneInput}
                onChange={(e) => setLinkPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="Enter 10-digit mobile number"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
              />
              <button
                type="button"
                disabled={linkingPhone}
                onClick={handleSendLinkPhoneOtp}
                className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold shrink-0"
              >
                {linkingPhone ? 'Sending...' : linkPhoneOtpSent ? 'Resend OTP' : 'Send OTP to Link'}
              </button>
            </div>
            {linkPhoneOtpSent && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                {linkPhonePreviewOtp && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    OTP preview: <strong className="font-mono text-slate-900 dark:text-white" data-testid="link-phone-preview-otp">{linkPhonePreviewOtp}</strong>
                  </p>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="link-phone-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={linkPhoneOtpCode}
                    onChange={(e) => setLinkPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="flex-1 min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    disabled={linkingPhone}
                    className="min-h-[40px] px-4 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                  >
                    Verify &amp; Link Phone
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Link / Update Email & Password */}
          <form onSubmit={handleLinkEmailPassword} className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <label htmlFor="link-email-input" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Email &amp; Password Login
              </label>
              {user.email && !user.email.endsWith('@mobile.servicecompany.in') && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Linked: {user.email}
                </span>
              )}
            </div>
            <input
              id="link-email-input"
              type="email"
              value={linkEmailInput}
              onChange={(e) => setLinkEmailInput(e.target.value)}
              placeholder="you@example.com"
              className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <PasswordField
              id="link-email-password"
              value={linkNewPassword}
              onChange={setLinkNewPassword}
              placeholder="Optional: set/update password (min 8 chars)"
              showStrength
            />
            <button
              type="submit"
              disabled={linkingEmail}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-xs font-semibold"
            >
              {linkingEmail ? 'Saving...' : 'Save Linked Email & Password'}
            </button>
          </form>

          {/* Mohalla / Society Membership & WhatsApp Updates */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  <span>Society / Mohalla Mode</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Current society: <strong>{user.societyName || 'Not joined yet'}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/society')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-semibold"
              >
                Open Society Directory
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                aria-label="Select your society"
                value={user.societyId || ''}
                disabled={updatingSociety}
                onChange={async (e) => {
                  const id = e.target.value;
                  setUpdatingSociety(true);
                  try {
                    await setUserSociety(id || null);
                    pushToast('success', id ? 'Society membership updated!' : 'Left society.');
                  } catch (err) {
                    pushToast('error', err instanceof Error ? err.message : 'Could not update society');
                  } finally {
                    setUpdatingSociety(false);
                  }
                }}
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
              >
                <option value="">None / Outside Society</option>
                {societies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.area}, {s.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>WhatsApp Booking Confirmations &amp; Reminders</span>
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Receive instant booking confirmations, 24h &amp; 1h reminders, and receipts on WhatsApp (+91 {user.phone || 'linked number'}). Reply STOP on WhatsApp anytime to pause.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  disabled={togglingWhatsapp}
                  checked={user.whatsappOptIn !== false}
                  onChange={async (e) => {
                    setTogglingWhatsapp(true);
                    try {
                      await toggleWhatsappOptIn(e.target.checked);
                      pushToast('success', e.target.checked ? 'WhatsApp updates enabled.' : 'WhatsApp updates paused.');
                    } catch (err) {
                      pushToast('error', err instanceof Error ? err.message : 'Failed to update setting');
                    } finally {
                      setTogglingWhatsapp(false);
                    }
                  }}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>{user.whatsappOptIn !== false ? 'Opted In' : 'Opted Out'}</span>
              </label>
            </div>
          </div>
        </div>
      )}

      <PaymentModal
        open={Boolean(payingBooking)}
        amount={payingBooking?.price || 249}
        serviceTitle={payingBooking?.serviceTitle || 'Home Service'}
        customerName={payingBooking?.customerName || user.fullName}
        customerPhone={payingBooking?.customerPhone || user.phone}
        bookingId={payingBooking?.id}
        onClose={() => setPayingBooking(null)}
        onPaymentSuccess={handleBookingPaid}
      />
    </div>
  );
}
