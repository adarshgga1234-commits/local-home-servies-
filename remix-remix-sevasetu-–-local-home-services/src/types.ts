export type Language = 'en' | 'hi';

export type UserRole = 'customer' | 'provider' | 'admin';

export type AddressType = 'Home' | 'Work' | 'Other';

export interface SavedAddress {
  id: string;
  label: AddressType;
  customLabel?: string;
  fullName: string;
  phone: string;
  houseNo: string;
  buildingName?: string;
  street?: string;
  area: string;
  landmark?: string;
  state: string;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
  instructions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SelectedLocation {
  state: string;
  city: string;
  pincode?: string;
  area?: string;
  lat?: number;
  lng?: number;
}

export type ProviderApprovalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'info_requested'
  | 'suspended'
  | 'blocked';

export type BookingStatus = 'Pending' | 'Accepted' | 'Completed' | 'Cancelled' | 'Rejected';

export type BookingStage =
  | 'Booking Confirmed'
  | 'Professional Assigned'
  | 'On the Way'
  | 'Service Started'
  | 'Completed';

export type ServiceGroup = 'home' | 'men' | 'women';

export type BusinessProviderType =
  | 'Salon for Women'
  | 'Salon for Men'
  | "Women's Therapy"
  | "Men's Therapy"
  | 'Appliance Repair'
  | 'Painting'
  | 'Cleaning'
  | 'Home Repair'
  | 'Other';

export type IdProofType = 'Aadhaar' | 'PAN' | 'VoterID' | 'DrivingLicense';

export interface UserProfile {
  uid: string;
  role: UserRole;
  fullName: string;
  phone: string;
  email: string;
  phoneVerified: boolean;
  blocked?: boolean;
  houseNo: string;
  buildingName?: string;
  street?: string;
  area: string;
  landmark?: string;
  state?: string;
  city: string;
  pincode: string;
  lat?: number;
  lng?: number;
  savedAddresses?: SavedAddress[];
  societyId?: string;
  societyName?: string;
  whatsappOptIn?: boolean;
  whatsappOptedOutAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderCustomService {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  price: number;
  durationMins: number;
  imageUrl?: string;
  active: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface ProviderVerificationSummary {
  uid: string;
  idProofType: IdProofType;
  aadhaarLast4: string;
  maskedAadhaar: string;
  consentAccepted: boolean;
  consentTimestamp: string;
  submittedAt: string;
}

export interface RatingBreakdown {
  5: number;
  4: number;
  3: number;
  2: number;
  1: number;
}

export type CertificateType = 'General' | 'Skill India / NSDC / PMKVY';
export type CertificateVerificationStatus = 'Self-declared' | 'Verified by Admin' | 'Rejected';

export interface ProviderCertificate {
  id: string;
  name: string;
  issuer: string;
  year: number;
  certificateType: CertificateType;
  certificateNumber?: string;
  fileUrl: string;
  fileMimeType?: string;
  verificationStatus: CertificateVerificationStatus;
  verifiedAt?: string;
  adminNote?: string;
  createdAt: string;
}

export interface PassportVisibilitySettings {
  showCompletedJobs: boolean;
  showRepeatCustomers: boolean;
  showCategoryBreakdown: boolean;
  showResponseTime: boolean;
  showWorkGallery: boolean;
  showCertificates: boolean;
}

export interface ProviderPublic {
  uid: string;
  fullName: string;
  businessType?: BusinessProviderType;
  photoUrl: string;
  categories: string[];
  skills: string;
  bio?: string;
  languages?: string[];
  availability?: 'Today' | 'Tomorrow';
  distanceKm?: number;
  workGallery?: string[];
  ratingBreakdown?: RatingBreakdown;
  experienceYears: number;
  pricePerVisit: number;
  state?: string;
  cities?: string[];
  areas: string[];
  servicePincodes?: string[];
  lat?: number;
  lng?: number;
  workingDays: string[];
  workingHours: string;
  holidays?: string[];
  customServices?: ProviderCustomService[];
  whatsappPhone: string;
  ratingAvg: number;
  reviewCount: number;
  lastReviewId?: string;
  status: ProviderApprovalStatus;
  reviewComment?: string;
  aadhaarMasked?: string;
  availableForEmergency?: boolean;
  responseTimeMins?: number;
  recommendationsCount?: number;
  certificates?: ProviderCertificate[];
  passportVisibility?: PassportVisibilitySettings;
  isDemo?: boolean;
  gender?: 'male' | 'female';
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  nameEn: string;
  nameHi: string;
  descriptionEn: string;
  descriptionHi: string;
  iconKey: string;
  group?: ServiceGroup;
  ratingAvg?: number;
  basePrice: number;
  imageUrl?: string;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServicePackage {
  id: string;
  name: string;
  price: number;
  durationMins: number;
  summary: string;
}

export interface ServiceItem {
  id: string;
  categoryId: string;
  titleEn: string;
  titleHi: string;
  descriptionEn: string;
  descriptionHi: string;
  price: number;
  durationMins: number;
  packages?: ServicePackage[];
  imageUrl?: string;
  providerId?: string;
  popular: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethod =
  | 'online_upi'
  | 'online_card'
  | 'online_netbanking'
  | 'online_wallet'
  | 'pay_after_service';

export type PaymentStatus = 'Paid' | 'Pending' | 'Pay on Visit';

export interface PriceTableRule {
  categoryId: string;
  categoryName: string;
  baseInspectionFee: number;
  minPrice: number;
  maxPrice: number;
  typicalTimeMins: number;
  commonParts: string[];
  notes: string;
  updatedAt: string;
}

export interface PriceEstimateResult {
  id: string;
  categoryId: string;
  categoryName: string;
  probableProblem: string;
  minPriceInr: number;
  maxPriceInr: number;
  estimatedTime: string;
  partsNeeded: string[];
  source: 'gemini_vision' | 'anthropic_vision' | 'rule_based_fallback';
  disclaimer: string;
  photos?: string[];
  description?: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  bookingCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  providerId: string;
  providerName: string;
  providerPhone: string;
  serviceId: string;
  serviceTitle: string;
  packageName?: string;
  categoryId: string;
  price: number;
  date: string;
  timeSlot: string;
  state?: string;
  city?: string;
  pincode?: string;
  address: string;
  area: string;
  buildingName?: string;
  street?: string;
  landmark?: string;
  addressType?: AddressType;
  instructions?: string;
  customerLat?: number;
  customerLng?: number;
  providerLat?: number;
  providerLng?: number;
  providerLocationUpdatedAt?: string;
  trackingActive?: boolean;
  etaMinutes?: number;
  distanceKm?: number;
  notes: string;
  status: BookingStatus;
  liveStage?: BookingStage;
  acceptedAt?: string;
  completedAt?: string;
  completionOtp?: string;
  completionOtpVerified?: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  paidAt?: string;
  reassignedFrom?: string;
  reviewed: boolean;
  estimateData?: PriceEstimateResult;
  estimatePhotos?: string[];
  overchargeAlert?: boolean;
  overchargePercent?: number;
  emergencyId?: string;
  emergencySurcharge?: number;
  quoteRequestId?: string;
  groupBookingId?: string;
  societyId?: string;
  reminder24hSentAt?: string;
  reminder1hSentAt?: string;
  onTheWayNotifiedAt?: string;
  paymentReceiptNotifiedAt?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BookingLocationBroadcast {
  bookingId: string;
  providerId: string;
  providerLat: number;
  providerLng: number;
  customerLat?: number;
  customerLng?: number;
  distanceKm?: number;
  etaMinutes?: number;
  trackingActive: boolean;
  updatedAt: string;
}

export interface AreaWaitlistEntry {
  id: string;
  state: string;
  city: string;
  pincode?: string;
  contact: string;
  categorySlug?: string;
  createdAt: string;
}

export interface Review {
  id: string;
  bookingId: string;
  providerId: string;
  customerId: string;
  customerName: string;
  societyId?: string;
  societyName?: string;
  rating: number;
  comment: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface InAppNotification {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: 'application' | 'booking' | 'system' | 'emergency' | 'quote' | 'group' | 'whatsapp';
  read: boolean;
  link?: string;
  createdAt: string;
}

export interface AdminActivityLog {
  id: string;
  adminUid: string;
  action: string;
  targetType:
    | 'provider'
    | 'customer'
    | 'category'
    | 'service'
    | 'booking'
    | 'review'
    | 'settings'
    | 'emergency'
    | 'quote'
    | 'society'
    | 'group'
    | 'certificate'
    | 'estimator';
  targetId: string;
  details: string;
  createdAt: string;
}

export interface PlatformSettings {
  requireServiceApproval: boolean;
  demoMode?: boolean;
}

export interface NotificationDispatchRecord {
  id: string;
  bookingCode: string;
  event:
    | 'booking_created'
    | 'booking_accepted'
    | 'booking_completed'
    | 'booking_cancelled'
    | 'booking_rejected'
    | 'booking_on_the_way'
    | 'payment_receipt'
    | 'reminder_24h'
    | 'reminder_1h';
  channels: Array<{
    recipientRole: 'customer' | 'provider' | 'admin';
    phone: string;
    channel: 'whatsapp_cloud' | 'twilio_whatsapp' | 'twilio_sms' | 'sandbox_log';
    delivered: boolean;
    messagePreview: string;
  }>;
  timestamp: string;
}

export type EmergencyProblemOption =
  | 'Pipe Leak'
  | 'Power Cut or Short Circuit'
  | 'Gas or Water Heater Problem'
  | 'Lock or Door Problem'
  | 'Fan or AC Failure'
  | 'Other';

export interface EmergencySettings {
  enabled: boolean;
  surchargeInr: number;
  widenIntervalSeconds: number;
}

export interface EmergencyRequest {
  id: string;
  emergencyCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  problemType: EmergencyProblemOption;
  categoryId: string;
  description: string;
  city: string;
  state: string;
  pincode?: string;
  address: string;
  lat: number;
  lng: number;
  surchargeInr: number;
  currentRadiusKm: number;
  radiusExpandedAt?: string;
  alertedProviderUids: string[];
  status: 'searching' | 'accepted' | 'completed' | 'cancelled' | 'expired';
  acceptedProviderId?: string;
  acceptedProviderName?: string;
  acceptedProviderPhone?: string;
  acceptedAt?: string;
  bookingId?: string;
  completionOtp?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteSettings {
  expiryHours: number;
}

export interface ProviderQuote {
  id: string;
  providerId: string;
  providerName: string;
  providerPhoto?: string;
  providerRating: number;
  providerExperienceYears: number;
  providerDistanceKm: number;
  price: number;
  estimatedTime: string;
  message: string;
  proposedTimeSlot: string;
  overchargeAlert?: boolean;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  counterOfferUsed?: boolean;
  counterOfferPrice?: number;
  counterOfferNote?: string;
  counterStatus?: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface QuoteRequest {
  id: string;
  requestCode: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  categoryId: string;
  categoryName: string;
  description: string;
  photos: string[];
  state: string;
  city: string;
  pincode: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  preferredDate: string;
  preferredTimeSlot: string;
  budgetInr?: number;
  estimateData?: PriceEstimateResult;
  status: 'open' | 'awarded' | 'cancelled' | 'expired';
  quotes: ProviderQuote[];
  acceptedQuoteId?: string;
  bookingId?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface Society {
  id: string;
  name: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  joinCode: string;
  status: 'approved' | 'pending' | 'rejected';
  createdByUid: string;
  createdByName: string;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderRecommendation {
  id: string;
  providerId: string;
  customerId: string;
  societyId: string;
  bookingId: string;
  createdAt: string;
}

export interface ProviderPassportSummary {
  providerId: string;
  totalCompletedJobs: number;
  averageRating: number;
  totalReviews: number;
  ratingTrend: Array<{ period: string; avgRating: number; count: number }>;
  repeatCustomersCount: number;
  jobsByCategory: Array<{ categoryId: string; categoryName: string; count: number }>;
  yearsOnPlatform: number;
  responseTimeMins: number;
  workGallery: string[];
  certificates: ProviderCertificate[];
  visibility: PassportVisibilitySettings;
  recommendationsCount: number;
}

export interface GroupBookingTier {
  minParticipants: number;
  discountPercent: number;
}

export interface GroupBookingSettings {
  tiers: GroupBookingTier[];
}

export interface GroupBookingParticipant {
  userId: string;
  userName: string;
  phone: string;
  address: string;
  area: string;
  pincode: string;
  preferredDate: string;
  preferredTimeSlot: string;
  joinedAt: string;
  bookingId?: string;
}

export interface GroupBooking {
  id: string;
  inviteCode: string;
  title: string;
  categoryId: string;
  serviceId: string;
  serviceTitle: string;
  basePrice: number;
  societyId?: string;
  societyName?: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  startDate: string;
  endDate: string;
  deadline: string;
  minParticipants: number;
  creatorId: string;
  creatorName: string;
  status: 'open' | 'ready_for_provider' | 'confirmed' | 'cancelled' | 'expired';
  acceptedProviderId?: string;
  acceptedProviderName?: string;
  appliedDiscountPercent: number;
  participants: GroupBookingParticipant[];
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppChatMessage {
  id: string;
  phone: string;
  direction: 'inbound' | 'outbound';
  text: string;
  channel: string;
  createdAt: string;
}
