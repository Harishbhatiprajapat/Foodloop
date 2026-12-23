/**
 * FOODLOOP Shared Type Definitions
 * Enterprise-grade food sharing & redistribution platform
 */

export type UserRole = 'DONOR' | 'NGO' | 'VOLUNTEER' | 'ADMIN';

export type DonorCategory =
  | 'RESTAURANT'
  | 'HOTEL'
  | 'HOSTEL'
  | 'CATERER'
  | 'CAMPUS_MESS'
  | 'EVENT_ORGANIZER'
  | 'SUPERMARKET'
  | 'BAKERY';

export type FoodCategory =
  | 'COOKED_MEALS'
  | 'RAW_PRODUCE'
  | 'BAKERY'
  | 'PACKAGED_GOODS'
  | 'DAIRY'
  | 'BEVERAGES';

export type DietaryTag =
  | 'VEGETARIAN'
  | 'VEGAN'
  | 'HALAL'
  | 'KOSHER'
  | 'GLUTEN_FREE'
  | 'NUT_FREE'
  | 'DAIRY_FREE';

export type StorageRequirement =
  | 'HOT_HOLDING'
  | 'REFRIGERATED'
  | 'FROZEN'
  | 'ROOM_TEMPERATURE';

export type ListingStatus =
  | 'DRAFT'
  | 'AVAILABLE'
  | 'RESERVED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'EXPIRED'
  | 'CANCELLED';

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'ASSIGNED_TO_VOLUNTEER'
  | 'PICKED_UP'
  | 'COMPLETED'
  | 'CANCELLED';

export type VolunteerTaskStatus =
  | 'AVAILABLE'
  | 'ACCEPTED'
  | 'EN_ROUTE_PICKUP'
  | 'PICKED_UP'
  | 'EN_ROUTE_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type PickupStatus =
  | 'SCHEDULED'
  | 'EN_ROUTE'
  | 'IN_INSPECTION'
  | 'COMPLETED'
  | 'REJECTED_TEMPERATURE';

export type NotificationType =
  | 'LISTING_AVAILABLE'
  | 'RESERVATION_CONFIRMED'
  | 'PICKUP_DISPATCHED'
  | 'DELIVERY_COMPLETED'
  | 'VERIFICATION_UPDATE'
  | 'URGENT_EXPIRY_ALERT';

export interface GeoLocation {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone?: string;
  avatarUrl?: string;
  verified: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UserProfile = User & {
  organizationName?: string;
  donorCategory?: DonorCategory;
  location?: GeoLocation;
};

export interface Donor {
  id: string;
  userId: string;
  organizationName: string;
  category: DonorCategory;
  fssaiLicense?: string;
  contactPerson: string;
  contactPhone: string;
  location: GeoLocation;
  verified: boolean;
  activeListingsCount: number;
  totalMealsDonated: number;
  co2OffsetKgTotal: number;
  createdAt: string;
  updatedAt: string;
}

export interface NGO {
  id: string;
  userId: string;
  organizationName: string;
  registrationNumber: string;
  darpanId?: string;
  contactPerson: string;
  contactPhone: string;
  beneficiaryCount: number;
  dietaryPreferences: DietaryTag[];
  location: GeoLocation;
  verified: boolean;
  totalMealsReceived: number;
  createdAt: string;
  updatedAt: string;
}

export interface Volunteer {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  vehicleType: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';
  hasThermalCarrier: boolean;
  isAvailable: boolean;
  currentLocation?: GeoLocation;
  completedRescuesCount: number;
  ratingAverage: number;
  totalDistanceKm: number;
  createdAt: string;
  updatedAt: string;
}

export interface FoodListing {
  id: string;
  donorId: string;
  donorName: string;
  donorCategory: DonorCategory;
  title: string;
  description: string;
  category: FoodCategory;
  dietaryTags: DietaryTag[];
  storageRequirement: StorageRequirement;
  quantityValue: number;
  quantityUnit: 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS';
  estimatedServings: number;
  cookedAt?: string;
  expiresAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  pickupLocation: GeoLocation;
  handlingInstructions?: string;
  packagingDetails?: string;
  temperatureCelsius?: number;
  images: string[];
  status: ListingStatus;
  reservedByNgoId?: string;
  reservedAt?: string;
  co2OffsetKgEstimated: number;
  createdAt: string;
  updatedAt: string;
}

export interface Reservation {
  id: string;
  listingId: string;
  ngoId: string;
  ngoName: string;
  volunteerId?: string;
  volunteerName?: string;
  status: ReservationStatus;
  requestedPortions: number;
  notes?: string;
  pickupOtp?: string;
  deliveryOtp?: string;
  reservedAt: string;
  pickedUpAt?: string;
  deliveredAt?: string;
}

export interface Pickup {
  id: string;
  reservationId: string;
  listingId: string;
  volunteerId?: string;
  status: PickupStatus;
  donorLocation: GeoLocation;
  ngoLocation: GeoLocation;
  scheduledPickupTime: string;
  actualPickupTime?: string;
  deliveredTime?: string;
  initialTemperatureCelsius?: number;
  arrivalTemperatureCelsius?: number;
  distanceKm: number;
  verificationOtpUsed: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  actionUrl?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface VolunteerTask {
  id: string;
  reservationId: string;
  listingId: string;
  volunteerId?: string;
  status: VolunteerTaskStatus;
  pickupAddress: GeoLocation;
  deliveryAddress: GeoLocation;
  distanceKm: number;
  estimatedDurationMinutes: number;
  assignedAt?: string;
  completedAt?: string;
}

export interface PlatformImpactMetrics {
  totalMealsSaved: number;
  co2OffsetMetricTons: number;
  totalCo2AvoidedKg?: number;
  totalSuccessfulPickups?: number;
  waterSavedMegaLiters: number;
  activeDonorsCount: number;
  verifiedNgosCount: number;
  activeVolunteersCount: number;
  redistributedWeightKg: number;
}

export type ImpactStatistics = PlatformImpactMetrics;

export interface ImpactTimeSeriesPoint {
  date: string;
  label: string;
  mealsSaved: number;
  weightKg: number;
  pickupsCount: number;
}

export interface ImpactCategoryBreakdown {
  category: string;
  label: string;
  mealsSaved: number;
  weightKg: number;
  co2AvoidedKg: number;
  listingsCount: number;
}

export interface ImpactCo2Point {
  date: string;
  label: string;
  co2AvoidedKg: number;
  cumulativeCo2Kg: number;
  waterSavedLiters: number;
}

export interface MonthlyDonationTrend {
  monthKey: string;
  label: string;
  listingsPublished: number;
  portionsPublished: number;
  mealsRescued: number;
  weightRescuedKg: number;
}

export interface TopDonorContribution {
  donorId: string;
  businessName: string;
  businessType: string;
  mealsSaved: number;
  weightKg: number;
  co2AvoidedKg: number;
  rescuesCount: number;
}

export interface TopCityContribution {
  city: string;
  mealsSaved: number;
  weightKg: number;
  co2AvoidedKg: number;
  rescuesCount: number;
}

export interface ImpactMethodology {
  portionWeightKg: number;
  co2FactorPerKg: number;
  waterLitersPerKg: number;
  standard: string;
  verificationGate: string;
  assumptions: string[];
}

export interface ImpactAnalyticsResponse {
  overview: PlatformImpactMetrics;
  mealsOverTime: ImpactTimeSeriesPoint[];
  foodByCategory: ImpactCategoryBreakdown[];
  co2OverTime: ImpactCo2Point[];
  monthlyDonationTrends: MonthlyDonationTrend[];
  topDonors: TopDonorContribution[];
  topCities: TopCityContribution[];
  availableCities: string[];
  methodology: ImpactMethodology;
}

export interface DonorImpactDashboard {
  totalFoodDonatedKg: number;
  totalPortionsPublished: number;
  totalMealsSaved: number;
  successfulDonations: number;
  co2AvoidedKg: number;
  historyTrend: ImpactTimeSeriesPoint[];
  categoryBreakdown: ImpactCategoryBreakdown[];
}

export interface NgoImpactDashboard {
  totalFoodReceivedKg: number;
  mealsDistributed: number;
  activeReservations: number;
  completedDeliveries: number;
  co2AvoidedKg: number;
  receiptTrend: ImpactTimeSeriesPoint[];
  categoryBreakdown: ImpactCategoryBreakdown[];
}

export interface VolunteerImpactDashboard {
  totalDeliveries: number;
  totalDistanceCoveredKm: number;
  successfulPickups: number;
  totalMealsDelivered: number;
  co2AvoidedKg: number;
  deliveryTrend: Array<{
    date: string;
    label: string;
    deliveries: number;
    distanceKm: number;
    mealsDelivered: number;
  }>;
}

export interface AdminImpactDashboard {
  platformStats: PlatformImpactMetrics & {
    totalUsers: number;
    totalListings: number;
    totalReservations: number;
  };
  userGrowth: Array<{
    date: string;
    label: string;
    donors: number;
    ngos: number;
    volunteers: number;
    totalNewUsers: number;
    cumulativeUsers: number;
  }>;
  foodRescueTrends: ImpactTimeSeriesPoint[];
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    userEmail: string | null;
    createdAt: string;
  }>;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
  statusCode?: number;
}
