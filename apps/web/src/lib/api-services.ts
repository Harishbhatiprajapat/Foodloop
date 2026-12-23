/**
 * FOODLOOP Domain API Service Methods
 * Type-safe interface to all NestJS backend REST endpoints
 */

import {
  AdminImpactDashboard,
  DietaryTag,
  DonorCategory,
  DonorImpactDashboard,
  FoodCategory,
  ImpactAnalyticsResponse,
  NgoImpactDashboard,
  PlatformImpactMetrics,
  StorageRequirement,
  UserRole,
  VolunteerImpactDashboard,
} from '@foodloop/shared-types';
import {
  API_BASE_URL,
  ApiError,
  apiClient,
  getAccessToken,
  refreshAccessToken,
} from './api-client';
import type { ApiResponse } from '@foodloop/shared-types';

export interface BackendHealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  database?: {
    status: 'connected' | 'disconnected';
    healthy: boolean;
    postgresVersion?: string | null;
    postgisVersion?: string | null;
    latencyMs?: number | null;
    message?: string;
  };
  modules: Record<string, string>;
}

export interface AuthUserSession {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  verified: boolean;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  profiles?: {
    donor: { id: string; verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' } | null;
    ngo: { id: string; verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' } | null;
    volunteer: { id: string; isAvailable: boolean; isVerified: boolean } | null;
  };
}

export interface AuthTokenResponse {
  user: AuthUserSession;
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface ApiFoodListing {
  id: string;
  donorId: string;
  donorName: string;
  donorType?: string;
  donorRating?: number;
  title: string;
  description: string;
  category: FoodCategory;
  foodType?: string | null;
  quantity: number;
  remainingQuantity: number;
  quantityUnit: 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS';
  dietaryTags: DietaryTag[];
  storageRequirement: StorageRequirement;
  initialTemperatureCelsius?: number | null;
  preparationTime?: string | null;
  availableFrom: string;
  pickupWindowEnd?: string | null;
  expiryAt: string;
  pickupAddress: string;
  location?: { latitude: number; longitude: number } | null;
  storageInstructions?: string | null;
  allergens?: string[];
  isUrgent: boolean;
  status: string;
  distanceMeters?: number;
  distanceKm?: number;
  images: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ApiReservation {
  id: string;
  listingId: string;
  ngoId: string;
  ngoName?: string;
  listingTitle?: string;
  donorId?: string;
  donorName?: string;
  pickupAddress?: string;
  reservedQuantity: number;
  notes?: string | null;
  status: string;
  reservedAt: string;
  expiresAt: string;
  cancelledAt?: string | null;
  updatedAt?: string;
}

export interface ApiPickupEvent {
  id: string;
  pickupId: string;
  eventType: string;
  latitude?: number | null;
  longitude?: number | null;
  temperatureCelsius?: number | null;
  notes?: string | null;
  createdAt: string;
}

export interface ApiPickup {
  id: string;
  reservationId: string;
  volunteerId?: string | null;
  pickupVerifiedAt?: string | null;
  deliveryVerifiedAt?: string | null;
  pickupStatus: 'SCHEDULED' | 'EN_ROUTE' | 'IN_INSPECTION' | 'COMPLETED' | 'REJECTED_TEMPERATURE';
  workflowStage?:
    | 'RESERVATION_CONFIRMED'
    | 'VOLUNTEER_ASSIGNED'
    | 'REACHED_DONOR'
    | 'PICKUP_VERIFIED'
    | 'IN_TRANSIT'
    | 'REACHED_NGO'
    | 'DELIVERY_VERIFIED'
    | 'ORDER_COMPLETED';
  routePolyline?: string | null;
  estimatedDistanceKm?: number | null;
  estimatedDurationMin?: number | null;
  etaAt?: string | null;
  currentLat?: number | null;
  currentLng?: number | null;
  rejectionReason?: string | null;
  assignedAt?: string | null;
  completedAt?: string | null;
  updatedAt?: string;
  listingId?: string;
  listingTitle?: string;
  storageRequirement?: string;
  initialTemperatureCelsius?: number | null;
  storageInstructions?: string | null;
  reservedQuantity?: number;
  quantityUnit?: string;
  donorName?: string;
  donorAddress?: string;
  donorLocation?: { latitude: number; longitude: number } | null;
  donorUserId?: string;
  ngoName?: string;
  ngoAddress?: string;
  ngoLocation?: { latitude: number; longitude: number } | null;
  ngoUserId?: string;
  volunteerUserId?: string | null;
  volunteerName?: string | null;
  volunteerPhone?: string | null;
  volunteerVehicleType?: string | null;
  volunteerThermalCapable?: boolean | null;
  volunteerLocation?: { latitude: number; longitude: number } | null;
  volunteerLastLocationUpdatedAt?: string | null;
  pickupOtp?: string;
  deliveryOtp?: string;
  events?: ApiPickupEvent[];
}

export interface ApiNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  notificationType: string;
  actionUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface ApiImpactLedgerItem {
  id: string;
  donor: string;
  recipient: string;
  portions: number;
  foodWeightKg: number;
  distance: string;
  volunteer: string;
  recordedAt: string;
  carbonSaved: string;
  waterSavedLiters: number;
}

export const healthApi = {
  getHealth: () => apiClient.get<BackendHealthResponse>('/health', { skipAuthRefresh: true }),
};

export const authApi = {
  login: (credentials: { email: string; password: string }) =>
    apiClient.post<AuthTokenResponse>('/auth/login', credentials),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'DONOR' | 'NGO' | 'VOLUNTEER';
    phone?: string;
    organizationName?: string;
  }) => apiClient.post<AuthTokenResponse>('/auth/register', payload),

  refresh: (refreshToken: string) =>
    apiClient.post<{ accessToken: string; refreshToken: string; expiresIn: string }>(
      '/auth/refresh',
      { refreshToken },
      { skipAuthRefresh: true },
    ),

  logout: (refreshToken?: string) =>
    apiClient.post<{ loggedOut: boolean; message: string }>(
      '/auth/logout',
      refreshToken ? { refreshToken } : {},
      { skipAuthRefresh: true },
    ),

  forgotPassword: (email: string) =>
    apiClient.post<{ message: string }>('/auth/forgot-password', { email }),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    apiClient.post<{ passwordReset: boolean; message: string }>('/auth/reset-password', payload),

  getProfile: () => apiClient.get<AuthUserSession>('/auth/me'),
};

export const usersApi = {
  getAll: (params?: { page?: number; limit?: number }) =>
    apiClient.get<AuthUserSession[]>('/users', { params }),

  getById: (id: string) => apiClient.get<AuthUserSession>(`/users/${id}`),

  update: (id: string, data: { fullName?: string; phone?: string; avatarUrl?: string }) =>
    apiClient.patch<AuthUserSession>(`/users/${id}`, data),
};

export const donorsApi = {
  getAll: (params?: { latitude?: number; longitude?: number; radiusKm?: number }) =>
    apiClient.get<any[]>('/donors', { params }),

  getById: (id: string) => apiClient.get<any>(`/donors/${id}`),

  create: (data: {
    organizationName: string;
    category: DonorCategory;
    fssaiLicense?: string;
    description?: string;
    address: string;
    latitude: number;
    longitude: number;
    verificationDocumentUrls?: string[];
  }) => apiClient.post<any>('/donors', data),

  update: (
    id: string,
    data: Partial<{
      organizationName: string;
      category: DonorCategory;
      fssaiLicense?: string;
      description?: string;
      address: string;
      latitude: number;
      longitude: number;
      verificationDocumentUrls?: string[];
      resubmitForVerification?: boolean;
    }>,
  ) => apiClient.patch<any>(`/donors/${id}`, data),
};

export const ngosApi = {
  getAll: (params?: { latitude?: number; longitude?: number; radiusKm?: number }) =>
    apiClient.get<any[]>('/ngos', { params }),

  getById: (id: string) => apiClient.get<any>(`/ngos/${id}`),

  create: (data: {
    organizationName: string;
    registrationNumber: string;
    darpanId?: string;
    description?: string;
    beneficiaryCount: number;
    serviceRadiusKm?: number;
    foodRequirements: FoodCategory[];
    address: string;
    latitude: number;
    longitude: number;
    verificationDocumentUrls?: string[];
  }) => apiClient.post<any>('/ngos', data),

  update: (
    id: string,
    data: Partial<{
      organizationName: string;
      registrationNumber: string;
      darpanId?: string;
      description?: string;
      beneficiaryCount: number;
      serviceRadiusKm?: number;
      foodRequirements: FoodCategory[];
      address: string;
      latitude: number;
      longitude: number;
      verificationDocumentUrls?: string[];
      resubmitForVerification?: boolean;
    }>,
  ) => apiClient.patch<any>(`/ngos/${id}`, data),
};

export const volunteersApi = {
  getAll: (params?: {
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
    thermalOnly?: boolean;
  }) => apiClient.get<any[]>('/volunteers', { params }),

  getById: (id: string) => apiClient.get<any>(`/volunteers/${id}`),

  create: (data: {
    vehicleType: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';
    thermalTransportCapable: boolean;
    address?: string;
    serviceArea?: string;
    serviceRadiusKm?: number;
    latitude?: number;
    longitude?: number;
  }) => apiClient.post<any>('/volunteers', data),

  update: (
    id: string,
    data: Partial<{
      vehicleType: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';
      isAvailable: boolean;
      thermalTransportCapable: boolean;
      address?: string;
      serviceArea?: string;
      serviceRadiusKm?: number;
      latitude?: number;
      longitude?: number;
    }>,
  ) => apiClient.patch<any>(`/volunteers/${id}`, data),

  updateStatus: (
    id: string,
    data: {
      isAvailable: boolean;
      vehicleType?: 'WALKING' | 'BICYCLE' | 'E_BIKE' | 'SCOOTER' | 'CAR' | 'VAN';
      thermalTransportCapable?: boolean;
      latitude?: number;
      longitude?: number;
    },
  ) => apiClient.patch<any>(`/volunteers/${id}/status`, data),
};

export const foodListingsApi = {
  getAll: (params?: {
    category?: string;
    status?: string;
    city?: string;
    dietaryTag?: string;
    search?: string;
    minQuantity?: number;
    expiringSoonHours?: number;
    availableOnly?: boolean;
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
    sortBy?: 'distance' | 'expiry' | 'quantity';
    page?: number;
    limit?: number;
  }) => apiClient.get<ApiFoodListing[]>('/food-listings', { params }),

  getById: (id: string) => apiClient.get<ApiFoodListing>(`/food-listings/${id}`),

  create: (data: {
    title: string;
    description: string;
    category: FoodCategory;
    foodType?: string;
    dietaryTags?: DietaryTag[];
    storageRequirement: StorageRequirement;
    quantityValue: number;
    quantityUnit: 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS';
    availableFrom?: string;
    pickupWindowEnd?: string;
    expiresAt: string;
    pickupAddress: string;
    latitude: number;
    longitude: number;
    temperatureCelsius?: number;
    storageInstructions?: string;
    allergens?: string[];
    images?: string[];
  }) => apiClient.post<ApiFoodListing>('/food-listings', data),

  update: (
    id: string,
    data: Partial<{
      title: string;
      description: string;
      category: FoodCategory;
      foodType?: string;
      dietaryTags: DietaryTag[];
      storageRequirement: StorageRequirement;
      quantityValue: number;
      quantityUnit: 'PORTIONS' | 'KG' | 'LITERS' | 'BOXES' | 'TRAYS';
      availableFrom?: string;
      pickupWindowEnd?: string;
      expiresAt: string;
      pickupAddress: string;
      latitude: number;
      longitude: number;
      temperatureCelsius?: number;
      storageInstructions?: string;
      allergens?: string[];
      images?: string[];
    }>,
  ) => apiClient.patch<ApiFoodListing>(`/food-listings/${id}`, data),

  remove: (id: string) =>
    apiClient.delete<{ deleted: boolean; id: string; softCancelled: boolean }>(
      `/food-listings/${id}`,
    ),
};

export interface ApiRouteSegment {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  durationText: string;
  encodedPolyline: string;
  path: Array<{ lat: number; lng: number }>;
  provider: 'GOOGLE_ROUTES_API' | 'POSTGIS_GEODESIC_FALLBACK';
  googleRoutesConfigured: boolean;
}

export interface ApiComputedRoutesResponse {
  travelMode: 'DRIVE' | 'TWO_WHEELER' | 'BICYCLE' | 'WALK';
  route?: ApiRouteSegment;
  pickupRoute: ApiRouteSegment;
  deliveryRoute: ApiRouteSegment;
  totalDistanceKm: number;
  totalDurationMinutes: number;
  totalDurationText: string;
  provider: 'GOOGLE_ROUTES_API' | 'POSTGIS_GEODESIC_FALLBACK';
  googleRoutesConfigured: boolean;
}

export const matchingApi = {
  getRecommendations: (params?: { latitude?: number; longitude?: number; radiusKm?: number }) =>
    apiClient.get<any[]>('/matching/recommendations', { params }),

  matchNgosForListing: (listingId: string, radiusKm?: number) =>
    apiClient.get<any[]>(`/matching/listing/${listingId}/ngos`, {
      params: radiusKm !== undefined ? { radiusKm } : undefined,
    }),

  matchVolunteersForReservation: (reservationId: string, radiusKm?: number) =>
    apiClient.get<any[]>(`/matching/reservation/${reservationId}/volunteers`, {
      params: radiusKm !== undefined ? { radiusKm } : undefined,
    }),

  computeRoutes: (payload: {
    origin?: { latitude: number; longitude: number };
    destination?: { latitude: number; longitude: number };
    pickupPoint?: { latitude: number; longitude: number };
    deliveryPoint?: { latitude: number; longitude: number };
    travelMode?: 'DRIVE' | 'TWO_WHEELER' | 'BICYCLE' | 'WALK';
    pickupId?: string;
  }) => apiClient.post<ApiComputedRoutesResponse>('/matching/routes', payload),
};

export const reservationsApi = {
  getAll: () => apiClient.get<ApiReservation[]>('/reservations'),

  getById: (id: string) => apiClient.get<ApiReservation>(`/reservations/${id}`),

  create: (data: {
    listingId: string;
    requestedPortions: number;
    notes?: string;
    autoAssignVolunteer?: boolean;
  }) => apiClient.post<ApiReservation & { pickup?: ApiPickup }>('/reservations', data),

  cancel: (id: string, reason?: string) =>
    apiClient.patch<ApiReservation>(`/reservations/${id}/cancel`, reason ? { reason } : {}),
};

export const pickupsApi = {
  getAll: () => apiClient.get<ApiPickup[]>('/pickups'),

  getById: (id: string) => apiClient.get<ApiPickup>(`/pickups/${id}`),

  create: (data: { reservationId: string; volunteerId?: string }) =>
    apiClient.post<ApiPickup>('/pickups', data),

  assignVolunteer: (id: string, volunteerId?: string) =>
    apiClient.patch<ApiPickup>(`/pickups/${id}/assign-volunteer`, volunteerId ? { volunteerId } : {}),

  verifyPickup: (
    id: string,
    data: {
      otp: string;
      temperatureCelsius: number;
      latitude?: number;
      longitude?: number;
      notes?: string;
    },
  ) => apiClient.post<ApiPickup>(`/pickups/${id}/verify-pickup`, data),

  verify: (id: string, data: { otp: string; temperatureCelsius: number }) =>
    apiClient.post<ApiPickup>(`/pickups/${id}/verify`, data),

  verifyDelivery: (
    id: string,
    data: {
      otp: string;
      temperatureCelsius: number;
      latitude?: number;
      longitude?: number;
      notes?: string;
    },
  ) => apiClient.post<ApiPickup>(`/pickups/${id}/verify-delivery`, data),

  updateStatus: (
    id: string,
    data: {
      status: 'SCHEDULED' | 'EN_ROUTE' | 'IN_INSPECTION' | 'COMPLETED' | 'REJECTED_TEMPERATURE';
      latitude?: number;
      longitude?: number;
      rejectionReason?: string;
    },
  ) => apiClient.patch<ApiPickup>(`/pickups/${id}/status`, data),

  recordEvent: (
    id: string,
    data: {
      eventType: string;
      latitude?: number;
      longitude?: number;
      temperatureCelsius?: number;
      notes?: string;
    },
  ) => apiClient.post<ApiPickupEvent>(`/pickups/${id}/events`, data),

  recordTemperature: (
    id: string,
    data: {
      temperatureCelsius: number;
      stage?: 'PICKUP' | 'TRANSIT' | 'DELIVERY';
      latitude?: number;
      longitude?: number;
      notes?: string;
    },
  ) =>
    apiClient.post<
      ApiPickupEvent & { storageRequirement: string; temperatureCompliant: boolean }
    >(`/pickups/${id}/temperature`, data),
};

export const notificationsApi = {
  getByUser: (userId: string) => apiClient.get<ApiNotification[]>(`/notifications/user/${userId}`),

  markAsRead: (id: string) => apiClient.patch<ApiNotification>(`/notifications/${id}/read`),

  markAllAsRead: () => apiClient.patch<{ updatedCount: number }>('/notifications/read-all'),

  create: (data: {
    userId: string;
    title: string;
    message: string;
    type: string;
    actionUrl?: string;
  }) => apiClient.post<ApiNotification>('/notifications', data),
};

export const impactApi = {
  getMetrics: (params?: { city?: string; year?: string }) =>
    apiClient.get<PlatformImpactMetrics>('/impact/metrics', { params }),

  getAnalytics: (params?: { city?: string; year?: string }) =>
    apiClient.get<ImpactAnalyticsResponse>('/impact/analytics', { params }),

  getLedger: () => apiClient.get<ApiImpactLedgerItem[]>('/impact/ledger'),

  getDonorDashboard: () => apiClient.get<DonorImpactDashboard>('/impact/role/donor'),

  getNgoDashboard: () => apiClient.get<NgoImpactDashboard>('/impact/role/ngo'),

  getVolunteerDashboard: () => apiClient.get<VolunteerImpactDashboard>('/impact/role/volunteer'),

  getAdminDashboard: () => apiClient.get<AdminImpactDashboard>('/impact/role/admin'),
};

export const adminApi = {
  getUsers: (params?: { role?: UserRole; page?: number; limit?: number }) =>
    apiClient.get<any[]>('/admin/users', { params }),

  suspendUser: (id: string, data: { isActive: boolean; reason?: string }) =>
    apiClient.patch<any>(`/admin/users/${id}/suspend`, data),

  getVerifications: (params?: { status?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'ALL' }) =>
    apiClient.get<any[]>('/admin/verifications', { params }),

  verifyOrganization: (id: string, data: { approved: boolean; auditNotes: string }) =>
    apiClient.post<any>(`/admin/verifications/${id}`, data),

  verifyDonor: (id: string, data: { approved: boolean; auditNotes: string }) =>
    apiClient.patch<any>(`/admin/donors/${id}/verify`, data),

  verifyNgo: (id: string, data: { approved: boolean; auditNotes: string }) =>
    apiClient.patch<any>(`/admin/ngos/${id}/verify`, data),

  getListings: (params?: { page?: number; limit?: number; status?: string }) =>
    apiClient.get<any[]>('/admin/listings', { params }),

  updateListingStatus: (
    id: string,
    data: { status: string; reason?: string },
  ) => apiClient.patch<any>(`/admin/listings/${id}/status`, data),

  getAuditLogs: (params?: { page?: number; limit?: number }) =>
    apiClient.get<any[]>('/admin/audit-logs', { params }),

  getTelemetry: () => apiClient.get<any>('/admin/telemetry'),
};

export interface ApiRatingReview {
  id: string;
  reservationId: string;
  listingId?: string;
  listingTitle?: string | null;
  reviewerUserId: string;
  reviewerName?: string;
  reviewerRole?: string;
  targetDonorId?: string | null;
  targetNgoId?: string | null;
  targetVolunteerId?: string | null;
  rating: number;
  foodFreshnessRating?: number | null;
  foodQualityRating?: number | null;
  pickupExperienceRating?: number | null;
  deliveryExperienceRating?: number | null;
  timelinessRating?: number | null;
  comment?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ApiRatingsSummary {
  averageRating: number;
  totalReviews: number;
  averageFreshnessRating: number | null;
  averageQualityRating: number | null;
  averagePickupExperienceRating: number | null;
  averageDeliveryExperienceRating: number | null;
  averageTimelinessRating: number | null;
}

export interface ApiRatingsListResponse {
  listingId?: string;
  listingTitle?: string;
  donorId?: string;
  ngoId?: string;
  volunteerId?: string;
  businessName?: string;
  organizationName?: string;
  summary: ApiRatingsSummary;
  reviews: ApiRatingReview[];
}

export interface RatingPayload {
  rating: number;
  foodFreshnessRating?: number;
  foodQualityRating?: number;
  pickupExperienceRating?: number;
  deliveryExperienceRating?: number;
  timelinessRating?: number;
  comment?: string;
}

export const ratingsApi = {
  create: (data: RatingPayload & { reservationId: string }) =>
    apiClient.post<ApiRatingReview>('/ratings', data),

  update: (id: string, data: Partial<RatingPayload>) =>
    apiClient.patch<ApiRatingReview>(`/ratings/${id}`, data),

  getMyReviews: () => apiClient.get<ApiRatingReview[]>('/ratings/my'),

  getByListing: (listingId: string) =>
    apiClient.get<ApiRatingsListResponse>(`/ratings/listing/${listingId}`),

  getByDonor: (donorId: string) =>
    apiClient.get<ApiRatingsListResponse>(`/ratings/donor/${donorId}`),

  getByNgo: (ngoId: string) =>
    apiClient.get<ApiRatingsListResponse>(`/ratings/ngo/${ngoId}`),

  getByVolunteer: (volunteerId: string) =>
    apiClient.get<ApiRatingsListResponse>(`/ratings/volunteer/${volunteerId}`),
};

export interface ApiUploadResult {
  uploaded: boolean;
  storage: 'CLOUDINARY' | 'CLOUDINARY_PRIVATE' | 'LOCAL_PUBLIC_STORAGE' | 'LOCAL_PRIVATE_STORAGE';
  visibility: 'public' | 'private';
  url: string;
  publicId?: string;
  originalName?: string;
  mimeType: string;
  sizeBytes: number;
}

function sendMultipartXhr(
  url: string,
  file: File,
  token: string | null,
  onProgress?: (percent: number) => void,
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let json: any = null;
      try {
        json = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        json = null;
      }
      resolve({ status: xhr.status, json });
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading file.', 503, 'NETWORK_FAILURE'));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

export const uploadsApi = {
  uploadFile: async (
    file: File,
    options?: {
      folder?: 'listings' | 'avatars' | 'verification-documents' | 'general';
      visibility?: 'public' | 'private';
      onProgress?: (percent: number) => void;
    },
  ): Promise<ApiResponse<ApiUploadResult>> => {
    const url = new URL(`${API_BASE_URL}/uploads/file`);
    if (options?.folder) url.searchParams.set('folder', options.folder);
    if (options?.visibility) url.searchParams.set('visibility', options.visibility);

    let token = getAccessToken();
    let res = await sendMultipartXhr(url.toString(), file, token, options?.onProgress);

    if (res.status === 401) {
      const nextToken = await refreshAccessToken();
      if (nextToken) {
        token = nextToken;
        res = await sendMultipartXhr(url.toString(), file, token, options?.onProgress);
      }
    }

    if (res.status < 200 || res.status >= 300) {
      const msg =
        (res.json && (res.json.message || res.json.error)) ||
        `Upload failed with status ${res.status}`;
      throw new ApiError(
        Array.isArray(msg) ? msg.join(', ') : msg,
        res.status,
        res.json?.error,
        res.json,
      );
    }

    options?.onProgress?.(100);
    return res.json as ApiResponse<ApiUploadResult>;
  },

  openDocument: async (docUrl: string): Promise<void> => {
    if (!docUrl.includes('/uploads/private/')) {
      window.open(docUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const token = getAccessToken();
    const res = await fetch(docUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(
        res.status === 403
          ? 'You are not authorized to access this private verification document.'
          : 'Unable to open document.',
        res.status,
      );
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  },
};
