import { ApiFoodListing } from './api-services';

export const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  COOKED_MEALS:
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80',
  BAKERY:
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=80',
  RAW_PRODUCE:
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=80',
  PACKAGED_GOODS:
    'https://images.unsplash.com/photo-1588964895597-cfccd6e2dbf9?auto=format&fit=crop&w=900&q=80',
  DAIRY:
    'https://images.unsplash.com/photo-1628088062854-d1870b4553da?auto=format&fit=crop&w=900&q=80',
  BEVERAGES:
    'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=900&q=80',
};

export function getListingImageUrl(listing: Pick<ApiFoodListing, 'images' | 'category'>): string {
  if (Array.isArray(listing.images) && listing.images.length > 0 && listing.images[0]) {
    return listing.images[0];
  }
  return CATEGORY_FALLBACK_IMAGES[listing.category] || CATEGORY_FALLBACK_IMAGES.COOKED_MEALS;
}

export function isVegetarianListing(listing: Pick<ApiFoodListing, 'dietaryTags' | 'title' | 'foodType'>): boolean {
  const tags = (listing.dietaryTags || []).map((t) => String(t).toUpperCase());
  if (tags.includes('VEGETARIAN') || tags.includes('VEGAN')) {
    return true;
  }
  const combined = `${listing.title || ''} ${listing.foodType || ''}`.toLowerCase();
  return combined.includes('veg') && !combined.includes('non-veg');
}

export function formatStorageLabel(storage: string): string {
  switch (storage) {
    case 'HOT_HOLDING':
      return 'Hot Holding (>= 60°C)';
    case 'REFRIGERATED':
      return 'Refrigerated (0–4°C)';
    case 'FROZEN':
      return 'Frozen (<= -18°C)';
    case 'ROOM_TEMPERATURE':
    default:
      return 'Ambient / Dry Storage';
  }
}

export function formatCountdownHMS(expiryIso: string, nowMs: number = Date.now()): {
  formatted: string;
  totalSeconds: number;
  isExpired: boolean;
  urgency: 'expired' | 'critical' | 'warning' | 'safe';
} {
  const diffMs = new Date(expiryIso).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      formatted: '00:00:00',
      totalSeconds: 0,
      isExpired: true,
      urgency: 'expired',
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  const urgency =
    totalSeconds <= 3600
      ? 'critical'
      : totalSeconds <= 3 * 3600
        ? 'warning'
        : 'safe';

  return {
    formatted,
    totalSeconds,
    isExpired: false,
    urgency,
  };
}
